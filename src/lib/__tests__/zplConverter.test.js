import { describe, it, expect } from "vitest";
import {
  SAMPLE_MELI_ZPL,
  decodeZplFieldHex,
  decodeZplGfa,
  encodeCode128Modules,
  parseZplQrPayload,
  parseZplLabels,
} from "../zplConverter";

describe("zplConverter: etiqueta ZPL Mercado Livre", () => {
  it("decodifica sequências UTF-8 ^FH (_C3_A9, _C3_A7, _2c) corretamente", () => {
    expect(decodeZplFieldHex("Tambor_C3_A9")).toBe("Tamboré");
    expect(decodeZplFieldHex("Endere_C3_A7o: Rua 1_2c S_C3_A3o Paulo")).toBe(
      "Endereço: Rua 1, São Paulo"
    );
  });

  it("interpreta a etiqueta completa do Mercado Livre com fidelidade de campos", () => {
    const labels = parseZplLabels(SAMPLE_MELI_ZPL);
    expect(labels).toHaveLength(1);

    const lbl = labels[0];
    expect(lbl.widthDots).toBe(850);
    expect(lbl.widthMm).toBeCloseTo(106.3, 1);
    expect(lbl.heightMm).toBeCloseTo(155.0, 1);

    expect(lbl.summary.shipmentId).toBe("48740487011");
    expect(lbl.summary.hubCode).toBe("SSP36");
    expect(lbl.summary.nf).toBe("7072");
    expect(lbl.summary.cep).toBe("13521402");
    expect(lbl.summary.receiver).toContain("Gabriela V D Z B Castro");
    expect(lbl.summary.city).toBe("São Pedro, São Paulo");
    expect(lbl.summary.qrPayload).toBe('{"id":"48740487011","t":"lm"}');

    // Overstrike de negrito ("Endereço:" + "Endereço: Rua Bruno...") deve virar 1 único texto sem duplicar
    const addrFields = lbl.elements.filter(
      (e) => e.type === "text" && e.text.startsWith("Endereço:")
    );
    expect(addrFields).toHaveLength(1);
    expect(addrFields[0].boldPrefixLen).toBe("Endereço:".length);

    // "CEP: 13521402" repetido 2x na mesma posição vira 1 campo em negrito
    const cepFields = lbl.elements.filter(
      (e) => e.type === "text" && e.text === "CEP: 13521402"
    );
    expect(cepFields).toHaveLength(1);
    expect(cepFields[0].bold).toBe(true);
  });

  it("decodifica logo ^GFA RLE da Zebra e gera módulos Code 128 válidos", () => {
    const gfa = decodeZplGfa(20, 2, ",:O0FF,");
    expect(gfa.widthPx).toBe(16);
    expect(gfa.heightPx).toBe(10);

    const modules = encodeCode128Modules(">:48740487011");
    // StartB (11) + 11 chars * 11 (121) + Checksum (11) + Stop (13) = 156 módulos
    expect(modules).toHaveLength(156);
    expect(modules[0]).toBe(1);
    expect(modules[modules.length - 1]).toBe(1);
  });

  it("extrai payload JSON limpo do QR Code ^BQ", () => {
    const parsed = parseZplQrPayload('LA,{"id":"48740487011","t":"lm"}');
    expect(parsed.ecLevel).toBe("L");
    expect(parsed.payload).toBe('{"id":"48740487011","t":"lm"}');
  });

  it("separa múltiplas etiquetas ^XA...^XZ no mesmo arquivo", () => {
    const multi = `${SAMPLE_MELI_ZPL}\n${SAMPLE_MELI_ZPL}`;
    const labels = parseZplLabels(multi);
    expect(labels).toHaveLength(2);
  });
});
