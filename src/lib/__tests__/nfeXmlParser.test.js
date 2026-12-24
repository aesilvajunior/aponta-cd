import { describe, it, expect } from "vitest";
import {
  parseNfeXml,
  buildMeliSandboxPayload,
  buildElginL42ProZpl,
  SAMPLE_NFE_XML,
} from "../nfeXmlParser";

describe("nfeXmlParser", () => {
  it("parses a standard NF-e XML and validates required fields", () => {
    const parsed = parseNfeXml(SAMPLE_NFE_XML);
    expect(parsed.numero).toBe("7072");
    expect(parsed.serie).toBe("2");
    expect(parsed.chaveAcesso).toHaveLength(44);
    expect(parsed.autorizada).toBe(true);
    expect(parsed.valorTotal).toBe(792);
    expect(parsed.destinatario.cidade).toBe("PETROLINA");
    expect(parsed.destinatario.uf).toBe("PE");
    expect(parsed.itens).toHaveLength(1);
    expect(parsed.itens[0].sku).toBe("15256");
    expect(parsed.validacoes.every((v) => v.ok)).toBe(true);
  });

  it("throws a friendly error on invalid or non-NFe XML", () => {
    expect(() => parseNfeXml("")).toThrow(/vazio/i);
    expect(() => parseNfeXml("<root><hello /></root>")).toThrow(/infNFe/i);
  });

  it("builds a safe sandbox payload and valid Elgin L42 Pro ZPL label", () => {
    const parsed = parseNfeXml(SAMPLE_NFE_XML);
    const payload = buildMeliSandboxPayload(parsed);
    expect(payload.mode).toBe("SANDBOX_SIMULATION_ONLY");
    expect(payload.summary.nfe_number).toBe("7072");

    const zpl = buildElginL42ProZpl(parsed);
    expect(zpl.startsWith("^XA")).toBe(true);
    expect(zpl.endsWith("^XZ")).toBe(true);
    expect(zpl).toContain("ELGIN L42 PRO");
    expect(zpl).toContain("NF-e: 7072");
  });
});
