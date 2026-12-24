// Classificador paramétrico de peças hidráulicas/construção (Tigre, Deca, Estrela, Krona, Amanco, etc.)
// + Separação inteligente entre Endereço de Picking e Super Estoque (Reserva / Pulmão)

const KNOWN_BRANDS = [
  { key: "tigre", label: "Tigre", searchUrl: "https://www.tigre.com.br/busca?q=" },
  { key: "deca", label: "Deca", searchUrl: "https://www.deca.com.br/busca?q=" },
  { key: "estrela", label: "Estrela", searchUrl: "https://www.google.com/search?q=estrela+hidraulica+" },
  { key: "krona", label: "Krona", searchUrl: "https://www.krona.com.br/?s=" },
  { key: "amanco", label: "Amanco Wavin", searchUrl: "https://www.wavin.com/pt-br/search?q=" },
  { key: "lorenzetti", label: "Lorenzetti", searchUrl: "https://www.lorenzetti.com.br/busca?q=" },
  { key: "docol", label: "Docol", searchUrl: "https://www.docol.com.br/busca?q=" },
  { key: "astra", label: "Astra", searchUrl: "https://www.astra-sa.com/busca/?q=" },
  { key: "fortlev", label: "Fortlev", searchUrl: "https://www.fortlev.com.br/?s=" },
  { key: "herc", label: "Herc", searchUrl: "https://www.herc.com.br/?s=" },
  { key: "censi", label: "Censi", searchUrl: "https://www.censi.com.br/busca?q=" },
];

export function detectProductBrand(text = "") {
  const norm = String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  for (const b of KNOWN_BRANDS) {
    if (norm.includes(b.key)) return b;
  }
  return null;
}

