import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchConferenceQueue,
  fetchConferenceHistory,
  startConference,
  finishConference,
  reportConferenceProblem,
  computeConferenceStats,
  waitingSeconds,
} from "../lib/conference";
import {
  updateConferenceItem,
  deleteConferenceItem,
  resetConferenceItem,
  logAudit,
} from "../lib/api";
import { fetchMapAreas, fetchMapItems } from "../lib/stockMap";
import { buildCyclicTaskFromConference, createCyclicCountTask } from "../lib/cyclicInventory";
import { fmtClock, fmtDate, fmtDuration, todayLocalISODate, localISODate } from "../lib/format";
import { supabase } from "../supabaseClient";
import useKeyboardNav from "../hooks/useKeyboardNav";
import { useToast } from "../context/ToastContext";
import { StatusBadge, StateBlock, AuditStamp, ProgressiveAlertBanner } from "./ui/StateBlock";
import {
  IconCheck,
  IconAlertTriangle,
  IconClock,
  IconEdit,
  IconTrash,
  IconRefresh,
  IconRotateCcw,
  IconX,
  IconDelete,
} from "./Icons";

const CODE_LENGTH = 3;
const AUTO_RETURN_MS = 3000;

const CONFERENCE_STATUS = [
  { value: "aguardando", label: "Aguardando" },
  { value: "em_conferencia", label: "Em conferência" },
  { value: "conferido", label: "Conferido" },
  { value: "com_problema", label: "Com problema" },
];

function waitingColor(seconds) {
  if (seconds < 5 * 60) return "var(--ok)";
  if (seconds < 15 * 60) return "var(--warning)";
  return "var(--danger)";
}

