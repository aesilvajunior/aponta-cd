// ============================================================================
// Aponta CD — Conversor Nativo ZPL (Mercado Livre / Zebra 203 DPI) -> A4
// Suporta: ^XA..^XZ (múltiplas etiquetas), ^CI28 / ^FH (UTF-8 hex), ^LH, ^PW,
// ^FO, ^FT, ^A0 / ^CF, ^FB (alinhamento e quebra de linha), ^FR (XOR reverso),
// ^GB (caixas, bordas e linhas), ^GFA (logos comprimidos RLE Zebra), ^BY,
// ^BC (Code 128 A/B/C), ^BQ (QR Code), arquivos .zpl/.txt/.prn/.zip,
// e exportação real em PDF (A4 100% escala real) e DOCX (Word OpenXML A4).
// ============================================================================

import QRCode from "qrcode";

// 203.2 DPI = 8 dots por milímetro.
// Etiqueta padrão Mercado Livre: 850 x 1240 dots ≈ 106,3 x 155,0 mm (10,7 x 15,5 cm).
export const ZPL_DOTS_PER_MM = 8;
export const DEFAULT_LABEL_DOTS_W = 850;
export const DEFAULT_LABEL_DOTS_H = 1240;

export const SAMPLE_MELI_ZPL = `^XA
^MCY
^CI28
^LH5,15
^FX  HEADER  ^FS
^FX Logo_Meli ^FS
^FO20,10^GFA,800,800,10,,:::::::::::O0FF,M07JFE,L07FC003FE,K07EL07E,J01EN078,J07P0E,I01CP038,I07R0E,001CK01FK038,003L0IFK0C,0078J03803CJ0E,0187J06I07I01D8,0300F00F8J0FEFE0C,02003IFK01J06,04I01C6P02,08K0401FM01,1L08060CM083K0100C02M0C2M01001M046K0306I0CL064K0198I02L024Q01L02CR08K03CR04K03FR02K03FFQ01J07!C1FQ0C007E3C03EP0203F03C0078O010F003CI0EF1N0F8003CI070C4M06I03CI02003CL02I03CI02P02I036I03N0106I066I01J08J0C4I067J0EI08J078I0E38I03I0E00406I01C3CI01800100204I01C3CJ0FI080118I03C1EJ03800801FJ0780FK0C008018J0F,078J07C0823J01F,07EJ01C1C36J07E,03FK031C3K0FC,01FCJ01E18J01F8,00FER07F,007F8P01FE,003FFP0FFC,I0FFEN07FF,I03FFCL03FFC,J0IFCJ03IF,J07PFE,K0PF,K01NF8,L01LF8,N0JF,,:::::::::::^FS
^FO120,20^A0N,24,24^FH^FDTropeiro Store Tropeiro Store #3384860257^FS
^FO120,43^A0N,24,24^FH^FB520,2,0,L^FDRua Jussara 1250, Tambor_C3_A9^FS
^FO120,90^A0N,24,24^FH^FB550,1,0,L^FDBarueri, BR-SP - 06465070^FS
^FO120,120^A0N,24,24^FDEnvio: 487404^FS
^FO260,117^A0N,27,27^FD87011^FS
^FX LAST CLUSTER  ^FS
^FO20,150^GB210,45,45^FS
^FO20,156^A0N,45,45^FB210,1,0,C^FR^FDXSP1^FS
^FX END LAST CLUSTER  ^FS
^FO300,150^GB500,45,3^FS
^FO325,163^A0N,27,27^FB460,1,0,C^FR^FH^FDDespachar: segunda
 7/dec^FS
^FX  Shipment_Number_Bar_Code  ^FS
^FO230,210^BY3,,0^BCN,160,N,N,N^FD>:48740487011^FS
^FO95,382^A0N,35,35^FB390,1,0,R^FD487404^FS
^FO488,378^A0N,45,45^FB400,1,0,L^FD87011^FS
^FX  END_HEADER  ^FS
^FX SIN CAJA ^FS
^FX INICIO CANALIZACION FINAL ^FS
^FX CHANNEL GROUP ^FS
^FO20,490^GB150,150,80^FS
^FO20,505^A0N,155,155^FB195,1,0,C^FR^FD20^FS
^FX FIN CHANNEL GROUP ^FS
^FX DESTINO FINAL ^FS
^FO170,505^A0N,165,165^FB530,1,0,C^FDSSP36^FS
^FO675,550^A0N,45,45^FD02:30^FS
^FX FIN DESTINO FINAL ^FS
^FX FIN CANALIZACION FINAL ^FS
^FO0,710^A0N,28,28^FB533,1,0,R^FDXSP1 > SSP36 > ^FS
^FO538,705^A0N,40,40^FD3^FS
^FX  CUSTOM_DATA  ^FS
^FO80,810^A0N,38,38^FDQUI 10/12/2026^FS
^FO380,810^A0N,38,38^FDNF: 7072^FS
^FX  END CUSTOM_DATA  ^FS
^FO0,850^GB850,0,2^FS
^FX  RECEIVER ZONE  ^FS
^FO30,860^A0N,33,33^FB440,2,-2,L^FH^FDGabriela V D Z B Castro (DIEGODFGG)^FS
^FO30,930^A0N,26,26^FH^FDEndere_C3_A7o:^FS
^FO30,930^A0N,26,26^FB440,3,0,L^FH^FDEndere_C3_A7o: Rua Bruno Bertato Saia 175_2c Jardim das Cachoeiras^FS
^FO30,1016^A0N,30,30^FDCEP: 13521402^FS
^FO30,1016^A0N,30,30^FDCEP: 13521402^FS
^FO30,1050^A0N,26,26^FH^FDCidade de destino:^FS
^FO30,1050^A0N,26,26^FB440,2,0,L^FH^FDCidade de destino: S_C3_A3o Pedro_2c S_C3_A3o Paulo^FS
^FO30,1110^A0N,26,26^FH^FDComplemento:^FS
^FO30,1110^A0N,26,26^FB440,5,-2,L^FH^FDComplemento: Referencia: Perto da gruta dos anoes^FS
^FX  QR Code  ^FS
^FO510,880^BY2,2,0^BQN,2,10^FDLA,{"id":"48740487011","t":"lm"}^FS
^FO510,1160^GB255,40,40^FS
^FO510,1164^A0N,40,40^FB255,1,0,C^FR^FDR^FS
^FX  END_FOOTER  ^FS
^XZ`;

