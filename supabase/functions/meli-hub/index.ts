// ============================================================================
// Supabase Edge Function: meli-hub
// Central Automatizada Mercado Livre (Sem ERP):
//  - OAuth 2.0 Mercado Livre + Auto-Refresh de Token
//  - Webhook em tempo real (?webhook=1) p/ novas vendas e auto-faturamento
//  - Sincronização de vendas (/orders/search, /shipments, /billing_info)
//  - Emissão automática de NF-e SEFAZ (Focus NFe / Nuvem Fiscal)
//  - Envio automático do XML autorizado ao Mercado Livre (/shipments/{id}/invoice_data)
//  - Download e descompactação automática da etiqueta ZPL (/shipment_labels?response_type=zpl2)
// ============================================================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

function getCorsHeaders(req: Request, methods = "POST, GET, OPTIONS") {
  const allowedRaw = (Deno.env.get("ALLOWED_ORIGIN") || "").trim();
  const origin = req.headers.get("Origin") || "";
  let allowOrigin = "*";
  if (allowedRaw) {
    const allowed = allowedRaw.split(",").map((s) => s.trim()).filter(Boolean);
    allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  } else if (origin) {
    allowOrigin = origin;
  }
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
    "Access-Control-Allow-Methods": methods,
    Vary: "Origin",
  };
}

function isOriginAllowed(req: Request): boolean {
  const allowedRaw = (Deno.env.get("ALLOWED_ORIGIN") || "").trim();
  if (!allowedRaw) return true;
  const origin = req.headers.get("Origin");
  if (!origin) return true;
  const allowed = allowedRaw.split(",").map((s) => s.trim()).filter(Boolean);
  return allowed.includes(origin);
}

async function requireUserAuth(req: Request): Promise<{ ok: boolean; userId?: string; status: number; error?: string }> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || serviceKey;
  const auth = req.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return { ok: false, status: 401, error: "Token de autenticação ausente." };
  if (serviceKey && timingSafeEqual(token, serviceKey)) return { ok: true, status: 200 };
  if (!supabaseUrl || !anonKey) return { ok: false, status: 500, error: "Servidor sem configuração do Supabase." };
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return { ok: false, status: 401, error: "Sessão inválida ou expirada." };
    const user = await res.json();
    if (!user?.id) return { ok: false, status: 401, error: "Usuário não autenticado." };
    return { ok: true, userId: user.id, status: 200 };
  } catch {
    return { ok: false, status: 401, error: "Falha ao validar autenticação." };
  }
}

const MELI_API = "https://api.mercadolibre.com";

function jsonResp(body: unknown, status: number, corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getServiceClient() {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SERVICE_ROLE_KEY") || "";
  return createClient(url, key, { auth: { persistSession: false } });
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

// Descompacta o arquivo .zip retornado por /shipment_labels?response_type=zpl2
async function extractZplFromBytes(buf: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buf);
  const dec = new TextDecoder("utf-8");

  // Se não começa com assinatura PK (0x50 0x4B), já é texto ZPL puro
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    return dec.decode(bytes);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocdPos = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) return dec.decode(bytes);

  const totalEntries = view.getUint16(eocdPos + 10, true);
  let cdPos = view.getUint32(eocdPos + 16, true);
  const zplParts: string[] = [];

  for (let e = 0; e < totalEntries && cdPos + 46 <= bytes.length; e++) {
    if (view.getUint32(cdPos, true) !== 0x02014b50) break;
    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localOffset = view.getUint32(cdPos + 42, true);
    const entryName = dec.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen));
    cdPos += 46 + nameLen + extraLen + commentLen;

    if (entryName.endsWith("/") || /\.(pdf|png|jpg)$/i.test(entryName)) continue;

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compData = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      zplParts.push(dec.decode(compData));
    } else if (method === 8) {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compData);
      writer.close();
      const outBuf = await new Response(ds.readable).arrayBuffer();
      zplParts.push(dec.decode(new Uint8Array(outBuf)));
    }
  }
  return zplParts.join("\n");
}

