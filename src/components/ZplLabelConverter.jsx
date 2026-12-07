import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  A4_LAYOUTS,
  SAMPLE_MELI_ZPL,
  buildA4DocxBlob,
  buildA4PdfBlob,
  extractZplTextFromFile,
  parseZplLabels,
  renderA4SheetCanvases,
  renderZplLabelToCanvas,
} from "../lib/zplConverter";
import {
  IconUpload,
  IconDownload,
  IconCheck,
  IconPackage,
  IconEdit3,
  IconAlertTriangle,
} from "./Icons";

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function ZplLabelConverter() {
  const [zplText, setZplText] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [layoutId, setLayoutId] = useState("1up");
  const [showCutBorder, setShowCutBorder] = useState(true);
  const [showRawEditor, setShowRawEditor] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [busyAction, setBusyAction] = useState(""); // "" | "pdf" | "docx" | "print"
  const [sheetPreviews, setSheetPreviews] = useState([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const fileInputRef = useRef(null);

  const parsedLabels = useMemo(() => {
    if (!zplText.trim()) return [];
    try {
      return parseZplLabels(zplText);
    } catch {
      return [];
    }
  }, [zplText]);

  // Renderiza miniaturas A4 para visualização fiel em tela
  useEffect(() => {
    if (parsedLabels.length === 0) {
      setSheetPreviews([]);
      setActiveSheetIdx(0);
      return;
    }
    const labelCanvases = parsedLabels.map((lbl) =>
      renderZplLabelToCanvas(lbl, { scale: 2.5 })
    );
    const sheets = renderA4SheetCanvases(labelCanvases, parsedLabels, {
      layoutId,
      showCutBorder,
      dpi: 160,
    });
    setSheetPreviews(sheets.map((c) => c.toDataURL("image/png")));
    setActiveSheetIdx((prev) => Math.min(prev, Math.max(0, sheets.length - 1)));
  }, [parsedLabels, layoutId, showCutBorder]);

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setErrorMsg("");
    try {
      const parts = [];
      for (const f of files) {
        const txt = await extractZplTextFromFile(f);
        parts.push(txt);
      }
      const combined = parts.join("\n");
      const detected = parseZplLabels(combined);
      if (detected.length === 0) {
        setErrorMsg(
          "Nenhuma etiqueta ZPL (^XA ... ^XZ) encontrada no arquivo enviado. Verifique se é a etiqueta ZPL do Mercado Livre (.txt, .zpl ou .zip)."
        );
        return;
      }
      setZplText(combined);
      setSourceName(
        files.length === 1 ? files[0].name : `${files.length} arquivos importados`
      );
    } catch (err) {
      setErrorMsg(err?.message || "Não foi possível ler o arquivo enviado.");
    }
  }

  function handleLoadSample() {
    setErrorMsg("");
    setZplText(SAMPLE_MELI_ZPL);
    setSourceName("etiqueta-meli-48740487011.zpl");
  }

  function handleClear() {
    setZplText("");
    setSourceName("");
    setErrorMsg("");
    setSheetPreviews([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function buildHighResSheets() {
    const labelCanvases = parsedLabels.map((lbl) =>
      renderZplLabelToCanvas(lbl, { scale: 3.2 })
    );
    return renderA4SheetCanvases(labelCanvases, parsedLabels, {
      layoutId,
      showCutBorder,
      dpi: 300,
    });
  }

  function baseOutputName(ext) {
    const firstId = parsedLabels[0]?.summary?.shipmentId;
    const suffix =
      parsedLabels.length > 1
        ? `${parsedLabels.length}-etiquetas`
        : firstId || "mercado-livre";
    return `etiqueta-a4-${suffix}.${ext}`;
  }

  async function handleExportPdf() {
    if (parsedLabels.length === 0) return;
    setBusyAction("pdf");
    try {
      await new Promise((r) => setTimeout(r, 20));
      const sheets = buildHighResSheets();
      const pdfBlob = buildA4PdfBlob(sheets, layoutId);
      triggerBlobDownload(pdfBlob, baseOutputName("pdf"));
    } catch (err) {
      setErrorMsg(err?.message || "Falha ao gerar o arquivo PDF.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleExportDocx() {
    if (parsedLabels.length === 0) return;
    setBusyAction("docx");
    try {
      await new Promise((r) => setTimeout(r, 20));
      const sheets = buildHighResSheets();
      const docxBlob = buildA4DocxBlob(sheets, layoutId);
      triggerBlobDownload(docxBlob, baseOutputName("docx"));
    } catch (err) {
      setErrorMsg(err?.message || "Falha ao gerar o arquivo DOCX.");
    } finally {
      setBusyAction("");
    }
  }

  async function handlePrintA4() {
    if (parsedLabels.length === 0) return;
    setBusyAction("print");
    try {
      await new Promise((r) => setTimeout(r, 20));
      const layout = A4_LAYOUTS[layoutId] || A4_LAYOUTS["1up"];
      const sheets = buildHighResSheets();
      const imgsHtml = sheets
        .map(
          (c) =>
            `<div class="sheet"><img src="${c.toDataURL("image/png")}" alt="Etiqueta A4" /></div>`
        )
        .join("");

      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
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
  <title>Imprimir Etiqueta Mercado Livre (A4)</title>
  <style>
    @page {
      size: A4 ${layout.orientation};
      margin: 0;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .sheet {
      width: ${layout.pageWmm}mm;
      height: ${layout.pageHmm}mm;
      page-break-after: always;
      break-after: page;
      overflow: hidden;
    }
    .sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .sheet img {
      width: 100%;
      height: 100%;
      display: block;
    }
  </style>
</head>
<body>${imgsHtml}</body>
</html>`);
      doc.close();

      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => iframe.remove(), 3000);
      }, 250);
    } catch (err) {
      setErrorMsg(err?.message || "Não foi possível abrir a janela de impressão.");
    } finally {
      setBusyAction("");
    }
  }

  const currentLayout = A4_LAYOUTS[layoutId] || A4_LAYOUTS["1up"];

  return (
    <div className="anim-fade-up" style={{ maxWidth: 1240, margin: "0 auto" }}>
      {/* Cabeçalho */}
      <div
        className="card"
        style={{
          padding: "20px 24px",
          marginBottom: 16,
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
              Conversor de Etiquetas ZPL (Mercado Livre → Folha A4)
            </h1>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: "3px 10px",
                borderRadius: 999,
                background: "rgba(14, 165, 198, 0.14)",
                color: "var(--accent-2, #0ea5c6)",
              }}
            >
              Jato de Tinta &amp; Laser • PDF &amp; DOCX
            </span>
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--text-muted)" }}>
            Transforme arquivos térmicos Zebra (<code>.zpl</code>, <code>.txt</code>,{" "}
            <code>.zip</code>) em folha A4 no tamanho real (<strong>10,7 × 15,5 cm</strong>) com
            moldura de corte para imprimir em qualquer impressora comum.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowRawEditor((v) => !v)}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <IconEdit3 size={14} />
            <span>{showRawEditor ? "Ocultar código ZPL" : "Colar código ZPL"}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleLoadSample}
          >
            Carregar exemplo Mercado Livre
          </button>
          {parsedLabels.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleClear}
            >
              Limpar
            </button>
          )}
        </div>
      </div>

      {/* Área de Upload Drag & Drop */}
      <div
        className="card"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        style={{
          padding: parsedLabels.length > 0 ? "16px 22px" : "34px 24px",
          marginBottom: 16,
          border: isDragging
            ? "2px dashed var(--accent-2, #0ea5c6)"
            : "2px dashed var(--border-strong)",
          background: isDragging
            ? "rgba(14, 165, 198, 0.08)"
            : "var(--surface)",
          textAlign: "center",
          transition: "all 160ms ease",
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".zpl,.txt,.prn,.zip"
          multiple
          style={{ display: "none" }}
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div
          style={{
            display: "flex",
            flexDirection: parsedLabels.length > 0 ? "row" : "column",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: parsedLabels.length > 0 ? "row" : "column",
              alignItems: "center",
              gap: 12,
              margin: parsedLabels.length > 0 ? 0 : "0 auto",
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "rgba(74, 123, 167, 0.14)",
                color: "var(--accent)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <IconUpload size={22} />
            </div>
            <div style={{ textAlign: parsedLabels.length > 0 ? "left" : "center" }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {sourceName
                  ? `Arquivo carregado: ${sourceName} (${parsedLabels.length} ${
                      parsedLabels.length === 1 ? "etiqueta" : "etiquetas"
                    })`
                  : "Jogue o arquivo de etiqueta ZPL do Mercado Livre aqui"}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>
                Aceita <code>Etiqueta de envio.txt</code>, <code>.zpl</code>, <code>.prn</code> ou o{" "}
                <code>.zip</code> baixado direto do Mercado Livre (uma ou várias etiquetas).
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              margin: parsedLabels.length > 0 ? 0 : "4px auto 0",
            }}
          >
            <IconUpload size={16} />
            <span>Importar arquivo ZPL / ZIP</span>
          </button>
        </div>
      </div>

      {/* Editor de Código ZPL Bruto (opcional) */}
      {showRawEditor && (
        <div className="card" style={{ padding: 18, marginBottom: 16 }}>
          <label
            htmlFor="zpl-raw-textarea"
            style={{ display: "block", fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}
          >
            Código ZPL (^XA ... ^XZ)
          </label>
          <textarea
            id="zpl-raw-textarea"
            rows={7}
            value={zplText}
            onChange={(e) => {
              setErrorMsg("");
              setSourceName("Código ZPL colado manualmente");
              setZplText(e.target.value);
            }}
            placeholder="Cole aqui o conteúdo do arquivo ZPL começando com ^XA e terminando com ^XZ..."
            style={{
              width: "100%",
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              padding: 12,
              borderRadius: 10,
              border: "1px solid var(--border-strong)",
              background: "var(--bg)",
              color: "var(--text)",
              resize: "vertical",
            }}
          />
        </div>
      )}

      {errorMsg && (
        <div
          className="alert-card alert-danger"
          style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 10 }}
        >
          <IconAlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Painel de Configuração A4, Exportação e Pré-visualização */}
      {parsedLabels.length > 0 && (
        <>
          {/* Barra de Opções de Impressão e Exportação */}
          <div
            className="card"
            style={{
              padding: "16px 20px",
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <div>
                <label
                  htmlFor="zpl-a4-layout"
                  style={{
                    display: "block",
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                    marginBottom: 4,
                  }}
                >
                  Disposição na Folha A4
                </label>
                <select
                  id="zpl-a4-layout"
                  value={layoutId}
                  onChange={(e) => setLayoutId(e.target.value)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--border-strong)",
                    background: "var(--bg)",
                    color: "var(--text)",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  {Object.values(A4_LAYOUTS).map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  marginTop: 16,
                }}
              >
                <input
                  type="checkbox"
                  checked={showCutBorder}
                  onChange={(e) => setShowCutBorder(e.target.checked)}
                />
                <span>Moldura tracejada de corte</span>
              </label>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={Boolean(busyAction)}
                onClick={handlePrintA4}
                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <IconPackage size={16} />
                <span>
                  {busyAction === "print" ? "Preparando..." : "Imprimir agora (A4)"}
                </span>
              </button>

              <button
                type="button"
                className="btn btn-primary"
                disabled={Boolean(busyAction)}
                onClick={handleExportPdf}
                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <IconDownload size={16} />
                <span>
                  {busyAction === "pdf" ? "Gerando PDF..." : "Exportar PDF (A4)"}
                </span>
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                disabled={Boolean(busyAction)}
                onClick={handleExportDocx}
                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <IconDownload size={16} />
                <span>
                  {busyAction === "docx" ? "Gerando DOCX..." : "Exportar DOCX (Word)"}
                </span>
              </button>
            </div>
          </div>

          {/* Grade Principal: Folha A4 à esquerda + Dados Conferidos à direita */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1.35fr) minmax(300px, 0.85fr)",
              gap: 16,
              alignItems: "start",
            }}
          >
            {/* Visualização da Folha A4 */}
            <div className="card" style={{ padding: 20 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 14,
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong style={{ fontSize: 14.5 }}>
                    Pré-visualização da Folha A4 ({currentLayout.pageWmm} × {currentLayout.pageHmm} mm)
                  </strong>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {sheetPreviews.length}{" "}
                    {sheetPreviews.length === 1 ? "página gerada" : "páginas geradas"} •{" "}
                    {parsedLabels.length}{" "}
                    {parsedLabels.length === 1 ? "etiqueta convertida" : "etiquetas convertidas"}
                  </div>
                </div>

                {sheetPreviews.length > 1 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      className="btn-small"
                      disabled={activeSheetIdx === 0}
                      onClick={() => setActiveSheetIdx((i) => Math.max(0, i - 1))}
                    >
                      ← Anterior
                    </button>
                    <span style={{ fontSize: 12, fontWeight: 700, padding: "0 6px" }}>
                      Folha {activeSheetIdx + 1} / {sheetPreviews.length}
                    </span>
                    <button
                      type="button"
                      className="btn-small"
                      disabled={activeSheetIdx >= sheetPreviews.length - 1}
                      onClick={() =>
                        setActiveSheetIdx((i) => Math.min(sheetPreviews.length - 1, i + 1))
                      }
                    >
                      Próxima →
                    </button>
                  </div>
                )}
              </div>

              <div
                style={{
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  padding: 20,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                {sheetPreviews[activeSheetIdx] && (
                  <img
                    src={sheetPreviews[activeSheetIdx]}
                    alt={`Prévia Folha A4 página ${activeSheetIdx + 1}`}
                    style={{
                      width: "100%",
                      maxWidth: currentLayout.orientation === "landscape" ? 680 : 480,
                      height: "auto",
                      background: "#ffffff",
                      borderRadius: 4,
                      boxShadow: "0 12px 32px rgba(0, 0, 0, 0.22)",
                      border: "1px solid rgba(0, 0, 0, 0.12)",
                    }}
                  />
                )}
              </div>
            </div>

            {/* Coluna Direita: Conferência dos Dados & Instruções de Impressão */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Checklist de Impressão */}
              <div className="card" style={{ padding: 18 }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
                  Instruções para Jato de Tinta ou Laser
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12.5 }}>
                  <div style={{ display: "flex", gap: 8 }}>
                    <span style={{ color: "var(--accent-2, #0ea5c6)", flexShrink: 0 }}>
                      <IconCheck size={15} />
                    </span>
                    <span>
                      <strong>Tamanho real (10,7 × 15,5 cm):</strong> imprima em escala{" "}
                      <strong>100% / Tamanho real</strong> (desmarque &quot;Ajustar à página&quot;)
                      para manter leitura perfeita do código de barras e do QR Code.
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <span style={{ color: "var(--accent-2, #0ea5c6)", flexShrink: 0 }}>
                      <IconCheck size={15} />
                    </span>
                    <span>
                      <strong>Moldura de corte:</strong> recorte pela linha tracejada ao redor da
                      etiqueta e cole no pacote sem cobrir o código de barras nem o QR Code com fita
                      opaca.
                    </span>
                  </div>
                </div>
              </div>

              {/* Lista de Etiquetas Conferidas */}
              <div className="card" style={{ padding: 18 }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
                  Conteúdo Conferido ({parsedLabels.length})
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    maxHeight: 520,
                    overflowY: "auto",
                  }}
                >
                  {parsedLabels.map((lbl) => {
                    const s = lbl.summary;
                    return (
                      <div
                        key={lbl.index}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          border: "1px solid var(--border)",
                          background: "var(--bg)",
                          fontSize: 12.5,
                          display: "flex",
                          flexDirection: "column",
                          gap: 5,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <strong style={{ fontSize: 13.5 }}>{s.title}</strong>
                          {s.hubCode && (
                            <span
                              style={{
                                fontFamily: "var(--font-mono)",
                                fontWeight: 800,
                                fontSize: 11.5,
                                padding: "2px 8px",
                                borderRadius: 6,
                                background: "rgba(14, 165, 198, 0.14)",
                                color: "var(--accent-2, #0ea5c6)",
                              }}
                            >
                              {s.hubCode}
                            </span>
                          )}
                        </div>

                        {s.sender && (
                          <div>
                            <span style={{ color: "var(--text-muted)" }}>Remetente: </span>
                            <span>{s.sender}</span>
                          </div>
                        )}
                        {s.receiver && (
                          <div>
                            <span style={{ color: "var(--text-muted)" }}>Destinatário: </span>
                            <strong>{s.receiver}</strong>
                          </div>
                        )}
                        {(s.address || s.city) && (
                          <div>
                            <span style={{ color: "var(--text-muted)" }}>Destino: </span>
                            <span>
                              {[s.address, s.city, s.cep ? `CEP ${s.cep}` : ""]
                                .filter(Boolean)
                                .join(" • ")}
                            </span>
                          </div>
                        )}
                        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 2 }}>
                          {s.nf && (
                            <span>
                              <span style={{ color: "var(--text-muted)" }}>NF: </span>
                              <strong>{s.nf}</strong>
                            </span>
                          )}
                          {s.dispatchDate && (
                            <span>
                              <span style={{ color: "var(--text-muted)" }}>Despacho: </span>
                              <strong>{s.dispatchDate}</strong>
                            </span>
                          )}
                          <span style={{ color: "var(--text-muted)" }}>
                            {(lbl.widthMm / 10).toFixed(1)} × {(lbl.heightMm / 10).toFixed(1)} cm
                          </span>
                        </div>
                        {s.qrPayload && (
                          <div
                            style={{
                              marginTop: 4,
                              padding: "4px 8px",
                              borderRadius: 6,
                              background: "var(--surface)",
                              fontFamily: "var(--font-mono)",
                              fontSize: 11,
                              color: "var(--text-muted)",
                              wordBreak: "break-all",
                            }}
                          >
                            QR: {s.qrPayload}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
