// Parser nativo de XML de NF-e (modelo 55) + Gerador de ZPL para Elgin L42 Pro (203 DPI, 10x15 cm)
// 100% local no navegador — usado no Simulador Seguro (Sandbox) sem enviar dados para SEFAZ ou ML.

function firstTagText(root, tagName) {
  if (!root) return "";
  const nodes = root.getElementsByTagName(tagName);
  if (!nodes || nodes.length === 0) return "";
  return String(nodes[0].textContent || "").trim();
}

function firstElement(root, tagName) {
  if (!root) return null;
  const nodes = root.getElementsByTagName(tagName);
  return nodes && nodes.length > 0 ? nodes[0] : null;
}

function sanitizeZplText(text, maxLen = 46) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\^~]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function parseNfeXml(xmlString) {
  const raw = String(xmlString || "").trim();
  if (!raw) {
    throw new Error("O arquivo XML está vazio.");
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("XML inválido ou corrompido. Verifique se é um arquivo .xml de NF-e.");
  }

  const infNFe = firstElement(doc, "infNFe");
  if (!infNFe) {
    throw new Error("Tag <infNFe> não encontrada. Envie um XML padrão de NF-e (modelo 55).");
  }

  const idAttr = String(infNFe.getAttribute("Id") || "");
  const chaveFromAttr = idAttr.replace(/^NFe/i, "").replace(/\D/g, "");
  const protNFe = firstElement(doc, "protNFe");
  const chaveFromProt = firstTagText(protNFe, "chNFe").replace(/\D/g, "");
  const chaveAcesso = chaveFromProt || chaveFromAttr;
  const protocolo = firstTagText(protNFe, "nProt");
  const cStat = firstTagText(protNFe, "cStat");

  const ide = firstElement(infNFe, "ide");
  const emit = firstElement(infNFe, "emit");
  const enderEmit = firstElement(emit, "enderEmit");
  const dest = firstElement(infNFe, "dest");
  const enderDest = firstElement(dest, "enderDest");
  const icmsTot = firstElement(infNFe, "ICMSTot");

  const detNodes = Array.from(infNFe.getElementsByTagName("det"));
  const itens = detNodes.map((det, idx) => {
    const prod = firstElement(det, "prod");
    return {
      nItem: det.getAttribute("nItem") || String(idx + 1),
      sku: firstTagText(prod, "cProd"),
      ean: firstTagText(prod, "cEAN"),
      descricao: firstTagText(prod, "xProd"),
      ncm: firstTagText(prod, "NCM"),
      cfop: firstTagText(prod, "CFOP"),
      unidade: firstTagText(prod, "uCom"),
      quantidade: Number(firstTagText(prod, "qCom") || 0),
      valorUnitario: Number(firstTagText(prod, "vUnCom") || 0),
      valorTotal: Number(firstTagText(prod, "vProd") || 0),
    };
  });

  const parsed = {
    chaveAcesso,
    protocolo,
    autorizada: cStat === "100" || Boolean(protocolo),
    numero: firstTagText(ide, "nNF"),
    serie: firstTagText(ide, "serie"),
    modelo: firstTagText(ide, "mod") || "55",
    dataEmissao: firstTagText(ide, "dhEmi") || firstTagText(ide, "dEmi"),
    naturezaOperacao: firstTagText(ide, "natOp"),
    valorProdutos: Number(firstTagText(icmsTot, "vProd") || 0),
    valorFrete: Number(firstTagText(icmsTot, "vFrete") || 0),
    valorTotal: Number(firstTagText(icmsTot, "vNF") || 0),
    emitente: {
      cnpj: firstTagText(emit, "CNPJ"),
      razaoSocial: firstTagText(emit, "xNome") || firstTagText(emit, "xFant"),
      uf: firstTagText(enderEmit, "UF"),
      municipio: firstTagText(enderEmit, "xMun"),
    },
    destinatario: {
      nome: firstTagText(dest, "xNome"),
      documento: firstTagText(dest, "CPF") || firstTagText(dest, "CNPJ"),
      logradouro: firstTagText(enderDest, "xLgr"),
      numero: firstTagText(enderDest, "nro"),
      bairro: firstTagText(enderDest, "xBairro"),
      cidade: firstTagText(enderDest, "xMun"),
      uf: firstTagText(enderDest, "UF"),
      cep: firstTagText(enderDest, "CEP"),
    },
    itens,
    xmlSizeBytes: raw.length,
  };

  const validacoes = [
    {
      ok: parsed.chaveAcesso.length === 44,
      label: "Chave de acesso (44 dígitos)",
      detail: parsed.chaveAcesso.length === 44 ? parsed.chaveAcesso : `Encontrados ${parsed.chaveAcesso.length} dígitos`,
    },
    {
      ok: parsed.autorizada,
      label: "Protocolo de autorização SEFAZ",
      detail: parsed.protocolo ? `Protocolo ${parsed.protocolo}` : "XML sem tag <protNFe> (apenas rascunho/teste)",
    },
    {
      ok: parsed.itens.length > 0 && parsed.itens.every((i) => /^\d{8}$/.test(i.ncm)),
      label: "NCM (8 dígitos) em todos os itens",
      detail: `${parsed.itens.length} item(ns) verificado(s)`,
    },
    {
      ok: Boolean(parsed.destinatario.nome && parsed.destinatario.cep),
      label: "Destinatário e CEP completos",
      detail: parsed.destinatario.cep
        ? `${parsed.destinatario.cidade || ""} / ${parsed.destinatario.uf || ""} · CEP ${parsed.destinatario.cep}`
        : "CEP do destinatário ausente",
    },
  ];

  return { ...parsed, validacoes };
}

