import React, { useEffect, useRef, useState } from "react";
import {
  parseNfeXml,
  buildMeliSandboxPayload,
  buildElginL42ProZpl,
  SAMPLE_NFE_XML,
} from "../lib/nfeXmlParser";
import { parseZplLabels, renderZplLabelToCanvas } from "../lib/zplConverter";
import { StatusBadge, ProgressiveAlertBanner } from "./ui/StateBlock";
import { IconUpload, IconDownload, IconCheck } from "./Icons";
import { useToast } from "../context/ToastContext";

function fmtBRL(v) {
  return Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function MeliXmlSandbox() {
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState(null);
  const [zplCode, setZplCode] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");

  async function processXmlText(text, name) {
    setError("");
    try {
      const result = parseNfeXml(text);
      const zpl = buildElginL42ProZpl(result);
      setParsed(result);
      setZplCode(zpl);
      setFileName(name || "nfe-teste.xml");
    } catch (err) {
      setParsed(null);
      setZplCode("");
      setPreviewUrl("");
      setError(err?.message || "Erro ao ler o arquivo XML.");
    }
  }

  useEffect(() => {
    let active = true;
    async function renderPreview() {
      if (!zplCode) {
        setPreviewUrl("");
        return;
      }
      try {
        const labels = parseZplLabels(zplCode);
        if (labels.length > 0) {
          const canvas = await renderZplLabelToCanvas(labels[0], { scale: 1 });
          if (active) setPreviewUrl(canvas.toDataURL("image/png"));
        }
      } catch {
        if (active) setPreviewUrl("");
      }
    }
    renderPreview();
    return () => {
      active = false;
    };
  }, [zplCode]);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => processXmlText(String(reader.result || ""), file.name);
    reader.readAsText(file);
    e.target.value = "";
  }

  function handleDownloadZpl() {
    if (!zplCode || !parsed) return;
    const blob = new Blob([zplCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `elgin-l42pro-nf-${parsed.numero || "teste"}.zpl`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast({ tone: "ok", title: "Arquivo .zpl baixado para Elgin L42 Pro" });
  }

  async function handleCopyZpl() {
    if (!zplCode) return;
    try {
      await navigator.clipboard.writeText(zplCode);
      toast({ tone: "ok", title: "Comando ZPL copiado" });
    } catch {
      toast({ tone: "warn", title: "Não foi possível copiar automaticamente" });
    }
  }

  const sandboxPayload = parsed ? buildMeliSandboxPayload(parsed) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ProgressiveAlertBanner
        level="warn"
        title="Modo Simulação (Sandbox)"
        detail="Teste seguro com XML antigo de NF-e. Nenhum dado é enviado para a SEFAZ ou Mercado Livre."
      />

      {/* Área de importação do XML */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>Testar com XML antigo de NF-e</h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ui-ink-muted)" }}>
              Suba um arquivo <code>.xml</code> para validar a leitura fiscal, simular o envio ao ML e gerar o <code>.zpl</code> pronto para a Elgin L42 Pro.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xml,application/xml,text/xml"
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <IconUpload size={14} />
              <span>Importar XML de NF-e</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => processXmlText(SAMPLE_NFE_XML, "exemplo-nf-7072.xml")}
            >
              Carregar XML de exemplo
            </button>
          </div>
        </div>

        {error && (
          <div className="kiosk-distance-feedback is-error" role="alert" style={{ marginTop: 14 }}>
            {error}
          </div>
        )}
      </div>

      {parsed && (
        <>
          {/* Resumo + Validações fiscais */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
            <div className="card" style={{ padding: 20 }}>
              <div className="ed-label-sm">Nota Fiscal lida ({fileName})</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: 6 }}>
                <span className="ed-metric-value" style={{ marginTop: 0 }}>NF {parsed.numero}</span>
                <span style={{ fontSize: 13, color: "var(--ui-ink-muted)" }}>Série {parsed.serie}</span>
              </div>
              <div style={{ marginTop: 12, fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
                <div><strong>Destinatário:</strong> {parsed.destinatario.nome || "—"}</div>
                <div>
                  <strong>Destino:</strong> {parsed.destinatario.cidade || "—"} / {parsed.destinatario.uf || "—"} · CEP {parsed.destinatario.cep || "—"}
                </div>
                <div><strong>Valor total:</strong> <span className="tabular-nums">{fmtBRL(parsed.valorTotal)}</span></div>
              </div>
            </div>

            <div className="card" style={{ padding: 20 }}>
              <div className="ed-label-sm" style={{ marginBottom: 10 }}>Validação automática para o Mercado Livre</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {parsed.validacoes.map((v) => (
                  <div key={v.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                    <span style={{ fontSize: 13 }}>{v.label}</span>
                    <StatusBadge status={v.ok ? "done" : "divergence"} label={v.ok ? "OK" : "Verificar"} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Itens da NF-e */}
          <div className="card" style={{ padding: 20 }}>
            <div className="ed-label-sm" style={{ marginBottom: 10 }}>Itens da nota ({parsed.itens.length})</div>
            <table className="data-table ui-responsive-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Produto</th>
                  <th>NCM</th>
                  <th>CFOP</th>
                  <th>Qtd</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {parsed.itens.map((it) => (
                  <tr key={it.nItem}>
                    <td data-label="SKU" style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{it.sku || "—"}</td>
                    <td data-label="Produto">{it.descricao}</td>
                    <td data-label="NCM" style={{ fontFamily: "var(--font-mono)" }}>{it.ncm}</td>
                    <td data-label="CFOP" style={{ fontFamily: "var(--font-mono)" }}>{it.cfop}</td>
                    <td data-label="Qtd" className="tabular-nums">{it.quantidade}</td>
                    <td data-label="Total" className="tabular-nums">{fmtBRL(it.valorTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Prévia da etiqueta Elgin L42 Pro + Simulação de envio ML */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
            <div className="card" style={{ padding: 20 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
                <div>
                  <div className="ed-label-sm">Etiqueta Térmica · Elgin L42 Pro</div>
                  <div style={{ fontSize: 13, color: "var(--ui-ink-muted)", marginTop: 2 }}>
                    ZPL II 203 DPI · 100 × 150 mm
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadZpl}>
                    <IconDownload size={14} />
                    <span>Baixar .zpl</span>
                  </button>
                  <button type="button" className="btn-small" onClick={handleCopyZpl}>
                    <IconCheck size={13} /> Copiar ZPL
                  </button>
                </div>
              </div>

              {previewUrl && (
                <div style={{ display: "flex", justifyContent: "center", padding: 12, background: "var(--ui-surface-subtle)", borderRadius: 12 }}>
                  <img
                    src={previewUrl}
                    alt="Prévia da etiqueta térmica 10x15 cm para Elgin L42 Pro"
                    style={{ maxWidth: 260, width: "100%", height: "auto", borderRadius: 6, border: "1px solid var(--ui-border)", background: "#fff" }}
                  />
                </div>
              )}
            </div>

            <div className="card" style={{ padding: 20 }}>
              <div className="ed-label-sm" style={{ marginBottom: 10 }}>Simulação do envio automático (Coleta de Hoje)</div>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 10,
                  background: "var(--ui-surface-subtle)",
                  border: "1px solid var(--ui-border)",
                  fontFamily: "var(--font-mono)",
                  fontSize: 11.5,
                  overflowX: "auto",
                  lineHeight: 1.5,
                }}
              >
                {JSON.stringify(sandboxPayload, null, 2)}
              </pre>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