// Obtém access_token válido do Mercado Livre (renovando via refresh_token se necessário)
async function getValidMeliAccessToken(sb: ReturnType<typeof getServiceClient>) {
  const { data: settings } = await sb.from("meli_settings").select("*").eq("id", 1).single();
  const { data: secrets } = await sb.from("meli_secrets").select("*").eq("id", 1).single();

  if (!settings?.client_id || !secrets?.access_token) {
    throw new Error("Conta do Mercado Livre ainda não conectada via OAuth.");
  }

  const expiresAt = settings.token_expires_at ? new Date(settings.token_expires_at).getTime() : 0;
  if (expiresAt > Date.now() + 4 * 60 * 1000) {
    return { accessToken: secrets.access_token as string, settings, secrets };
  }

  if (!secrets.refresh_token || !secrets.client_secret) {
    return { accessToken: secrets.access_token as string, settings, secrets };
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: settings.client_id,
    client_secret: secrets.client_secret,
    refresh_token: secrets.refresh_token,
  });

  const res = await fetch(`${MELI_API}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: body.toString(),
  });

  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`Falha ao renovar token do Mercado Livre: ${errTxt.slice(0, 200)}`);
  }

  const tok = await res.json();
  const nextExp = new Date(Date.now() + (Number(tok.expires_in) || 21600) * 1000).toISOString();

  await sb
    .from("meli_secrets")
    .update({
      access_token: tok.access_token,
      refresh_token: tok.refresh_token || secrets.refresh_token,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  await sb
    .from("meli_settings")
    .update({
      connected: true,
      token_expires_at: nextExp,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  return { accessToken: tok.access_token as string, settings, secrets };
}

// Baixa a etiqueta ZPL oficial de um shipment pronto p/ impressão
async function downloadMeliShipmentZpl(shipmentId: string, accessToken: string): Promise<string> {
  const url = `${MELI_API}/shipment_labels?shipment_ids=${encodeURIComponent(shipmentId)}&response_type=zpl2`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Mercado Livre ainda não liberou a etiqueta (${res.status}): ${txt.slice(0, 180)}`);
  }
  const buf = await res.arrayBuffer();
  const zpl = await extractZplFromBytes(buf);
  if (!zpl.includes("^XA")) {
    throw new Error("Resposta da etiqueta não contém código ZPL válido.");
  }
  return zpl;
}