export function buildMeliSandboxPayload(parsedNfe) {
  const simulatedShipmentId = `SIM-${String(parsedNfe.numero || "0000").padStart(6, "0")}`;
  return {
    mode: "SANDBOX_SIMULATION_ONLY",
    warning: "Nenhum dado foi enviado para a SEFAZ ou Mercado Livre.",
    endpoint: `POST https://api.mercadolibre.com/shipments/${simulatedShipmentId}/invoice_data?siteId=MLB`,
    headers: {
      "Content-Type": "application/xml",
      Authorization: "Bearer <OAUTH_TOKEN_OCULTO>",
    },
    summary: {
      nfe_number: parsedNfe.numero,
      nfe_series: parsedNfe.serie,
      access_key: parsedNfe.chaveAcesso,
      total_brl: parsedNfe.valorTotal,
      items_count: parsedNfe.itens.length,
      recipient: parsedNfe.destinatario.nome,
      destination: `${parsedNfe.destinatario.cidade}/${parsedNfe.destinatario.uf}`,
      xml_bytes: parsedNfe.xmlSizeBytes,
    },
    nextStepOnLive:
      "Em produção (Coleta de Hoje), após upload do XML com HTTP 200/201, o sistema baixa o ZPL oficial do ML e envia para a fila da Elgin L42 Pro.",
  };
}

