import React, { useMemo } from "react";
import { fmtDuration, localISODate, todayLocalISODate } from "../lib/format";
import {
  IconActivity,
  IconAlertTriangle,
  IconClipboardCheck,
  IconCheckSquare,
  IconCalendar,
  IconClock,
  IconMapPin,
  IconPackage,
  IconRotateCcw,
  IconStar,
  IconLayoutDashboard,
  IconChevronRight,
  IconUsers,
  IconUser,
  IconTruck,
  IconSearch,
} from "./Icons";

function getGreeting(hour) {
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function LogisticsGreetingBadge() {
  return (
    <span className="emp-logistics-anim" aria-hidden="true">
      <svg viewBox="0 0 44 36" width="38" height="32">
        {/* Esteira logística + caixa isométrica em movimento */}
        <line
          x1="4"
          y1="29"
          x2="40"
          y2="29"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="4 4"
          className="iso-flow-path"
        />
        <g className="iso-float-slow">
          <polygon points="22,6 10,12 22,18 34,12" fill="var(--accent-2, #38bdf8)" />
          <polygon points="22,18 10,12 10,23 22,29" fill="var(--accent, #4a7ba7)" />
          <polygon points="22,18 34,12 34,23 22,29" fill="#1d356b" />
        </g>
      </svg>
    </span>
  );
}

export default function EmployeeHome({
  currentOperator,
  isLeader = false,
  isAdmin = false,
  entries = [],
  activeSessions = [],
  onSelectTab,
  onOpenCommandPalette,
}) {
  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const firstName = (currentOperator?.name || "Operador").trim().split(/\s+/)[0];

  const myActive = useMemo(() => {
    if (!currentOperator) return null;
    return (
      (activeSessions || []).find(
        (s) => String(s.operator_code) === String(currentOperator.code)
      ) || null
    );
  }, [activeSessions, currentOperator]);

  const myToday = useMemo(() => {
    if (!currentOperator) return { count: 0, totalSec: 0 };
    const today = todayLocalISODate();
    const list = (entries || []).filter(
      (e) =>
        String(e.operator_code) === String(currentOperator.code) &&
        localISODate(e.start_time) === today
    );
    return {
      count: list.length,
      totalSec: list.reduce((s, e) => s + (e.duration_seconds || 0), 0),
    };
  }, [entries, currentOperator]);

  // 4 acessos rápidos principais em destaque limpo
  const quickActions = [
    {
      key: "kiosk",
      label: "Apontar atividade",
      sub: myActive ? `Ativa: ${myActive.activity}` : "Iniciar ou finalizar",
      Icon: IconActivity,
      primary: true,
    },
    {
      key: "conference",
      label: "Conferência",
      sub: "Fila da mesa",
      Icon: IconClipboardCheck,
    },
    {
      key: "errors-kiosk",
      label: "Apontar erro",
      sub: "Divergência",
      Icon: IconAlertTriangle,
    },
    {
      key: "schedules",
      label: "Agendamento",
      sub: "Recebimentos",
      Icon: IconCalendar,
    },
  ];

  // Demais módulos em grade minimalista (ícone + nome curto, sem subtítulos longos)
  const otherModules = [
    { key: "truck-delivery", label: "Entrega na Obra", Icon: IconTruck },
    { key: "meli-expedition", label: "Expedição ML", Icon: IconTruck },
    { key: "stock-map", label: "Mapa 2D e 3D", Icon: IconMapPin },
    { key: "product-qr-3d", label: "Scan QR 3D", Icon: IconSearch },
    { key: "stock-scan", label: "Coletar endereços", Icon: IconPackage },
    { key: "equipment", label: "Equipamentos", Icon: IconTruck },
    { key: "sales-query", label: "Equipe comercial", Icon: IconUsers },
    { key: "my-profile", label: "Meu perfil", Icon: IconUser },
    { key: "badges", label: isAdmin ? "Crachás da equipe" : "Meu crachá", Icon: IconStar },
  ];

  const leaderModules = [];
  if (isLeader || isAdmin) {
    leaderModules.push(
      { key: "lunch-control", label: "Almoço 1h16", Icon: IconClock },
      { key: "checklist", label: "Checklist do CD", Icon: IconCheckSquare },
      { key: "rotation", label: "Rotação de tarefas", Icon: IconRotateCcw },
      { key: "daily-routine", label: "Rotina do Líder", Icon: IconStar }
    );
  }
  if (isAdmin) {
    leaderModules.push({ key: "panel", label: "Indicadores", Icon: IconLayoutDashboard });
  }

  return (
    <div className="za-emp-home">
      {/* Cabeçalho com a animação da caixa na esteira preservada */}
      <div className="za-emp-hero">
        <h1 className="za-emp-greeting">
          <LogisticsGreetingBadge />
          <span>
            {greeting}, {firstName}.
          </span>
        </h1>

        <div className="za-emp-metrics">
          <span>
            <strong>{myToday.count}</strong> {myToday.count === 1 ? "atividade" : "atividades"}
          </span>
          <span>
            <strong>{fmtDuration(myToday.totalSec)}</strong> no turno
          </span>
          {myActive ? (
            <button
              type="button"
              className="za-emp-live-btn"
              onClick={() => onSelectTab?.("kiosk")}
            >
              <span className="emp-live-dot" />
              <span>{myActive.activity} →</span>
            </button>
          ) : (
            onOpenCommandPalette && (
              <button
                type="button"
                className="btn-small"
                onClick={onOpenCommandPalette}
                style={{ fontSize: 11.5 }}
              >
                <IconSearch size={12} /> Ctrl K
              </button>
            )
          )}
        </div>
      </div>

      {/* 4 acessos rápidos em destaque limpo */}
      <section>
        <h2 className="za-emp-section-lbl">Acesso rápido</h2>
        <div className="za-emp-quick-grid">
          {quickActions.map(({ key, label, sub, Icon, primary }) => (
            <button
              key={key}
              type="button"
              className={`za-emp-quick-item ${primary ? "is-primary" : ""}`}
              onClick={() => onSelectTab?.(key)}
            >
              <div className="za-emp-quick-top">
                <Icon size={20} />
                <IconChevronRight size={15} style={{ opacity: 0.55 }} />
              </div>
              <div>
                <div className="za-emp-quick-name">{label}</div>
                <div className="za-emp-quick-sub">{sub}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Demais módulos em lista/grade minimalista */}
      <section>
        <h2 className="za-emp-section-lbl">Módulos operacionais</h2>
        <div className="za-emp-compact-grid">
          {otherModules.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              className="za-emp-compact-item"
              onClick={() => onSelectTab?.(key)}
            >
              <span className="za-emp-compact-ico" aria-hidden="true">
                <Icon size={16} />
              </span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {leaderModules.length > 0 && (
        <section>
          <h2 className="za-emp-section-lbl">Liderança e gestão</h2>
          <div className="za-emp-compact-grid">
            {leaderModules.map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                className="za-emp-compact-item"
                onClick={() => onSelectTab?.(key)}
              >
                <span className="za-emp-compact-ico" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