// ============================================================================
// 1. Decodificação UTF-8 Field Hex (^FH)
// ============================================================================
export function decodeZplFieldHex(input, indicator = "_") {
  if (!input || !indicator || !input.includes(indicator)) return input || "";
  const bytes = [];
  const enc = new TextEncoder();
  let i = 0;
  while (i < input.length) {
    if (
      input[i] === indicator &&
      i + 2 < input.length &&
      /^[0-9A-Fa-f]{2}$/.test(input.slice(i + 1, i + 3))
    ) {
      bytes.push(parseInt(input.slice(i + 1, i + 3), 16));
      i += 3;
    } else {
      const charBytes = enc.encode(input[i]);
      for (let b = 0; b < charBytes.length; b++) bytes.push(charBytes[b]);
      i += 1;
    }
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
}

// ============================================================================
// 2. Decodificador RLE de Gráficos Zebra (^GFA)
// ============================================================================
export function decodeZplGfa(totalBytes, bytesPerRow, rawData) {
  if (!bytesPerRow || bytesPerRow <= 0 || !rawData) return null;
  const rowNibbles = bytesPerRow * 2;
  const expectedRows = Math.max(1, Math.ceil((totalBytes || bytesPerRow) / bytesPerRow));
  const totalNibbles = expectedRows * rowNibbles;
  const nibbles = [];

  let repeat = 0;
  for (let i = 0; i < rawData.length && nibbles.length < totalNibbles; i++) {
    const ch = rawData[i];
    const code = ch.charCodeAt(0);

    if (ch === " " || ch === "\n" || ch === "\r" || ch === "\t") continue;

    // Contadores RLE Zebra: G..Z (1..20), g..z (20..400)
    if (code >= 71 && code <= 90) {
      repeat += code - 70;
      continue;
    }
    if (code >= 103 && code <= 122) {
      repeat += (code - 102) * 20;
      continue;
    }

    if (ch === ",") {
      repeat = 0;
      const rem = rowNibbles - (nibbles.length % rowNibbles);
      const fill = rem === 0 ? rowNibbles : rem;
      for (let k = 0; k < fill && nibbles.length < totalNibbles; k++) nibbles.push(0);
      continue;
    }

    if (ch === "!") {
      repeat = 0;
      const rem = rowNibbles - (nibbles.length % rowNibbles);
      const fill = rem === 0 ? rowNibbles : rem;
      for (let k = 0; k < fill && nibbles.length < totalNibbles; k++) nibbles.push(0xf);
      continue;
    }

    if (ch === ":") {
      repeat = 0;
      // Garante alinhamento de início de linha antes de repetir a linha anterior
      const mod = nibbles.length % rowNibbles;
      if (mod !== 0) {
        for (let k = 0; k < rowNibbles - mod && nibbles.length < totalNibbles; k++) {
          nibbles.push(0);
        }
      }
      const startPrev = nibbles.length - rowNibbles;
      for (let k = 0; k < rowNibbles && nibbles.length < totalNibbles; k++) {
        nibbles.push(startPrev >= 0 ? nibbles[startPrev + k] : 0);
      }
      continue;
    }

    if (/^[0-9A-Fa-f]$/.test(ch)) {
      const val = parseInt(ch, 16);
      const count = repeat > 0 ? repeat : 1;
      repeat = 0;
      for (let k = 0; k < count && nibbles.length < totalNibbles; k++) {
        nibbles.push(val);
      }
    } else {
      repeat = 0;
    }
  }

  while (nibbles.length < totalNibbles) nibbles.push(0);

  const widthPx = bytesPerRow * 8;
  const heightPx = expectedRows;
  // Uint8Array 1 bit por pixel expandido (1 = preto, 0 = transparente)
  const pixels = new Uint8Array(widthPx * heightPx);
  for (let r = 0; r < heightPx; r++) {
    for (let n = 0; n < rowNibbles; n++) {
      const nib = nibbles[r * rowNibbles + n];
      const baseX = n * 4;
      const rowOffset = r * widthPx;
      if (nib & 8) pixels[rowOffset + baseX] = 1;
      if (nib & 4) pixels[rowOffset + baseX + 1] = 1;
      if (nib & 2) pixels[rowOffset + baseX + 2] = 1;
      if (nib & 1) pixels[rowOffset + baseX + 3] = 1;
    }
  }

  return { widthPx, heightPx, pixels };
}

// ============================================================================
// 3. Codificador Code 128 (Subsets A, B, C + Escapes ZPL >9, >:, >;, >5, >6)
// ============================================================================
const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
  "211214", "211232", "2331112",
];

export function stripZplCode128HumanText(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/^>[9:;]/, "")
    .replace(/>0/g, ">")
    .replace(/>[5678]/g, "");
}

