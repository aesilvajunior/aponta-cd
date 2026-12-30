import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchRoutineConfig,
  fetchRoutineProgress,
  markRoutineStep,
  unmarkRoutineStep,
} from "../lib/api";
import PhysicalChecklist from "./PhysicalChecklist";
import InconsistencyList from "./InconsistencyList";
import RoutineHistory from "./RoutineHistory";
import { StatusBadge, StateBlock, AuditStamp } from "./ui/StateBlock";

const todayISO = () => {
  const d = new Date();
  const brt = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  return brt.toISOString().slice(0, 10);
};

export default function DailyRoutine({ currentOperator, onOpenScanTask }) {
  const [subTab, setSubTab] = useState("today");   // today | checklist | incons | history
  const [steps, setSteps] = useState([]);
  const [progress, setProgress] = useState({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const date = todayISO();

  const load = useCallback(async () => {
    setLoading(true);
    const [cfg, prog] = await Promise.all([
      fetchRoutineConfig(),
      fetchRoutineProgress(date),
    ]);
    if (cfg.data) setSteps(cfg.data.filter((s) => s.active));
    const map = {};
    (prog.data ?? []).forEach((p) => (map[p.step_key] = p));
    setProgress(map);
    setLoading(false);
  }, [date]);

  useEffect(() => { load(); }, [load]);

  async function toggleStep(step) {
    const isDone = !!progress[step.step_key];
    if (isDone) {
      const { error } = await unmarkRoutineStep(date, step.step_key);
      if (error) return setToast({ type: "error", msg: error.message });
      setProgress((p) => { const c = { ...p }; delete c[step.step_key]; return c; });
    } else {
      const { error } = await markRoutineStep({ date, step_key: step.step_key, operator: currentOperator });
      if (error) return setToast({ type: "error", msg: error.message });
      setProgress((p) => ({
        ...p,
        [step.step_key]: {
          step_key: step.step_key,
          completed_at: new Date().toISOString(),
          completed_name: currentOperator?.name,
        },
      }));
    }
    setToast({ type: "ok", msg: isDone ? "Etapa desmarcada" : "Etapa concluída!" });
    setTimeout(() => setToast(null), 2000);
  }

  const doneCount = Object.keys(progress).length;
  const total = steps.length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="za-ops-page daily-routine">
      <header className="za-ops-head">
        <div className="za-ops-head-left">
          <h1 className="za-ops-title">Rotina do Líder</h1>
          <span className="za-ops-mono-count">
            {new Date(date + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}
          </span>
        </div>
        <div className="za-ops-head-right">
          <span className="za-ops-tag is-accent">
            {doneCount}/{total} · {pct}%
          </span>
        </div>
      </header>

      <nav className="za-subtabs" role="tablist" aria-label="Abas da rotina do líder">
        <button type="button" role="tab" aria-selected={subTab === "today"} className={`za-subtab ${subTab === "today" ? "is-active" : ""}`} onClick={() => setSubTab("today")}>Hoje</button>
        <button type="button" role="tab" aria-selected={subTab === "checklist"} className={`za-subtab ${subTab === "checklist" ? "is-active" : ""}`} onClick={() => setSubTab("checklist")}>Checklist CD</button>
        <button type="button" role="tab" aria-selected={subTab === "incons"} className={`za-subtab ${subTab === "incons" ? "is-active" : ""}`} onClick={() => setSubTab("incons")}>Inconsistências</button>
        <button type="button" role="tab" aria-selected={subTab === "history"} className={`za-subtab ${subTab === "history" ? "is-active" : ""}`} onClick={() => setSubTab("history")}>Histórico</button>
      </nav>

      {subTab === "today" && (
        <>
          {loading ? (
            <StateBlock variant="loading" title="Carregando rotina do líder…" />
          ) : steps.length === 0 ? (
            <StateBlock
              variant="empty"
              title="Nenhuma etapa ativa na rotina"
              detail="Configure as etapas diárias em Config. Rotina."
            />
          ) : (
            <ul className="za-routine-list">
              {steps.map((s) => {
                const done = progress[s.step_key];
                const late = isLate(s) && !done;
                return (
                  <li key={s.step_key} className={`za-routine-item ${done ? "is-done" : ""} ${late ? "is-late" : ""}`}>
                    <button type="button" className="za-routine-btn" onClick={() => toggleStep(s)}>
                      <span className={`za-check-box ${done ? "is-done" : ""}`} aria-hidden="true">
                        {done ? "✓" : ""}
                      </span>
                      <span className="za-routine-body">
                        <span className="za-routine-top">
                          <strong className="za-routine-label">{s.label}</strong>
                          <StatusBadge
                            status={done ? "done" : late ? "divergence" : "pending"}
                            label={done ? "Concluído" : late ? "Atrasada" : `Prazo ${s.deadline_time}`}
                          />
                        </span>
                        {s.description && <small className="za-routine-desc">{s.description}</small>}
                        {done && (
                          <div style={{ marginTop: 4 }}>
                            <AuditStamp
                              actor={done.completed_name || "Líder"}
                              at={new Date(done.completed_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                              prefix="Concluído por"
                            />
                          </div>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {subTab === "checklist" && <PhysicalChecklist currentOperator={currentOperator} />}
      {subTab === "incons" && <InconsistencyList currentOperator={currentOperator} onOpenScanTask={onOpenScanTask} />}
      {subTab === "history" && <RoutineHistory />}

      {toast && <div className={`dr-toast ${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}

function isLate(step) {
  const [dh, dm] = step.deadline_time.split(":").map(Number);
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  return nowMin > dh * 60 + dm + (step.alert_after_min ?? 15);
}