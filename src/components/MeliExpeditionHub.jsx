import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import ZplLabelConverter from "./ZplLabelConverter";
import {
  A4_LAYOUTS,
  buildA4DocxBlob,
  buildA4PdfBlob,
  parseZplLabels,
  renderA4SheetCanvases,
  renderZplLabelToCanvas,
} from "../lib/zplConverter";
import {
  IconCheck,
  IconDownload,
  IconUpload,
  IconPackage,
  IconTruck,
  IconSettings,
  IconAlertTriangle,
  IconRotateCcw,
  IconSearch,
} from "./Icons";

const PRINT_MODES = [
  { id: "a4_1up", label: "Impressora Comum A4 — 1 por folha (10,7 × 15,5 cm Real)" },
  { id: "a4_2up", label: "Impressora Comum A4 — 2 por folha Paisagem (Economia 50%)" },
  { id: "a4_4up", label: "Impressora Comum A4 — 4 por folha Grade 2×2" },
  { id: "thermal_10x15", label: "Impressora Térmica Zebra / 10×15 cm (100 × 150 mm)" },
];

const STAGE_META = {
  aguardando_faturamento: {
    label: "Aguardando NF-e",
    bg: "rgba(245, 158, 11, 0.14)",
    color: "var(--warning)",
  },
  faturando: {
    label: "Emitindo NF-e...",
    bg: "rgba(14, 165, 198, 0.16)",
    color: "var(--accent-2)",
  },
  etiqueta_pronta: {
    label: "Etiqueta Pronta",
    bg: "rgba(16, 185, 129, 0.16)",
    color: "var(--ok)",
  },
  impresso: {
    label: "Impresso",
    bg: "rgba(100, 116, 139, 0.18)",
    color: "var(--text-muted)",
  },
  erro: {
    label: "Atenção / Erro",
    bg: "rgba(239, 68, 68, 0.15)",
    color: "var(--danger)",
  },
};

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function fmtCurrency(val) {
  return Number(val || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function MeliExpeditionHub() {
  const [subTab, setSubTab] = useState("queue"); // "queue" | "skus" | "setup" | "zpl"
  const [settings, setSettings] = useState({
    connected: false,
    seller_id: "",
    seller_nickname: "",
    client_id: "",
    redirect_uri:
      typeof window !== "undefined" ? `${window.location.origin}/funcionario` : "",
    auto_invoice_enabled: false,
    auto_print_enabled: false,
    default_print_mode: "a4_1up",
    fiscal_provider: "focus_nfe",
    fiscal_environment: "homologacao",
    has_fiscal_token: false,
    emitente_cnpj: "",
    emitente_ie: "",
    emitente_razao_social: "Tropeiro Store",
    emitente_uf: "SP",
    emitente_crt: "1",
    nfe_serie: "2",
    default_ncm: "69101000",
    default_cfop_intra: "5102",
    default_cfop_inter: "6108",
    default_csosn: "102",
    default_origem: "0",
  });
  const [clientSecretInput, setClientSecretInput] = useState("");
  const [fiscalTokenInput, setFiscalTokenInput] = useState("");

  const [orders, setOrders] = useState([]);
  const [skus, setSkus] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [stageFilter, setStageFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [printAfterInvoice, setPrintAfterInvoice] = useState(true);

  const [loading, setLoading] = useState(true);
  const [busyMsg, setBusyMsg] = useState("");
  const [toast, setToast] = useState(null); // { type: "ok"|"err", text }
  const [previewOrder, setPreviewOrder] = useState(null);
  const [previewDataUrl, setPreviewDataUrl] = useState("");

  const [newSku, setNewSku] = useState({
    sku: "",
    description: "",
    ncm: "69101000",
    cfop_intra: "5102",
    cfop_inter: "6108",
    cd_address: "",
  });

  const xmlInputRef = useRef(null);
  const [xmlTargetOrderId, setXmlTargetOrderId] = useState(null);
  const autoPrintedIdsRef = useRef(new Set());

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://dpanjrhkoqojiylrwoun.supabase.co";
  const webhookUrl = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/meli-hub?webhook=1`;
  const defaultRedirectUri =
    typeof window !== "undefined" ? `${window.location.origin}/funcionario` : "";

  const notify = useCallback((type, text) => {
    setToast({ type, text });
  }, []);

  const loadHubData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: cfg }, { data: ordRows }, { data: skuRows }] = await Promise.all([
        supabase.from("meli_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("meli_orders").select("*").order("created_at", { ascending: false }).limit(100),
        supabase.from("meli_sku_fiscal").select("*").order("sku", { ascending: true }),
      ]);
      if (cfg) {
        setSettings((prev) => ({
          ...prev,
          ...cfg,
          redirect_uri: cfg.redirect_uri || defaultRedirectUri,
        }));
      }
      if (ordRows) {
        setOrders(ordRows);
        ordRows.forEach((o) => {
          if (o.label_printed_at) autoPrintedIdsRef.current.add(o.order_id);
        });
      }
      if (skuRows) setSkus(skuRows);
    } catch (err) {
      notify("err", err?.message || "Erro ao carregar dados da expedição.");
    } finally {
      setLoading(false);
    }
  }, [defaultRedirectUri, notify]);

  useEffect(() => {
    loadHubData();
  }, [loadHubData]);

  // Captura retorno OAuth 2.0 do Mercado Livre (?code=TG-...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (!code) return;

    // Limpa code da URL imediatamente para não reprocessar
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, "", cleanUrl);

    (async () => {
      setBusyMsg("Conectando conta do Mercado Livre...");
      try {
        const { data, error } = await supabase.functions.invoke("meli-hub", {
          body: {
            action: "exchange_oauth_code",
            code,
            redirect_uri: defaultRedirectUri,
          },
        });
        if (error || data?.error) throw new Error(data?.error || error?.message);
        if (data?.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
        notify("ok", `Conta Mercado Livre (${data?.settings?.seller_nickname || "Seller"}) conectada com sucesso!`);
        setSubTab("queue");
      } catch (err) {
        notify("err", err?.message || "Falha ao concluir login OAuth com o Mercado Livre.");
        setSubTab("setup");
      } finally {
        setBusyMsg("");
      }
    })();
  }, [defaultRedirectUri, notify]);

  const skuMap = useMemo(() => {
    const map = {};
    for (const s of skus) map[String(s.sku)] = s;
    return map;
  }, [skus]);

  // Impressão de etiquetas (Folha A4 ou Térmica 10x15) para 1 ou vários pedidos
  const printOrdersLabels = useCallback(
    async (targetOrders, modeOverride) => {
      const withZpl = targetOrders.filter((o) => o.label_zpl);
      if (withZpl.length === 0) {
        notify("err", "Nenhuma etiqueta ZPL pronta nos pedidos selecionados. Fature primeiro.");
        return;
      }
      const mode = modeOverride || settings.default_print_mode || "a4_1up";

      const allParsed = [];
      for (const ord of withZpl) {
        const parsed = parseZplLabels(ord.label_zpl);
        allParsed.push(...parsed);
      }
      if (allParsed.length === 0) {
        notify("err", "Código ZPL inválido para impressão.");
        return;
      }

      const labelCanvases = allParsed.map((lbl) => renderZplLabelToCanvas(lbl, { scale: 3.2 }));

      let sheets = [];
      let pageWmm = 210;
      let pageHmm = 297;
      let orientCss = "A4 portrait";

      if (mode === "thermal_10x15") {
        // Impressora térmica Zebra / 100x150mm via driver Windows
        sheets = labelCanvases;
        pageWmm = 100;
        pageHmm = 150;
        orientCss = "100mm 150mm";
      } else {
        const layoutKey = mode === "a4_2up" ? "2up" : mode === "a4_4up" ? "4up" : "1up";
        const layout = A4_LAYOUTS[layoutKey];
        sheets = renderA4SheetCanvases(labelCanvases, allParsed, {
          layoutId: layoutKey,
          showCutBorder: true,
          dpi: 300,
        });
        pageWmm = layout.pageWmm;
        pageHmm = layout.pageHmm;
        orientCss = `A4 ${layout.orientation}`;
      }

      const imgsHtml = sheets
        .map((c) => `<div class="sheet"><img src="${c.toDataURL("image/png")}" alt="Etiqueta" /></div>`)
        .join("");

      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow.document;
      doc.open();
      doc.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Etiquetas Mercado Livre</title>
  <style>
    @page { size: ${orientCss}; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .sheet { width: ${pageWmm}mm; height: ${pageHmm}mm; page-break-after: always; break-after: page; overflow: hidden; }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    .sheet img { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>${imgsHtml}</body>
</html>`);
      doc.close();

      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => iframe.remove(), 3500);
      }, 250);

      // Marca como impresso no banco
      const nowIso = new Date().toISOString();
      const ids = withZpl.map((o) => o.order_id);
      ids.forEach((id) => autoPrintedIdsRef.current.add(id));
      await supabase
        .from("meli_orders")
        .update({ stage: "impresso", label_printed_at: nowIso, updated_at: nowIso })
        .in("order_id", ids);

      setOrders((prev) =>
        prev.map((o) =>
          ids.includes(o.order_id) ? { ...o, stage: "impresso", label_printed_at: nowIso } : o
        )
      );
    },
    [notify, settings.default_print_mode]
  );

  // Realtime: atualiza fila ao vivo e dispara Auto-Impressão quando ativo!
  useEffect(() => {
    const channel = supabase
      .channel("meli-orders-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "meli_orders" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            setOrders((prev) => prev.filter((o) => o.order_id !== payload.old?.order_id));
            return;
          }
          const nextRow = payload.new;
          if (!nextRow) return;
          setOrders((prev) => {
            const exists = prev.some((o) => o.order_id === nextRow.order_id);
            if (exists) {
              return prev.map((o) => (o.order_id === nextRow.order_id ? nextRow : o));
            }
            return [nextRow, ...prev];
          });

          // Se Auto-Imprimir estiver ligado e a etiqueta acabou de ficar pronta:
          if (
            settings.auto_print_enabled &&
            nextRow.stage === "etiqueta_pronta" &&
            nextRow.label_zpl &&
            !nextRow.label_printed_at &&
            !autoPrintedIdsRef.current.has(nextRow.order_id)
          ) {
            autoPrintedIdsRef.current.add(nextRow.order_id);
            printOrdersLabels([nextRow]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [printOrdersLabels, settings.auto_print_enabled]);

  // Gera prévia visual quando o usuário clica em "Ver Etiqueta"
  useEffect(() => {
    if (!previewOrder?.label_zpl) {
      setPreviewDataUrl("");
      return;
    }
    const parsed = parseZplLabels(previewOrder.label_zpl);
    if (parsed.length === 0) return;
    const c = renderZplLabelToCanvas(parsed[0], { scale: 2.2 });
    setPreviewDataUrl(c.toDataURL("image/png"));
  }, [previewOrder]);

  // Folha de Separação (Picking List com endereço do CD!)
  async function handlePrintPickingList(targetOrders) {
    if (!targetOrders || targetOrders.length === 0) return;
    const nowStr = new Date().toLocaleString("pt-BR");

    const rowsHtml = targetOrders
      .map((ord) => {
        const addr = ord.shipping_address || {};
        const itemsHtml = (ord.items || [])
          .map((it) => {
            const rule = skuMap[String(it.sku)] || {};
            const loc = rule.cd_address || "Consultar Mapa";
            return `<tr>
              <td style="font-family:monospace;font-weight:700">${it.sku}</td>
              <td>${it.title}</td>
              <td style="text-align:center;font-weight:800;font-size:15px">${it.quantity}</td>
              <td style="font-family:monospace;font-weight:800;color:#0369a1">${loc}</td>
              <td style="text-align:center">[ &nbsp; ]</td>
            </tr>`;
          })
          .join("");

        return `<div class="order-box">
          <div class="order-head">
            <div>
              <strong>VENDA ML #${ord.order_id}</strong>
              <span> • Envio: ${ord.shipment_id || "—"}</span>
            </div>
            <div>${ord.buyer_name} (${addr.city || ""}/${addr.state || ""})</div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:110px">SKU</th>
                <th>Produto</th>
                <th style="width:60px;text-align:center">Qtd</th>
                <th style="width:130px">Endereço CD</th>
                <th style="width:65px;text-align:center">Check</th>
              </tr>
            </thead>
            <tbody>${itemsHtml}</tbody>
          </table>
        </div>`;
      })
      .join("");

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Lista de Separação Mercado Livre</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #0f172a; font-size: 12px; }
    .top { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
    .order-box { border: 1px solid #94a3b8; border-radius: 6px; padding: 10px; margin-bottom: 12px; break-inside: avoid; }
    .order-head { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 12.5px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  </style>
</head>
<body>
  <div class="top">
    <div><strong style="font-size:16px">APONTA CD — LISTA DE SEPARAÇÃO (MERCADO LIVRE)</strong></div>
    <div>Impresso em ${nowStr} • ${targetOrders.length} pedido(s)</div>
  </div>
  ${rowsHtml}
</body>
</html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => iframe.remove(), 3000);
    }, 200);

    const nowIso = new Date().toISOString();
    const ids = targetOrders.map((o) => o.order_id);
    await supabase
      .from("meli_orders")
      .update({ picking_printed_at: nowIso, updated_at: nowIso })
      .in("order_id", ids);
    setOrders((prev) =>
      prev.map((o) => (ids.includes(o.order_id) ? { ...o, picking_printed_at: nowIso } : o))
    );
  }

  // Faturar NF-e + Enviar XML ao ML + Baixar Etiqueta ZPL (1 clique ou lote!)
  async function handleInvoiceAndLabel(targetOrders) {
    if (!targetOrders || targetOrders.length === 0) return;
    const ids = targetOrders.map((o) => o.order_id);
    setBusyMsg(
      `Faturando NF-e e liberando etiqueta no Mercado Livre (${ids.length} ${
        ids.length === 1 ? "pedido" : "pedidos"
      })...`
    );
    try {
      const { data, error } = await supabase.functions.invoke("meli-hub", {
        body: { action: "invoice_and_label", order_ids: ids },
      });
      if (error) throw new Error(error.message);

      const processed = data?.processed || [];
      const errs = data?.errors || [];

      if (processed.length > 0) {
        const byId = {};
        processed.forEach((p) => {
          byId[p.order_id] = p;
        });
        setOrders((prev) => prev.map((o) => byId[o.order_id] || o));
      }

      if (errs.length > 0) {
        await loadHubData();
        notify("err", `Pedido ${errs[0].order_id}: ${errs[0].error}`);
      } else {
        notify(
          "ok",
          `${processed.length} ${
            processed.length === 1 ? "pedido faturado e etiqueta liberada" : "pedidos faturados e etiquetas liberadas"
          }!`
        );
        if (printAfterInvoice && processed.length > 0) {
          await printOrdersLabels(processed);
        }
      }
    } catch (err) {
      notify("err", err?.message || "Erro ao faturar pedido.");
    } finally {
      setBusyMsg("");
    }
  }

  // Upload de XML avulso para liberar etiqueta no Mercado Livre sem abrir o painel do ML
  async function handleXmlFileChosen(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !xmlTargetOrderId) return;

    setBusyMsg("Enviando XML ao Mercado Livre e baixando etiqueta ZPL...");
    try {
      const xmlText = await file.text();
      const { data, error } = await supabase.functions.invoke("meli-hub", {
        body: {
          action: "upload_xml_and_label",
          order_id: xmlTargetOrderId,
          xml: xmlText,
        },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      if (data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o.order_id === data.order.order_id ? data.order : o))
        );
        notify("ok", `XML enviado e etiqueta liberada para a venda #${data.order.order_id}!`);
        if (printAfterInvoice) {
          await printOrdersLabels([data.order]);
        }
      }
    } catch (err) {
      notify("err", err?.message || "Falha ao enviar XML ao Mercado Livre.");
    } finally {
      setBusyMsg("");
      setXmlTargetOrderId(null);
    }
  }

  // Exporta PDF A4 ou DOCX ou .ZPL bruto para os pedidos selecionados
  function handleExportFormat(targetOrders, format) {
    const withZpl = targetOrders.filter((o) => o.label_zpl);
    if (withZpl.length === 0) {
      notify("err", "Nenhuma etiqueta pronta para exportar. Fature o pedido antes.");
      return;
    }

    if (format === "zpl") {
      const joined = withZpl.map((o) => o.label_zpl).join("\n");
      triggerDownload(
        new Blob([joined], { type: "text/plain;charset=utf-8" }),
        `etiquetas-zebra-${withZpl.length}.zpl`
      );
      return;
    }

    const layoutKey =
      settings.default_print_mode === "a4_2up"
        ? "2up"
        : settings.default_print_mode === "a4_4up"
        ? "4up"
        : "1up";

    const allParsed = [];
    for (const o of withZpl) allParsed.push(...parseZplLabels(o.label_zpl));
    const labelCanvases = allParsed.map((lbl) => renderZplLabelToCanvas(lbl, { scale: 3.2 }));
    const sheets = renderA4SheetCanvases(labelCanvases, allParsed, {
      layoutId: layoutKey,
      showCutBorder: true,
      dpi: 300,
    });

    const suffix = withZpl.length === 1 ? withZpl[0].order_id : `${withZpl.length}-pedidos`;
    if (format === "pdf") {
      triggerDownload(buildA4PdfBlob(sheets, layoutKey), `etiqueta-ml-a4-${suffix}.pdf`);
    } else if (format === "docx") {
      triggerDownload(buildA4DocxBlob(sheets, layoutKey), `etiqueta-ml-a4-${suffix}.docx`);
    }
  }

  // Sincroniza vendas reais do Mercado Livre
  async function handleSyncMeliOrders() {
    setBusyMsg("Buscando vendas pagas no Mercado Livre...");
    try {
      const { data, error } = await supabase.functions.invoke("meli-hub", {
        body: { action: "sync_orders" },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      await loadHubData();
      notify("ok", `${data?.count ?? 0} vendas sincronizadas do Mercado Livre.`);
    } catch (err) {
      notify("err", err?.message || "Erro ao sincronizar vendas.");
    } finally {
      setBusyMsg("");
    }
  }

  // Cria venda de demonstração idêntica ao print real para testar todo o fluxo na hora
  async function handleCreateDemoOrder() {
    setBusyMsg("Criando pedido de teste na fila...");
    try {
      const demoId = "2000020042719532";
      const row = {
        order_id: demoId,
        shipment_id: "48753738742",
        buyer_name: "Marcivania Amorim Rodrigues Silva",
        buyer_nickname: "MARCIVANIA_SILVA",
        buyer_doc_type: "CPF",
        buyer_doc_number: "98173014515",
        shipping_address: {
          street_name: "Rua Tivinha Ramos Brandão",
          street_number: "134",
          neighborhood: "Centro",
          city: "Petrolina",
          state: "PE",
          zip_code: "56302440",
        },
        items: [
          {
            sku: "15256",
            title: "Cuba De Sobrepor Com Mesa Quadrada Deca 40x40cm Branco Slim - L.21040.m.17",
            quantity: 1,
            unit_price: 792.0,
          },
        ],
        total_amount: 792.0,
        meli_status: "paid",
        shipment_status: "ready_to_ship",
        shipment_substatus: "invoice_pending",
        stage: "aguardando_faturamento",
        label_zpl: null,
        nfe_number: null,
        nfe_key: null,
        nfe_error: null,
        is_demo: true,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from("meli_orders")
        .upsert(row, { onConflict: "order_id" })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      setOrders((prev) => [data, ...prev.filter((o) => o.order_id !== demoId)]);
      notify(
        "ok",
        "Pedido de demonstração #2000020042719532 criado! Clique em 'Faturar & Etiqueta' para testar."
      );
    } catch (err) {
      notify("err", err?.message || "Não foi possível criar o pedido de teste.");
    } finally {
      setBusyMsg("");
    }
  }

  // Salva configurações & segredos na Edge Function
  async function handleSaveSettings(patchOverride) {
    const nextSettings = patchOverride ? { ...settings, ...patchOverride } : settings;
    setSettings(nextSettings);
    setBusyMsg("Salvando configurações...");
    try {
      const { data, error } = await supabase.functions.invoke("meli-hub", {
        body: {
          action: "save_settings",
          settings: nextSettings,
          secrets: {
            client_secret: clientSecretInput,
            fiscal_api_token: fiscalTokenInput,
          },
        },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      if (data?.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
      setClientSecretInput("");
      setFiscalTokenInput("");
      notify("ok", "Configurações salvas com segurança!");
    } catch (err) {
      notify("err", err?.message || "Erro ao salvar configurações.");
    } finally {
      setBusyMsg("");
    }
  }

  function handleStartMeliOAuth() {
    if (!settings.client_id?.trim()) {
      notify("err", "Informe e salve o App ID (Client ID) do Mercado Livre primeiro.");
      return;
    }
    const redir = settings.redirect_uri || defaultRedirectUri;
    const authUrl = `https://auth.mercadolivre.com.br/authorization?response_type=code&client_id=${encodeURIComponent(
      settings.client_id.trim()
    )}&redirect_uri=${encodeURIComponent(redir)}`;
    window.location.href = authUrl;
  }

  async function handleAddSku(e) {
    e.preventDefault();
    if (!newSku.sku.trim()) return;
    try {
      const payload = {
        sku: newSku.sku.trim().toUpperCase(),
        description: newSku.description.trim(),
        ncm: newSku.ncm.replace(/\D/g, "") || "69101000",
        cfop_intra: newSku.cfop_intra.trim() || "5102",
        cfop_inter: newSku.cfop_inter.trim() || "6108",
        cd_address: newSku.cd_address.trim().toUpperCase(),
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from("meli_sku_fiscal")
        .upsert(payload, { onConflict: "sku" })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      setSkus((prev) => {
        const rest = prev.filter((s) => s.sku !== data.sku);
        return [...rest, data].sort((a, b) => a.sku.localeCompare(b.sku));
      });
      setNewSku({
        sku: "",
        description: "",
        ncm: settings.default_ncm || "69101000",
        cfop_intra: "5102",
        cfop_inter: "6108",
        cd_address: "",
      });
      notify("ok", `SKU ${data.sku} salvo!`);
    } catch (err) {
      notify("err", err?.message || "Erro ao salvar SKU.");
    }
  }

  async function handleDeleteSku(skuCode) {
    await supabase.from("meli_sku_fiscal").delete().eq("sku", skuCode);
    setSkus((prev) => prev.filter((s) => s.sku !== skuCode));
  }

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (stageFilter !== "all" && o.stage !== stageFilter) return false;
      if (!q) return true;
      const itemMatch = (o.items || []).some(
        (i) =>
          String(i.sku || "").toLowerCase().includes(q) ||
          String(i.title || "").toLowerCase().includes(q)
      );
      return (
        String(o.order_id || "").toLowerCase().includes(q) ||
        String(o.shipment_id || "").toLowerCase().includes(q) ||
        String(o.buyer_name || "").toLowerCase().includes(q) ||
        String(o.nfe_number || "").toLowerCase().includes(q) ||
        itemMatch
      );
    });
  }, [orders, stageFilter, searchQuery]);

  const counts = useMemo(() => {
    const c = { pending: 0, ready: 0, printed: 0, error: 0 };
    for (const o of orders) {
      if (o.stage === "aguardando_faturamento" || o.stage === "faturando") c.pending++;
      else if (o.stage === "etiqueta_pronta") c.ready++;
      else if (o.stage === "impresso") c.printed++;
      else if (o.stage === "erro") c.error++;
    }
    return c;
  }, [orders]);

  const selectedOrders = useMemo(
    () => orders.filter((o) => selectedIds.includes(o.order_id)),
    [orders, selectedIds]
  );

  function toggleSelectAll() {
    if (selectedIds.length === filteredOrders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredOrders.map((o) => o.order_id));
    }
  }

  return (
    <div className="anim-fade-up meli-hub" style={{ maxWidth: 1280, margin: "0 auto" }}>
      <input
        ref={xmlInputRef}
        type="file"
        accept=".xml"
        style={{ display: "none" }}
        onChange={handleXmlFileChosen}
      />

      {/* ============ CABEÇALHO PRINCIPAL & CHAVES DE AUTOMAÇÃO ============ */}
      <div
        className="card"
        style={{
          padding: "20px 24px",
          marginBottom: 14,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>
              Expedição Mercado Livre — Faturamento &amp; Etiquetas (Sem ERP)
            </h1>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                padding: "3px 10px",
                borderRadius: 999,
                background: settings.connected
                  ? "rgba(16, 185, 129, 0.16)"
                  : "rgba(245, 158, 11, 0.15)",
                color: settings.connected ? "var(--ok)" : "var(--warning)",
              }}
            >
              {settings.connected
                ? `● Conectado: ${settings.seller_nickname || settings.seller_id}`
                : "○ Aguardando Conexão API (Modo Simulação Liberado)"}
            </span>
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--text-muted)" }}>
            Separação com endereço do CD, emissão de NF-e na SEFAZ, envio automático do XML ao
            Mercado Livre e impressão em <strong>Folha A4 (PDF/DOCX)</strong> ou{" "}
            <strong>Zebra 10×15 cm</strong>.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {settings.connected ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={Boolean(busyMsg)}
              onClick={handleSyncMeliOrders}
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <IconRotateCcw size={14} />
              <span>Sincronizar Vendas ML</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCreateDemoOrder}
              disabled={Boolean(busyMsg)}
            >
              + Simular Venda Real (#2000020042719532)
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSubTab("setup")}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <IconSettings size={14} />
            <span>Configurar API &amp; NF-e</span>
          </button>
        </div>
      </div>

      {/* Barra de Automação & Navegação de Sub-abas */}
      <div
        className="card"
        style={{
          padding: "12px 18px",
          marginBottom: 16,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`quick-filter-btn ${subTab === "queue" ? "active" : ""}`}
            onClick={() => setSubTab("queue")}
          >
            Fila de Expedição ({orders.length})
          </button>
          <button
            type="button"
            className={`quick-filter-btn ${subTab === "skus" ? "active" : ""}`}
            onClick={() => setSubTab("skus")}
          >
            SKUs, NCM &amp; Endereço CD ({skus.length})
          </button>
          <button
            type="button"
            className={`quick-filter-btn ${subTab === "setup" ? "active" : ""}`}
            onClick={() => setSubTab("setup")}
          >
            Conexão ML &amp; Emissor Fiscal
          </button>
          <button
            type="button"
            className={`quick-filter-btn ${subTab === "zpl" ? "active" : ""}`}
            onClick={() => setSubTab("zpl")}
          >
            Conversor ZPL avulso para A4
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
            title="Quando ativado, toda venda paga recebida via Webhook do Mercado Livre é faturada automaticamente na SEFAZ e já baixa a etiqueta ZPL."
          >
            <input
              type="checkbox"
              checked={Boolean(settings.auto_invoice_enabled)}
              onChange={(e) =>
                handleSaveSettings({ auto_invoice_enabled: e.target.checked })
              }
            />
            <span>Auto-Faturar ao cair venda</span>
          </label>

          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
            title="Abre a impressão automaticamente assim que uma etiqueta nova fica pronta nesta tela."
          >
            <input
              type="checkbox"
              checked={Boolean(settings.auto_print_enabled)}
              onChange={(e) =>
                handleSaveSettings({ auto_print_enabled: e.target.checked })
              }
            />
            <span>Auto-Imprimir etiqueta pronta</span>
          </label>

          <select
            value={settings.default_print_mode || "a4_1up"}
            onChange={(e) =>
              handleSaveSettings({ default_print_mode: e.target.value })
            }
            aria-label="Formato padrão de impressão"
            style={{
              padding: "6px 10px",
              borderRadius: 8,
              border: "1px solid var(--border-strong)",
              background: "var(--bg)",
              color: "var(--text)",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {PRINT_MODES.map((pm) => (
              <option key={pm.id} value={pm.id}>
                {pm.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {busyMsg && (
        <div
          className="card"
          style={{
            padding: "12px 18px",
            marginBottom: 14,
            borderLeft: "4px solid var(--accent-2)",
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {busyMsg}
        </div>
      )}

      {toast && (
        <div
          className={`alert-card ${toast.type === "err" ? "alert-danger" : ""}`}
          style={{
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            borderLeft: toast.type === "ok" ? "4px solid var(--ok)" : undefined,
          }}
        >
          <span>{toast.text}</span>
          <button type="button" className="btn-small" onClick={() => setToast(null)}>
            Fechar
          </button>
        </div>
      )}

      {/* ====================================================================
          SUB-ABA 1: FILA DE EXPEDIÇÃO (MANUAL, EM LOTE & AUTOMÁTICA)
         ==================================================================== */}
      {subTab === "queue" && (
        <>
          {/* Cards de Resumo */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              marginBottom: 16,
            }}
          >
            <div className="card" style={{ padding: "14px 18px" }}>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)", fontWeight: 700 }}>
                AGUARDANDO NF-E
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: "var(--warning)", marginTop: 4 }}>
                {counts.pending}
              </div>
            </div>
            <div className="card" style={{ padding: "14px 18px" }}>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)", fontWeight: 700 }}>
                ETIQUETAS PRONTAS P/ IMPRIMIR
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: "var(--ok)", marginTop: 4 }}>
                {counts.ready}
              </div>
            </div>
            <div className="card" style={{ padding: "14px 18px" }}>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)", fontWeight: 700 }}>
                JÁ IMPRESSOS
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{counts.printed}</div>
            </div>
            <div className="card" style={{ padding: "14px 18px" }}>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)", fontWeight: 700 }}>
                COM ERRO / REJEIÇÃO
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: "var(--danger)", marginTop: 4 }}>
                {counts.error}
              </div>
            </div>
          </div>

          {/* Barra de Filtros + Ações em Lote */}
          <div
            className="card"
            style={{
              padding: "14px 18px",
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {[
                { id: "all", label: "Todos" },
                { id: "aguardando_faturamento", label: "Aguardando NF-e" },
                { id: "etiqueta_pronta", label: "Etiqueta Pronta" },
                { id: "impresso", label: "Impressos" },
                { id: "erro", label: "Com Erro" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`quick-filter-btn ${stageFilter === f.id ? "active" : ""}`}
                  onClick={() => setStageFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={printAfterInvoice}
                  onChange={(e) => setPrintAfterInvoice(e.target.checked)}
                />
                <span>Imprimir logo após faturar</span>
              </label>

              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg)",
                }}
              >
                <IconSearch size={14} />
                <input
                  type="text"
                  placeholder="Buscar venda, cliente, SKU, NF..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "var(--text)",
                    fontSize: 12.5,
                    outline: "none",
                    width: 210,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Barra Flutuante de Seleção em Lote */}
          {selectedOrders.length > 0 && (
            <div
              className="card"
              style={{
                padding: "12px 18px",
                marginBottom: 14,
                background: "rgba(14, 165, 198, 0.1)",
                border: "1px solid rgba(14, 165, 198, 0.35)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <strong style={{ fontSize: 13.5 }}>
                {selectedOrders.length}{" "}
                {selectedOrders.length === 1 ? "pedido selecionado" : "pedidos selecionados"}
              </strong>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handlePrintPickingList(selectedOrders)}
                >
                  1. Imprimir Separação ({selectedOrders.length})
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={Boolean(busyMsg)}
                  onClick={() => handleInvoiceAndLabel(selectedOrders)}
                >
                  2. Faturar NF-e &amp; Gerar Etiquetas ({selectedOrders.length})
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => printOrdersLabels(selectedOrders)}
                >
                  3. Imprimir Etiquetas
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleExportFormat(selectedOrders, "pdf")}
                >
                  Baixar PDF A4
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleExportFormat(selectedOrders, "docx")}
                >
                  Baixar DOCX
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleExportFormat(selectedOrders, "zpl")}
                >
                  Baixar .ZPL Zebra
                </button>
              </div>
            </div>
          )}

          {/* Tabela de Pedidos */}
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            {loading ? (
              <div style={{ padding: 36, textAlign: "center", color: "var(--text-muted)" }}>
                Carregando fila de expedição…
              </div>
            ) : filteredOrders.length === 0 ? (
              <div style={{ padding: 42, textAlign: "center" }}>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
                  Nenhum pedido na fila neste filtro
                </div>
                <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
                  Conecte sua conta do Mercado Livre para puxar vendas reais automaticamente ou
                  simule a venda do seu print agora mesmo para testar a separação, faturamento e
                  impressão A4 / Zebra.
                </p>
                <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleCreateDemoOrder}
                  >
                    + Simular Venda Real (#2000020042719532)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setSubTab("setup")}
                  >
                    Conectar conta do Mercado Livre
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr
                      style={{
                        background: "var(--bg)",
                        borderBottom: "1px solid var(--border)",
                        textAlign: "left",
                        fontSize: 11,
                        textTransform: "uppercase",
                        color: "var(--text-muted)",
                      }}
                    >
                      <th style={{ padding: "12px 14px", width: 36 }}>
                        <input
                          type="checkbox"
                          checked={
                            filteredOrders.length > 0 &&
                            selectedIds.length === filteredOrders.length
                          }
                          onChange={toggleSelectAll}
                        />
                      </th>
                      <th style={{ padding: "12px 10px" }}>Venda / Envio</th>
                      <th style={{ padding: "12px 10px" }}>Comprador &amp; Destino</th>
                      <th style={{ padding: "12px 10px" }}>Itens &amp; Endereço CD</th>
                      <th style={{ padding: "12px 10px" }}>Total / NF-e</th>
                      <th style={{ padding: "12px 10px" }}>Status</th>
                      <th style={{ padding: "12px 14px", textAlign: "right" }}>
                        Fluxo Automático (Sem ERP)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((ord) => {
                      const st = STAGE_META[ord.stage] || STAGE_META.aguardando_faturamento;
                      const addr = ord.shipping_address || {};
                      const isChecked = selectedIds.includes(ord.order_id);

                      return (
                        <tr
                          key={ord.order_id}
                          style={{ borderBottom: "1px solid var(--border)" }}
                        >
                          <td style={{ padding: "14px" }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedIds((p) => [...p, ord.order_id]);
                                } else {
                                  setSelectedIds((p) => p.filter((x) => x !== ord.order_id));
                                }
                              }}
                            />
                          </td>

                          <td style={{ padding: "14px 10px" }}>
                            <div style={{ fontWeight: 700, fontFamily: "var(--font-mono)" }}>
                              #{ord.order_id}
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                              Envio: {ord.shipment_id || "—"}
                              {ord.is_demo && (
                                <span
                                  style={{
                                    marginLeft: 6,
                                    padding: "1px 6px",
                                    borderRadius: 4,
                                    background: "rgba(139, 92, 246, 0.16)",
                                    color: "var(--accent)",
                                    fontSize: 10,
                                    fontWeight: 700,
                                  }}
                                >
                                  DEMO
                                </span>
                              )}
                            </div>
                          </td>

                          <td style={{ padding: "14px 10px" }}>
                            <div style={{ fontWeight: 600 }}>{ord.buyer_name}</div>
                            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                              {addr.city ? `${addr.city}/${addr.state}` : "—"}
                              {addr.zip_code ? ` • CEP ${addr.zip_code}` : ""}
                            </div>
                          </td>

                          <td style={{ padding: "14px 10px", maxWidth: 320 }}>
                            {(ord.items || []).map((it, i) => {
                              const loc = skuMap[String(it.sku)]?.cd_address;
                              return (
                                <div key={i} style={{ marginBottom: 3 }}>
                                  <strong>{it.quantity}×</strong>{" "}
                                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
                                    [{it.sku}]
                                  </span>{" "}
                                  <span>{it.title}</span>
                                  {loc && (
                                    <span
                                      style={{
                                        marginLeft: 6,
                                        padding: "1px 6px",
                                        borderRadius: 4,
                                        background: "rgba(14, 165, 198, 0.14)",
                                        color: "var(--accent-2)",
                                        fontFamily: "var(--font-mono)",
                                        fontSize: 11,
                                        fontWeight: 700,
                                      }}
                                    >
                                      End. {loc}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </td>

                          <td style={{ padding: "14px 10px" }}>
                            <div style={{ fontWeight: 700 }}>{fmtCurrency(ord.total_amount)}</div>
                            {ord.nfe_number ? (
                              <div style={{ fontSize: 11.5, color: "var(--ok)", fontWeight: 700 }}>
                                NF {ord.nfe_number} (Série {ord.nfe_serie || "2"})
                              </div>
                            ) : (
                              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                                Sem NF-e
                              </div>
                            )}
                          </td>

                          <td style={{ padding: "14px 10px" }}>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "4px 10px",
                                borderRadius: 999,
                                fontSize: 11.5,
                                fontWeight: 700,
                                background: st.bg,
                                color: st.color,
                              }}
                            >
                              {st.label}
                            </span>
                            {ord.nfe_error && (
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "var(--danger)",
                                  marginTop: 4,
                                  maxWidth: 210,
                                }}
                              >
                                {ord.nfe_error}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: "14px", textAlign: "right" }}>
                            <div
                              style={{
                                display: "inline-flex",
                                gap: 6,
                                flexWrap: "wrap",
                                justifyContent: "flex-end",
                              }}
                            >
                              <button
                                type="button"
                                className="btn-small"
                                title="Imprimir folha de separação com endereço do CD"
                                onClick={() => handlePrintPickingList([ord])}
                              >
                                {ord.picking_printed_at ? "✓ Separação" : "Separação"}
                              </button>

                              {!ord.label_zpl ? (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    disabled={Boolean(busyMsg)}
                                    onClick={() => handleInvoiceAndLabel([ord])}
                                  >
                                    Faturar &amp; Etiqueta
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-small"
                                    title="Já emitiu a nota fora? Envie o .XML para liberar e imprimir a etiqueta"
                                    onClick={() => {
                                      setXmlTargetOrderId(ord.order_id);
                                      xmlInputRef.current?.click();
                                    }}
                                  >
                                    Subir .XML
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => printOrdersLabels([ord])}
                                  >
                                    Imprimir
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-small"
                                    onClick={() => handleExportFormat([ord], "pdf")}
                                  >
                                    PDF
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-small"
                                    onClick={() => handleExportFormat([ord], "docx")}
                                  >
                                    DOCX
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-small"
                                    onClick={() => setPreviewOrder(ord)}
                                  >
                                    Ver
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ====================================================================
          SUB-ABA 2: REGRAS FISCAIS POR SKU & ENDEREÇO NO CD
         ==================================================================== */}
      {subTab === "skus" && (
        <div className="card" style={{ padding: 22 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, margin: "0 0 6px" }}>
            Cadastro Fiscal Rápido de SKUs &amp; Endereço de Separação no CD
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 18px" }}>
            Associe o SKU do anúncio no Mercado Livre ao <strong>NCM/CFOP</strong> (para emissão
            automática da NF-e) e ao <strong>endereço da prateleira no CD</strong> (para sair
            automaticamente na folha de separação). SKUs não cadastrados usam o NCM padrão das
            configurações.
          </p>

          <form
            onSubmit={handleAddSku}
            style={{
              display: "grid",
              gridTemplateColumns: "120px minmax(180px, 1fr) 110px 85px 85px 120px auto",
              gap: 10,
              marginBottom: 20,
              alignItems: "end",
            }}
          >
            <div>
              <label style={{ fontSize: 11, fontWeight: 700 }}>SKU ML *</label>
              <input
                type="text"
                required
                placeholder="Ex.: 15256"
                value={newSku.sku}
                onChange={(e) => setNewSku({ ...newSku, sku: e.target.value })}
                className="input"
              />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700 }}>Descrição</label>
              <input
                type="text"
                placeholder="Cuba Deca 40x40cm..."
                value={newSku.description}
                onChange={(e) => setNewSku({ ...newSku, description: e.target.value })}
                className="input"
              />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700 }}>NCM (8 dígitos)</label>
              <input
                type="text"
                placeholder="69101000"
                value={newSku.ncm}
                onChange={(e) => setNewSku({ ...newSku, ncm: e.target.value })}
                className="input"
              />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700 }}>CFOP UF</label>
              <input
                type="text"
                value={newSku.cfop_intra}
                onChange={(e) => setNewSku({ ...newSku, cfop_intra: e.target.value })}
                className="input"
              />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700 }}>CFOP Fora</label>
              <input
                type="text"
                value={newSku.cfop_inter}
                onChange={(e) => setNewSku({ ...newSku, cfop_inter: e.target.value })}
                className="input"
              />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700 }}>Endereço CD</label>
              <input
                type="text"
                placeholder="1C1105EA"
                value={newSku.cd_address}
                onChange={(e) => setNewSku({ ...newSku, cd_address: e.target.value })}
                className="input"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Salvar SKU
            </button>
          </form>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr
                  style={{
                    background: "var(--bg)",
                    borderBottom: "1px solid var(--border)",
                    textAlign: "left",
                    fontSize: 11,
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                  }}
                >
                  <th style={{ padding: "10px 12px" }}>SKU</th>
                  <th style={{ padding: "10px 12px" }}>Descrição</th>
                  <th style={{ padding: "10px 12px" }}>NCM</th>
                  <th style={{ padding: "10px 12px" }}>CFOP (Intra / Inter)</th>
                  <th style={{ padding: "10px 12px" }}>Endereço no CD</th>
                  <th style={{ padding: "10px 12px", textAlign: "right" }}>Ação</th>
                </tr>
              </thead>
              <tbody>
                {skus.map((s) => (
                  <tr key={s.sku} style={{ borderBottom: "1px solid var(--border)" }}>
                    <td style={{ padding: "10px 12px", fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                      {s.sku}
                    </td>
                    <td style={{ padding: "10px 12px" }}>{s.description || "—"}</td>
                    <td style={{ padding: "10px 12px", fontFamily: "var(--font-mono)" }}>{s.ncm}</td>
                    <td style={{ padding: "10px 12px", fontFamily: "var(--font-mono)" }}>
                      {s.cfop_intra} / {s.cfop_inter}
                    </td>
                    <td style={{ padding: "10px 12px", fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                      {s.cd_address || "—"}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn-small"
                        onClick={() => handleDeleteSku(s.sku)}
                      >
                        Remover
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          SUB-ABA 3: CONEXÃO MERCADO LIVRE DEVELOPERS & EMISSOR FISCAL SEFAZ
         ==================================================================== */}
      {subTab === "setup" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
            gap: 16,
            alignItems: "start",
          }}
        >
          {/* Coluna 1: Passo a Passo + Credenciais OAuth Mercado Livre */}
          <div className="card" style={{ padding: 22 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: "0 0 8px" }}>
              1. Conectar Conta do Mercado Livre (Passo a Passo)
            </h2>
            <ol
              style={{
                fontSize: 12.8,
                lineHeight: 1.6,
                color: "var(--text-muted)",
                paddingLeft: 18,
                margin: "0 0 16px",
              }}
            >
              <li>
                Acesse{" "}
                <a
                  href="https://developers.mercadolivre.com.br/devcenter"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "var(--accent-2)", fontWeight: 700 }}
                >
                  developers.mercadolivre.com.br/devcenter ↗
                </a>{" "}
                com a conta da loja (ex.: <strong>Tropeiro Store</strong>) e clique em{" "}
                <strong>Criar nova aplicação</strong>.
              </li>
              <li>
                Em <strong>URI de Redirect</strong>, cole exatamente este endereço:
                <div
                  style={{
                    marginTop: 4,
                    marginBottom: 6,
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: "var(--bg)",
                    fontFamily: "var(--font-mono)",
                    fontSize: 11.5,
                    color: "var(--text)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span style={{ wordBreak: "break-all" }}>
                    {settings.redirect_uri || defaultRedirectUri}
                  </span>
                  <button
                    type="button"
                    className="btn-small"
                    onClick={() => {
                      navigator.clipboard?.writeText(settings.redirect_uri || defaultRedirectUri);
                      notify("ok", "Redirect URI copiada!");
                    }}
                  >
                    Copiar
                  </button>
                </div>
              </li>
              <li>
                Marque os escopos <strong>read</strong>, <strong>write</strong> e{" "}
                <strong>offline_access</strong> (Vendas e Envios).
              </li>
              <li>
                Em <strong>Notificações (Webhooks)</strong>, marque os tópicos{" "}
                <code>orders_v2</code> e <code>shipments</code> e cole esta URL:
                <div
                  style={{
                    marginTop: 4,
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: "var(--bg)",
                    fontFamily: "var(--font-mono)",
                    fontSize: 11.5,
                    color: "var(--text)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span style={{ wordBreak: "break-all" }}>{webhookUrl}</span>
                  <button
                    type="button"
                    className="btn-small"
                    onClick={() => {
                      navigator.clipboard?.writeText(webhookUrl);
                      notify("ok", "URL do Webhook copiada!");
                    }}
                  >
                    Copiar
                  </button>
                </div>
              </li>
            </ol>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>App ID (Client ID)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex.: 481920394812039"
                  value={settings.client_id || ""}
                  onChange={(e) => setSettings({ ...settings, client_id: e.target.value })}
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>
                  Secret Key (Client Secret) — salva em cofre isolado no servidor
                </label>
                <input
                  type="password"
                  className="input"
                  placeholder="Cole apenas para cadastrar ou atualizar..."
                  value={clientSecretInput}
                  onChange={(e) => setClientSecretInput(e.target.value)}
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Redirect URI cadastrada</label>
                <input
                  type="text"
                  className="input"
                  value={settings.redirect_uri || defaultRedirectUri}
                  onChange={(e) => setSettings({ ...settings, redirect_uri: e.target.value })}
                />
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={Boolean(busyMsg)}
                  onClick={() => handleSaveSettings()}
                >
                  1º Salvar Credenciais
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={Boolean(busyMsg)}
                  onClick={handleStartMeliOAuth}
                >
                  2º Autorizar Conta no Mercado Livre ↗
                </button>
              </div>
            </div>
          </div>

          {/* Coluna 2: Emissor Fiscal NF-e SEFAZ (Substitui Citel NF-e) */}
          <div className="card" style={{ padding: 22 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: "0 0 8px" }}>
              2. Emissor Automático de NF-e (Substitui o ERP Citel)
            </h2>
            <p style={{ fontSize: 12.8, color: "var(--text-muted)", margin: "0 0 14px" }}>
              Para emitir a NF-e válida na SEFAZ sem depender do Citel, conecte uma conta{" "}
              <strong>Focus NFe</strong> (com seu Certificado Digital A1 <code>.pfx</code>) e use
              uma <strong>Série exclusiva (ex.: Série 2)</strong> para não conflitar com a numeração
              do ERP. Assim que a nota é autorizada, o Aponta CD envia o XML automaticamente ao
              Mercado Livre e já baixa a etiqueta ZPL!
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>Modo de Faturamento</label>
                  <select
                    className="input"
                    value={settings.fiscal_provider || "focus_nfe"}
                    onChange={(e) =>
                      setSettings({ ...settings, fiscal_provider: e.target.value })
                    }
                  >
                    <option value="focus_nfe">API SEFAZ Automática (Focus NFe)</option>
                    <option value="meli_faturador">Faturador do Próprio Mercado Livre</option>
                    <option value="xml_manual">Somente Upload de XML Avulso</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>Ambiente SEFAZ</label>
                  <select
                    className="input"
                    value={settings.fiscal_environment || "homologacao"}
                    onChange={(e) =>
                      setSettings({ ...settings, fiscal_environment: e.target.value })
                    }
                  >
                    <option value="homologacao">Homologação (Teste sem valor fiscal)</option>
                    <option value="producao">Produção (Validade Fiscal SEFAZ)</option>
                  </select>
                </div>
              </div>

              {settings.fiscal_provider === "focus_nfe" && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    Token da API Focus NFe{" "}
                    {settings.has_fiscal_token && (
                      <span style={{ color: "var(--ok)" }}>(✓ Token já salvo no cofre)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    className="input"
                    placeholder="Cole o token da Focus NFe para salvar/atualizar..."
                    value={fiscalTokenInput}
                    onChange={(e) => setFiscalTokenInput(e.target.value)}
                  />
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>CNPJ Emitente</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="00.000.000/0001-00"
                    value={settings.emitente_cnpj || ""}
                    onChange={(e) => setSettings({ ...settings, emitente_cnpj: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>Inscrição Estadual (IE)</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Isento ou número IE"
                    value={settings.emitente_ie || ""}
                    onChange={(e) => setSettings({ ...settings, emitente_ie: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.6fr 0.8fr", gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>Razão Social</label>
                  <input
                    type="text"
                    className="input"
                    value={settings.emitente_razao_social || ""}
                    onChange={(e) =>
                      setSettings({ ...settings, emitente_razao_social: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>UF</label>
                  <input
                    type="text"
                    maxLength={2}
                    className="input"
                    value={settings.emitente_uf || "SP"}
                    onChange={(e) =>
                      setSettings({ ...settings, emitente_uf: e.target.value.toUpperCase() })
                    }
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>Série NF-e ML</label>
                  <input
                    type="text"
                    className="input"
                    value={settings.nfe_serie || "2"}
                    onChange={(e) => setSettings({ ...settings, nfe_serie: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>Regime (CRT)</label>
                  <select
                    className="input"
                    value={settings.emitente_crt || "1"}
                    onChange={(e) => setSettings({ ...settings, emitente_crt: e.target.value })}
                  >
                    <option value="1">1 - Simples</option>
                    <option value="3">3 - Normal</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>NCM Padrão</label>
                  <input
                    type="text"
                    className="input"
                    value={settings.default_ncm || "69101000"}
                    onChange={(e) => setSettings({ ...settings, default_ncm: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>CFOP Intra</label>
                  <input
                    type="text"
                    className="input"
                    value={settings.default_cfop_intra || "5102"}
                    onChange={(e) =>
                      setSettings({ ...settings, default_cfop_intra: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>CFOP Inter</label>
                  <input
                    type="text"
                    className="input"
                    value={settings.default_cfop_inter || "6108"}
                    onChange={(e) =>
                      setSettings({ ...settings, default_cfop_inter: e.target.value })
                    }
                  />
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={Boolean(busyMsg)}
                onClick={() => handleSaveSettings()}
                style={{ marginTop: 6 }}
              >
                Salvar Configuração Fiscal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          SUB-ABA 4: CONVERSOR AVULSO ZPL -> FOLHA A4 (PDF / DOCX)
         ==================================================================== */}
      {subTab === "zpl" && <ZplLabelConverter />}

      {/* Modal de Pré-visualização Rápida da Etiqueta Gerada */}
      {previewOrder && (
        <div
          className="br-modal-backdrop"
          onClick={() => setPreviewOrder(null)}
          style={{ zIndex: 90 }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 520,
              width: "92%",
              padding: 20,
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <strong>
                Etiqueta Venda #{previewOrder.order_id}{" "}
                {previewOrder.nfe_number ? `• NF ${previewOrder.nfe_number}` : ""}
              </strong>
              <button
                type="button"
                className="btn-small"
                onClick={() => setPreviewOrder(null)}
              >
                Fechar ×
              </button>
            </div>

            {previewDataUrl && (
              <div
                style={{
                  background: "var(--surface-sunken)",
                  padding: 14,
                  borderRadius: 10,
                  textAlign: "center",
                  marginBottom: 14,
                }}
              >
                <img
                  src={previewDataUrl}
                  alt="Prévia Etiqueta Mercado Livre"
                  style={{
                    maxWidth: "100%",
                    maxHeight: 480,
                    background: "var(--surface)",
                    border: "1px dashed var(--text-muted)",
                  }}
                />
              </div>
            )}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => printOrdersLabels([previewOrder])}
              >
                Imprimir Agora
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleExportFormat([previewOrder], "pdf")}
              >
                Baixar PDF A4
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleExportFormat([previewOrder], "docx")}
              >
                Baixar DOCX
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleExportFormat([previewOrder], "zpl")}
              >
                Baixar .ZPL Zebra
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