export function encodeCode128Modules(raw) {
  const data = String(raw || "");
  if (!data) return [];

  const codes = [];
  let mode = "B";
  let i = 0;

  if (data.startsWith(">9")) {
    mode = "A";
    codes.push(103);
    i = 2;
  } else if (data.startsWith(">:")) {
    mode = "B";
    codes.push(104);
    i = 2;
  } else if (data.startsWith(">;")) {
    mode = "C";
    codes.push(105);
    i = 2;
  } else if (/^\d{4,}$/.test(data) && data.length % 2 === 0) {
    mode = "C";
    codes.push(105);
  } else {
    mode = "B";
    codes.push(104);
  }

  while (i < data.length) {
    if (data[i] === ">" && i + 1 < data.length) {
      const next = data[i + 1];
      if (next === "5") {
        codes.push(99);
        mode = "C";
        i += 2;
        continue;
      }
      if (next === "6") {
        codes.push(100);
        mode = "B";
        i += 2;
        continue;
      }
      if (next === "7") {
        codes.push(101);
        mode = "A";
        i += 2;
        continue;
      }
      if (next === "8") {
        codes.push(102);
        i += 2;
        continue;
      }
      if (next === "0") {
        // '>0' em ZPL Code 128 representa '>' literal (ASCII 62 -> 30)
        codes.push(30);
        i += 2;
        continue;
      }
    }

    if (mode === "C") {
      if (i + 1 < data.length && /^\d{2}$/.test(data.slice(i, i + 2))) {
        codes.push(parseInt(data.slice(i, i + 2), 10));
        i += 2;
        continue;
      } else {
        codes.push(100); // Fallback p/ Code B se sobrar dígito ímpar ou letra
        mode = "B";
      }
    }

    const cc = data.charCodeAt(i);
    if (mode === "A") {
      if (cc < 32) codes.push(cc + 64);
      else if (cc < 96) codes.push(cc - 32);
      else {
        codes.push(100);
        mode = "B";
        codes.push(Math.max(0, Math.min(95, cc - 32)));
      }
    } else {
      codes.push(Math.max(0, Math.min(95, cc - 32)));
    }
    i += 1;
  }

  let checksum = codes[0];
  for (let idx = 1; idx < codes.length; idx++) {
    checksum += idx * codes[idx];
  }
  codes.push(checksum % 103);
  codes.push(106); // STOP

  const modules = [];
  for (const sym of codes) {
    const pat = CODE128_PATTERNS[sym];
    if (!pat) continue;
    for (let p = 0; p < pat.length; p++) {
      const width = pat.charCodeAt(p) - 48;
      const isBar = p % 2 === 0;
      for (let w = 0; w < width; w++) modules.push(isBar ? 1 : 0);
    }
  }
  return modules;
}

// ============================================================================
// 4. Parser Completo de Blocos ZPL (^XA ... ^XZ)
// ============================================================================
export function parseZplQrPayload(fdText) {
  if (!fdText) return { payload: "", ecLevel: "M" };
  // Formato ZPL ^BQ: ^FD[H|Q|M|L][A|M],<dados>  ou ^FD[H|Q|M|L],[A|M]<dados>
  const m1 = fdText.match(/^([HQML])([AM]),([\s\S]*)$/i);
  if (m1) {
    return { ecLevel: m1[1].toUpperCase(), payload: m1[3] };
  }
  const m2 = fdText.match(/^([HQML]),([AM]),?([\s\S]*)$/i);
  if (m2) {
    return { ecLevel: m2[1].toUpperCase(), payload: m2[3] };
  }
  const idx = fdText.indexOf(",");
  if (idx > 0 && idx <= 4) {
    const prefix = fdText.slice(0, idx).toUpperCase();
    const ec = ["H", "Q", "M", "L"].find((c) => prefix.includes(c)) || "M";
    return { ecLevel: ec, payload: fdText.slice(idx + 1) };
  }
  return { ecLevel: "M", payload: fdText };
}

export function parseZplLabels(rawZpl) {
  if (!rawZpl || typeof rawZpl !== "string") return [];

  const blocks = [];
  const blockRegex = /\^XA([\s\S]*?)\^XZ/gi;
  let match;
  while ((match = blockRegex.exec(rawZpl)) !== null) {
    blocks.push(match[1]);
  }
  if (blocks.length === 0 && rawZpl.includes("^FO")) {
    blocks.push(rawZpl);
  }

  return blocks.map((body, labelIndex) => parseSingleZplBlock(body, labelIndex));
}

