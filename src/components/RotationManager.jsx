import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../supabaseClient";
import {
  fetchRotationTasks,
  fetchRotationAssignments,
  clearWeekAssignments,
  persistRotation,
  generateRotation,
  operatorsForCategory,
  getMondayOfWeek,
  addDays,
  weekDates,
  WEEKDAY_LABELS,
  rotationToCsv,
  deleteRotationTask,
} from "../lib/rotation";
import { fmtDate } from "../lib/format";
import RotationTaskModal from "./RotationTaskModal";
import RotationCellEditor from "./RotationCellEditor";
import {
  IconPlus,
  IconRefresh,
  IconTrash,
  IconEdit,
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconRotateCcw,
  IconAlertTriangle,
  IconTarget,
  IconLock,
} from "./Icons";

export default function RotationManager({ operators = [], isAdmin, currentOperator = null }) {
  const isLeaderRole =
    currentOperator?.role === "lider" ||
    currentOperator?.role === "gestor" ||
    currentOperator?.role === "admin" ||
    (Array.isArray(currentOperator?.roles) &&
      (currentOperator.roles.includes("lider") || currentOperator.roles.includes("gestor")));
  const canEdit = isAdmin || isLeaderRole || !!currentOperator?.can_manage_rotation;

  const [tasks, setTasks] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [monday, setMonday] = useState(() => getMondayOfWeek(new Date()));
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [cellEditor, setCellEditor] = useState(null);

  const dates = useMemo(() => weekDates(monday), [monday]);
  const fromDate = dates[0];
  const toDate = dates[6];

  async function load() {
    setLoading(true);
    const [{ data: t }, { data: a }] = await Promise.all([
      fetchRotationTasks(),
      fetchRotationAssignments({ from: fromDate, to: toDate }),
    ]);
    setTasks(t || []);
    setAssignments(a || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const ch = supabase
      .channel("rotation-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "rotation_tasks" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "rotation_assignments" }, load)
      .subscribe();
    return () => supabase.removeChannel(ch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromDate, toDate]);

  const assignmentMap = useMemo(() => {
    const m = {};
    assignments.forEach((a) => {
      const key = `${a.task_id}|${a.scheduled_date}`;
      if (!m[key]) m[key] = [];
      m[key].push(a);
    });
    return m;
  }, [assignments]);

  const categoriesInUse = useMemo(() => {
    const set = new Set(tasks.map((t) => t.category));
    return Array.from(set).sort();
  }, [tasks]);

  function changeWeek(delta) {
    setMonday((m) => addDays(m, delta * 7));
  }

  function goToToday() {
    setMonday(getMondayOfWeek(new Date()));
  }

  async function handleGenerateWeek() {
    if (!window.confirm(
      "Preencher automaticamente a semana?\n\n" +
      "Isso substitui as atribuições já existentes nesta semana. As edições manuais feitas célula a célula serão perdidas."
    )) return;

    setBusy(true);
    setError("");

    const { error: clearErr } = await clearWeekAssignments(fromDate, toDate);
    if (clearErr) {
      setBusy(false);
      return setError(clearErr.message);
    }

    const rows = generateRotation({ tasks, operators, mondayISO: fromDate });

    if (rows.length === 0) {
      setBusy(false);
      return setError("Nada foi gerado. Verifique se há operadores com papéis compatíveis cadastrados em Cadastros.");
    }

    const { error: insErr } = await persistRotation(rows);
    setBusy(false);
    if (insErr) return setError(insErr.message);
    await load();
  }

  async function handleClearWeek() {
    if (!window.confirm("Apagar TODAS as atribuições desta semana?")) return;
    setBusy(true);
    await clearWeekAssignments(fromDate, toDate);
    setBusy(false);
    await load();
  }

  async function handleRemoveTask(task) {
    if (!window.confirm(`Remover a tarefa "${task.name}"? As atribuições dela nesta semana somem também.`)) return;
    setBusy(true);
    await deleteRotationTask(task.id);
    setBusy(false);
    await load();
  }

  function openNewTask() {
    setEditingTask(null);
    setTaskModalOpen(true);
  }

  function openEditTask(task) {
    setEditingTask(task);
    setTaskModalOpen(true);
  }

  function openCellEditor(task, dateISO) {
    if (!canEdit) return;
    const key = `${task.id}|${dateISO}`;
    const initial = assignmentMap[key] || [];
    const available = operatorsForCategory(operators, task.category);
    setCellEditor({ task, dateISO, initial, available });
  }

  function handleExportCsv() {
    const csv = rotationToCsv({
      tasks,
      dates,
      assignmentMap,
      categories: categoriesInUse,
    });
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rotacao_${fromDate}_a_${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const weekLabel = `${fmtDate(dates[0] + "T12:00:00")} — ${fmtDate(dates[6] + "T12:00:00")}`;

  return (
    <div className="za-ops-page">
      <header className="za-ops-head">
        <div className="za-ops-head-left">
          <h1 className="za-ops-title">Rotação de atividades</h1>
          <span className="za-ops-mono-count">
            {tasks.length} tarefa(s) · {assignments.length} atribuições
          </span>
          {!canEdit && (
            <span className="za-ops-tag">
              <IconLock size={10} /> Leitura
            </span>
          )}
        </div>
        <div className="za-ops-head-right">
          <button className="za-ops-pill" onClick={load}>
            <IconRefresh size={13} /> Atualizar
          </button>
          <button className="za-ops-pill" onClick={handleExportCsv}>
            <IconDownload size={13} /> CSV
          </button>
        </div>
      </header>

      {error && (
        <div className="alert-card alert-danger" style={{ marginBottom: 16 }}>
          {error}
          <button className="za-ops-pill" style={{ marginLeft: 12 }} onClick={() => setError("")}>Fechar</button>
        </div>
      )}

      {/* Barra única: seletor de semana + ações da liderança */}
      <div className="za-rot-toolbar">
        <div className="za-rot-week-nav">
          <button type="button" className="za-icon-btn" onClick={() => changeWeek(-1)} aria-label="Semana anterior">
            <IconChevronLeft size={15} />
          </button>
          <span className="za-rot-week-label">{weekLabel}</span>
          <button type="button" className="za-ops-pill" onClick={goToToday}>Hoje</button>
          <button type="button" className="za-icon-btn" onClick={() => changeWeek(1)} aria-label="Próxima semana">
            <IconChevronRight size={15} />
          </button>
        </div>

        {canEdit && (
          <div className="za-rot-actions">
            <button type="button" className="za-action-btn is-primary" onClick={handleGenerateWeek} disabled={busy}>
              <IconRotateCcw size={13} /> Preencher semana
            </button>
            <button type="button" className="za-ops-pill" onClick={openNewTask} disabled={busy}>
              <IconPlus size={13} /> Nova tarefa
            </button>
            <button type="button" className="za-action-btn is-danger" onClick={handleClearWeek} disabled={busy}>
              <IconTrash size={13} /> Limpar
            </button>
          </div>
        )}
      </div>

      {canEdit && operatorsForCategory(operators, "Separação").length === 0 && (
        <div style={{ fontSize: 12, color: "var(--warning)", display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 14 }}>
          <IconAlertTriangle size={13} />
          Nenhum operador com papel "Separação" cadastrado
        </div>
      )}

      {loading ? (
        <div className="za-inline-empty">Carregando...</div>
      ) : tasks.length === 0 ? (
        <div className="za-sched-day-empty">
          <IconTarget size={28} />
          <span>Nenhuma tarefa cadastrada ainda.</span>
          {canEdit && (
            <button className="za-action-btn is-primary" onClick={openNewTask}>
              <IconPlus size={14} /> Criar primeira tarefa
            </button>
          )}
        </div>
      ) : (
        categoriesInUse.map((cat) => {
          const catTasks = tasks.filter((t) => t.category === cat);
          if (catTasks.length === 0) return null;
          return (
            <section key={cat} className="za-list-section">
              <div className="za-list-section-head">
                <span className="za-list-section-title">{cat}</span>
                <span className="za-list-section-count">{catTasks.length} tarefa(s)</span>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                  <thead>
                    <tr>
                      <th
                        style={{
                          textAlign: "left",
                          padding: "10px 12px",
                          borderBottom: "1px solid var(--border)",
                          minWidth: 220,
                          position: "sticky",
                          left: 0,
                          background: "var(--ui-bg)",
                          zIndex: 1,
                        }}
                      >
                        Tarefa
                      </th>
                      {dates.map((d) => {
                        const wd = new Date(d + "T12:00:00").getDay();
                        const isWeekend = wd === 0 || wd === 6;
                        return (
                          <th
                            key={d}
                            style={{
                              padding: "10px 8px",
                              borderBottom: "1px solid var(--border)",
                              textAlign: "center",
                              minWidth: 130,
                              color: isWeekend ? "var(--text-faint)" : "var(--text-muted)",
                              fontWeight: 700,
                              fontSize: 11,
                              letterSpacing: "0.04em",
                              textTransform: "uppercase",
                            }}
                          >
                            {WEEKDAY_LABELS[wd]} {d.slice(8, 10)}/{d.slice(5, 7)}
                          </th>
                        );
                      })}
                      {canEdit && <th style={{ width: 80, borderBottom: "1px solid var(--border)" }}></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {catTasks.map((task) => {
                      const days = task.days_of_week || [1, 2, 3, 4, 5];
                      return (
                        <tr key={task.id}>
                          <td
                            style={{
                              padding: "10px 12px",
                              borderBottom: "1px solid var(--border)",
                              fontWeight: 600,
                              fontFamily: "var(--font-display)",
                              position: "sticky",
                              left: 0,
                              background: "var(--surface)",
                              zIndex: 1,
                            }}
                          >
                            {task.name}
                            {task.kind === "equipe_fixa" && (
                              <span
                                style={{
                                  marginLeft: 8,
                                  fontSize: 10,
                                  background: "var(--accent-2-soft)",
                                  color: "var(--accent-2)",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  fontWeight: 700,
                                }}
                              >
                                FIXA
                              </span>
                            )}
                          </td>
                          {dates.map((d) => {
                            const wd = new Date(d + "T12:00:00").getDay();
                            const appliesToDay = days.includes(wd);
                            const key = `${task.id}|${d}`;
                            const ops = assignmentMap[key] || [];
                            return (
                              <td
                                key={d}
                                onClick={() => canEdit && appliesToDay && openCellEditor(task, d)}
                                style={{
                                  padding: "8px 10px",
                                  borderBottom: "1px solid var(--border)",
                                  textAlign: "center",
                                  cursor: canEdit && appliesToDay ? "pointer" : "default",
                                  background: !appliesToDay
                                    ? "var(--surface-sunken)"
                                    : ops.length === 0
                                    ? "var(--surface)"
                                    : "var(--accent-soft)",
                                  color: !appliesToDay
                                    ? "var(--text-faint)"
                                    : ops.length === 0
                                    ? "var(--text-faint)"
                                    : "var(--text)",
                                  transition: "background 120ms ease",
                                  position: "relative",
                                }}
                              >
                                {!appliesToDay
                                  ? "—"
                                  : ops.length === 0
                                  ? (canEdit ? "+" : "—")
                                  : ops.map((o) => o.operator_name).join(", ")}
                              </td>
                            );
                          })}
                          {canEdit && (
                            <td style={{ padding: "8px", borderBottom: "1px solid var(--border)", textAlign: "center" }}>
                              <button
                                className="btn-small"
                                style={{ padding: "5px 9px", marginRight: 4 }}
                                onClick={() => openEditTask(task)}
                                title="Editar tarefa"
                              >
                                <IconEdit size={12} />
                              </button>
                              <button
                                className="btn-small"
                                style={{ padding: "5px 9px", color: "var(--danger)", borderColor: "var(--danger)" }}
                                onClick={() => handleRemoveTask(task)}
                                title="Remover tarefa"
                              >
                                <IconTrash size={12} />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })
      )}

      {taskModalOpen && canEdit && (
        <RotationTaskModal
          task={editingTask}
          categoriesInUse={categoriesInUse}
          onClose={() => { setTaskModalOpen(false); setEditingTask(null); }}
          onSaved={load}
        />
      )}

      {cellEditor && canEdit && (
        <RotationCellEditor
          task={cellEditor.task}
          dateISO={cellEditor.dateISO}
          initialOperators={cellEditor.initial}
          availableOperators={cellEditor.available}
          onClose={() => setCellEditor(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}