function waitingLabel(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const min = Math.floor(seconds / 60);
  if (min < 60) return `${min}min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

export default function ConferenceTable({ operators, isAdmin = false, currentOperator = null, activeSessions = [] }) {
  const { confirm } = useToast();
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const [loggedOperator, setLoggedOperator] = useState(currentOperator || null);
  const [manualSwitch, setManualSwitch] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [checkingLogin, setCheckingLogin] = useState(false);

  useEffect(() => {
    if (currentOperator && !manualSwitch) {
      setLoggedOperator(currentOperator);
    }
  }, [currentOperator, manualSwitch]);

  const [finishModal, setFinishModal] = useState(null);
  const [problemModal, setProblemModal] = useState(null);
  const [adminEdit, setAdminEdit] = useState(null);
  const [problemReason, setProblemReason] = useState("");
  const [problemNote, setProblemNote] = useState("");
  const [finishNote, setFinishNote] = useState("");
  const [busy, setBusy] = useState(false);

  const [confirmation, setConfirmation] = useState(null);
  const [activeTab, setActiveTab] = useState("queue");

  const codeInputRef = useRef(codeInput);
  codeInputRef.current = codeInput;
  const mainContainerRef = useRef(null);
  const modalRef = useRef(null);
  const autoReturnRef = useRef(null);

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  useKeyboardNav({
    containerRef: mainContainerRef,
    enabled: !finishModal && !problemModal && !adminEdit,
    onEscape: () => {
      if (loginError) setLoginError("");
    },
  });

  useKeyboardNav({
    containerRef: modalRef,
    enabled: !!(finishModal || problemModal || adminEdit),
    onEscape: () => {
      if (busy) return;
      setFinishModal(null);
      setProblemModal(null);
      setAdminEdit(null);
    },
  });

  async function load() {
    if (!loggedOperator) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [{ data: q, error: e1 }, { data: h, error: e2 }] = await Promise.all([
      fetchConferenceQueue(),
      fetchConferenceHistory({ limit: 100 }),
    ]);
    if (e1 || e2) {
      setError((e1 || e2).message);
      setLoading(false);
      return;
    }
    setQueue(q || []);
    setHistory(h || []);
    setError("");
    setLoading(false);
  }

  useEffect(() => {
    if (loggedOperator) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedOperator]);

  useEffect(() => {
    if (!loggedOperator) return;
    const ch = supabase
      .channel("conference-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "conference_queue" }, load)
      .subscribe();
    return () => supabase.removeChannel(ch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedOperator]);

  useEffect(() => {
    return () => {
      if (autoReturnRef.current) clearTimeout(autoReturnRef.current);
    };
  }, []);

  function handleDigit(d) {
    if (codeInputRef.current.length < CODE_LENGTH) setCodeInput(codeInputRef.current + d);
  }
  function handleBackspace() {
    setCodeInput((p) => p.slice(0, -1));
  }
  function handleLogin() {
    if (checkingLogin) return;
    const current = codeInputRef.current.trim();
    if (current.length < CODE_LENGTH) return;
    setCheckingLogin(true);
    const op = operators.find((o) => o.code === current);
    if (!op) {
      setLoginError("Código não encontrado.");
      setCodeInput("");
      setCheckingLogin(false);
      return;
    }
    if (!op.can_conference) {
      setLoginError("Você não está cadastrado como conferente. Fale com o administrador.");
      setCodeInput("");
      setCheckingLogin(false);
      return;
    }
    setLoggedOperator(op);
    setCodeInput("");
    setLoginError("");
    setCheckingLogin(false);
  }
  function logout() {
    setManualSwitch(true);
    setLoggedOperator(null);
    setCodeInput("");
    setLoginError("");
    setQueue([]);
    setHistory([]);
  }

  useEffect(() => {
    if (loggedOperator) return;
    if (finishModal || problemModal || adminEdit) return;
    function onKeyDown(e) {
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key >= "0" && e.key <= "9") {
        setCodeInput((prev) => (prev.length < CODE_LENGTH ? prev + e.key : prev));
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setCodeInput((prev) => prev.slice(0, -1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleLogin();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setCodeInput("");
        setLoginError("");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedOperator, finishModal, problemModal, adminEdit]);

  const stats = useMemo(() => computeConferenceStats(queue, history), [queue, history]);

  const waiting = useMemo(
    () => queue.filter((q) => q.status === "aguardando").sort((a, b) => new Date(a.separated_at) - new Date(b.separated_at)),
    [queue]
  );
  const inProgress = useMemo(
    () => queue.filter((q) => q.status === "em_conferencia"),
    [queue]
  );

  const historyToday = useMemo(() => {
    const today = todayLocalISODate();
    return history.filter((h) => h.conference_finished_at && localISODate(h.conference_finished_at) === today).slice(0, 30);
  }, [history]);

  async function handleAssume(item) {
    if (busy) return;
    if (!loggedOperator) return;
    if (!isAdmin) {
      const hasKioskActivity = (activeSessions || []).some(
        (s) => String(s.operator_code || "") === String(loggedOperator.code)
      );
      const hasActiveConf = inProgress.some(
        (q) => String(q.conference_started_by_code || q.conference_operator_code || "") === String(loggedOperator.code)
      );
      if (hasKioskActivity || hasActiveConf) {
        setError("Você já possui uma atividade ou conferência em andamento. Finalize a atual antes de iniciar outra.");
        return;
      }
    }
    setBusy(true);
    const { error: err } = await startConference(item.id, loggedOperator);
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    await load();
  }

  function openFinish(item) { setFinishModal(item); setFinishNote(""); }
  function openProblem(item) { setProblemModal(item); setProblemReason(""); setProblemNote(""); }
  function openAdminEdit(item) { setAdminEdit({ ...item }); }

  async function confirmFinish() {
    if (!finishModal || busy) return;
    setBusy(true);
    const { error: err } = await finishConference(finishModal.id, loggedOperator, finishNote.trim());
    setBusy(false);
    if (err) { setError(err.message); return; }
    setFinishModal(null);
    setFinishNote("");
    setConfirmation({ kind: "conferido", order: finishModal.order_number || finishModal.transfer_number });
    autoReturnRef.current = setTimeout(() => setConfirmation(null), AUTO_RETURN_MS);
    await load();
  }

  async function confirmProblem() {
    if (!problemModal || busy) return;
    if (!problemReason.trim()) return;
    setBusy(true);
    const { error: err } = await reportConferenceProblem(problemModal.id, loggedOperator, problemReason.trim(), problemNote.trim());
    setBusy(false);
    if (err) { setError(err.message); return; }

    // Gatilho automático de inventário cíclico (contagem cega) ao registrar divergência na conferência
    let cyclicArea = null;
    try {
      const [{ data: areas }, { data: items }] = await Promise.all([fetchMapAreas(), fetchMapItems()]);
      const taskPayload = buildCyclicTaskFromConference({
        conferenceItem: problemModal,
        reason: problemReason.trim(),
        note: problemNote.trim(),
        areas: areas || [],
        items: items || [],
      });
      const res = await createCyclicCountTask(taskPayload);
      if (res.data) cyclicArea = res.data.area_code;
    } catch {
      /* melhor esforço */
    }

    setProblemModal(null);
    setProblemReason("");
    setProblemNote("");
    setConfirmation({
      kind: "problema",
      order: problemModal.order_number || problemModal.transfer_number,
      cyclicArea,
    });
    autoReturnRef.current = setTimeout(() => setConfirmation(null), AUTO_RETURN_MS);
    await load();
  }

  async function saveAdminEdit() {
    if (!adminEdit || busy) return;
    setBusy(true);
    const fields = {
      order_number: adminEdit.order_number || null,
      customer_name: adminEdit.customer_name || null,
      transfer_type: adminEdit.transfer_type || null,
      transfer_number: adminEdit.transfer_number || null,
      transfer_urgent: adminEdit.transfer_urgent ?? null,
      is_encaixe: !!adminEdit.is_encaixe,
      status: adminEdit.status,
      problem_reason: adminEdit.problem_reason || null,
      note: adminEdit.note || null,
    };
    const { error: err } = await updateConferenceItem(adminEdit.id, fields);
    setBusy(false);
    if (err) { setError(err.message); return; }
    try {
      await logAudit({
        actorCode: loggedOperator?.code || "admin",
        actorName: loggedOperator?.name || "Admin",
        action: "editar",
        entity: "conference",
        entityId: String(adminEdit.id),
        details: "Item da mesa editado (ConferenceTable admin)",
        beforeData: null,
        afterData: fields,
      });
    } catch {}
    setAdminEdit(null);
    await load();
  }

  async function adminDelete(item) {
    const label = item.transfer_type
      ? `transferência ${item.transfer_type} #${item.transfer_number}`
      : item.order_number
      ? `pedido #${item.order_number}`
      : "este item";
    const ok = await confirm({
      title: `Remover ${label} da mesa?`,
      detail: "O item será excluído permanentemente da mesa de conferência.",
      confirmLabel: "Remover",
      cancelLabel: "Cancelar",
      tone: "danger",
    });
    if (!ok) return;
    const { error: err } = await deleteConferenceItem(item.id);
    if (err) { setError(err.message); return; }
    try {
      await logAudit({
        actorCode: loggedOperator?.code || "admin",
        actorName: loggedOperator?.name || "Admin",
        action: "remover",
        entity: "conference",
        entityId: String(item.id),
        details: "Item removido da mesa",
        beforeData: item,
      });
    } catch {}
    await load();
  }

  async function adminReset(item) {
    const ok = await confirm({
      title: "Voltar este item para 'Aguardando'?",
      detail: "A conferência atual será reiniciada para a fila de espera.",
      confirmLabel: "Voltar para fila",
      cancelLabel: "Cancelar",
      tone: "primary",
    });
    if (!ok) return;
    const { error: err } = await resetConferenceItem(item.id);
    if (err) { setError(err.message); return; }
    try {
      await logAudit({
        actorCode: loggedOperator?.code || "admin",
        actorName: loggedOperator?.name || "Admin",
        action: "editar",
        entity: "conference",
        entityId: String(item.id),
        details: "Item resetado para 'aguardando'",
        beforeData: item,
        afterData: { status: "aguardando" },
      });
    } catch {}
    await load();
  }

  const dots = Array.from({ length: CODE_LENGTH }, (_, i) => i < codeInput.length);

  if (!loggedOperator) {
    return (
      <div ref={mainContainerRef}>
        <div className="page-header-row" style={{ marginBottom: 22 }}>
          <div>
            <h1 className="page-title">Conferência</h1>
            <p className="page-sub" style={{ marginBottom: 0 }}>
              Digite seu código de conferente para acessar
            </p>
          </div>
        </div>

        <div className="schedule-login-wrap">
          <div className="schedule-login-card">
            <div className="schedule-login-title">Digite seu código</div>
            <div className="schedule-login-dots">
              {dots.map((filled, i) => (
                <div key={i} className={`kiosk-dot ${filled ? "filled" : ""}`} />
              ))}
            </div>
            <div className="kiosk-keypad" style={{ opacity: checkingLogin ? 0.55 : 1, pointerEvents: checkingLogin ? "none" : "auto" }}>
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button key={d} className="kiosk-key" onClick={() => handleDigit(d)}>{d}</button>
              ))}
              <button className="kiosk-key kiosk-key-muted" onClick={handleBackspace} aria-label="Apagar">
                <IconDelete size={20} />
              </button>
              <button className="kiosk-key" onClick={() => handleDigit("0")}>0</button>
              <button className="kiosk-key kiosk-key-primary" onClick={handleLogin}>{checkingLogin ? "..." : "OK"}</button>
            </div>
            {loginError ? (
              <p className="kiosk-terminal-error">{loginError}</p>
            ) : (
              <p className="kiosk-terminal-hint">só conferentes cadastrados</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="za-ops-page" ref={mainContainerRef}>
      <header className="za-ops-head">
        <div className="za-ops-head-left">
          <h1 className="za-ops-title">Conferência</h1>
          {isAdmin && <span className="za-ops-tag is-danger">Admin</span>}
        </div>
        <div className="za-ops-head-right">
          <button className="za-ops-pill" onClick={load}>
            <IconRefresh size={13} /> Atualizar
          </button>
          {!currentOperator && (
            <button className="za-ops-pill" onClick={logout}>Sair</button>
          )}
        </div>
      </header>

      {error && (
        <div className="alert-card alert-danger" style={{ marginBottom: 20 }}>
          Erro: <code>{error}</code>
          <button className="btn-small" style={{ marginLeft: 12 }} onClick={() => setError("")}>Fechar</button>
        </div>
      )}

      {confirmation && (
        <div className="kiosk-confirm" style={{ marginBottom: 20, maxWidth: "100%" }}>
          <div
            className="kiosk-confirm-icon"
            style={{
              background: confirmation.kind === "conferido" ? "var(--ok-soft)" : "var(--danger-soft)",
              color: confirmation.kind === "conferido" ? "var(--ok)" : "var(--danger)",
            }}
          >
            {confirmation.kind === "conferido" ? <IconCheck size={30} /> : <IconAlertTriangle size={30} />}
          </div>
          <div className="kiosk-confirm-title">
            {confirmation.kind === "conferido" ? "Conferência finalizada" : "Problema reportado"}
          </div>
          <div className="kiosk-confirm-sub">
            {confirmation.order ? `Pedido ${confirmation.order}` : "Item"}
            {confirmation.cyclicArea && ` · Contagem cega gerada automaticamente (${confirmation.cyclicArea})`}
          </div>
        </div>
      )}

      <div className="za-ops-telemetry za-ops-telemetry-5">
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Aguardando</span>
          <strong className="za-ops-metric-val is-accent">{stats.waiting}</strong>
        </div>
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Em conferência</span>
          <strong className="za-ops-metric-val">{stats.inProgress}</strong>
        </div>
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Conferidos hoje</span>
          <strong className="za-ops-metric-val is-ok">{stats.finishedOk}</strong>
        </div>
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Divergências</span>
          <strong className="za-ops-metric-val is-danger">{stats.finishedProblem}</strong>
        </div>
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Tempo médio</span>
          <strong className="za-ops-metric-val">{fmtDuration(stats.avgDuration)}</strong>
        </div>
      </div>

      {(() => {
        const criticalQueue = waiting.filter((item) => waitingSeconds(item, now) >= 15 * 60);
        const warnQueue = waiting.filter((item) => {
          const sec = waitingSeconds(item, now);
          return sec >= 10 * 60 && sec < 15 * 60;
        });
        if (criticalQueue.length > 0) {
          return (
            <ProgressiveAlertBanner
              level="critical"
              title={`Conferência atrasada (> 15 min): ${criticalQueue.length} item(ns)`}
              detail={criticalQueue
                .slice(0, 3)
                .map((i) => (i.order_number ? `#${i.order_number}` : i.transfer_number ? `${i.transfer_type} #${i.transfer_number}` : "Item"))
                .join(" · ")}
            />
          );
        }
        if (warnQueue.length > 0) {
          return (
            <ProgressiveAlertBanner
              level="warn"
              title={`Fila de conferência acima de 10 min (${warnQueue.length})`}
              detail="Priorize os pedidos mais antigos na mesa."
            />
          );
        }
        return null;
      })()}

      <div className="za-subtabs" role="tablist" aria-label="Visão da conferência">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "queue"}
          className={`za-subtab ${activeTab === "queue" ? "is-active" : ""}`}
          onClick={() => setActiveTab("queue")}
        >
          Fila ativa
          <span className="za-subtab-count">{waiting.length + inProgress.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "history"}
          className={`za-subtab ${activeTab === "history" ? "is-active" : ""}`}
          onClick={() => setActiveTab("history")}
        >
          Conferidos hoje
          <span className="za-subtab-count">{historyToday.length}</span>
        </button>
      </div>

      {activeTab === "queue" && (
        <>
          <section className="za-list-section">
            <div className="za-list-section-head">
              <span className="za-list-section-title">Em conferência</span>
              <span className="za-list-section-count">{inProgress.length}</span>
            </div>
            {inProgress.length === 0 ? (
              <div className="za-inline-empty">Nenhum pedido em conferência agora.</div>
            ) : (
              <div className="za-conf-list">
                {inProgress.map((item) => {
                  const mine = item.conference_started_by_code === loggedOperator.code;
                  const elapsed = item.conference_started_at
                    ? Math.round((now - new Date(item.conference_started_at).getTime()) / 1000)
                    : 0;
                  return (
                    <div key={item.id} className={`za-conf-row ${mine ? "is-mine" : ""}`}>
                      <span
                        className="za-conf-dot"
                        style={{ background: mine ? "var(--accent)" : "var(--warning)" }}
                        aria-hidden="true"
                      />
                      <div className="za-conf-body">
                        <div className="za-conf-primary">
                          {item.order_number && !item.transfer_type && (
                            <span className="za-conf-code">#{item.order_number}</span>
                          )}
                          {item.transfer_type && (
                            <span className="za-conf-code">
                              {item.transfer_type} {item.transfer_number && `#${item.transfer_number}`}
                            </span>
                          )}
                          {item.is_encaixe && <span className="za-ops-tag is-accent">Encaixe</span>}
                          {item.customer_name && (
                            <span className="za-conf-customer">{item.customer_name}</span>
                          )}
                        </div>
                        <div className="za-conf-meta">
                          <span>Separado por {item.separated_by_name}</span>
                          <span>·</span>
                          <span>
                            Conferindo há <strong className="za-mono">{waitingLabel(elapsed)}</strong>
                          </span>
                          {!mine && (
                            <>
                              <span>·</span>
                              <span>{item.conference_started_by_name}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="za-conf-actions">
                        {mine && (
                          <>
                            <button
                              className="za-action-btn is-ok"
                              onClick={() => openFinish(item)}
                              disabled={busy}
                            >
                              <IconCheck size={14} /> Finalizar
                            </button>
                            <button
                              className="za-action-btn is-danger"
                              onClick={() => openProblem(item)}
                              disabled={busy}
                            >
                              <IconAlertTriangle size={14} /> Problema
                            </button>
                          </>
                        )}
                        {isAdmin && (
                          <>
                            <button className="za-icon-btn" onClick={() => openAdminEdit(item)} title="Editar">
                              <IconEdit size={14} />
                            </button>
                            <button className="za-icon-btn" onClick={() => adminReset(item)} title="Voltar para aguardando">
                              <IconRotateCcw size={14} />
                            </button>
                            <button className="za-icon-btn is-danger" onClick={() => adminDelete(item)} title="Excluir">
                              <IconTrash size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="za-list-section">
            <div className="za-list-section-head">
              <span className="za-list-section-title">Aguardando conferência</span>
              <span className="za-list-section-count">{waiting.length}</span>
            </div>
            {loading ? (
              <div className="za-inline-empty">Carregando fila...</div>
            ) : waiting.length === 0 ? (
              <div className="za-inline-empty">Nenhum pedido aguardando. Mesa limpa.</div>
            ) : (
              <div className="za-conf-list">
                {waiting.map((item) => {
                  const seconds = waitingSeconds(item, now);
                  const color = waitingColor(seconds);
                  return (
                    <div key={item.id} className="za-conf-row">
                      <span className="za-conf-dot" style={{ background: color }} aria-hidden="true" />
                      <div className="za-conf-body">
                        <div className="za-conf-primary">
                          {item.order_number && !item.transfer_type && (
                            <span className="za-conf-code">#{item.order_number}</span>
                          )}
                          {item.transfer_type && (
                            <span className="za-conf-code">
                              {item.transfer_type}
                              {item.transfer_number && ` #${item.transfer_number}`}
                            </span>
                          )}
                          {item.is_encaixe && <span className="za-ops-tag is-accent">Encaixe</span>}
                          {item.transfer_urgent && <span className="za-ops-tag is-danger">Urgente</span>}
                          {item.customer_name && (
                            <span className="za-conf-customer">{item.customer_name}</span>
                          )}
                        </div>
                        <div className="za-conf-meta">
                          <span>Separado por {item.separated_by_name} às {fmtClock(item.separated_at)}</span>
                          <span>·</span>
                          <span>
                            Esperando há <strong className="za-mono" style={{ color }}>{waitingLabel(seconds)}</strong>
                          </span>
                        </div>
                      </div>
                      <div className="za-conf-actions">
                        <button
                          className="za-action-btn is-primary"
                          onClick={() => handleAssume(item)}
                          disabled={busy}
                        >
                          Assumir
                        </button>
                        {isAdmin && (
                          <>
                            <button className="za-icon-btn" onClick={() => openAdminEdit(item)} title="Editar">
                              <IconEdit size={14} />
                            </button>
                            <button className="za-icon-btn is-danger" onClick={() => adminDelete(item)} title="Excluir">
                              <IconTrash size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {activeTab === "history" && (
        <section className="za-list-section">
          {historyToday.length === 0 ? (
            <StateBlock
              variant="empty"
              title="Nada conferido hoje ainda"
              detail="Os pedidos e transferências finalizados na mesa aparecem aqui."
            />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table ui-responsive-table">
                <thead>
                  <tr>
                    <th>Pedido/Transf.</th><th>Cliente</th><th>Separado por</th><th>Conferido por</th><th>Horário</th><th>Duração</th><th>Status</th>
                    {isAdmin && <th style={{ width: 110 }}>Admin</th>}
                  </tr>
                </thead>
                <tbody>
                  {historyToday.map((h) => (
                    <tr key={h.id}>
                      <td data-label="Pedido/Transf." style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                        {h.is_encaixe && "ENC · "}
                        {h.transfer_type ? `${h.transfer_type} #${h.transfer_number || ""}` : h.order_number ? `#${h.order_number}` : "—"}
                      </td>
                      <td data-label="Cliente" style={{ fontFamily: "var(--font-display)", color: "var(--text-muted)" }}>{h.customer_name || "—"}</td>
                      <td data-label="Separado por" style={{ color: "var(--text-muted)" }}>{h.separated_by_name || "—"}</td>
                      <td data-label="Conferido por" style={{ color: "var(--text-muted)" }}>
                        <AuditStamp
                          actor={h.conference_finished_by_name}
                          at={h.conference_finished_at ? fmtClock(h.conference_finished_at) : ""}
                          prefix=""
                        />
                      </td>
                      <td data-label="Horário">{h.conference_finished_at ? fmtClock(h.conference_finished_at) : "—"}</td>
                      <td data-label="Duração">{h.duration_seconds ? fmtDuration(h.duration_seconds) : "—"}</td>
                      <td data-label="Status">
                        {h.status === "conferido" ? (
                          <StatusBadge status="done" label="Conferido" />
                        ) : (
                          <span title={h.problem_reason || ""}>
                            <StatusBadge status="divergence" label={h.problem_reason || "Divergência"} />
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td data-label="Admin" style={{ whiteSpace: "nowrap" }}>
                          <button className="za-icon-btn" style={{ marginRight: 4 }} onClick={() => openAdminEdit(h)} title="Editar">
                            <IconEdit size={12} />
                          </button>
                          <button className="za-icon-btn is-danger" onClick={() => adminDelete(h)} title="Excluir">
                            <IconTrash size={12} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {finishModal && (
        <div className="kiosk-modal-backdrop" onClick={() => !busy && setFinishModal(null)}>
          <div className="kiosk-modal" ref={modalRef} onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="kiosk-modal-header">
              <div>
                <div className="kiosk-modal-title">Finalizar conferência</div>
                <div className="kiosk-modal-sub">
                  {finishModal.order_number ? `Pedido #${finishModal.order_number}` : finishModal.transfer_type ? `${finishModal.transfer_type} #${finishModal.transfer_number}` : "Item"}
                  {finishModal.customer_name && ` · ${finishModal.customer_name}`}
                </div>
              </div>
              <button className="kiosk-modal-close" onClick={() => setFinishModal(null)} aria-label="Fechar">
                <IconX size={18} />
              </button>
            </div>

            <div className="kiosk-modal-body">
              <div className="kiosk-modal-section">
                <label className="kiosk-modal-label">Observação (opcional)</label>
                <textarea className="kiosk-field kiosk-field-textarea" placeholder="Ex: tudo certo, sem avarias" value={finishNote} onChange={(e) => setFinishNote(e.target.value)} rows={3} />
              </div>
            </div>

            <div className="kiosk-modal-footer">
              <button className="kiosk-btn kiosk-btn-secondary" onClick={() => setFinishModal(null)} disabled={busy}>Cancelar</button>
              <button className="kiosk-btn kiosk-btn-primary" style={{ background: "var(--ok)" }} onClick={confirmFinish} disabled={busy}>
                {busy ? "Salvando..." : "Confirmar conferência"}
              </button>
            </div>
          </div>
        </div>
      )}

      {problemModal && (
        <div className="kiosk-modal-backdrop" onClick={() => !busy && setProblemModal(null)}>
          <div className="kiosk-modal" ref={modalRef} onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
            <div className="kiosk-modal-header">
              <div>
                <div className="kiosk-modal-title" style={{ color: "var(--danger)", display: "flex", alignItems: "center", gap: 8 }}>
                  <IconAlertTriangle size={18} /> Reportar problema
                </div>
                <div className="kiosk-modal-sub">
                  {problemModal.order_number ? `Pedido #${problemModal.order_number}` : problemModal.transfer_type ? `${problemModal.transfer_type} #${problemModal.transfer_number}` : "Item"}
                </div>
              </div>
              <button className="kiosk-modal-close" onClick={() => setProblemModal(null)} aria-label="Fechar">
                <IconX size={18} />
              </button>
            </div>

            <div className="kiosk-modal-body">
              <div className="kiosk-modal-section">
                <label className="kiosk-modal-label">Motivo do problema *</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {["Falta produto", "Produto errado", "Avaria", "Quantidade errada", "Pedido incorreto"].map((r) => (
                    <button key={r} className={`quick-filter-btn ${problemReason === r ? "active" : ""}`} onClick={() => setProblemReason(r)} type="button">{r}</button>
                  ))}
                </div>
                <input className="kiosk-field" style={{ marginTop: 10 }} placeholder="Ou digite o motivo" value={problemReason} onChange={(e) => setProblemReason(e.target.value)} autoFocus />
              </div>

              <div className="kiosk-modal-section">
                <label className="kiosk-modal-label">Observação (opcional)</label>
                <textarea className="kiosk-field kiosk-field-textarea" placeholder="Detalhe o problema..." value={problemNote} onChange={(e) => setProblemNote(e.target.value)} rows={3} />
              </div>
            </div>

            <div className="kiosk-modal-footer">
              <button className="kiosk-btn kiosk-btn-secondary" onClick={() => setProblemModal(null)} disabled={busy}>Cancelar</button>
              <button className="kiosk-btn" style={{ background: "var(--danger)", color: "#fff", flex: 1 }} onClick={confirmProblem} disabled={busy || !problemReason.trim()}>
                {busy ? "Salvando..." : "Reportar problema"}
              </button>
            </div>
          </div>
        </div>
      )}

      {adminEdit && (
        <div className="kiosk-modal-backdrop" onClick={() => !busy && setAdminEdit(null)}>
          <div className="kiosk-modal" ref={modalRef} onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <div className="kiosk-modal-header">
              <div>
                <div className="kiosk-modal-title" style={{ color: "var(--danger)", display: "flex", alignItems: "center", gap: 8 }}>
                  <IconEdit size={18} /> Editar item (admin)
                </div>
                <div className="kiosk-modal-sub">Você está editando como admin</div>
              </div>
              <button className="kiosk-modal-close" onClick={() => setAdminEdit(null)} aria-label="Fechar">
                <IconX size={18} />
              </button>
            </div>

            <div className="kiosk-modal-body">
              <div className="schedule-modal-grid">
                <div>
                  <label className="schedule-modal-label">Status</label>
                  <select className="schedule-modal-field" value={adminEdit.status} onChange={(e) => setAdminEdit({ ...adminEdit, status: e.target.value })} disabled={busy}>
                    {CONFERENCE_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="schedule-modal-label">Nº pedido</label>
                  <input className="schedule-modal-field" value={adminEdit.order_number || ""} onChange={(e) => setAdminEdit({ ...adminEdit, order_number: e.target.value.replace(/\D/g, "") })} disabled={busy} />
                </div>
                <div className="schedule-modal-full">
                  <label className="schedule-modal-label">Cliente</label>
                  <input className="schedule-modal-field" value={adminEdit.customer_name || ""} onChange={(e) => setAdminEdit({ ...adminEdit, customer_name: e.target.value })} disabled={busy} />
                </div>
                <div>
                  <label className="schedule-modal-label">Tipo transferência</label>
                  <select className="schedule-modal-field" value={adminEdit.transfer_type || ""} onChange={(e) => setAdminEdit({ ...adminEdit, transfer_type: e.target.value || null })} disabled={busy}>
                    <option value="">—</option>
                    <option value="AP">AP</option>
                    <option value="ZN">ZN</option>
                  </select>
                </div>
                <div>
                  <label className="schedule-modal-label">Nº transferência</label>
                  <input className="schedule-modal-field" value={adminEdit.transfer_number || ""} onChange={(e) => setAdminEdit({ ...adminEdit, transfer_number: e.target.value.replace(/\D/g, "") })} disabled={busy} />
                </div>
                <div className="schedule-modal-full">
                  <label className="schedule-modal-label">Motivo do problema</label>
                  <input className="schedule-modal-field" value={adminEdit.problem_reason || ""} onChange={(e) => setAdminEdit({ ...adminEdit, problem_reason: e.target.value })} disabled={busy} />
                </div>
                <div className="schedule-modal-full">
                  <label className="schedule-modal-label">Observação</label>
                  <textarea className="schedule-modal-field" rows={2} style={{ resize: "none" }} value={adminEdit.note || ""} onChange={(e) => setAdminEdit({ ...adminEdit, note: e.target.value })} disabled={busy} />
                </div>
                <div className="schedule-modal-full" style={{ display: "flex", gap: 20 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                    <input type="checkbox" checked={!!adminEdit.is_encaixe} onChange={(e) => setAdminEdit({ ...adminEdit, is_encaixe: e.target.checked })} disabled={busy} />
                    Encaixe
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                    <input type="checkbox" checked={!!adminEdit.transfer_urgent} onChange={(e) => setAdminEdit({ ...adminEdit, transfer_urgent: e.target.checked })} disabled={busy} />
                    Transferência urgente
                  </label>
                </div>
              </div>
            </div>

            <div className="kiosk-modal-footer">
              <button className="kiosk-btn kiosk-btn-secondary" onClick={() => setAdminEdit(null)} disabled={busy}>Cancelar</button>
              <button className="kiosk-btn kiosk-btn-primary" onClick={saveAdminEdit} disabled={busy}>
                {busy ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}