function parseSingleZplBlock(body, labelIndex) {
  let lhX = 0;
  let lhY = 0;
  let widthDots = DEFAULT_LABEL_DOTS_W;
  let heightDots = DEFAULT_LABEL_DOTS_H;
  let defaultFontH = 26;
  let defaultFontW = 26;
  let byModuleWidth = 2;
  let byHeight = 100;

  let cur = resetField();
  const elements = [];

  function resetField() {
    return {
      x: lhX,
      y: lhY,
      isFt: false,
      fontH: defaultFontH,
      fontW: defaultFontW,
      orientation: "N",
      fh: false,
      fhChar: "_",
      fr: false,
      fb: null,
      pendingBarcode: null,
      pendingQr: null,
    };
  }

  let pos = 0;
  const len = body.length;

  while (pos < len) {
    // Avança até o próximo comando '^' ou '~'
    while (pos < len && body[pos] !== "^" && body[pos] !== "~") pos++;
    if (pos >= len) break;

    const prefix = body[pos];
    pos++;
    if (pos >= len) break;

    const rest = body.slice(pos);

    // Comentário ^FX ... ^FS (ou até próximo '^')
    if (prefix === "^" && /^FX/i.test(rest)) {
      pos += 2;
      const fsIdx = body.slice(pos).search(/\^FS|\^[A-Z]/i);
      if (fsIdx >= 0) {
        pos += fsIdx;
        if (/^\^FS/i.test(body.slice(pos))) pos += 3;
      } else {
        break;
      }
      continue;
    }

    // Dados do campo ^FD ... ^FS ou ^FV ... ^FS
    if (prefix === "^" && /^F[DV]/i.test(rest)) {
      pos += 2;
      const fsMatch = /\^FS/i.exec(body.slice(pos));
      const rawFd = fsMatch ? body.slice(pos, pos + fsMatch.index) : body.slice(pos);
      pos += fsMatch ? fsMatch.index + 3 : body.length;

      const decodedText = cur.fh ? decodeZplFieldHex(rawFd, cur.fhChar) : rawFd;

      if (cur.pendingBarcode) {
        elements.push({
          type: "code128",
          x: cur.x,
          y: cur.y,
          moduleWidth: cur.pendingBarcode.moduleWidth,
          height: cur.pendingBarcode.height,
          printText: cur.pendingBarcode.printText,
          raw: decodedText.trim(),
          reverse: cur.fr,
        });
      } else if (cur.pendingQr) {
        const { payload, ecLevel } = parseZplQrPayload(decodedText.trim());
        elements.push({
          type: "qrcode",
          x: cur.x,
          y: cur.y,
          mag: cur.pendingQr.mag,
          ecLevel,
          payload,
          reverse: cur.fr,
        });
      } else {
        const cleanText = decodedText
          .replace(/\\&/g, "\n")
          .replace(/\r?\n\s*/g, cur.fb && cur.fb.maxLines === 1 ? " " : "\n");
        elements.push({
          type: "text",
          x: cur.x,
          y: cur.isFt ? Math.max(0, cur.y - cur.fontH) : cur.y,
          fontH: cur.fontH,
          fontW: cur.fontW,
          orientation: cur.orientation,
          fb: cur.fb,
          reverse: cur.fr,
          text: cleanText,
          bold: false,
          boldPrefixLen: 0,
        });
      }
      cur = resetField();
      continue;
    }

    // Gráfico ^GFA,total,graphic,bytesPerRow,DATA
    if (prefix === "^" && /^GFA/i.test(rest)) {
      pos += 3;
      const nextCmd = body.slice(pos).search(/\^FS|\^[A-Z]/i);
      const gfChunk = nextCmd >= 0 ? body.slice(pos, pos + nextCmd) : body.slice(pos);
      pos += nextCmd >= 0 ? nextCmd : body.length;
      if (/^\^FS/i.test(body.slice(pos))) pos += 3;

      // Formato: ,800,800,10,<data>
      const trimmed = gfChunk.startsWith(",") ? gfChunk.slice(1) : gfChunk;
      const c1 = trimmed.indexOf(",");
      const c2 = c1 >= 0 ? trimmed.indexOf(",", c1 + 1) : -1;
      const c3 = c2 >= 0 ? trimmed.indexOf(",", c2 + 1) : -1;
      if (c1 >= 0 && c2 >= 0 && c3 >= 0) {
        const totalBytes = parseInt(trimmed.slice(0, c1), 10) || 0;
        const bytesPerRow = parseInt(trimmed.slice(c2 + 1, c3), 10) || 0;
        const dataPart = trimmed.slice(c3 + 1);
        const bitmap = decodeZplGfa(totalBytes, bytesPerRow, dataPart);
        if (bitmap) {
          elements.push({
            type: "bitmap",
            x: cur.x,
            y: cur.y,
            ...bitmap,
            reverse: cur.fr,
          });
        }
      }
      cur = resetField();
      continue;
    }

    // Demais comandos até próximo '^' ou '~'
    const nextIdx = rest.search(/[\^~]/);
    const token = (nextIdx >= 0 ? rest.slice(0, nextIdx) : rest).trim();
    pos += nextIdx >= 0 ? nextIdx : rest.length;
    if (!token) continue;

    if (/^FS$/i.test(token)) {
      cur = resetField();
      continue;
    }

    if (/^LH/i.test(token)) {
      const [x, y] = token.slice(2).split(",").map((n) => parseInt(n, 10) || 0);
      lhX = x;
      lhY = y;
      cur.x = lhX;
      cur.y = lhY;
      continue;
    }

    if (/^PW/i.test(token)) {
      const w = parseInt(token.slice(2), 10);
      if (w > 100) widthDots = w;
      continue;
    }

    if (/^LL/i.test(token)) {
      const h = parseInt(token.slice(2), 10);
      if (h > 100) heightDots = h;
      continue;
    }

    if (/^CF/i.test(token)) {
      const parts = token.slice(2).split(",");
      const h = parseInt(parts[1], 10);
      const w = parseInt(parts[2], 10);
      if (h > 0) defaultFontH = h;
      defaultFontW = w > 0 ? w : defaultFontH;
      continue;
    }

    if (/^FO/i.test(token)) {
      const [x, y] = token.slice(2).split(",").map((n) => parseInt(n, 10) || 0);
      cur.x = lhX + x;
      cur.y = lhY + y;
      cur.isFt = false;
      continue;
    }

    if (/^FT/i.test(token)) {
      const [x, y] = token.slice(2).split(",").map((n) => parseInt(n, 10) || 0);
      cur.x = lhX + x;
      cur.y = lhY + y;
      cur.isFt = true;
      continue;
    }

    if (/^A@/i.test(token)) {
      const parts = token.slice(2).split(",");
      cur.orientation = (parts[0] || "N").toUpperCase();
      cur.fontH = parseInt(parts[1], 10) || defaultFontH;
      cur.fontW = parseInt(parts[2], 10) || cur.fontH;
      continue;
    }

    if (/^A[0-9A-Z]/i.test(token)) {
      const orientCandidate = token[2];
      const hasOrient = /[NRIB]/i.test(orientCandidate || "");
      const argStr = hasOrient ? token.slice(3) : token.slice(2);
      const parts = argStr.replace(/^,/, "").split(",");
      cur.orientation = hasOrient ? orientCandidate.toUpperCase() : "N";
      cur.fontH = parseInt(parts[0], 10) || defaultFontH;
      cur.fontW = parseInt(parts[1], 10) || cur.fontH;
      continue;
    }

    if (/^FB/i.test(token)) {
      const parts = token.slice(2).split(",");
      cur.fb = {
        width: parseInt(parts[0], 10) || widthDots,
        maxLines: Math.max(1, parseInt(parts[1], 10) || 1),
        lineSpacing: parseInt(parts[2], 10) || 0,
        align: (parts[3] || "L").trim().toUpperCase(),
      };
      continue;
    }

    if (/^FH/i.test(token)) {
      cur.fh = true;
      cur.fhChar = token.length > 2 ? token[2] : "_";
      continue;
    }

    if (/^FR/i.test(token)) {
      cur.fr = true;
      continue;
    }

    if (/^BY/i.test(token)) {
      const parts = token.slice(2).split(",");
      if (parseInt(parts[0], 10) > 0) byModuleWidth = parseInt(parts[0], 10);
      if (parseInt(parts[2], 10) > 0) byHeight = parseInt(parts[2], 10);
      continue;
    }

    if (/^BC/i.test(token)) {
      const argStr = token.slice(2).replace(/^[NRIB]/i, "").replace(/^,/, "");
      const parts = argStr.split(",");
      const h = parseInt(parts[0], 10) || byHeight || 120;
      const printText = (parts[1] || "Y").trim().toUpperCase() === "Y";
      cur.pendingBarcode = {
        moduleWidth: byModuleWidth,
        height: h,
        printText,
      };
      continue;
    }

    if (/^BQ/i.test(token)) {
      const argStr = token.slice(2).replace(/^[NRIB]/i, "").replace(/^,/, "");
      const parts = argStr.split(",");
      // ^BQo,model,magnification -> parts[0]=model (2), parts[1]=mag (10)
      const mag = parseInt(parts[1], 10) || parseInt(parts[0], 10) || 6;
      cur.pendingQr = { mag: Math.max(2, Math.min(20, mag)) };
      continue;
    }

    if (/^GB/i.test(token)) {
      const parts = token.slice(2).split(",");
      const rawW = parseInt(parts[0], 10) || 0;
      const rawH = parseInt(parts[1], 10) || 0;
      const t = Math.max(1, parseInt(parts[2], 10) || 1);
      const color = (parts[3] || "B").trim().toUpperCase();
      const rounding = parseInt(parts[4], 10) || 0;
      elements.push({
        type: "box",
        x: cur.x,
        y: cur.y,
        w: rawW === 0 ? t : rawW,
        h: rawH === 0 ? t : rawH,
        thickness: t,
        color,
        rounding,
        reverse: cur.fr,
      });
      continue;
    }
  }

  // Mescla overstrike de negrito usado pelo Mercado Livre (mesmo X, Y e altura)
  const merged = [];
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const next = elements[i + 1];
    if (
      el.type === "text" &&
      next &&
      next.type === "text" &&
      el.x === next.x &&
      el.y === next.y &&
      el.fontH === next.fontH
    ) {
      if (next.text === el.text) {
        merged.push({ ...next, bold: true });
        i++;
        continue;
      }
      if (next.text.startsWith(el.text)) {
        merged.push({ ...next, boldPrefixLen: el.text.length });
        i++;
        continue;
      }
    }
    merged.push(el);
  }

  // Ajusta altura caso algum campo ultrapasse 1240 dots (ex.: DANFE Simplificado)
  let maxY = heightDots;
  for (const el of merged) {
    if (el.type === "box") maxY = Math.max(maxY, el.y + el.h + 24);
    else if (el.type === "code128") maxY = Math.max(maxY, el.y + el.height + 32);
    else if (el.type === "qrcode") maxY = Math.max(maxY, el.y + el.mag * 29 + 24);
    else if (el.type === "text") {
      const estLines = el.fb
        ? Math.min(
            el.fb.maxLines,
            Math.max(1, Math.ceil((el.text.length * el.fontW * 0.48) / Math.max(80, el.fb.width)))
          )
        : 1;
      maxY = Math.max(maxY, el.y + el.fontH * estLines + 16);
    }
  }

  const summary = extractLabelSummary(merged, labelIndex);

  return {
    index: labelIndex,
    widthDots,
    heightDots: maxY,
    widthMm: Number((widthDots / ZPL_DOTS_PER_MM).toFixed(1)),
    heightMm: Number((maxY / ZPL_DOTS_PER_MM).toFixed(1)),
    elements: merged,
    summary,
  };
}