export function extractDimensions(text = "") {
  const raw = String(text || "");
  const matches = [];
  const patterns = [
    /\b\d+(?:[.,]\d+)?\s?(?:mm|cm|m|pol|")\b/gi,
    /\b\d+\s?[xX×]\s?\d+(?:\s?[xX×]\s?\d+)?\s?(?:mm|cm|m)?\b/g,
    /\b(?:1\/2|3\/4|1\.1\/2|1\.1\/4|2\.1\/2)(?:"|pol)?\b/gi,
    /\bDN\s?\d+\b/gi,
    /\b\d+\s?(?:L|litros)\b/gi,
  ];
  for (const rx of patterns) {
    const found = raw.match(rx);
    if (found) {
      for (const item of found) {
        const clean = item.trim();
        if (!matches.includes(clean)) matches.push(clean);
      }
    }
  }
  return matches.slice(0, 4);
}

export function classifyHydraulicPart(product = {}) {
  const fullText = `${product.product_name || product.name || ""} ${product.category || ""} ${product.note || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const brand = detectProductBrand(fullText);
  const dimensions = extractDimensions(product.product_name || product.name || "");

  // Cor realista baseada no material/linha
  let color = 0x8b4513; // PVC soldável marrom padrão
  let roughness = 0.35;
  let metalness = 0.08;
  let materialLabel = "PVC Soldável";

  if (/cuba|louca|vaso|bacia|pia|branc|esgot|sifao|ralo|deca/.test(fullText)) {
    color = 0xf2f4f7;
    roughness = 0.22;
    metalness = 0.05;
    materialLabel = /cuba|vaso|bacia|deca/.test(fullText) ? "Louça Sanitária" : "PVC Esgoto Branco";
  } else if (/cpvc|aquatherm|agua quente|bege/.test(fullText)) {
    color = 0xd8cdb8;
    roughness = 0.32;
    materialnessFix();
    materialLabel = "CPVC Água Quente";
  } else if (/azul|irrig|roscavel|rosca|fortlev|caixa d/.test(fullText)) {
    color = 0x1d6fb8;
    roughness = 0.38;
    materialLabel = "Polietileno / PVC Azul";
  } else if (/cromad|inox|metal|latao|bronze|docol|torneira|misturador/.test(fullText)) {
    color = 0xcfd6de;
    roughness = 0.18;
    metalness = 0.78;
    materialLabel = "Metal Cromado";
  } else if (/eletroduto|conduite|corrugad|cinza|eletric/.test(fullText)) {
    color = 0x6b7280;
    roughness = 0.45;
    materialLabel = "PVC Cinza / Elétrica";
  } else if (/amarel|gas|pex/.test(fullText)) {
    color = 0xd99b1e;
    roughness = 0.36;
    materialLabel = "PEX / Conduíte";
  }

  function materialnessFix() {
    metalness = 0.05;
  }

  let shape = "box";
  let shapeLabel = "Volume / Embalagem";

  if (/joelho|curva|cotovelo/.test(fullText)) {
    shape = "elbow";
    shapeLabel = /45/.test(fullText) ? "Joelho / Curva 45°" : "Joelho / Curva 90°";
  } else if (/\bte\b|derivacao|y\s|juncao/.test(fullText)) {
    shape = "tee";
    shapeLabel = "Tê / Derivação";
  } else if (/tubo|barra|eletroduto|cano/.test(fullText)) {
    shape = "pipe";
    shapeLabel = "Tubo Linear";
  } else if (/luva|uniao|bucha|adaptador|niple|cap|tampao|reducao/.test(fullText)) {
    shape = "coupling";
    shapeLabel = "Luva / Conexão Reta";
  } else if (/registro|valvula|torneira|misturador|esfera|gaveta/.test(fullText)) {
    shape = "valve";
    shapeLabel = "Registro / Válvula";
  } else if (/cuba|pia|lavatorio|tanque|vaso|bacia/.test(fullText)) {
    shape = "basin";
    shapeLabel = "Cuba / Louça Sanitária";
  } else if (/caixa d|reservatorio|bombona|balde|ralo/.test(fullText)) {
    shape = "tank";
    shapeLabel = "Reservatório / Caixa";
  }

  return {
    shape,
    shapeLabel,
    color,
    roughness,
    metalness,
    materialLabel,
    brand,
    dimensions,
  };
}

export function isSuperStockLocation(item, area = null) {
  const note = String(item?.note || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/super\s*estoque|pulmao|reserva|palete|sobre\s*estoque|atacado/.test(note)) {
    return true;
  }

  const floor = String(area?.floor || "").toLowerCase();
  if (floor && floor !== "terreo" && floor !== "térreo") {
    return true;
  }

  const slot = String(item?.slot || "").toUpperCase();
  // Níveis altos (ex: N3, N4, 3A, 4B ou prefixo SE-)
  if (/^(?:SE[-_]|N[3-9]|[3-9][A-Z])/.test(slot)) {
    return true;
  }

  const areaCode = String(area?.code || "").toUpperCase();
  if (/^(?:SE|SUP|PUL|RES)/.test(areaCode)) {
    return true;
  }

  return false;
}

export function splitPickingAndSuperStock(items = [], areasById = {}) {
  const enriched = items.map((item) => {
    const area = areasById[String(item.area_id)] || null;
    const isSuper = isSuperStockLocation(item, area);
    return {
      ...item,
      area,
      isSuperStock: isSuper,
      displayAddress: [area?.code || "—", item.slot].filter(Boolean).join(" · "),
    };
  });

  const picking = [];
  const superStock = [];

  for (const row of enriched) {
    if (row.isSuperStock) {
      superStock.push(row);
    } else {
      picking.push(row);
    }
  }

  // Se todos os endereços caíram em superStock mas existe pelo menos 1, mantém intacto;
  // se houver múltiplos endereços de picking, mantém todos em picking e superStock separado.
  const pickingQty = picking.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
  const superStockQty = superStock.reduce((s, r) => s + (Number(r.quantity) || 0), 0);

  return {
    picking,
    superStock,
    pickingQty,
    superStockQty,
    totalQty: pickingQty + superStockQty,
  };
}