// Gera etiqueta térmica 10x15 cm (203 DPI: 800x1200 dots) compatível com Elgin L42 Pro (ZPL II)
export function buildElginL42ProZpl(parsedNfe) {
  const emit = sanitizeZplText(parsedNfe.emitente?.razaoSocial || "APONTA CD", 38);
  const dest = sanitizeZplText(parsedNfe.destinatario?.nome || "DESTINATARIO", 38);
  const addr = sanitizeZplText(
    `${parsedNfe.destinatario?.logradouro || ""}, ${parsedNfe.destinatario?.numero || "S/N"} - ${parsedNfe.destinatario?.bairro || ""}`,
    46
  );
  const cityUf = sanitizeZplText(
    `${parsedNfe.destinatario?.cidade || ""} - ${parsedNfe.destinatario?.uf || ""}`,
    34
  );
  const cep = String(parsedNfe.destinatario?.cep || "00000000").replace(/\D/g, "");
  const cepFmt = cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep;
  const nfNum = sanitizeZplText(parsedNfe.numero || "0000", 12);
  const serie = sanitizeZplText(parsedNfe.serie || "1", 4);
  const chaveShort = String(parsedNfe.chaveAcesso || "00000000000000000000").slice(0, 22);
  const qrPayload = JSON.stringify({
    nf: nfNum,
    s: serie,
    cep,
    sim: true,
  });

  const itemLines = (parsedNfe.itens || []).slice(0, 4).map((item, idx) => {
    const y = 760 + idx * 54;
    const desc = sanitizeZplText(`${item.quantidade}x [${item.sku || "SKU"}] ${item.descricao}`, 44);
    return `^FO36,${y}^A0N,24,24^FD${desc}^FS`;
  });

  return [
    "^XA",
    "^CI28",
    "^PW800",
    "^LL1200",
    "^FO24,24^GB752,1152,3^FS",
    "^FO24,24^GB752,110,110^FS",
    "^FO44,48^FR^A0N,42,42^FDSIMULACAO ML · ELGIN L42 PRO^FS",
    "^FO44,96^FR^A0N,22,22^FDCOLETA DE HOJE · TESTE XML (SEM ENVIO REAL)^FS",
    `^FO36,158^A0N,24,24^FDREMETENTE: ${emit}^FS`,
    `^FO36,192^A0N,30,30^FDNF-e: ${nfNum}   SERIE: ${serie}^FS`,
    "^FO24,238^GB752,2,2^FS",
    `^FO36,260^A0N,22,22^FDDESTINATARIO^FS`,
    `^FO36,290^A0N,34,34^FD${dest}^FS`,
    `^FO36,336^A0N,24,24^FD${addr}^FS`,
    `^FO36,370^A0N,30,30^FD${cityUf}^FS`,
    `^FO36,416^A0N,44,44^FDCEP: ${cepFmt}^FS`,
    `^FO560,256^BQN,2,6^FDQA,${qrPayload}^FS`,
    "^FO24,484^GB752,2,2^FS",
    "^FO36,506^A0N,22,22^FDCODIGO DE RASTREIO / CHAVE (SIMULADO)^FS",
    `^FO64,544^BY2,3,110^BCN,110,Y,N,N^FD${chaveShort}^FS`,
    "^FO24,704^GB752,2,2^FS",
    "^FO36,722^A0N,22,22^FDITENS PARA SEPARACAO / CONFERENCIA^FS",
    ...itemLines,
    "^FO24,1090^GB752,2,2^FS",
    "^FO36,1116^A0N,24,24^FDAponta CD · Etiqueta 100x150mm (203 DPI)^FS",
    "^XZ",
  ].join("\n");
}

export const SAMPLE_NFE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe35261212345678000199550020000070721000070728" versao="4.00">
      <ide>
        <natOp>VENDA DE MERCADORIA</natOp>
        <mod>55</mod>
        <serie>2</serie>
        <nNF>7072</nNF>
        <dhEmi>2026-12-07T09:15:00-03:00</dhEmi>
      </ide>
      <emit>
        <CNPJ>12345678000199</CNPJ>
        <xNome>TROPEIRO STORE MATERIAIS HIDRAULICOS LTDA</xNome>
        <enderEmit><xMun>SAO PAULO</xMun><UF>SP</UF></enderEmit>
      </emit>
      <dest>
        <CPF>98173014515</CPF>
        <xNome>MARCIVANIA AMORIM RODRIGUES SILVA</xNome>
        <enderDest>
          <xLgr>RUA TIVINHA RAMOS BRANDAO</xLgr>
          <nro>134</nro>
          <xBairro>CENTRO</xBairro>
          <xMun>PETROLINA</xMun>
          <UF>PE</UF>
          <CEP>56302440</CEP>
        </enderDest>
      </dest>
      <det nItem="1">
        <prod>
          <cProd>15256</cProd>
          <cEAN>7894200152560</cEAN>
          <xProd>CUBA DE SOBREPOR DECA 40X40CM BRANCO SLIM L.21040.M.17</xProd>
          <NCM>69101000</NCM>
          <CFOP>6108</CFOP>
          <uCom>UN</uCom>
          <qCom>1.0000</qCom>
          <vUnCom>792.00</vUnCom>
          <vProd>792.00</vProd>
        </prod>
      </det>
      <total>
        <ICMSTot>
          <vProd>792.00</vProd>
          <vFrete>0.00</vFrete>
          <vNF>792.00</vNF>
        </ICMSTot>
      </total>
    </infNFe>
  </NFe>
  <protNFe versao="4.00">
    <infProt>
      <chNFe>35261212345678000199550020000070721000070728</chNFe>
      <nProt>135260001234567</nProt>
      <cStat>100</cStat>
    </infProt>
  </protNFe>
</nfeProc>`;