// Sincroniza 1 pedido completo (order + shipment + billing_info) para meli_orders
async function syncOneMeliOrder(
  sb: ReturnType<typeof getServiceClient>,
  orderObj: Record<string, any>,
  accessToken: string
) {
  const orderId = String(orderObj.id);
  const shipmentId = orderObj.shipping?.id ? String(orderObj.shipping.id) : null;

  let shipment: Record<string, any> | null = null;
  if (shipmentId) {
    const sRes = await fetch(`${MELI_API}/shipments/${shipmentId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (sRes.ok) shipment = await sRes.json();
  }

  // Dados fiscais do comprador (CPF/CNPJ)
  let docType = orderObj.buyer?.billing_info?.doc_type || "";
  let docNumber = orderObj.buyer?.billing_info?.doc_number || "";
  let legalName =
    `${orderObj.buyer?.first_name || ""} ${orderObj.buyer?.last_name || ""}`.trim() ||
    orderObj.buyer?.nickname ||
    "Consumidor";

  const bRes = await fetch(`${MELI_API}/orders/${orderId}/billing_info`, {
    headers: { Authorization: `Bearer ${accessToken}`, "X-Version": "2" },
  });
  if (bRes.ok) {
    const bJson = await bRes.json();
    const bi = bJson?.buyer?.billing_info || bJson?.billing_info || {};
    docType = bi?.identification?.type || bi?.doc_type || docType;
    docNumber = bi?.identification?.number || bi?.doc_number || docNumber;
    if (bi?.name || bi?.last_name) {
      legalName = `${bi.name || ""} ${bi.last_name || ""}`.trim();
    }
  }

  const addr = shipment?.receiver_address || {};
  const shippingAddress = {
    street_name: addr.street_name || "",
    street_number: addr.street_number || "S/N",
    neighborhood: addr.neighborhood?.name || addr.neighborhood || "",
    city: addr.city?.name || "",
    state: (addr.state?.id || "").replace(/^BR-/, ""),
    zip_code: String(addr.zip_code || "").replace(/\D/g, ""),
    comment: addr.comment || "",
    receiver_name: addr.receiver_name || legalName,
  };

  const items = (orderObj.order_items || []).map((oi: Record<string, any>) => ({
    id: oi.item?.id || "",
    sku: oi.item?.seller_sku || oi.item?.seller_custom_field || oi.item?.id || "SEM-SKU",
    title: oi.item?.title || "Produto Mercado Livre",
    quantity: Number(oi.quantity) || 1,
    unit_price: Number(oi.unit_price) || 0,
  }));

  const substatus = shipment?.substatus || "";
  const shipStatus = shipment?.status || "";

  // Verifica se já existe registro local para preservar XML/ZPL já baixados
  const { data: existing } = await sb
    .from("meli_orders")
    .select("stage, label_zpl, nfe_key, nfe_number, nfe_xml, label_printed_at")
    .eq("order_id", orderId)
    .maybeSingle();

  let labelZpl = existing?.label_zpl || null;
  if (!labelZpl && shipmentId && (substatus === "ready_to_print" || substatus === "printed")) {
    try {
      labelZpl = await downloadMeliShipmentZpl(shipmentId, accessToken);
    } catch {
      // Ignora caso ainda não disponível
    }
  }

  let stage = existing?.stage || "aguardando_faturamento";
  if (existing?.label_printed_at || substatus === "printed" || shipStatus === "shipped" || shipStatus === "delivered") {
    stage = existing?.label_printed_at ? "impresso" : labelZpl ? "etiqueta_pronta" : stage;
  } else if (labelZpl || substatus === "ready_to_print") {
    stage = "etiqueta_pronta";
  } else if (substatus === "invoice_pending" || !existing?.nfe_key) {
    stage = "aguardando_faturamento";
  }

  const row = {
    order_id: orderId,
    shipment_id: shipmentId,
    pack_id: orderObj.pack_id ? String(orderObj.pack_id) : null,
    buyer_name: legalName,
    buyer_nickname: orderObj.buyer?.nickname || "",
    buyer_doc_type: docType || "CPF",
    buyer_doc_number: String(docNumber || "").replace(/\D/g, ""),
    shipping_address: shippingAddress,
    items,
    total_amount: Number(orderObj.total_amount) || 0,
    freight_amount: Number(shipment?.lead_time?.cost) || 0,
    meli_status: orderObj.status || "paid",
    shipment_status: shipStatus,
    shipment_substatus: substatus,
    stage,
    label_zpl: labelZpl,
    is_demo: false,
    updated_at: new Date().toISOString(),
  };

  const { data: saved, error } = await sb
    .from("meli_orders")
    .upsert(row, { onConflict: "order_id" })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return saved;
}

// Emissão automática de NF-e na SEFAZ via Focus NFe API v2 (sem ERP!)
async function emitFocusNfe(
  order: Record<string, any>,
  settings: Record<string, any>,
  secrets: Record<string, any>,
  skuMap: Record<string, any>
) {
  const token = (secrets?.fiscal_api_token || "").trim();
  if (!token) {
    throw new Error(
      "Token da API Fiscal (Focus NFe) não configurado. Cadastre na aba 'Conexão & Fiscal' ou envie o XML."
    );
  }
  const cnpjEmit = String(settings.emitente_cnpj || "").replace(/\D/g, "");
  if (cnpjEmit.length !== 14) {
    throw new Error("CNPJ do emitente inválido nas configurações fiscais.");
  }

  const baseUrl =
    (secrets?.fiscal_api_base_url || "").trim() ||
    (settings.fiscal_environment === "producao"
      ? "https://api.focusnfe.com.br"
      : "https://homologacao.focusnfe.com.br");

  const authHeader = "Basic " + btoa(`${token}:`);
  const ref = `APONTA-${order.order_id}`;

  const emitUf = (settings.emitente_uf || "SP").toUpperCase();
  const destUf = (order.shipping_address?.state || emitUf).toUpperCase();
  const isIntra = emitUf === destUf;
  const docDigits = String(order.buyer_doc_number || "").replace(/\D/g, "");
  const isCnpjBuyer = docDigits.length === 14;

  const nfeItems = (order.items || []).map((it: Record<string, any>, idx: number) => {
    const skuRule = skuMap[String(it.sku)] || {};
    const ncm = String(skuRule.ncm || settings.default_ncm || "69101000").replace(/\D/g, "");
    const cfop = isIntra
      ? skuRule.cfop_intra || settings.default_cfop_intra || "5102"
      : skuRule.cfop_inter || settings.default_cfop_inter || "6108";
    const csosn = skuRule.csosn || settings.default_csosn || "102";
    const origem = Number(skuRule.origem ?? settings.default_origem ?? 0);
    const qty = Number(it.quantity) || 1;
    const unitVal = Number(it.unit_price) || 0;
    const bruto = Number((qty * unitVal).toFixed(2));

    const itemPayload: Record<string, any> = {
      numero_item: idx + 1,
      codigo_produto: String(it.sku || idx + 1),
      descricao:
        settings.fiscal_environment === "homologacao" && idx === 0
          ? "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL"
          : String(it.title || "Mercadoria"),
      cfop,
      unidade_comercial: skuRule.unit || "UN",
      quantidade_comercial: qty,
      valor_unitario_comercial: unitVal,
      valor_bruto: bruto,
      unidade_tributavel: skuRule.unit || "UN",
      quantidade_tributavel: qty,
      valor_unitario_tributavel: unitVal,
      codigo_ncm: ncm,
      icms_origem: origem,
      pis_situacao_tributaria: "07",
      cofins_situacao_tributaria: "07",
    };

    if (String(settings.emitente_crt || "1") === "3") {
      itemPayload.icms_situacao_tributaria = "00";
      itemPayload.icms_modalidade_base_calculo = 3;
      itemPayload.icms_base_calculo = bruto;
      itemPayload.icms_aliquota = 18;
      itemPayload.icms_valor = Number((bruto * 0.18).toFixed(2));
    } else {
      itemPayload.icms_situacao_tributaria = csosn;
    }
    return itemPayload;
  });

  const totalProdutos = nfeItems.reduce((s: number, i: any) => s + i.valor_bruto, 0);

  const payload: Record<string, any> = {
    natureza_operacao: "Venda de mercadoria adquirida de terceiros",
    serie: String(settings.nfe_serie || "2"),
    data_emissao: new Date().toISOString(),
    tipo_documento: 1,
    local_destino: isIntra ? 1 : 2,
    finalidade_emissao: 1,
    consumidor_final: 1,
    presenca_comprador: 2,
    cnpj_emitente: cnpjEmit,
    nome_emitente: settings.emitente_razao_social || undefined,
    inscricao_estadual_emitente: String(settings.emitente_ie || "").replace(/\D/g, "") || undefined,
    regime_tributario_emitente: Number(settings.emitente_crt || 1),
    nome_destinatario:
      settings.fiscal_environment === "homologacao"
        ? "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL"
        : order.buyer_name || "Consumidor Final",
    indicador_inscricao_estadual_destinatario: 9,
    logradouro_destinatario: order.shipping_address?.street_name || "Rua Principal",
    numero_destinatario: String(order.shipping_address?.street_number || "S/N"),
    bairro_destinatario: order.shipping_address?.neighborhood || "Centro",
    municipio_destinatario: order.shipping_address?.city || "Sao Paulo",
    uf_destinatario: destUf,
    cep_destinatario: String(order.shipping_address?.zip_code || "").replace(/\D/g, ""),
    pais_destinatario: "Brasil",
    modalidade_frete: 0,
    valor_produtos: Number(totalProdutos.toFixed(2)),
    valor_total: Number(totalProdutos.toFixed(2)),
    items: nfeItems,
    formas_pagamento: [
      {
        forma_pagamento: "99",
        descricao_pagamento: "Mercado Pago",
        valor_pagamento: Number(totalProdutos.toFixed(2)),
      },
    ],
  };

  if (isCnpjBuyer) payload.cnpj_destinatario = docDigits;
  else if (docDigits.length === 11) payload.cpf_destinatario = docDigits;

  const createRes = await fetch(`${baseUrl.replace(/\/$/, "")}/v2/nfe?ref=${encodeURIComponent(ref)}`, {
    method: "POST",
    headers: { Authorization: authHeader, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!createRes.ok && createRes.status !== 422) {
    const errText = await createRes.text();
    throw new Error(`Erro Focus NFe (${createRes.status}): ${errText.slice(0, 260)}`);
  }

  // Consulta processamento na SEFAZ (até ~16s)
  let statusJson: Record<string, any> = {};
  for (let attempt = 0; attempt < 8; attempt++) {
    await sleep(2000);
    const stRes = await fetch(`${baseUrl.replace(/\/$/, "")}/v2/nfe/${encodeURIComponent(ref)}`, {
      headers: { Authorization: authHeader },
    });
    if (stRes.ok) {
      statusJson = await stRes.json();
      if (statusJson.status === "autorizado") break;
      if (statusJson.status === "erro_autorizacao" || statusJson.status === "denegado") {
        throw new Error(
          `Rejeição SEFAZ (${statusJson.status_sefaz || ""}): ${
            statusJson.mensagem_sefaz || JSON.stringify(statusJson).slice(0, 220)
          }`
        );
      }
    }
  }

  if (statusJson.status !== "autorizado") {
    throw new Error(
      `NF-e enviada (status: ${statusJson.status || "processando_autorizacao"}). Tente sincronizar em alguns segundos.`
    );
  }

  // Baixa o XML assinado e autorizado pela SEFAZ
  const xmlPath = statusJson.caminho_xml_nota_fiscal || "";
  const xmlUrl = xmlPath.startsWith("http")
    ? xmlPath
    : `${baseUrl.replace(/\/$/, "")}${xmlPath}`;
  const xmlRes = await fetch(xmlUrl, { headers: { Authorization: authHeader } });
  if (!xmlRes.ok) {
    throw new Error("NF-e autorizada, mas falhou ao baixar o arquivo XML da Focus NFe.");
  }
  const xmlContent = await xmlRes.text();

  const danfePath = statusJson.caminho_danfe || "";
  const danfeUrl = danfePath
    ? danfePath.startsWith("http")
      ? danfePath
      : `${baseUrl.replace(/\/$/, "")}${danfePath}`
    : null;

  return {
    ref,
    number: String(statusJson.numero || ""),
    serie: String(statusJson.serie || settings.nfe_serie || "2"),
    key: String(statusJson.chave_nfe || "").replace(/\D/g, ""),
    xml: xmlContent,
    danfeUrl,
  };
}

// Envia o XML da NF-e para o Mercado Livre p/ liberar o envio (substitui upload manual!)
async function uploadXmlToMeliAndFetchZpl(
  shipmentId: string,
  xmlContent: string,
  accessToken: string
): Promise<string> {
  const invoiceUrl = `${MELI_API}/shipments/${encodeURIComponent(shipmentId)}/invoice_data?siteId=MLB`;
  let upRes = await fetch(invoiceUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/xml",
    },
    body: xmlContent,
  });

  // Caso já tenha nota cadastrada, tenta atualizar via PUT
  if (upRes.status === 400 || upRes.status === 409) {
    const putRes = await fetch(invoiceUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/xml",
      },
      body: xmlContent,
    });
    if (putRes.ok) upRes = putRes;
  }

  if (!upRes.ok) {
    const errTxt = await upRes.text();
    throw new Error(`Mercado Livre recusou o XML (${upRes.status}): ${errTxt.slice(0, 260)}`);
  }

  // Aguarda o Mercado Livre mudar substatus de invoice_pending -> ready_to_print
  let lastErr = "";
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(attempt === 0 ? 1200 : 2000);
    try {
      const zpl = await downloadMeliShipmentZpl(shipmentId, accessToken);
      return zpl;
    } catch (e: any) {
      lastErr = e?.message || String(e);
    }
  }
  throw new Error(
    `XML aceito pelo Mercado Livre! A etiqueta está sendo liberada (${lastErr}). Clique em 'Baixar Etiqueta' em instantes.`
  );
}

// Gera ZPL realista para pedidos de demonstração/teste sem credenciais
function buildDemoZplForOrder(order: Record<string, any>, nfeNumber: string): string {
  const shipId = String(order.shipment_id || "48753738742");
  const partA = shipId.slice(0, 6);
  const partB = shipId.slice(6) || "8742";
  const addr = order.shipping_address || {};
  const today = new Date().toLocaleDateString("pt-BR");
  return `^XA
^MCY
^CI28
^LH5,15
^FO120,20^A0N,24,24^FDTropeiro Store #${order.order_id}^FS
^FO120,48^A0N,24,24^FDRua Jussara 1250, Tambore - Barueri/SP^FS
^FO120,82^A0N,24,24^FDEnvio: ${partA}^FS
^FO260,79^A0N,27,27^FD${partB}^FS
^FO20,150^GB210,45,45^FS
^FO20,156^A0N,45,45^FB210,1,0,C^FR^FDXSP1^FS
^FO300,150^GB500,45,3^FS
^FO325,163^A0N,27,27^FB460,1,0,C^FR^FDDespachar: hoje^FS
^FO230,210^BY3,,0^BCN,160,N,N,N^FD>:${shipId}^FS
^FO95,382^A0N,35,35^FB390,1,0,R^FD${partA}^FS
^FO488,378^A0N,45,45^FB400,1,0,L^FD${partB}^FS
^FO20,490^GB150,150,80^FS
^FO20,505^A0N,155,155^FB195,1,0,C^FR^FD20^FS
^FO170,505^A0N,155,155^FB530,1,0,C^FD${addr.state || "PE"}01^FS
^FO80,810^A0N,36,36^FD${today}^FS
^FO380,810^A0N,38,38^FDNF: ${nfeNumber}^FS
^FO0,850^GB850,0,2^FS
^FO30,865^A0N,32,32^FB450,2,0,L^FD${order.buyer_name || "Cliente"}^FS
^FO30,935^A0N,26,26^FB450,3,0,L^FDEndereco: ${addr.street_name || ""} ${addr.street_number || ""}, ${addr.neighborhood || ""}^FS
^FO30,1020^A0N,30,30^FDCEP: ${addr.zip_code || ""}^FS
^FO30,1060^A0N,26,26^FB450,2,0,L^FDCidade de destino: ${addr.city || ""} - ${addr.state || ""}^FS
^FO510,880^BY2,2,0^BQN,2,10^FDLA,{"id":"${shipId}","t":"lm"}^FS
^FO510,1160^GB255,40,40^FS
^FO510,1164^A0N,40,40^FB255,1,0,C^FR^FDR^FS
^XZ`;
}

// Pipeline completo de 1 pedido: Fatura NF-e -> Envia XML ao ML -> Baixa ZPL
async function processOrderInvoiceAndLabel(
  sb: ReturnType<typeof getServiceClient>,
  orderId: string
) {
  const { data: order, error: ordErr } = await sb
    .from("meli_orders")
    .select("*")
    .eq("order_id", orderId)
    .single();

  if (ordErr || !order) throw new Error(`Pedido ${orderId} não encontrado.`);

  // Modo Demonstração (permite testar todo o fluxo sem chaves reais)
  if (order.is_demo) {
    const fakeNf = order.nfe_number || String(7080 + Math.floor(Math.random() * 90));
    const fakeKey = "352612000000000001005500200000" + fakeNf.padStart(5, "0") + "100000019";
    const demoZpl = order.label_zpl || buildDemoZplForOrder(order, fakeNf);
    const { data: updated } = await sb
      .from("meli_orders")
      .update({
        stage: "etiqueta_pronta",
        nfe_number: fakeNf,
        nfe_serie: "2",
        nfe_key: fakeKey,
        nfe_status: "autorizado_demo",
        nfe_error: null,
        label_zpl: demoZpl,
        invoiced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("order_id", orderId)
      .select("*")
      .single();
    return updated;
  }

  await sb
    .from("meli_orders")
    .update({ stage: "faturando", nfe_error: null, updated_at: new Date().toISOString() })
    .eq("order_id", orderId);

  try {
    const { accessToken, settings, secrets } = await getValidMeliAccessToken(sb);

    // Se a etiqueta já estiver pronta no ML, apenas baixa o ZPL
    if (order.label_zpl) {
      const { data: ready } = await sb
        .from("meli_orders")
        .update({ stage: "etiqueta_pronta", updated_at: new Date().toISOString() })
        .eq("order_id", orderId)
        .select("*")
        .single();
      return ready;
    }

    // Carrega mapa fiscal de SKUs
    const { data: skuRows } = await sb.from("meli_sku_fiscal").select("*");
    const skuMap: Record<string, any> = {};
    for (const r of skuRows || []) skuMap[String(r.sku)] = r;

    let xmlToSend = order.nfe_xml || "";
    let nfeMeta = {
      ref: order.nfe_ref || null,
      number: order.nfe_number || null,
      serie: order.nfe_serie || settings.nfe_serie || "2",
      key: order.nfe_key || null,
      danfeUrl: order.nfe_danfe_url || null,
    };

    if (!xmlToSend && settings.fiscal_provider === "focus_nfe") {
      const emitted = await emitFocusNfe(order, settings, secrets, skuMap);
      xmlToSend = emitted.xml;
      nfeMeta = {
        ref: emitted.ref,
        number: emitted.number,
        serie: emitted.serie,
        key: emitted.key,
        danfeUrl: emitted.danfeUrl,
      };
    }

    let zpl = "";
    if (order.shipment_id) {
      if (xmlToSend) {
        zpl = await uploadXmlToMeliAndFetchZpl(order.shipment_id, xmlToSend, accessToken);
      } else {
        // Caso use Faturador do próprio Mercado Livre, tenta baixar etiqueta diretamente
        zpl = await downloadMeliShipmentZpl(order.shipment_id, accessToken);
      }
    }

    const { data: done } = await sb
      .from("meli_orders")
      .update({
        stage: zpl ? "etiqueta_pronta" : "aguardando_faturamento",
        nfe_ref: nfeMeta.ref,
        nfe_number: nfeMeta.number,
        nfe_serie: nfeMeta.serie,
        nfe_key: nfeMeta.key,
        nfe_xml: xmlToSend || null,
        nfe_danfe_url: nfeMeta.danfeUrl,
        nfe_status: xmlToSend ? "autorizado" : order.nfe_status,
        nfe_error: null,
        label_zpl: zpl || null,
        invoiced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("order_id", orderId)
      .select("*")
      .single();

    return done;
  } catch (err: any) {
    const msg = err?.message || String(err);
    await sb
      .from("meli_orders")
      .update({
        stage: "erro",
        nfe_error: msg,
        updated_at: new Date().toISOString(),
      })
      .eq("order_id", orderId);
    throw err;
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req, "POST, GET, OPTIONS");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const sb = getServiceClient();

  // ==========================================================================
  // 1. WEBHOOK PÚBLICO DO MERCADO LIVRE (?webhook=1)
  // ==========================================================================
  if (url.searchParams.get("webhook") === "1") {
    try {
      const payload = await req.json().catch(() => ({}));
      const topic = String(payload.topic || "");
      const resource = String(payload.resource || "");

      if (topic === "orders_v2" || resource.startsWith("/orders/")) {
        const orderId = resource.replace(/^\/orders\//, "").split("/")[0];
        if (orderId) {
          const { accessToken, settings } = await getValidMeliAccessToken(sb);
          const oRes = await fetch(`${MELI_API}/orders/${encodeURIComponent(orderId)}`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (oRes.ok) {
            const ord = await oRes.json();
            if (ord.status === "paid") {
              const synced = await syncOneMeliOrder(sb, ord, accessToken);
              if (settings.auto_invoice_enabled && synced.stage === "aguardando_faturamento") {
                await processOrderInvoiceAndLabel(sb, String(ord.id)).catch(() => {});
              }
            }
          }
        }
      }
      return jsonResp({ received: true }, 200, corsHeaders);
    } catch {
      // Mercado Livre exige HTTP 200 rápido no webhook para não reenviar em loop
      return jsonResp({ received: true }, 200, corsHeaders);
    }
  }

  // ==========================================================================
  // 2. AÇÕES AUTENTICADAS DO PAINEL APONTA CD
  // ==========================================================================
  if (!isOriginAllowed(req)) {
    return jsonResp({ error: "Origem não autorizada." }, 403, corsHeaders);
  }

  const authCheck = await requireUserAuth(req);
  if (!authCheck.ok) {
    return jsonResp({ error: authCheck.error }, authCheck.status, corsHeaders);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // Salva configurações e segredos com segurança no servidor
    if (action === "save_settings") {
      const s = body.settings || {};
      const sec = body.secrets || {};

      const secretPatch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (typeof sec.client_secret === "string" && sec.client_secret.trim()) {
        secretPatch.client_secret = sec.client_secret.trim();
      }
      if (typeof sec.fiscal_api_token === "string" && sec.fiscal_api_token.trim()) {
        secretPatch.fiscal_api_token = sec.fiscal_api_token.trim();
      }
      if (typeof sec.fiscal_api_base_url === "string") {
        secretPatch.fiscal_api_base_url = sec.fiscal_api_base_url.trim();
      }

      if (Object.keys(secretPatch).length > 1) {
        await sb.from("meli_secrets").update(secretPatch).eq("id", 1);
      }

      const { data: currentSecrets } = await sb
        .from("meli_secrets")
        .select("fiscal_api_token")
        .eq("id", 1)
        .single();

      const settingsPatch = {
        client_id: s.client_id ?? undefined,
        redirect_uri: s.redirect_uri ?? undefined,
        auto_invoice_enabled: Boolean(s.auto_invoice_enabled),
        auto_print_enabled: Boolean(s.auto_print_enabled),
        default_print_mode: s.default_print_mode || "a4_1up",
        fiscal_provider: s.fiscal_provider || "focus_nfe",
        fiscal_environment: s.fiscal_environment || "homologacao",
        has_fiscal_token: Boolean(currentSecrets?.fiscal_api_token),
        emitente_cnpj: s.emitente_cnpj ?? "",
        emitente_ie: s.emitente_ie ?? "",
        emitente_razao_social: s.emitente_razao_social ?? "",
        emitente_uf: (s.emitente_uf || "SP").toUpperCase(),
        emitente_crt: String(s.emitente_crt || "1"),
        nfe_serie: String(s.nfe_serie || "2"),
        default_ncm: String(s.default_ncm || "69101000"),
        default_cfop_intra: String(s.default_cfop_intra || "5102"),
        default_cfop_inter: String(s.default_cfop_inter || "6108"),
        default_csosn: String(s.default_csosn || "102"),
        default_origem: String(s.default_origem || "0"),
        updated_at: new Date().toISOString(),
      };

      const { data: updated, error } = await sb
        .from("meli_settings")
        .update(settingsPatch)
        .eq("id", 1)
        .select("*")
        .single();

      if (error) throw new Error(error.message);
      return jsonResp({ ok: true, settings: updated }, 200, corsHeaders);
    }

    // Troca o authorization code OAuth 2.0 do Mercado Livre por access_token + refresh_token
    if (action === "exchange_oauth_code") {
      const code = String(body.code || "").trim();
      const redirectUri = String(body.redirect_uri || "").trim();
      if (!code) throw new Error("Código OAuth ausente.");

      const { data: settings } = await sb.from("meli_settings").select("*").eq("id", 1).single();
      const { data: secrets } = await sb.from("meli_secrets").select("*").eq("id", 1).single();

      if (!settings?.client_id || !secrets?.client_secret) {
        throw new Error("Salve o App ID (Client ID) e a Chave Secreta (Client Secret) antes de conectar.");
      }

      const form = new URLSearchParams({
        grant_type: "authorization_code",
        client_id: settings.client_id,
        client_secret: secrets.client_secret,
        code,
        redirect_uri: redirectUri || settings.redirect_uri || "",
      });

      const tokRes = await fetch(`${MELI_API}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: form.toString(),
      });

      if (!tokRes.ok) {
        const txt = await tokRes.text();
        throw new Error(`Erro OAuth Mercado Livre (${tokRes.status}): ${txt.slice(0, 240)}`);
      }

      const tok = await tokRes.json();
      const meRes = await fetch(`${MELI_API}/users/me`, {
        headers: { Authorization: `Bearer ${tok.access_token}` },
      });
      const me = meRes.ok ? await meRes.json() : {};

      await sb
        .from("meli_secrets")
        .update({
          access_token: tok.access_token,
          refresh_token: tok.refresh_token,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);

      const expIso = new Date(Date.now() + (Number(tok.expires_in) || 21600) * 1000).toISOString();
      const { data: updatedSettings } = await sb
        .from("meli_settings")
        .update({
          connected: true,
          seller_id: String(tok.user_id || me.id || ""),
          seller_nickname: me.nickname || `Seller #${tok.user_id}`,
          token_expires_at: expIso,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select("*")
        .single();

      return jsonResp({ ok: true, settings: updatedSettings }, 200, corsHeaders);
    }

    // Desconectar conta Mercado Livre
    if (action === "disconnect") {
      await sb
        .from("meli_secrets")
        .update({ access_token: null, refresh_token: null, updated_at: new Date().toISOString() })
        .eq("id", 1);
      const { data: updated } = await sb
        .from("meli_settings")
        .update({ connected: false, seller_id: null, seller_nickname: null, token_expires_at: null })
        .eq("id", 1)
        .select("*")
        .single();
      return jsonResp({ ok: true, settings: updated }, 200, corsHeaders);
    }

    // Sincroniza vendas pagas recentes do Mercado Livre
    if (action === "sync_orders") {
      const { accessToken, settings } = await getValidMeliAccessToken(sb);
      const sellerId = settings.seller_id;
      if (!sellerId) throw new Error("Seller ID não identificado. Reconecte a conta do Mercado Livre.");

      const searchRes = await fetch(
        `${MELI_API}/orders/search?seller=${encodeURIComponent(sellerId)}&order.status=paid&sort=date_desc&limit=25`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!searchRes.ok) {
        const txt = await searchRes.text();
        throw new Error(`Falha ao buscar vendas (${searchRes.status}): ${txt.slice(0, 220)}`);
      }
      const searchJson = await searchRes.json();
      const results = searchJson.results || [];
      const synced = [];
      for (const ord of results) {
        const saved = await syncOneMeliOrder(sb, ord, accessToken);
        synced.push(saved);
      }
      return jsonResp({ ok: true, count: synced.length, orders: synced }, 200, corsHeaders);
    }

    // Fatura (emite NF-e) + envia XML ao ML + baixa etiqueta ZPL para 1 ou vários pedidos
    if (action === "invoice_and_label") {
      const orderIds: string[] = Array.isArray(body.order_ids)
        ? body.order_ids.map(String)
        : body.order_id
        ? [String(body.order_id)]
        : [];
      if (orderIds.length === 0) throw new Error("Nenhum pedido informado para faturar.");

      const processed = [];
      const errors = [];
      for (const oid of orderIds) {
        try {
          const res = await processOrderInvoiceAndLabel(sb, oid);
          processed.push(res);
        } catch (e: any) {
          errors.push({ order_id: oid, error: e?.message || String(e) });
        }
      }
      return jsonResp({ ok: errors.length === 0, processed, errors }, 200, corsHeaders);
    }

    // Envia um XML de NF-e avulso p/ o Mercado Livre e já baixa a etiqueta ZPL
    if (action === "upload_xml_and_label") {
      const orderId = String(body.order_id || "");
      const xmlContent = String(body.xml || "");
      if (!orderId || !xmlContent.includes("<")) {
        throw new Error("Informe o pedido e um arquivo XML válido de NF-e.");
      }

      const { data: order } = await sb
        .from("meli_orders")
        .select("*")
        .eq("order_id", orderId)
        .single();
      if (!order) throw new Error("Pedido não encontrado.");

      // Extrai número e chave de 44 dígitos do XML
      const keyMatch = xmlContent.match(/Id="NFe(\d{44})"/i) || xmlContent.match(/<chNFe>(\d{44})<\/chNFe>/i);
      const numMatch = xmlContent.match(/<nNF>(\d+)<\/nNF>/i);
      const serieMatch = xmlContent.match(/<serie>(\d+)<\/serie>/i);
      const nfeKey = keyMatch ? keyMatch[1] : null;
      const nfeNum = numMatch ? numMatch[1] : "XML";
      const nfeSerie = serieMatch ? serieMatch[1] : "1";

      let zpl = "";
      if (order.is_demo) {
        zpl = buildDemoZplForOrder(order, nfeNum);
      } else {
        const { accessToken } = await getValidMeliAccessToken(sb);
        if (!order.shipment_id) throw new Error("Este pedido não possui shipment_id do Mercado Envios.");
        zpl = await uploadXmlToMeliAndFetchZpl(order.shipment_id, xmlContent, accessToken);
      }

      const { data: updated } = await sb
        .from("meli_orders")
        .update({
          stage: "etiqueta_pronta",
          nfe_number: nfeNum,
          nfe_serie: nfeSerie,
          nfe_key: nfeKey,
          nfe_xml: xmlContent,
          nfe_status: "xml_enviado",
          nfe_error: null,
          label_zpl: zpl,
          invoiced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("order_id", orderId)
        .select("*")
        .single();

      return jsonResp({ ok: true, order: updated }, 200, corsHeaders);
    }

    // Baixa apenas a etiqueta ZPL de um pedido já faturado
    if (action === "fetch_label_only") {
      const orderId = String(body.order_id || "");
      const { data: order } = await sb
        .from("meli_orders")
        .select("*")
        .eq("order_id", orderId)
        .single();
      if (!order) throw new Error("Pedido não encontrado.");

      let zpl = order.label_zpl || "";
      if (!zpl) {
        if (order.is_demo) {
          zpl = buildDemoZplForOrder(order, order.nfe_number || "7072");
        } else {
          const { accessToken } = await getValidMeliAccessToken(sb);
          if (!order.shipment_id) throw new Error("Pedido sem shipment_id.");
          zpl = await downloadMeliShipmentZpl(order.shipment_id, accessToken);
        }
      }

      const { data: updated } = await sb
        .from("meli_orders")
        .update({
          stage: "etiqueta_pronta",
          label_zpl: zpl,
          nfe_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("order_id", orderId)
        .select("*")
        .single();

      return jsonResp({ ok: true, order: updated }, 200, corsHeaders);
    }

    return jsonResp({ error: `Ação desconhecida: ${action}` }, 400, corsHeaders);
  } catch (err: any) {
    return jsonResp({ error: err?.message || String(err) }, 400, corsHeaders);
  }
});
