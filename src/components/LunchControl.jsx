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
import { useToast } from "../context/ToastContext";
import { StatusBadge, StateBlock, AuditStamp, ProgressiveAlertBanner } from "./ui/StateBlock";
import {
  IconAlertTriangle,
  IconCheck,
  IconDownload,
  IconSearch,
  IconVolume2,
  IconTrash,
  IconPlus,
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
  const { confirm } = useToast();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nowTs, setNowTs] = useState(() => Date.now());

  const [searchOp, setSearchOp] = useState("");
  const [lunchView, setLunchView] = useState("live"); // "live" | "history"
  const [scheduleFilter, setScheduleFilter] = useState("all");
  const [historyDate, setHistoryDate] = useState(() => todayLocalISODate());
  const [historyRange, setHistoryRange] = useState("today"); // "today" | "7d" | "month"
  const [historyStatus, setHistoryStatus] = useState("all");

  // Modal de ajuste manual (saída ou retorno retroativo + observação)
  const [manualModal, setManualModal] = useState(null); // { mode: "start"|"end", operator?, record? }
  const [manualTime, setManualTime] = useState(() => nowTimeInput());
  const [manualNotes, setManualNotes] = useState("");

  // Modal de lançamento manual completo (escolher funcionário, data, saída e opcional retorno)
  const [fullManualOpen, setFullManualOpen] = useState(false);
  const [manualOpCode, setManualOpCode] = useState("");
  const [manualDate, setManualDate] = useState(() => todayLocalISODate());
  const [manualStartTime, setManualStartTime] = useState(() => nowTimeInput());
  const [manualHasReturned, setManualHasReturned] = useState(false);
  const [manualEndTime, setManualEndTime] = useState(() => nowTimeInput());
  const [manualFullNotes, setManualFullNotes] = useState("");
  const [manualFormError, setManualFormError] = useState("");
  const [submittingManual, setSubmittingManual] = useState(false);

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

  const partTimeOperators = useMemo(
    () => (operators || []).filter((o) => o.active !== false && !isEligibleForLunch(o)),
    [operators]
  );

  const partTimeCount = partTimeOperators.length;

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
  const nearLimitLunches = activeLunches.filter(
    (a) => !a.live.isOverdue && a.live.remainingSec > 0 && a.live.remainingSec <= 300
  );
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
    const ok = await confirm({
      title: `Excluir intervalo de ${record.operator_name}?`,
      detail: `Registro de ${record.work_date} (${fmtClockHM(record.start_time)} – ${fmtClockHM(record.end_time)}). Esta ação não pode ser desfeita.`,
      confirmLabel: "Excluir registro",
      cancelLabel: "Cancelar",
      tone: "danger",
    });
    if (!ok) return;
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

  function openFullManualModal() {
    const firstAvailable =
      eligibleOperators.find((op) => !activeLunchCodes.has(String(op.code))) ||
      eligibleOperators[0] ||
      partTimeOperators[0];
    setManualOpCode(firstAvailable ? String(firstAvailable.code) : "");
    setManualDate(todayLocalISODate());
    setManualStartTime(nowTimeInput());
    setManualHasReturned(false);
    setManualEndTime(nowTimeInput());
    setManualFullNotes("");
    setManualFormError("");
    setFullManualOpen(true);
  }

  const fullManualPreview = useMemo(() => {
    if (!fullManualOpen || !manualStartTime || !manualDate) return null;
    const startIso = timeInputToIso(manualStartTime, manualDate);
    if (!startIso) return null;
    const expectedIso = computeExpectedEnd(startIso, LUNCH_ALLOWED_MINUTES);
    if (!manualHasReturned) {
      return {
        mode: "in_progress",
        tone: "ok",
        headline: `Limite de retorno: ${fmtClockHM(expectedIso)}`,
        detail: `Saída às ${fmtClockHM(startIso)} · 1h16 exatos sem tolerância.`,
      };
    }
    if (!manualEndTime) return null;
    const endIso = timeInputToIso(manualEndTime, manualDate);
    if (!endIso || new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      return {
        mode: "invalid",
        tone: "danger",
        headline: "Horário de retorno inválido",
        detail: "O horário de retorno precisa ser posterior ao horário de saída.",
      };
    }
    const res = evaluateLunchReturn(startIso, endIso, LUNCH_ALLOWED_MINUTES);
    return {
      mode: "completed",
      tone: res.status === "exceeded" ? "danger" : res.status === "early" ? "warn" : "ok",
      headline: res.headline,
      detail: `${res.detail} (Saída ${fmtClockHM(startIso)} · Retorno ${fmtClockHM(endIso)})`,
    };
  }, [fullManualOpen, manualDate, manualStartTime, manualHasReturned, manualEndTime]);

  async function handleFullManualSubmit(e) {
    e.preventDefault();
    setManualFormError("");

    const op = (operators || []).find((o) => String(o.code) === String(manualOpCode));
    if (!op) {
      setManualFormError("Selecione um funcionário para lançar o almoço.");
      return;
    }

    const workDate = manualDate || todayLocalISODate();
    const startIso = timeInputToIso(manualStartTime, workDate);
    if (!startIso) {
      setManualFormError("Informe um horário de saída válido.");
      return;
    }

    if (!manualHasReturned && activeLunchCodes.has(String(op.code))) {
      setManualFormError(
        `${op.name} já está com almoço em andamento. Finalize o atual ou marque "Já retornou do almoço".`
      );
      return;
    }

    const expectedIso = computeExpectedEnd(startIso, LUNCH_ALLOWED_MINUTES);
    const notesClean = manualFullNotes.trim() || null;

    setSubmittingManual(true);
    try {
      if (!manualHasReturned) {
        const row = {
          operator_code: String(op.code),
          operator_name: op.name,
          shift: op.shift || shiftFor(new Date(startIso)),
          work_date: workDate,
          start_time: startIso,
          expected_end_time: expectedIso,
          allowed_minutes: LUNCH_ALLOWED_MINUTES,
          status: "in_progress",
          notes: notesClean,
          started_by: leaderName,
          adjusted_manually: true,
          updated_at: new Date().toISOString(),
        };

        const { data, error } = await supabase
          .from("lunch_breaks")
          .insert(row)
          .select("*")
          .single();

        if (error) {
          setManualFormError(error.message);
          return;
        }

        setRecords((prev) => [data, ...prev]);
        setFeedback({
          tone: "ok",
          title: `Almoço lançado manualmente: ${op.name}`,
          detail: `Saiu às ${fmtClockHM(startIso)} — retorno limite às ${fmtClockHM(expectedIso)} (1h16 exatos).`,
        });
      } else {
        const endIso = timeInputToIso(manualEndTime, workDate);
        if (!endIso || new Date(endIso).getTime() <= new Date(startIso).getTime()) {
          setManualFormError("O horário de retorno precisa ser posterior ao horário de saída.");
          return;
        }

        const result = evaluateLunchReturn(startIso, endIso, LUNCH_ALLOWED_MINUTES);
        const row = {
          operator_code: String(op.code),
          operator_name: op.name,
          shift: op.shift || shiftFor(new Date(startIso)),
          work_date: workDate,
          start_time: startIso,
          expected_end_time: expectedIso,
          end_time: endIso,
          allowed_minutes: LUNCH_ALLOWED_MINUTES,
          duration_seconds: result.durationSeconds,
          exceeded_seconds: result.exceededSeconds,
          status: result.status,
          notes: notesClean,
          started_by: leaderName,
          ended_by: leaderName,
          adjusted_manually: true,
          updated_at: new Date().toISOString(),
        };

        const { data, error } = await supabase
          .from("lunch_breaks")
          .insert(row)
          .select("*")
          .single();

        if (error) {
          setManualFormError(error.message);
          return;
        }

        setRecords((prev) => [data, ...prev]);
        const tone =
          result.status === "exceeded"
            ? "danger"
            : result.status === "early"
            ? "warn"
            : "ok";
        setFeedback({
          tone,
          title: `${op.name} (lançamento manual): ${result.headline}`,
          detail: `${result.detail} (Saída ${fmtClockHM(startIso)} · Retorno ${fmtClockHM(endIso)})`,
        });
      }

      setFullManualOpen(false);
    } finally {
      setSubmittingManual(false);
    }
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
    <div className="za-ops-page lunch-hub">
      <header className="za-ops-head">
        <div className="za-ops-head-left">
          <h1 className="za-ops-title">Controle de Almoço</h1>
          <span className="za-ops-tag">1h16 · sem tolerância</span>
        </div>

        <div className="za-ops-head-right">
          <button
            type="button"
            className="za-action-btn is-primary"
            onClick={openFullManualModal}
          >
            <IconPlus size={14} />
            <span>Lançar manual</span>
          </button>

          <button
            type="button"
            className="za-ops-pill"
            onClick={toggleSound}
            title={soundEnabled ? "Silenciar alerta sonoro" : "Ativar alerta sonoro"}
            aria-label={soundEnabled ? "Som ativado" : "Som silenciado"}
          >
            <IconVolume2 size={13} />
            <span>{soundEnabled ? "Som" : "Mudo"}</span>
          </button>

          {!pushReady && (
            <button
              type="button"
              className="za-ops-pill"
              onClick={handleEnableNotifications}
            >
              <IconAlertTriangle size={13} />
              <span>Alertas</span>
            </button>
          )}

          {lunchView === "history" && (
            <button
              type="button"
              className="za-ops-pill"
              onClick={exportCsv}
              disabled={historyRecords.length === 0}
            >
              <IconDownload size={13} />
              <span>CSV</span>
            </button>
          )}
        </div>
      </header>

      <div className="za-ops-telemetry">
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">No almoço</span>
          <strong className="za-ops-metric-val is-accent">{activeLunches.length}</strong>
        </div>
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Excedidos</span>
          <strong className={`za-ops-metric-val ${overdueCount > 0 ? "is-danger" : ""}`}>
            {overdueCount}
          </strong>
        </div>
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Finalizados hoje</span>
          <strong className="za-ops-metric-val is-ok">{completedTodayCount}</strong>
        </div>
        <div className="za-ops-metric">
          <span className="za-ops-metric-lbl">Equipe na regra</span>
          <strong className="za-ops-metric-val">{eligibleOperators.length}</strong>
        </div>
      </div>

      <div className="za-subtabs" role="tablist" aria-label="Visão do controle de almoço">
        <button
          type="button"
          role="tab"
          aria-selected={lunchView === "live"}
          className={`za-subtab ${lunchView === "live" ? "is-active" : ""}`}
          onClick={() => setLunchView("live")}
        >
          Ao vivo
          <span className="za-subtab-count">{activeLunches.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={lunchView === "history"}
          className={`za-subtab ${lunchView === "history" ? "is-active" : ""}`}
          onClick={() => setLunchView("history")}
        >
          Histórico
          <span className="za-subtab-count">{historyRecords.length}</span>
        </button>
      </div>

      {/* Alerta progressivo: crítico fixo no topo (>1h16) ou aviso discreto faltando <= 5 min */}
      {overdueCount > 0 && (
        <ProgressiveAlertBanner
          level="critical"
          title={`Almoço excedido (${overdueCount})`}
          detail={activeLunches
            .filter((a) => a.live.isOverdue)
            .map((a) => `${a.operator_name} (+${Math.ceil(a.live.exceededSec / 60)} min)`)
            .join(" · ")}
        />
      )}
      {overdueCount === 0 && nearLimitLunches.length > 0 && (
        <ProgressiveAlertBanner
          level="warn"
          title="Retorno de almoço em até 5 min"
          detail={nearLimitLunches
            .map((a) => `${a.operator_name} (faltam ${Math.ceil(a.live.remainingSec / 60)} min)`)
            .join(" · ")}
        />
      )}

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
            className="za-ops-pill"
            onClick={() => setFeedback(null)}
          >
            Fechar
          </button>
        </div>
      )}

      {/* SEÇÃO 1 E 2: AO VIVO */}
      {lunchView === "live" && (
      <>
      <section className="za-list-section">
        <div className="za-list-section-head">
          <span className="za-list-section-title">Em almoço agora</span>
          <span className="za-list-section-count">{activeLunches.length} · limite 76 min</span>
        </div>

        {activeLunches.length === 0 ? (
          <div className="za-inline-empty">
            Nenhum colaborador em intervalo de almoço neste momento.
          </div>
        ) : (
          <div className="za-lunch-list">
            {activeLunches.map((item) => {
              const { live } = item;
              return (
                <article
                  key={item.id}
                  className={`za-lunch-row is-${live.state}`}
                >
                  <span className={`za-lunch-dot is-${live.state}`} aria-hidden="true" />
                  <div className="za-lunch-main">
                    <div className="za-lunch-top">
                      <strong className="za-lunch-name">{item.operator_name}</strong>
                      <span className="za-ops-mono-muted">#{item.operator_code}</span>
                      <span
                        className={`za-ops-tag ${
                          live.isOverdue ? "is-danger" : live.isWarning ? "is-warn" : ""
                        }`}
                      >
                        {live.isOverdue
                          ? `Excedeu +${fmtMinutesShort(live.exceededSec)}`
                          : live.isWarning
                          ? `Faltam ${fmtMinutesShort(live.remainingSec)}`
                          : "No horário"}
                      </span>
                    </div>
                    <div className="za-lunch-meta">
                      <span className="za-mono">
                        Saída {fmtClockHM(item.start_time)} → Volta até {fmtClockHM(item.expected_end_time)}
                      </span>
                      <span>·</span>
                      <span>
                        {live.isOverdue
                          ? `Atraso de ${fmtTimerHMS(live.exceededSec)}`
                          : `Restam ${fmtTimerHMS(live.remainingSec)}`}
                      </span>
                    </div>
                    <div className="za-lunch-bar">
                      <div
                        className={`za-lunch-bar-fill is-${live.state}`}
                        style={{ width: `${live.progressPct}%` }}
                      />
                    </div>
                    {item.notes && <div className="za-lunch-note">{item.notes}</div>}
                  </div>

                  <div className="za-lunch-timer">{fmtTimerHMS(live.elapsedSec)}</div>

                  <div className="za-lunch-actions">
                    <button
                      type="button"
                      className="za-action-btn is-primary"
                      onClick={() => finishLunch(item)}
                    >
                      <IconCheck size={14} />
                      <span>Registrar retorno</span>
                    </button>
                    <button
                      type="button"
                      className="za-ops-pill"
                      onClick={() => {
                        setManualTime(nowTimeInput());
                        setManualNotes("");
                        setManualModal({ mode: "end", record: item });
                      }}
                    >
                      Ajustar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SEÇÃO 2: DAR SAÍDA PARA O ALMOÇO */}
      <section className="za-list-section">
        <div className="za-list-section-head za-lunch-op-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className="za-list-section-title">Iniciar saída</span>
            <span className="za-list-section-count">
              {availableOperators.length} disponíveis
              {partTimeCount > 0 ? ` · ${partTimeCount} meio período fora da regra` : ""}
            </span>
          </div>

          <div className="za-lunch-controls">
            <div className="za-lunch-filters">
              {[
                { id: "all", label: "Todos" },
                { id: "07h", label: "07h / 17h" },
                { id: "08h", label: "08h / 18h" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`za-ops-pill ${scheduleFilter === s.id ? "is-active" : ""}`}
                  onClick={() => setScheduleFilter(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <label className="za-lunch-search" htmlFor="lunch-op-search">
              <IconSearch size={13} />
              <input
                id="lunch-op-search"
                type="text"
                placeholder="Buscar nome ou código…"
                value={searchOp}
                onChange={(e) => setSearchOp(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="za-lunch-op-grid">
          {availableOperators.map((op) => {
            const doneToday = completedTodayCodes.has(String(op.code));
            const openActivity = activeKioskByCode[String(op.code)];
            return (
              <div key={op.code} className={`za-lunch-op-row ${doneToday ? "is-done" : ""}`}>
                <div className="za-lunch-op-info">
                  <div className="za-lunch-top">
                    <strong className="za-lunch-name">{op.name}</strong>
                    <span className="za-ops-mono-muted">#{op.code}</span>
                    {doneToday && <span className="za-ops-tag">Já almoçou</span>}
                    {openActivity && <span className="za-ops-tag is-warn">{openActivity}</span>}
                  </div>
                  {(op.job_title || op.schedule) && (
                    <div className="za-lunch-meta">
                      {[op.job_title, op.schedule, op.shift].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>

                <div className="za-lunch-actions">
                  <button
                    type="button"
                    className="za-action-btn is-primary"
                    onClick={() => startLunch(op)}
                  >
                    Iniciar
                  </button>
                  <button
                    type="button"
                    className="za-ops-pill"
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
            <div className="za-inline-empty">Nenhum colaborador disponível neste filtro.</div>
          )}
        </div>
      </section>
      </>
      )}

      {/* SEÇÃO 3: HISTÓRICO & RANKING DE EXCEDENTES */}
      {lunchView === "history" && (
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
            <StateBlock variant="loading" title="Carregando registros de almoço…" />
          ) : historyRecords.length === 0 ? (
            <StateBlock
              variant="empty"
              title="Nenhum intervalo finalizado neste período"
              detail="Quando um colaborador retornar do almoço ou for lançado manualmente, o histórico aparecerá aqui."
            />
          ) : (
            <div className="lunch-table-wrap">
              <table className="data-table ui-responsive-table">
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
                      <td data-label="Colaborador">
                        <strong>{r.operator_name}</strong>
                        <span className="lunch-code"> #{r.operator_code}</span>
                        {r.notes && <div className="lunch-row-note">{r.notes}</div>}
                        <div style={{ marginTop: 3 }}>
                          <AuditStamp
                            actor={r.ended_by || r.started_by}
                            at={fmtClockHM(r.updated_at || r.end_time || r.start_time)}
                            manual={Boolean(r.adjusted_manually)}
                          />
                        </div>
                      </td>
                      <td data-label="Data">{r.work_date}</td>
                      <td data-label="Saída" className="lunch-mono">{fmtClockHM(r.start_time)}</td>
                      <td data-label="Retorno" className="lunch-mono">{fmtClockHM(r.end_time)}</td>
                      <td data-label="Duração" className="lunch-mono">
                        <strong>{fmtMinutesShort(r.duration_seconds || 0)}</strong>
                      </td>
                      <td data-label="Status">
                        {r.status === "exceeded" ? (
                          <StatusBadge
                            status="divergence"
                            label={`Excedeu +${Math.ceil((r.exceeded_seconds || 0) / 60)} min`}
                          />
                        ) : r.status === "early" ? (
                          <StatusBadge status="pending" label="Antecipado (< 1h)" />
                        ) : (
                          <StatusBadge status="done" label="No horário" />
                        )}
                      </td>
                      {isAdmin && (
                        <td data-label="Ação">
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
      )}

      {/* Modal de lançamento manual completo */}
      {fullManualOpen && (
        <div
          className="br-modal-backdrop"
          onClick={() => !submittingManual && setFullManualOpen(false)}
        >
          <div
            className="card lunch-modal lunch-modal--wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lunch-full-manual-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="lunch-full-manual-title">Lançar almoço manual</h3>
            <p className="lunch-sub">
              Selecione o funcionário e informe o horário real de saída (e retorno, se já voltou).
            </p>

            <form onSubmit={handleFullManualSubmit} className="lunch-modal-form">
              <div>
                <label htmlFor="lunch-full-op">Funcionário</label>
                <select
                  id="lunch-full-op"
                  className="field"
                  required
                  value={manualOpCode}
                  onChange={(e) => {
                    setManualOpCode(e.target.value);
                    setManualFormError("");
                  }}
                >
                  <option value="" disabled>
                    Selecione o colaborador…
                  </option>
                  <optgroup label="Jornada Integral (regra 1h16)">
                    {eligibleOperators
                      .slice()
                      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
                      .map((op) => {
                        const isOut = activeLunchCodes.has(String(op.code));
                        return (
                          <option key={op.code} value={op.code}>
                            {op.name} ({op.code}){isOut ? " — em almoço" : ""}
                          </option>
                        );
                      })}
                  </optgroup>
                  {partTimeOperators.length > 0 && (
                    <optgroup label="Meio período (exceção)">
                      {partTimeOperators
                        .slice()
                        .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
                        .map((op) => (
                          <option key={op.code} value={op.code}>
                            {op.name} ({op.code}) · {op.schedule || op.shift}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="lunch-modal-mode" role="group" aria-label="Situação do almoço">
                <button
                  type="button"
                  className={`lunch-mode-btn${!manualHasReturned ? " is-active" : ""}`}
                  onClick={() => {
                    setManualHasReturned(false);
                    setManualFormError("");
                  }}
                >
                  Ainda está no almoço
                </button>
                <button
                  type="button"
                  className={`lunch-mode-btn${manualHasReturned ? " is-active" : ""}`}
                  onClick={() => {
                    setManualHasReturned(true);
                    setManualFormError("");
                  }}
                >
                  Já retornou do almoço
                </button>
              </div>

              <div className="lunch-modal-grid">
                <div>
                  <label htmlFor="lunch-full-date">Data</label>
                  <input
                    id="lunch-full-date"
                    type="date"
                    className="field"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                  />
                </div>

                <div>
                  <label htmlFor="lunch-full-start">Horário de saída</label>
                  <input
                    id="lunch-full-start"
                    type="time"
                    className="field"
                    required
                    value={manualStartTime}
                    onChange={(e) => setManualStartTime(e.target.value)}
                  />
                </div>
              </div>

              {manualHasReturned && (
                <div>
                  <label htmlFor="lunch-full-end">Horário de retorno</label>
                  <input
                    id="lunch-full-end"
                    type="time"
                    className="field"
                    required
                    value={manualEndTime}
                    onChange={(e) => setManualEndTime(e.target.value)}
                  />
                </div>
              )}

              {fullManualPreview && (
                <div className={`lunch-modal-preview is-${fullManualPreview.tone}`}>
                  <strong>{fullManualPreview.headline}</strong>
                  <span>{fullManualPreview.detail}</span>
                </div>
              )}

              <div>
                <label htmlFor="lunch-full-notes">Observação (opcional)</label>
                <input
                  id="lunch-full-notes"
                  type="text"
                  className="field"
                  placeholder="Ex.: saiu sem avisar na hora, lançamento retroativo…"
                  value={manualFullNotes}
                  onChange={(e) => setManualFullNotes(e.target.value)}
                />
              </div>

              {manualFormError && (
                <div role="alert" className="lunch-modal-error">
                  {manualFormError}
                </div>
              )}

              <div className="lunch-modal-actions">
                <button
                  type="button"
                  className="btn-small"
                  disabled={submittingManual}
                  onClick={() => setFullManualOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={submittingManual || fullManualPreview?.mode === "invalid"}
                >
                  {submittingManual
                    ? "Salvando…"
                    : manualHasReturned
                    ? "Registrar almoço completo"
                    : "Iniciar contagem de 1h16"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
