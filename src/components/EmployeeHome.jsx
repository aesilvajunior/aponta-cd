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
        <line x1="4" y1="29" x2="40" y2="29" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 4" className="iso-flow-path" />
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
}) {
  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const firstName = (currentOperator?.name || "Operador").trim().split(/\s+/)[0];

  const myActive = useMemo(() => {
    if (!currentOperator) return null;
    return (activeSessions || []).find(
      (s) => String(s.operator_code) === String(currentOperator.code)
    ) || null;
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

  const actionGroups = [
    {
      title: "Operação",
      items: [
        {
          key: "kiosk",
          label: "Apontar atividade",
          desc: myActive ? `Ativa: ${myActive.activity}` : "Iniciar ou finalizar tarefa",
          Icon: IconActivity,
          highlight: true,
        },
        {
          key: "errors-kiosk",
          label: "Apontar erro",
          desc: "Divergência de separação",
          Icon: IconAlertTriangle,
        },
        {
          key: "conference",
          label: "Conferência",
          desc: "Pedidos e transferências",
          Icon: IconClipboardCheck,
        },
        {
          key: "truck-delivery",
          label: "Entrega na Obra",
          desc: "Bipar caminhão, foto e assinatura",
          Icon: IconTruck,
        },
        {
          key: "meli-expedition",
          label: "Expedição ML",
          desc: "Separação, NF-e e etiqueta",
          Icon: IconTruck,
        },
      ],
    },
    {
      title: "Estoque e galpão",
      items: [
        {
          key: "stock-map",
          label: "Mapa 2D e 3D",
          desc: "Ruas e endereços do CD",
          Icon: IconMapPin,
        },
        {
          key: "stock-scan",
          label: "Coletar endereços",
          desc: "Bipar posições no estoque",
          Icon: IconPackage,
        },
        {
          key: "product-qr-3d",
          label: "Scan QR 3D & Super Estoque",
          desc: "Peça 3D, picking e reserva",
          Icon: IconMapPin,
        },
        {
          key: "schedules",
          label: "Agenda",
          desc: "Recebimentos do dia",
          Icon: IconCalendar,
        },
        {
          key: "equipment",
          label: "Equipamentos",
          desc: "Coletores e responsáveis",
          Icon: IconTruck,
        },
      ],
    },
  ];

  if (isLeader || isAdmin) {
    const leaderItems = [
      {
        key: "lunch-control",
        label: "Controle de Almoço (1h16)",
        desc: "Saídas, retornos e atrasos",
        Icon: IconClock,
        highlight: true,
      },
      {
        key: "checklist",
        label: "Checklist do CD",
        desc: "Abertura e fechamento",
        Icon: IconCheckSquare,
      },
      {
        key: "rotation",
        label: "Rotação de tarefas",
        desc: "Escala do setor",
        Icon: IconRotateCcw,
      },
      {
        key: "daily-routine",
        label: "Rotina do Líder",
        desc: "Etapas diárias e inventário",
        Icon: IconStar,
      },
    ];
    if (isAdmin) {
      leaderItems.push({
        key: "panel",
        label: "Indicadores",
        desc: "Métricas e exportações",
        Icon: IconLayoutDashboard,
      });
    }
    actionGroups.push({ title: "Liderança e gestão", items: leaderItems });
  }

  actionGroups.push({
    title: "Pessoal e comercial",
    items: [
      {
        key: "my-profile",
        label: "Meu perfil",
        desc: "Produtividade e foto",
        Icon: IconUser,
      },
      {
        key: "badges",
        label: isAdmin ? "Crachás da equipe" : "Meu crachá",
        desc: "Imprimir ou exportar PDF",
        Icon: IconStar,
      },
      {
        key: "sales-query",
        label: "Equipe comercial",
        desc: "Líderes e carteiras",
        Icon: IconUsers,
      },
    ],
  });

  return (
    <div className="emp-home anim-fade-up">
      <div className="emp-home-hero">
        <h1 className="emp-home-greeting">
          <LogisticsGreetingBadge />
          <span>
            {greeting}, {firstName}.
          </span>
        </h1>

        <div className="emp-home-status-row">
          <span className="emp-home-chip tabular-nums">
            <strong>{myToday.count}</strong> {myToday.count === 1 ? "atividade hoje" : "atividades hoje"}
          </span>
          <span className="emp-home-chip tabular-nums">
            <strong>{fmtDuration(myToday.totalSec)}</strong> no turno
          </span>
          {myActive ? (
            <button
              type="button"
              className="emp-home-chip emp-home-chip-live"
              onClick={() => onSelectTab?.("kiosk")}
            >
              <span className="emp-live-dot" />
              Em andamento: <strong>{myActive.activity}</strong> →
            </button>
          ) : (
            <span className="emp-home-chip">Disponível</span>
          )}
        </div>
      </div>

      <div className="emp-home-groups">
        {actionGroups.map((group) => (
          <section key={group.title}>
            <h2 className="emp-group-heading">{group.title}</h2>
            <div className="emp-home-grid">
              {group.items.map(({ key, label, desc, Icon, highlight }) => (
                <button
                  key={key}
                  type="button"
                  className={`emp-action-card ${highlight ? "emp-action-primary" : ""}`}
                  onClick={() => onSelectTab?.(key)}
                >
                  <div className="emp-action-top">
                    <span className="emp-action-icon">
                      <Icon size={20} />
                    </span>
                    <span className="emp-action-arrow">
                      <IconChevronRight size={15} />
                    </span>
                  </div>
                  <div className="emp-action-title">{label}</div>
                  <div className="emp-action-desc">{desc}</div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