// ============================================================================
// 5. Extração Inteligente dos Dados da Etiqueta (Resumo p/ Conferência)
// ============================================================================
export function extractLabelSummary(elements, index = 0) {
  const texts = elements
    .filter((e) => e.type === "text")
    .map((e) => e.text.trim())
    .filter(Boolean);
  const barcodeEl = elements.find((e) => e.type === "code128");
  const qrEl = elements.find((e) => e.type === "qrcode");

  const shipmentId = barcodeEl ? stripZplCode128HumanText(barcodeEl.raw) : "";
  const nfText = texts.find((t) => /^NF:\s*/i.test(t)) || "";
  const cepText = texts.find((t) => /^CEP:\s*/i.test(t)) || "";
  const dispatchText = texts.find((t) => /^Despachar:/i.test(t)) || "";
  const addressText = texts.find((t) => /^Endere[cç]o:\s+.+/i.test(t)) || "";
  const cityText = texts.find((t) => /^Cidade de destino:\s+.+/i.test(t)) || "";

  // Destino grande (ex.: SSP36) geralmente usa fonte >= 100 dots
  const bigTexts = elements
    .filter((e) => e.type === "text" && e.fontH >= 100 && !e.reverse)
    .map((e) => e.text.trim());

  // Remetente costuma ser a primeira linha do cabeçalho; destinatário logo após a linha divisória y >= 850
  const sender = texts[0] || "";
  const receiverEl = elements.find(
    (e) => e.type === "text" && e.y >= 850 && !/^(Endere|CEP:|Cidade|Complemento|R$)/i.test(e.text.trim())
  );

  return {
    title: shipmentId ? `Envio #${shipmentId}` : `Etiqueta #${index + 1}`,
    shipmentId,
    sender,
    receiver: receiverEl ? receiverEl.text.trim() : "",
    hubCode: bigTexts[0] || "",
    nf: nfText.replace(/^NF:\s*/i, ""),
    cep: cepText.replace(/^CEP:\s*/i, ""),
    dispatchDate: dispatchText.replace(/^Despachar:\s*/i, ""),
    address: addressText.replace(/^Endere[cç]o:\s*/i, ""),
    city: cityText.replace(/^Cidade de destino:\s*/i, ""),
    qrPayload: qrEl ? qrEl.payload : "",
  };
}

