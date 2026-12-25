import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  saveDeliverySafe,
  syncOfflineDeliveries,
  readOfflineDeliveryQueue,
  fetchRecentDeliveries,
  compressPhotoFile,
  openPrintableReceipt,
} from "../lib/truckDelivery";
import { cameraSupported } from "../lib/scanner";
import { beepOk, beepError } from "../lib/beep";
import { useToast } from "../context/ToastContext";
import CameraScanner from "./scan/CameraScanner";
import SignaturePad from "./SignaturePad";
import { StatusBadge, StateBlock, AuditStamp, ProgressiveAlertBanner } from "./ui/StateBlock";
import {
  IconTruck,
  IconPackage,
  IconCheck,
  IconAlertTriangle,
  IconTrash,
  IconDownload,
  IconRotateCcw,
} from "./Icons";

export default function TruckDeliveryCheck({ currentOperator = null, vehicles = [] }) {
  const { toast } = useToast();
  const scanInputRef = useRef(null);
  const photoInputRef = useRef(null);

  const [view, setView] = useState("new"); // "new" | "history"
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [offlineQueue, setOfflineQueue] = useState(() => readOfflineDeliveryQueue());
  const [syncing, setSyncing] = useState(false);

  // Formulário de conferência na obra
  const [orderNumber, setOrderNumber] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [siteName, setSiteName] = useState("");
  const [driverName, setDriverName] = useState(currentOperator?.name || "");
  const [receiverName, setReceiverName] = useState("");
  const [receiverDoc, setReceiverDoc] = useState("");
  const [notes, setNotes] = useState("");

  const [scanInput, setScanInput] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [driverSignature, setDriverSignature] = useState("");
  const [receiverSignature, setReceiverSignature] = useState("");
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState(null);

  // Histórico
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    if (currentOperator?.name && !driverName) {
      setDriverName(currentOperator.name);
    }
  }, [currentOperator?.name, driverName]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    const { data } = await fetchRecentDeliveries(50);
    setHistory(data || []);
    setLoadingHistory(false);
  }, []);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await syncOfflineDeliveries();
      setOfflineQueue(readOfflineDeliveryQueue());
      if (res.synced > 0) {
        toast({
          tone: "ok",
          title: `${res.synced} entrega(s) sincronizada(s)`,
          detail: res.remaining > 0 ? `${res.remaining} ainda pendente(s).` : "Tudo atualizado no banco.",
        });
        loadHistory();
      }
    } finally {
      setSyncing(false);
    }
  }, [toast, loadHistory]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      handleSync();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if (typeof navigator !== "undefined" && navigator.onLine && readOfflineDeliveryQueue().length > 0) {
      handleSync();
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [handleSync]);

  useEffect(() => {
    if (view === "history") {
      loadHistory();
    }
  }, [view, loadHistory]);

  function addScannedCode(rawCode) {
    const clean = String(rawCode ?? scanInput).trim();
    if (!clean) return;
    beepOk();
    setItems((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: clean,
        status: "ok", // "ok" | "falta" | "avaria"
        note: "",
        scannedAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setScanInput("");
    setCameraOpen(false);
    scanInputRef.current?.focus();
  }

  function updateItem(id, patch) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function removeItem(id) {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }

  async function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressPhotoFile(file);
      setPhotoDataUrl(compressed);
      toast({ tone: "ok", title: "Foto do canhoto anexada" });
    } catch (err) {
      toast({ tone: "danger", title: "Erro ao processar foto", detail: err?.message });
    }
    e.target.value = "";
  }

  function resetForm() {
    setOrderNumber("");
    setInvoiceNumber("");
    setSiteName("");
    setReceiverName("");
    setReceiverDoc("");
    setNotes("");
    setItems([]);
    setPhotoDataUrl("");
    setDriverSignature("");
    setReceiverSignature("");
    setLastSaved(null);
  }

  async function handleFinishDelivery(e) {
    e.preventDefault();
    if (!orderNumber.trim()) {
      beepError();
      toast({ tone: "danger", title: "Informe o número do pedido" });
      return;
    }
    if (!receiverName.trim()) {
      beepError();
      toast({ tone: "danger", title: "Informe o nome do responsável pelo recebimento na obra" });
      return;
    }
    if (items.length === 0) {
      beepError();
      toast({ tone: "warn", title: "Bipe ao menos 1 volume antes de finalizar" });
      scanInputRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      const { data, queued, error } = await saveDeliverySafe({
        order_number: orderNumber,
        invoice_number: invoiceNumber,
        vehicle_plate: vehiclePlate,
        site_name: siteName,
        driver_code: currentOperator?.code || null,
        driver_name: driverName || currentOperator?.name || "Motorista",
        receiver_name: receiverName,
        receiver_doc: receiverDoc,
        items,
        notes,
        driver_signature: driverSignature,
        receiver_signature: receiverSignature,
        photo_data_url: photoDataUrl,
      });

      if (error) {
        beepError();
        toast({ tone: "danger", title: "Erro ao salvar conferência", detail: error.message });
        return;
      }

      beepOk();
      setLastSaved(data);
      setOfflineQueue(readOfflineDeliveryQueue());
      toast({
        tone: queued ? "warn" : "ok",
        title: queued
          ? "Salvo offline no aparelho"
          : "Entrega conferida e registrada",
        detail: queued
          ? "Será sincronizado automaticamente assim que o 4G voltar."
          : `Pedido #${data.order_number} · ${data.checked_volumes}/${data.total_volumes} volumes OK.`,
      });
    } finally {
      setSaving(false);
    }
  }

  const okCount = items.filter((i) => i.status === "ok").length;
  const divCount = items.filter((i) => i.status !== "ok").length;
  const mergedHistory = [...offlineQueue.map((q) => ({ ...q, id: q.client_ref, _offline: true })), ...history];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 1120, margin: "0 auto" }}>
      {/* Cabeçalho enxuto */}
      <div className="card" style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
            <IconTruck size={20} />
            <span>Conferência de Entrega na Obra</span>
          </h1>
          <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--ui-ink-muted)" }}>
            Motorista e recebedor bipam os volumes, registram divergências e assinam na tela (funciona offline).
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <StatusBadge status={online ? "done" : "pending"} label={online ? "Online" : "Modo Offline"} />
          <div className="lunch-filter-pills">
            <button
              type="button"
              className={`quick-filter-btn ${view === "new" ? "active" : ""}`}
              onClick={() => setView("new")}
            >
              Nova entrega
            </button>
            <button
              type="button"
              className={`quick-filter-btn ${view === "history" ? "active" : ""}`}
              onClick={() => setView("history")}
            >
              Histórico ({mergedHistory.length})
            </button>
          </div>
        </div>
      </div>

      {/* Aviso de fila offline pendente */}
      {offlineQueue.length > 0 && (
        <ProgressiveAlertBanner
          level="warn"
          title={`${offlineQueue.length} entrega(s) aguardando sincronização`}
          detail={online ? "Conexão disponível." : "Salvas neste aparelho — sobem assim que voltar o sinal."}
          actionLabel={online ? (syncing ? "Sincronizando…" : "Sincronizar agora") : undefined}
          onAction={online && !syncing ? handleSync : undefined}
        />
      )}

      {view === "new" && (
        <>
          {lastSaved ? (
            <div className="card" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14, alignItems: "center", textAlign: "center" }}>
              <StatusBadge
                status={lastSaved.status === "divergencia" ? "divergence" : "done"}
                label={lastSaved.status === "divergencia" ? "Registrada com divergência" : "Entrega conferida OK"}
              />
              <h2 style={{ margin: 0, fontSize: 22 }}>Pedido #{lastSaved.order_number}</h2>
              <p style={{ margin: 0, fontSize: 14, color: "var(--ui-ink-muted)" }}>
                Recebido por <strong>{lastSaved.receiver_name}</strong> · {lastSaved.checked_volumes}/{lastSaved.total_volumes} volume(s) OK
                {lastSaved.divergence_count > 0 ? ` · ${lastSaved.divergence_count} divergência(s)` : ""}
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openPrintableReceipt(lastSaved)}
                >
                  <IconDownload size={16} />
                  <span>Gerar Comprovante (PDF / Imprimir)</span>
                </button>
                <button type="button" className="btn btn-secondary" onClick={resetForm}>
                  Iniciar próxima entrega
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleFinishDelivery} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Bloco 1: Identificação da entrega */}
              <div className="card" style={{ padding: 20 }}>
                <div className="ed-label-sm" style={{ marginBottom: 12 }}>1 · Dados da Entrega e Responsáveis</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                  <div>
                    <label htmlFor="del-order" style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Número do Pedido *
                    </label>
                    <input
                      id="del-order"
                      className="field"
                      style={{ fontFamily: "var(--font-mono)" }}
                      placeholder="Ex.: 4875"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="del-nf" style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      NF-e (opcional)
                    </label>
                    <input
                      id="del-nf"
                      className="field"
                      style={{ fontFamily: "var(--font-mono)" }}
                      placeholder="Ex.: 7072"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="del-plate" style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Placa / Caminhão
                    </label>
                    <input
                      id="del-plate"
                      list="del-vehicles-list"
                      className="field"
                      placeholder="Ex.: ABC1D23"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value)}
                    />
                    <datalist id="del-vehicles-list">
                      {(vehicles || []).map((v) => (
                        <option key={v.plate} value={v.plate}>{v.model}</option>
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="del-site" style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Obra / Cliente
                    </label>
                    <input
                      id="del-site"
                      className="field"
                      placeholder="Nome da obra ou endereço"
                      value={siteName}
                      onChange={(e) => setSiteName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="del-driver" style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Motorista / Conferente *
                    </label>
                    <input
                      id="del-driver"
                      className="field"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="del-receiver" style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Responsável na Obra *
                    </label>
                    <input
                      id="del-receiver"
                      className="field"
                      placeholder="Quem está recebendo"
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="del-doc" style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      CPF / Cargo na obra (opcional)
                    </label>
                    <input
                      id="del-doc"
                      className="field"
                      placeholder="Ex.: Mestre de obras"
                      value={receiverDoc}
                      onChange={(e) => setReceiverDoc(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Bloco 2: Bipagem de volumes + divergências */}
              <div className="card" style={{ padding: 20 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
                  <div className="ed-label-sm">
                    2 · Bipagem de Volumes ({okCount} OK · {divCount} divergência)
                  </div>
                  {cameraSupported() && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setCameraOpen((v) => !v)}
                    >
                      <IconPackage size={14} />
                      <span>{cameraOpen ? "Fechar câmera" : "Bipar pela câmera"}</span>
                    </button>
                  )}
                </div>

                {cameraOpen && (
                  <div style={{ marginBottom: 12 }}>
                    <CameraScanner
                      onCode={(code) => addScannedCode(code)}
                      onClose={() => setCameraOpen(false)}
                    />
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                  <input
                    ref={scanInputRef}
                    type="text"
                    className="field"
                    style={{ flex: 1, minWidth: 200, minHeight: 48, fontFamily: "var(--font-mono)" }}
                    placeholder="Bipe o código de barras/QR do volume e pressione Enter…"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addScannedCode(scanInput);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ minHeight: 48 }}
                    onClick={() => addScannedCode(scanInput)}
                  >
                    Adicionar volume
                  </button>
                </div>

                {items.length === 0 ? (
                  <StateBlock
                    variant="empty"
                    title="Nenhum volume bipado ainda"
                    detail="Bipe os códigos de barras das caixas/tubos ao descarregar o caminhão."
                  />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {items.map((it) => (
                      <div
                        key={it.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          flexWrap: "wrap",
                          padding: "10px 12px",
                          borderRadius: 10,
                          background: "var(--ui-surface-subtle)",
                          border: "1px solid var(--ui-border)",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 160 }}>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: 14 }}>
                            {it.code}
                          </span>
                          <StatusBadge
                            status={it.status === "ok" ? "done" : "divergence"}
                            label={it.status === "ok" ? "OK" : it.status === "falta" ? "Falta" : "Avaria"}
                          />
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          {[
                            { id: "ok", label: "OK" },
                            { id: "falta", label: "Falta" },
                            { id: "avaria", label: "Avaria" },
                          ].map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              className={`quick-filter-btn ${it.status === st.id ? "active" : ""}`}
                              onClick={() => updateItem(it.id, { status: st.id })}
                            >
                              {st.label}
                            </button>
                          ))}
                          {it.status !== "ok" && (
                            <input
                              type="text"
                              className="field"
                              style={{ width: 170 }}
                              placeholder="Detalhe da falta/avaria"
                              value={it.note}
                              onChange={(e) => updateItem(it.id, { note: e.target.value })}
                            />
                          )}
                          <button
                            type="button"
                            className="btn-small"
                            aria-label="Remover volume"
                            onClick={() => removeItem(it.id)}
                          >
                            <IconTrash size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bloco 3: Foto do canhoto / entrega + Observações */}
              <div className="card" style={{ padding: 20 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
                  <div className="ed-label-sm">3 · Foto do Canhoto / Entrega</div>
                  <div>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoChange}
                      style={{ display: "none" }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {photoDataUrl ? "Trocar foto" : "Tirar foto do canhoto"}
                    </button>
                  </div>
                </div>

                {photoDataUrl && (
                  <div style={{ marginBottom: 12 }}>
                    <img
                      src={photoDataUrl}
                      alt="Foto do canhoto ou carga entregue"
                      style={{ maxWidth: 260, maxHeight: 190, borderRadius: 10, border: "1px solid var(--ui-border)" }}
                    />
                  </div>
                )}

                <textarea
                  className="field"
                  rows={2}
                  placeholder="Observações gerais da entrega na obra (opcional)…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {/* Bloco 4: Assinatura conjunta na tela */}
              <div className="card" style={{ padding: 20 }}>
                <div className="ed-label-sm" style={{ marginBottom: 12 }}>
                  4 · Assinatura Conjunta na Tela
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
                  <SignaturePad
                    label={`Motorista / Conferente (${driverName || "—"})`}
                    value={driverSignature}
                    onChange={setDriverSignature}
                  />
                  <SignaturePad
                    label={`Responsável na Obra (${receiverName || "—"})`}
                    value={receiverSignature}
                    onChange={setReceiverSignature}
                  />
                </div>
              </div>

              {/* Barra fixa no polegar no mobile */}
              <div className="kiosk-thumb-bar" style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-secondary" onClick={resetForm} disabled={saving}>
                  Limpar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <IconCheck size={16} />
                  <span>{saving ? "Salvando…" : "Finalizar entrega e gerar comprovante"}</span>
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {view === "history" && (
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <div className="ed-label-sm">Entregas registradas ({mergedHistory.length})</div>
            <button type="button" className="btn-small" onClick={loadHistory} disabled={loadingHistory}>
              <IconRotateCcw size={13} /> Atualizar
            </button>
          </div>

          {loadingHistory && mergedHistory.length === 0 ? (
            <StateBlock variant="loading" title="Carregando entregas…" />
          ) : mergedHistory.length === 0 ? (
            <StateBlock
              variant="empty"
              title="Nenhuma entrega conferida ainda"
              detail="As conferências realizadas na obra aparecerão aqui com comprovante em PDF."
            />
          ) : (
            <table className="data-table ui-responsive-table">
              <thead>
                <tr>
                  <th>Pedido / Obra</th>
                  <th>Motorista</th>
                  <th>Recebedor</th>
                  <th>Volumes</th>
                  <th>Status</th>
                  <th>Comprovante</th>
                </tr>
              </thead>
              <tbody>
                {mergedHistory.map((d) => (
                  <tr key={d.id || d.client_ref}>
                    <td data-label="Pedido / Obra">
                      <strong style={{ fontFamily: "var(--font-mono)" }}>#{d.order_number}</strong>
                      {d.site_name && <div style={{ fontSize: 12, color: "var(--ui-ink-muted)" }}>{d.site_name}</div>}
                      <AuditStamp
                        actor={d.vehicle_plate || "Entrega"}
                        at={d.delivered_at ? new Date(d.delivered_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : ""}
                        prefix=""
                      />
                    </td>
                    <td data-label="Motorista">{d.driver_name}</td>
                    <td data-label="Recebedor">{d.receiver_name}</td>
                    <td data-label="Volumes" className="tabular-nums">
                      {d.checked_volumes}/{d.total_volumes} OK
                      {d.divergence_count > 0 && (
                        <span style={{ color: "var(--status-alert)", marginLeft: 6 }}>
                          ({d.divergence_count} div.)
                        </span>
                      )}
                    </td>
                    <td data-label="Status">
                      {d._offline ? (
                        <StatusBadge status="pending" label="Pendente offline" />
                      ) : d.status === "divergencia" ? (
                        <StatusBadge status="divergence" label="Divergência" />
                      ) : (
                        <StatusBadge status="done" label="Concluído" />
                      )}
                    </td>
                    <td data-label="Comprovante">
                      <button
                        type="button"
                        className="btn-small"
                        onClick={() => openPrintableReceipt(d)}
                      >
                        <IconDownload size={13} /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
