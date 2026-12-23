import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { todayLocalISODate, shiftFor } from "../lib/format";
import {
  LUNCH_ALLOWED_MINUTES,
  isEligibleForLunch,
  computeExpectedEnd,
  evaluateActiveLunch,
  evaluateLunchReturn,
  fmtClockHM,
  fmtMinutesShort,
  fmtTimerHMS,
  timeInputToIso,
} from "../lib/lunchBreak";
import {
  isPushEnabled,
  requestPushPermission,
  notifyLateLunch,
} from "../lib/pushNotifications";
import {
  IconClock,
  IconAlertTriangle,
  IconCheck,
  IconDownload,
  IconSearch,
  IconVolume2,
  IconTrash,
  IconUsers,
} from "./Icons";

function playLunchAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 780;
    gain.gain.value = 0.16;
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    /* Web Audio bloqueado antes de interação */
  }
}

function nowTimeInput() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function LunchControl({
  operators = [],
  activeSessions = [],
  currentOperator = null,
  isAdmin = false,
}) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nowTs, setNowTs] = useState(() => Date.now());

  const [searchOp, setSearchOp] = useState("");
  const [scheduleFilter, setScheduleFilter] = useState("all");
  const [historyDate, setHistoryDate] = useState(() => todayLocalISODate());
  const [historyRange, setHistoryRange] = useState("today"); // "today" | "7d" | "month"
  const [historyStatus, setHistoryStatus] = useState("all");

  // Modal de ajuste manual (saída ou retorno retroativo + observação)
  const [manualModal, setManualModal] = useState(null); // { mode: "start"|"end", operator?, record? }
  const [manualTime, setManualTime] = useState(() => nowTimeInput());
  const [manualNotes, setManualNotes] = useState("");

  // Feedback imediato após lançar saída ou retorno
  const [feedback, setFeedback] = useState(null); // { tone: "ok"|"warn"|"danger", title, detail }
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem("aponta_lunch_sound") !== "0";
    } catch {
      return true;
    }
  });
  const [pushReady, setPushReady] = useState(() => isPushEnabled());

  const alertedIdsRef = useRef(new Set());
  const leaderName = currentOperator?.name || (isAdmin ? "Administrador" : "Líder");

  // Atualiza cronômetros a cada segundo
  useEffect(() => {
    const iv = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const today = todayLocalISODate();
      let fromDate = today;
      if (historyRange === "7d") {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        fromDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      } else if (historyRange === "month") {
        const d = new Date();
        fromDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
      } else {
        fromDate = historyDate || today;
      }

      const { data, error } = await supabase
        .from("lunch_breaks")
        .select("*")
        .or(`status.eq.in_progress,work_date.gte.${fromDate}`)
        .order("start_time", { ascending: false })
        .limit(400);

      if (error) throw error;
      setRecords(data || []);
    } catch (err) {
      setFeedback({
        tone: "danger",
        title: "Erro ao carregar controle de almoço",
        detail: err?.message || "Verifique sua conexão com o banco.",
      });
    } finally {
      setLoading(false);
    }
  }, [historyDate, historyRange]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  // Atualização em tempo real se outro líder lançar em outro computador
  useEffect(() => {
    const channel = supabase
      .channel("lunch-breaks-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lunch_breaks" },
        () => {
          loadRecords();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadRecords]);

  // Apenas colaboradores de jornada integral entram na regra de 1h16 (meio período fica fora)
  const eligibleOperators = useMemo(
    () => (operators || []).filter((o) => isEligibleForLunch(o)),
    [operators]
  );

  const partTimeCount = useMemo(
    () => (operators || []).filter((o) => o.active !== false && !isEligibleForLunch(o)).length,
    [operators]
  );

  const activeLunches = useMemo(
    () =>
      records
        .filter((r) => r.status === "in_progress")
        .map((r) => ({ ...r, live: evaluateActiveLunch(r, nowTs) }))
        .sort((a, b) => b.live.elapsedSec - a.live.elapsedSec),
    [records, nowTs]
  );

  // Dispara alerta sonoro + notificação no navegador assim que qualquer operador passa de 1h16
  useEffect(() => {
    for (const item of activeLunches) {
      if (item.live.isOverdue && !alertedIdsRef.current.has(item.id)) {
        alertedIdsRef.current.add(item.id);
        if (soundEnabled) playLunchAlertBeep();
        notifyLateLunch(item, item.live.exceededSec);
      }
    }
  }, [activeLunches, soundEnabled]);

  const activeLunchCodes = useMemo(
    () => new Set(activeLunches.map((r) => String(r.operator_code))),
    [activeLunches]
  );

  const activeKioskByCode = useMemo(() => {
    const map = {};
    for (const s of activeSessions || []) {
      map[String(s.operator_code)] = s.activity || "Atividade ativa";
    }
    return map;
  }, [activeSessions]);

  const todayStr = todayLocalISODate();

  const completedTodayCodes = useMemo(() => {
    const set = new Set();
    for (const r of records) {
      if (r.work_date === todayStr && r.status !== "in_progress") {
        set.add(String(r.operator_code));
      }
    }
    return set;
  }, [records, todayStr]);

  const availableOperators = useMemo(() => {
    const q = searchOp.trim().toLowerCase();
    return eligibleOperators
      .filter((op) => !activeLunchCodes.has(String(op.code)))
      .filter((op) => {
        if (scheduleFilter !== "all") {
          const sched = String(op.schedule || "").toLowerCase();
          if (!sched.includes(scheduleFilter)) return false;
        }
        if (!q) return true;
        return (
          String(op.name || "").toLowerCase().includes(q) ||
          String(op.code || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aDone = completedTodayCodes.has(String(a.code)) ? 1 : 0;
        const bDone = completedTodayCodes.has(String(b.code)) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
  }, [eligibleOperators, activeLunchCodes, scheduleFilter, searchOp, completedTodayCodes]);

  const historyRecords = useMemo(() => {
    return records.filter((r) => {
      if (r.status === "in_progress") return false;
      if (historyRange === "today" && r.work_date !== (historyDate || todayStr)) return false;
      if (historyStatus !== "all" && r.status !== historyStatus) return false;
      return true;
    });
  }, [records, historyRange, historyDate, todayStr, historyStatus]);

  const overdueCount = activeLunches.filter((a) => a.live.isOverdue).length;
  const completedTodayCount = records.filter(
    (r) => r.work_date === todayStr && r.status !== "in_progress"
  ).length;

  // Ranking de quem mais excedeu no período selecionado
  const exceededRanking = useMemo(() => {
    const map = {};
    for (const r of historyRecords) {
      if (r.status !== "exceeded" || !r.exceeded_seconds) continue;
      const key = String(r.operator_code);
      if (!map[key]) {
        map[key] = {
          code: key,
          name: r.operator_name,
          count: 0,
          totalExceededSec: 0,
        };
      }
      map[key].count += 1;
      map[key].totalExceededSec += Number(r.exceeded_seconds) || 0;
    }
    return Object.values(map).sort((a, b) => b.totalExceededSec - a.totalExceededSec);
  }, [historyRecords]);

  async function startLunch(op, customIso = null, notes = "") {
    const startIso = customIso || new Date().toISOString();
    const expectedIso = computeExpectedEnd(startIso, LUNCH_ALLOWED_MINUTES);
    const workDate = todayLocalISODate();

    const row = {
      operator_code: String(op.code),
      operator_name: op.name,
      shift: op.shift || shiftFor(new Date(startIso)),
      work_date: workDate,
      start_time: startIso,
      expected_end_time: expectedIso,
      allowed_minutes: LUNCH_ALLOWED_MINUTES,
      status: "in_progress",
      notes: notes.trim() || null,
      started_by: leaderName,
      adjusted_manually: Boolean(customIso),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("lunch_breaks")
      .insert(row)
      .select("*")
      .single();

    if (error) {
      setFeedback({ tone: "danger", title: "Não foi possível registrar saída", detail: error.message });
      return;
    }

    setRecords((prev) => [data, ...prev]);
    setFeedback({
      tone: "ok",
      title: `Saída registrada: ${op.name}`,
      detail: `Saiu às ${fmtClockHM(startIso)} — retorno limite às ${fmtClockHM(expectedIso)} (1h16 exatos).`,
    });
  }

  async function finishLunch(record, customEndIso = null, extraNote = "") {
    const endIso = customEndIso || new Date().toISOString();
    const result = evaluateLunchReturn(
      record.start_time,
      endIso,
      record.allowed_minutes || LUNCH_ALLOWED_MINUTES
    );

    const mergedNotes = [record.notes, extraNote.trim()].filter(Boolean).join(" | ") || null;

    const { data, error } = await supabase
      .from("lunch_breaks")
      .update({
        end_time: endIso,
        duration_seconds: result.durationSeconds,
        exceeded_seconds: result.exceededSeconds,
        status: result.status,
        notes: mergedNotes,
        ended_by: leaderName,
        adjusted_manually: record.adjusted_manually || Boolean(customEndIso),
        updated_at: new Date().toISOString(),
      })
      .eq("id", record.id)
      .select("*")
      .single();

    if (error) {
      setFeedback({ tone: "danger", title: "Erro ao registrar retorno", detail: error.message });
      return;
    }

    alertedIdsRef.current.delete(record.id);
    setRecords((prev) => prev.map((r) => (r.id === record.id ? data : r)));

    const tone =
      result.status === "exceeded"
        ? "danger"
        : result.status === "early"
        ? "warn"
        : "ok";

    setFeedback({
      tone,
      title: `${record.operator_name}: ${result.headline}`,
      detail: `${result.detail} (Saída ${fmtClockHM(record.start_time)} · Retorno ${fmtClockHM(endIso)})`,
    });
  }

  async function handleDeleteRecord(record) {
    if (!isAdmin) return;
    const { error } = await supabase.from("lunch_breaks").delete().eq("id", record.id);
    if (!error) {
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
    }
  }

  async function handleEnableNotifications() {
    const granted = await requestPushPermission();
    setPushReady(granted || isPushEnabled());
    if (soundEnabled) playLunchAlertBeep();
    setFeedback({
      tone: granted ? "ok" : "warn",
      title: granted ? "Notificações ativadas" : "Permissão não concedida pelo navegador",
      detail: granted
        ? "Você será avisado automaticamente se algum funcionário ultrapassar 1h16."
        : "O alerta visual e sonoro na tela continua funcionando normalmente.",
    });
  }

  function toggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem("aponta_lunch_sound", next ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (next) playLunchAlertBeep();
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualModal) return;
    const iso = timeInputToIso(manualTime, manualModal.record?.work_date || todayStr);
    if (manualModal.mode === "start" && manualModal.operator) {
      startLunch(manualModal.operator, iso, manualNotes);
    } else if (manualModal.mode === "end" && manualModal.record) {
      finishLunch(manualModal.record, iso, manualNotes);
    }
    setManualModal(null);
    setManualNotes("");
  }

  function exportCsv() {
    if (historyRecords.length === 0) return;
    const headers = [
      "Data",
      "Código",
      "Funcionário",
      "Turno",
      "Saída",
      "Limite (1h16)",
      "Retorno",
      "Duração",
      "Excedido (min)",
      "Status",
      "Lançado por",
      "Observação",
    ];
    const rows = historyRecords.map((r) => {
      const stLabel =
        r.status === "exceeded"
          ? "Excedido"
          : r.status === "early"
          ? "Retorno antecipado"
          : "No horário";
      return [
        r.work_date,
        r.operator_code,
        r.operator_name,
        r.shift || "",
        fmtClockHM(r.start_time),
        fmtClockHM(r.expected_end_time),
        fmtClockHM(r.end_time),
        fmtMinutesShort(r.duration_seconds || 0),
        r.exceeded_seconds > 0 ? Math.ceil(r.exceeded_seconds / 60) : 0,
        stLabel,
        r.ended_by || r.started_by || "",
        (r.notes || "").replace(/;/g, ","),
      ].join(";");
    });
    const csv = "\uFEFF" + [headers.join(";"), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `controle-almoco-${todayStr}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  return (
    <div className="lunch-hub anim-fade-up">
      {/* Cabeçalho */}
      <div className="card lunch-header">
        <div>
          <h1 className="lunch-title">Controle de Almoço (1h16 sem tolerância)</h1>
          <p className="lunch-sub">
            Registre a saída quando o colaborador avisar. O sistema acompanha o limite exato de 76
            minutos e notifica automaticamente em caso de atraso.
          </p>
        </div>

        <div className="lunch-header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={toggleSound}
          >
            <IconVolume2 size={14} />
            <span>{soundEnabled ? "Som ativado" : "Som silenciado"}</span>
          </button>

          {!pushReady && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleEnableNotifications}
            >
              <IconAlertTriangle size={14} />
              <span>Ativar notificações</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={exportCsv}
            disabled={historyRecords.length === 0}
          >
            <IconDownload size={14} />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Feedback imediato ao registrar saída ou retorno */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`card lunch-feedback is-${feedback.tone}`}
        >
          <div>
            <strong>{feedback.title}</strong>
            <p>{feedback.detail}</p>
          </div>
          <button
            type="button"
            className="btn-small"
            onClick={() => setFeedback(null)}
          >
            Fechar
          </button>
        </div>
      )}

      {/* Resumo de lotação e status */}
      <div className="lunch-kpi-grid">
        <div className="card lunch-kpi">
          <span className="lunch-kpi-label">No almoço agora</span>
          <strong className="lunch-kpi-val is-cyan">{activeLunches.length}</strong>
        </div>
        <div className="card lunch-kpi">
          <span className="lunch-kpi-label">Integral no piso</span>
          <strong className="lunch-kpi-val">
            {Math.max(0, eligibleOperators.length - activeLunches.length)}
          </strong>
        </div>
        <div className="card lunch-kpi">
          <span className="lunch-kpi-label">Excedidos agora</span>
          <strong className={`lunch-kpi-val ${overdueCount > 0 ? "is-danger" : "is-ok"}`}>
            {overdueCount}
          </strong>
        </div>
        <div className="card lunch-kpi">
          <span className="lunch-kpi-label">Retornos registrados hoje</span>
          <strong className="lunch-kpi-val is-ok">{completedTodayCount}</strong>
        </div>
      </div>

      {/* SEÇÃO 1: EM ALMOÇO AGORA */}
      <section className="card lunch-section">
        <div className="lunch-section-head">
          <h2>
            <IconClock size={17} />
            <span>Em almoço agora ({activeLunches.length})</span>
          </h2>
          <span className="lunch-section-note">Limite exato: 1h16 (76 min)</span>
        </div>

        {activeLunches.length === 0 ? (
          <p className="lunch-empty">
            Nenhum colaborador em intervalo de almoço neste momento.
          </p>
        ) : (
          <div className="lunch-active-grid">
            {activeLunches.map((item) => {
              const { live } = item;
              return (
                <article
                  key={item.id}
                  className={`lunch-active-card is-${live.state}`}
                >
                  <div className="lunch-active-top">
                    <div>
                      <strong>{item.operator_name}</strong>
                      <span className="lunch-code">#{item.operator_code}</span>
                    </div>
                    <span className={`lunch-pill is-${live.state}`}>
                      {live.isOverdue
                        ? `Excedeu +${fmtMinutesShort(live.exceededSec)}`
                        : live.isWarning
                        ? `Faltam ${fmtMinutesShort(live.remainingSec)}`
                        : "No horário"}
                    </span>
                  </div>

                  <div className="lunch-timer-row">
                    <div>
                      <span className="lunch-meta-lbl">Decorrido</span>
                      <div className="lunch-timer-val">{fmtTimerHMS(live.elapsedSec)}</div>
                    </div>
                    <div className="lunch-timer-right">
                      <span className="lunch-meta-lbl">
                        Saída {fmtClockHM(item.start_time)} · Volta até{" "}
                        <strong>{fmtClockHM(item.expected_end_time)}</strong>
                      </span>
                      <div className="lunch-timer-sub">
                        {live.isOverdue
                          ? `Atraso de ${fmtTimerHMS(live.exceededSec)}`
                          : `Restam ${fmtTimerHMS(live.remainingSec)}`}
                      </div>
                    </div>
                  </div>

                  <div className="lunch-progress">
                    <div
                      className={`lunch-progress-fill is-${live.state}`}
                      style={{ width: `${live.progressPct}%` }}
                    />
                  </div>

                  {item.notes && <div className="lunch-note-inline">{item.notes}</div>}

                  <div className="lunch-card-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => finishLunch(item)}
                    >
                      <IconCheck size={14} />
                      <span>Registrar retorno agora</span>
                    </button>
                    <button
                      type="button"
                      className="btn-small"
                      onClick={() => {
                        setManualTime(nowTimeInput());
                        setManualNotes("");
                        setManualModal({ mode: "end", record: item });
                      }}
                    >
                      Ajustar horário
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SEÇÃO 2: DAR SAÍDA PARA O ALMOÇO */}
      <section className="card lunch-section">
        <div className="lunch-section-head">
          <h2>
            <IconUsers size={17} />
            <span>Registrar saída para o almoço (Integral · {eligibleOperators.length})</span>
          </h2>

          <div className="lunch-controls-row">
            {partTimeCount > 0 && (
              <span className="lunch-section-note">
                {partTimeCount} meio período fora da regra
              </span>
            )}
            <div className="lunch-filter-pills">
              {[
                { id: "all", label: "Todos Integral" },
                { id: "07h", label: "07h / 17h" },
                { id: "08h", label: "08h / 18h" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`quick-filter-btn ${scheduleFilter === s.id ? "active" : ""}`}
                  onClick={() => setScheduleFilter(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <label className="lunch-search" htmlFor="lunch-op-search">
              <IconSearch size={14} />
              <input
                id="lunch-op-search"
                type="text"
                placeholder="Buscar colaborador ou código…"
                value={searchOp}
                onChange={(e) => setSearchOp(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="lunch-op-grid">
          {availableOperators.map((op) => {
            const doneToday = completedTodayCodes.has(String(op.code));
            const openActivity = activeKioskByCode[String(op.code)];
            return (
              <div key={op.code} className={`lunch-op-card ${doneToday ? "is-done" : ""}`}>
                <div className="lunch-op-info">
                  <div className="lunch-op-name">
                    <strong>{op.name}</strong>
                    <span className="lunch-code">#{op.code}</span>
                  </div>
                  {(op.job_title || op.schedule) && (
                    <div className="lunch-row-note">
                      {[op.job_title, op.schedule, op.shift].filter(Boolean).join(" · ")}
                    </div>
                  )}
                  <div className="lunch-op-tags">
                    {doneToday && <span className="lunch-tag is-ok">Já almoçou hoje</span>}
                    {openActivity && (
                      <span className="lunch-tag is-warn">
                        Atividade aberta: {openActivity}
                      </span>
                    )}
                  </div>
                </div>

                <div className="lunch-op-btns">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => startLunch(op)}
                  >
                    Iniciar almoço
                  </button>
                  <button
                    type="button"
                    className="btn-small"
                    onClick={() => {
                      setManualTime(nowTimeInput());
                      setManualNotes("");
                      setManualModal({ mode: "start", operator: op });
                    }}
                  >
                    Outro horário
                  </button>
                </div>
              </div>
            );
          })}
          {availableOperators.length === 0 && (
            <p className="lunch-empty">Nenhum colaborador disponível neste filtro.</p>
          )}
        </div>
      </section>

      {/* SEÇÃO 3: HISTÓRICO & RANKING DE EXCEDENTES */}
      <div className="lunch-bottom-grid">
        <section className="card lunch-section">
          <div className="lunch-section-head">
            <h2>Histórico de intervalos ({historyRecords.length})</h2>
            <div className="lunch-controls-row">
              <div className="lunch-filter-pills">
                {[
                  { id: "today", label: "Dia" },
                  { id: "7d", label: "7 dias" },
                  { id: "month", label: "Este mês" },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`quick-filter-btn ${historyRange === r.id ? "active" : ""}`}
                    onClick={() => setHistoryRange(r.id)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              {historyRange === "today" && (
                <input
                  type="date"
                  className="field lunch-date-input"
                  aria-label="Selecionar data do histórico"
                  value={historyDate}
                  onChange={(e) => setHistoryDate(e.target.value)}
                />
              )}

              <select
                className="field lunch-status-select"
                aria-label="Filtrar por status do intervalo"
                value={historyStatus}
                onChange={(e) => setHistoryStatus(e.target.value)}
              >
                <option value="all">Todos os status</option>
                <option value="exceeded">Somente excedidos</option>
                <option value="on_time">No horário</option>
                <option value="early">Retorno antecipado</option>
              </select>
            </div>
          </div>

          {loading ? (
            <p className="lunch-empty">Carregando registros…</p>
          ) : historyRecords.length === 0 ? (
            <p className="lunch-empty">Nenhum intervalo finalizado neste período.</p>
          ) : (
            <div className="lunch-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Data</th>
                    <th>Saída</th>
                    <th>Retorno</th>
                    <th>Duração</th>
                    <th>Status</th>
                    {isAdmin && <th>Ação</th>}
                  </tr>
                </thead>
                <tbody>
                  {historyRecords.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <strong>{r.operator_name}</strong>
                        <span className="lunch-code"> #{r.operator_code}</span>
                        {r.notes && <div className="lunch-row-note">{r.notes}</div>}
                      </td>
                      <td>{r.work_date}</td>
                      <td className="lunch-mono">{fmtClockHM(r.start_time)}</td>
                      <td className="lunch-mono">{fmtClockHM(r.end_time)}</td>
                      <td className="lunch-mono">
                        <strong>{fmtMinutesShort(r.duration_seconds || 0)}</strong>
                      </td>
                      <td>
                        {r.status === "exceeded" ? (
                          <span className="lunch-pill is-overdue">
                            Excedeu +{Math.ceil((r.exceeded_seconds || 0) / 60)} min
                          </span>
                        ) : r.status === "early" ? (
                          <span className="lunch-pill is-warning">
                            Antecipado (&lt; 1h)
                          </span>
                        ) : (
                          <span className="lunch-pill is-ok">No horário</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td>
                          <button
                            type="button"
                            className="btn-small"
                            aria-label={`Remover registro de ${r.operator_name}`}
                            onClick={() => handleDeleteRecord(r)}
                          >
                            <IconTrash size={13} />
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

        {/* Ranking de recorrência de excedentes */}
        <aside className="card lunch-section">
          <div className="lunch-section-head">
            <h2>Excedentes no período</h2>
          </div>

          {exceededRanking.length === 0 ? (
            <p className="lunch-empty">
              Nenhum atraso registrado neste período. Toda a equipe cumpriu 1h16.
            </p>
          ) : (
            <div className="lunch-rank-list">
              {exceededRanking.map((item) => (
                <div key={item.code} className="lunch-rank-row">
                  <div>
                    <strong>{item.name}</strong>
                    <div className="lunch-row-note">
                      {item.count} {item.count === 1 ? "ocorrência" : "ocorrências"}
                    </div>
                  </div>
                  <span className="lunch-pill is-overdue">
                    +{Math.ceil(item.totalExceededSec / 60)} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Modal de ajuste de horário / observação */}
      {manualModal && (
        <div
          className="br-modal-backdrop"
          onClick={() => setManualModal(null)}
        >
          <div
            className="card lunch-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>
              {manualModal.mode === "start"
                ? `Ajustar saída: ${manualModal.operator?.name}`
                : `Ajustar retorno: ${manualModal.record?.operator_name}`}
            </h3>
            <p className="lunch-sub">
              Informe o horário real em que o colaborador avisou.
            </p>

            <form onSubmit={handleManualSubmit} className="lunch-modal-form">
              <div>
                <label htmlFor="lunch-manual-time">Horário real</label>
                <input
                  id="lunch-manual-time"
                  type="time"
                  className="field"
                  required
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="lunch-manual-notes">Observação (opcional)</label>
                <input
                  id="lunch-manual-notes"
                  type="text"
                  className="field"
                  placeholder="Ex.: avisou na doca, lançamento posterior…"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                />
              </div>

              <div className="lunch-modal-actions">
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => setManualModal(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {manualModal.mode === "start" ? "Confirmar saída" : "Confirmar retorno"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