// ============================================================================
// 6. Renderizador Canvas 2D de Alta Definição (Fidelidade Zebra + ^FR XOR)
// ============================================================================
export function renderZplLabelToCanvas(parsedLabel, { scale = 3 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(parsedLabel.widthDots * scale);
  canvas.height = Math.round(parsedLabel.heightDots * scale);
  const ctx = canvas.getContext("2d");

  // Fundo branco puro (necessário também para o XOR exato do ^FR com 'difference')
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(scale, scale);

  for (const el of parsedLabel.elements) {
    ctx.save();
    if (el.reverse) {
      ctx.globalCompositeOperation = "difference";
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#ffffff";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#000000";
      ctx.strokeStyle = "#000000";
    }

    if (el.type === "box") {
      drawZplBox(ctx, el);
    } else if (el.type === "bitmap") {
      drawZplBitmap(ctx, el);
    } else if (el.type === "code128") {
      drawZplCode128(ctx, el);
    } else if (el.type === "qrcode") {
      drawZplQrCode(ctx, el);
    } else if (el.type === "text") {
      drawZplText(ctx, el);
    }
    ctx.restore();
  }

  ctx.restore();
  return canvas;
}

function drawZplBox(ctx, el) {
  const { x, y, w, h, thickness, color, reverse } = el;
  if (!reverse && color === "W") {
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#ffffff";
  }
  if (thickness * 2 >= Math.min(w, h)) {
    ctx.fillRect(x, y, w, h);
  } else {
    ctx.lineWidth = thickness;
    const half = thickness / 2;
    ctx.strokeRect(x + half, y + half, Math.max(0, w - thickness), Math.max(0, h - thickness));
  }
}

function drawZplBitmap(ctx, el) {
  const { x, y, widthPx, heightPx, pixels } = el;
  for (let r = 0; r < heightPx; r++) {
    let runStart = -1;
    const rowOff = r * widthPx;
    for (let c = 0; c <= widthPx; c++) {
      const bit = c < widthPx ? pixels[rowOff + c] : 0;
      if (bit && runStart < 0) {
        runStart = c;
      } else if (!bit && runStart >= 0) {
        ctx.fillRect(x + runStart, y + r, c - runStart, 1);
        runStart = -1;
      }
    }
  }
}

function drawZplCode128(ctx, el) {
  const modules = encodeCode128Modules(el.raw);
  if (modules.length === 0) return;
  const mw = el.moduleWidth || 2;
  let runStart = -1;
  for (let i = 0; i <= modules.length; i++) {
    const bit = i < modules.length ? modules[i] : 0;
    if (bit && runStart < 0) {
      runStart = i;
    } else if (!bit && runStart >= 0) {
      ctx.fillRect(el.x + runStart * mw, el.y, (i - runStart) * mw, el.height);
      runStart = -1;
    }
  }
  if (el.printText) {
    const human = stripZplCode128HumanText(el.raw);
    const totalW = modules.length * mw;
    ctx.font = `700 24px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(human, el.x + totalW / 2, el.y + el.height + 4);
  }
}

function drawZplQrCode(ctx, el) {
  if (!el.payload) return;
  try {
    const qr = QRCode.create(el.payload, {
      errorCorrectionLevel: el.ecLevel || "M",
    });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const mag = el.mag || 8;
    for (let r = 0; r < size; r++) {
      let runStart = -1;
      for (let c = 0; c <= size; c++) {
        const dark = c < size ? data[r * size + c] : 0;
        if (dark && runStart < 0) {
          runStart = c;
        } else if (!dark && runStart >= 0) {
          ctx.fillRect(el.x + runStart * mag, el.y + r * mag, (c - runStart) * mag, mag);
          runStart = -1;
        }
      }
    }
  } catch {
    // Caso payload inválido, ignora silenciosamente sem quebrar a etiqueta
  }
}

function drawZplText(ctx, el) {
  const fontH = Math.max(10, el.fontH || 24);
  const fontW = Math.max(8, el.fontW || fontH);
  // Zebra Font 0 é condensada (~0.80 de proporção horizontal quando w == h)
  const condenseX = (fontW / fontH) * 0.82;
  const pxSize = Math.round(fontH * 0.92);
  const family = `"Arial Narrow", "Roboto Condensed", "Inter", Arial, sans-serif`;
  const baseWeight = el.bold || fontH >= 40 ? "700" : "600";

  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  const effectiveBoxWidth = el.fb ? el.fb.width / condenseX : Infinity;
  const maxLines = el.fb ? el.fb.maxLines : 10;
  const lineStep = fontH + (el.fb ? el.fb.lineSpacing : 0);

  // Quebra de linha respeitando largura ^FB
  ctx.font = `${baseWeight} ${pxSize}px ${family}`;
  const paragraphs = String(el.text || "").split("\n");
  const lines = [];

  for (const para of paragraphs) {
    if (!Number.isFinite(effectiveBoxWidth)) {
      lines.push(para);
      continue;
    }
    const words = para.split(" ");
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && ctx.measureText(candidate).width > effectiveBoxWidth) {
        lines.push(current);
        current = word;
        if (lines.length >= maxLines) break;
      } else {
        current = candidate;
      }
    }
    if (lines.length < maxLines && current !== "") {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  let consumedChars = 0;

  ctx.save();
  ctx.translate(el.x, el.y);
  ctx.scale(condenseX, 1);

  lines.slice(0, maxLines).forEach((line, idx) => {
    const yPos = idx * lineStep;
    ctx.font = `${baseWeight} ${pxSize}px ${family}`;
    const lineW = ctx.measureText(line).width;

    let xPos = 0;
    if (el.fb) {
      if (el.fb.align === "C") xPos = (effectiveBoxWidth - lineW) / 2;
      else if (el.fb.align === "R") xPos = effectiveBoxWidth - lineW;
    }

    // Se houver prefixo em negrito (ex.: "Endereço:") na primeira linha
    if (idx === 0 && el.boldPrefixLen > 0 && el.boldPrefixLen <= line.length) {
      const boldPart = line.slice(0, el.boldPrefixLen);
      const restPart = line.slice(el.boldPrefixLen);
      ctx.font = `800 ${pxSize}px ${family}`;
      ctx.fillText(boldPart, xPos, yPos);
      const boldW = ctx.measureText(boldPart).width;
      ctx.font = `500 ${pxSize}px ${family}`;
      ctx.fillText(restPart, xPos + boldW, yPos);
    } else if (el.boldPrefixLen > 0 && consumedChars >= el.boldPrefixLen) {
      ctx.font = `500 ${pxSize}px ${family}`;
      ctx.fillText(line, xPos, yPos);
    } else {
      ctx.fillText(line, xPos, yPos);
    }

    consumedChars += line.length + 1;
  });

  ctx.restore();
}

// ============================================================================
// 7. Montagem das Folhas A4 (1 por folha real, 2 por folha, ou 4 por folha)
// ============================================================================
export const A4_LAYOUTS = {
  "1up": {
    id: "1up",
    label: "1 por folha A4 — Tamanho Real (10,7 × 15,5 cm)",
    orientation: "portrait",
    pageWmm: 210,
    pageHmm: 297,
    perPage: 1,
  },
  "2up": {
    id: "2up",
    label: "2 por folha A4 — Paisagem Tamanho Real (10,7 × 15,5 cm)",
    orientation: "landscape",
    pageWmm: 297,
    pageHmm: 210,
    perPage: 2,
  },
  "4up": {
    id: "4up",
    label: "4 por folha A4 — Grade 2×2 Compacta (Economia de papel)",
    orientation: "portrait",
    pageWmm: 210,
    pageHmm: 297,
    perPage: 4,
  },
};

export function renderA4SheetCanvases(
  labelCanvases,
  parsedLabels,
  { layoutId = "1up", showCutBorder = true, dpi = 250 } = {}
) {
  const layout = A4_LAYOUTS[layoutId] || A4_LAYOUTS["1up"];
  const pxPerMm = dpi / 25.4;
  const pageWpx = Math.round(layout.pageWmm * pxPerMm);
  const pageHpx = Math.round(layout.pageHmm * pxPerMm);

  const sheets = [];
  for (let start = 0; start < labelCanvases.length; start += layout.perPage) {
    const sheet = document.createElement("canvas");
    sheet.width = pageWpx;
    sheet.height = pageHpx;
    const ctx = sheet.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, pageWpx, pageHpx);

    const slice = labelCanvases.slice(start, start + layout.perPage);
    slice.forEach((lblCanvas, slotIdx) => {
      const meta = parsedLabels[start + slotIdx];
      const realWmm = meta?.widthMm || 106.3;
      const realHmm = meta?.heightMm || 155.0;

      let targetWmm = realWmm;
      let targetHmm = realHmm;
      let xMm = 0;
      let yMm = 0;

      if (layout.id === "1up") {
        // Tamanho físico 100% real centralizado no topo da A4 (igual referência Meli)
        const scaleFit = Math.min(1, 190 / realWmm, 275 / realHmm);
        targetWmm = realWmm * scaleFit;
        targetHmm = realHmm * scaleFit;
        xMm = (layout.pageWmm - targetWmm) / 2;
        yMm = 14;
      } else if (layout.id === "2up") {
        const scaleFit = Math.min(1, 136 / realWmm, 190 / realHmm);
        targetWmm = realWmm * scaleFit;
        targetHmm = realHmm * scaleFit;
        const gapMm = 12;
        const totalW = targetWmm * 2 + gapMm;
        const startX = (layout.pageWmm - totalW) / 2;
        xMm = startX + slotIdx * (targetWmm + gapMm);
        yMm = (layout.pageHmm - targetHmm) / 2;
      } else {
        // 4up: grade 2x2 com margem segura para impressoras jato de tinta / laser
        const col = slotIdx % 2;
        const row = Math.floor(slotIdx / 2);
        const cellW = 94;
        const cellH = 136;
        const scaleFit = Math.min(cellW / realWmm, cellH / realHmm);
        targetWmm = realWmm * scaleFit;
        targetHmm = realHmm * scaleFit;
        const gapX = 8;
        const gapY = 8;
        const startX = (layout.pageWmm - (cellW * 2 + gapX)) / 2;
        const startY = (layout.pageHmm - (cellH * 2 + gapY)) / 2;
        xMm = startX + col * (cellW + gapX) + (cellW - targetWmm) / 2;
        yMm = startY + row * (cellH + gapY) + (cellH - targetHmm) / 2;
      }

      const dx = Math.round(xMm * pxPerMm);
      const dy = Math.round(yMm * pxPerMm);
      const dw = Math.round(targetWmm * pxPerMm);
      const dh = Math.round(targetHmm * pxPerMm);

      ctx.drawImage(lblCanvas, dx, dy, dw, dh);

      if (showCutBorder) {
        const pad = Math.round(1.5 * pxPerMm);
        ctx.save();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = Math.max(1, Math.round(0.32 * pxPerMm));
        ctx.setLineDash([Math.round(2.2 * pxPerMm), Math.round(1.8 * pxPerMm)]);
        ctx.strokeRect(dx - pad, dy - pad, dw + pad * 2, dh + pad * 2);
        ctx.restore();
      }
    });

    sheets.push(sheet);
  }
  return sheets;
}

// ============================================================================
// 8. Gerador Binário PDF 1.4 Nativo (Folha A4 Exata, Múltiplas Páginas, Zero Deps)
// ============================================================================
function dataUrlToBytes(dataUrl) {
  const b64 = dataUrl.split(",")[1] || "";
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function buildA4PdfBlob(sheetCanvases, layoutId = "1up") {
  const layout = A4_LAYOUTS[layoutId] || A4_LAYOUTS["1up"];
  // Pontos PDF (1 mm = 72 / 25.4 pt) -> A4 = 595.28 x 841.89 pt
  const ptW = Number(((layout.pageWmm * 72) / 25.4).toFixed(2));
  const ptH = Number(((layout.pageHmm * 72) / 25.4).toFixed(2));

  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [0]; // obj 0

  function pushStr(str) {
    const b = enc.encode(str);
    chunks.push(b);
    offset += b.length;
  }

  function pushBytes(bytes) {
    chunks.push(bytes);
    offset += bytes.length;
  }

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // Obj 1: Catalog, Obj 2: Pages
  // Para cada página i (0..N-1):
  //   pageObj = 3 + i * 3
  //   contentObj = 4 + i * 3
  //   imgObj = 5 + i * 3
  const pageCount = sheetCanvases.length;
  const totalObjs = 2 + pageCount * 3;

  // Obj 1: Catalog
  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Obj 2: Pages
  const kids = Array.from({ length: pageCount }, (_, i) => `${3 + i * 3} 0 R`).join(" ");
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Count ${pageCount} /Kids [ ${kids} ] >>\nendobj\n`);

  sheetCanvases.forEach((canvas, i) => {
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imgObj = 5 + i * 3;

    const jpegBytes = dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.95));
    const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im${i} Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);

    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] ` +
        `/Resources << /XObject << /Im${i} ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    offsets[contentObj] = offset;
    pushStr(`${contentObj} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr("\nendstream\nendobj\n");

    offsets[imgObj] = offset;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr("\nendstream\nendobj\n");
  });

  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks, { type: "application/pdf" });
}

// ============================================================================
// 9. Gerador Nativo DOCX (Office Open XML + PKZIP Store CRC32 — Folha A4 Exata)
// ============================================================================
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBlob(files, mimeType) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = typeof file.data === "string" ? enc.encode(file.data) : file.data;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE (0)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x21, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: mimeType });
}

export function buildA4DocxBlob(sheetCanvases, layoutId = "1up") {
  const layout = A4_LAYOUTS[layoutId] || A4_LAYOUTS["1up"];
  // 1 mm = 56.6929 twips (p/ pgSz) e 1 mm = 36000 EMUs (p/ DrawingML)
  const pgWTwips = Math.round(layout.pageWmm * 56.6929);
  const pgHTwips = Math.round(layout.pageHmm * 56.6929);
  const cxEmu = Math.round(layout.pageWmm * 36000);
  const cyEmu = Math.round(layout.pageHmm * 36000);
  const orientAttr = layout.orientation === "landscape" ? ` w:orient="landscape"` : "";

  const mediaFiles = [];
  const relEntries = [];
  const paragraphs = [];

  sheetCanvases.forEach((canvas, idx) => {
    const rId = `rIdImg${idx + 1}`;
    const imgName = `sheet${idx + 1}.png`;
    const pngBytes = dataUrlToBytes(canvas.toDataURL("image/png"));
    mediaFiles.push({ name: `word/media/${imgName}`, data: pngBytes });
    relEntries.push(
      `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${imgName}"/>`
    );

    const pageBreak = idx > 0 ? `<w:r><w:br w:type="page"/></w:r>` : "";
    paragraphs.push(`
      <w:p>
        <w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
        ${pageBreak}
        <w:r>
          <w:drawing>
            <wp:inline distT="0" distB="0" distL="0" distR="0">
              <wp:extent cx="${cxEmu}" cy="${cyEmu}"/>
              <wp:docPr id="${idx + 1}" name="Folha A4 ${idx + 1}"/>
              <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                    <pic:nvPicPr>
                      <pic:cNvPr id="${idx + 1}" name="${imgName}"/>
                      <pic:cNvPicPr/>
                    </pic:nvPicPr>
                    <pic:blipFill>
                      <a:blip r:embed="${rId}"/>
                      <a:stretch><a:fillRect/></a:stretch>
                    </pic:blipFill>
                    <pic:spPr>
                      <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cxEmu}" cy="${cyEmu}"/></a:xfrm>
                      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                    </pic:spPr>
                  </pic:pic>
                </a:graphicData>
              </a:graphic>
            </wp:inline>
          </w:drawing>
        </w:r>
      </w:p>`);
  });

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relEntries.join("\n  ")}
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/wordprocessingml"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
            xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${paragraphs.join("\n")}
    <w:sectPr>
      <w:pgSz w:w="${pgWTwips}" w:h="${pgHTwips}"${orientAttr}/>
      <w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return buildZipBlob(
    [
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: rootRelsXml },
      { name: "word/document.xml", data: documentXml },
      { name: "word/_rels/document.xml.rels", data: docRelsXml },
      ...mediaFiles,
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

// ============================================================================
// 10. Leitura Automática de Arquivos .zpl / .txt / .prn / .zip (Mercado Livre)
// ============================================================================
export async function extractZplTextFromFile(file) {
  const name = String(file?.name || "").toLowerCase();
  if (!name.endsWith(".zip")) {
    return await file.text();
  }

  const buf = await file.arrayBuffer();
  return await extractZplFromZipBuffer(buf);
}

export async function extractZplFromZipBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Localiza End of Central Directory (0x06054b50)
  let eocdPos = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error("Arquivo ZIP inválido ou corrompido.");
  }

  const totalEntries = view.getUint16(eocdPos + 10, true);
  let cdPos = view.getUint32(eocdPos + 16, true);
  const dec = new TextDecoder("utf-8");
  const texts = [];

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

    if (entryName.endsWith("/") || /\.(pdf|png|jpg|jpeg)$/i.test(entryName)) continue;

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compData = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      texts.push(dec.decode(compData));
    } else if (method === 8 && typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compData);
      writer.close();
      const decompBuf = await new Response(ds.readable).arrayBuffer();
      texts.push(dec.decode(new Uint8Array(decompBuf)));
    }
  }

  const combined = texts.join("\n");
  if (!combined.trim()) {
    throw new Error("Nenhum código ZPL (.txt / .zpl) foi encontrado dentro do ZIP.");
  }
  return combined;
}
