import React, { useEffect, useMemo, useState } from "react";
import { fmtDuration, localISODate, todayLocalISODate } from "../lib/format";
import { fmtClockHM } from "../lib/lunchBreak";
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

export default function EmployeeHome({
  currentOperator,
  isLeader = false,
  isAdmin = false,
  entries = [],
  activeSessions = [],
  onSelectTab,
  onOpenCommandPalette,
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(iv);
  }, []);

  const greeting = getGreeting(now.getHours());
  const firstName = (currentOperator?.name || "Operador").trim().split(/\s+/)[0];
  const clockLabel = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const dateLabel = now.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

  const myActive = useMemo(() => {
    if (!currentOperator) return null;
    return (
      (activeSessions || []).find(
        (s) => String(s.operator_code) === String(currentOperator.code)
      ) || null
    );
  }, [activeSessions, currentOperator]);

  const myTodayEntries = useMemo(() => {
    if (!currentOperator) return [];
    const today = todayLocalISODate();
    return (entries || []).filter(
      (e) =>
        String(e.operator_code) === String(currentOperator.code) &&
        localISODate(e.start_time) === today
    );
  }, [entries, currentOperator]);

  const myTodayTotalSec = useMemo(
    () => myTodayEntries.reduce((sum, e) => sum + (e.duration_seconds || 0), 0),
    [myTodayEntries]
  );

  const teamActiveCount = (activeSessions || []).length;

  const groups = useMemo(() => {
    const list = [
      {
        title: "Operação do turno",
        items: [
          {
            key: "kiosk",
            label: "Apontar atividade",
            desc: myActive ? `Ativa: ${myActive.activity}` : "Iniciar ou finalizar tarefa",
            Icon: IconActivity,
            primary: true,
          },
          {
            key: "conference",
            label: "Conferência",
            desc: "Pedidos, transferências e fila",
            Icon: IconClipboardCheck,
          },
          {
            key: "meli-expedition",
            label: "Expedição Mercado Livre",
            desc: "Separação, NF-e e etiqueta",
            Icon: IconTruck,
          },
          {
            key: "zpl-labels",
            label: "Etiquetas ZPL → A4",
            desc: "Converter para PDF, DOCX ou A4",
            Icon: IconPackage,
          },
          {
            key: "errors-kiosk",
            label: "Apontar erro",
            desc: "Divergência de separação",
            Icon: IconAlertTriangle,
          },
        ],
      },
      {
        title: "Galpão e estoque",
        items: [
          {
            key: "stock-map",
            label: "Mapa do estoque (2D & 3D)",
            desc: "Ruas, SKUs e planta interativa",
            Icon: IconMapPin,
          },
          {
            key: "stock-scan",
            label: "Coletar endereços",
            desc: "Bipar itens e atualizar posições",
            Icon: IconPackage,
          },
          {
            key: "schedules",
            label: "Agenda de recebimentos",
            desc: "Janelas e entregas do dia",
            Icon: IconCalendar,
          },
          {
            key: "equipment",
            label: "Equipamentos",
            desc: "Coletores, notebooks e responsáveis",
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
          desc: "Saídas, retornos e alertas sem tolerância",
          Icon: IconClock,
          primary: true,
        },
        {
          key: "checklist",
          label: "Checklist do CD",
          desc: "Abertura e fechamento do galpão",
          Icon: IconCheckSquare,
        },
        {
          key: "rotation",
          label: "Rotação de tarefas",
          desc: "Escala de organização do setor",
          Icon: IconRotateCcw,
        },
        {
          key: "daily-routine",
          label: "Rotina do Líder",
          desc: "Metas e inventário cíclico",
          Icon: IconStar,
        },
      ];
      if (isAdmin) {
        leaderItems.push({
          key: "panel",
          label: "Indicadores",
          desc: "Produtividade, filtros e exportações",
          Icon: IconLayoutDashboard,
        });
      }
      list.push({ title: "Liderança e gestão", items: leaderItems });
    }

    list.push({
      title: "Pessoal e comercial",
      items: [
        {
          key: "my-profile",
          label: "Meu perfil",
          desc: "Produtividade, ranking e foto",
          Icon: IconUser,
        },
        {
          key: "badges",
          label: isAdmin ? "Crachás da equipe" : "Meu crachá",
          desc: "Visualizar, imprimir ou exportar PDF",
          Icon: IconStar,
        },
        {
          key: "sales-query",
          label: "Equipe comercial",
          desc: "Carteiras, líderes e vendedores",
          Icon: IconUsers,
        },
      ],
    });

    return list;
  }, [myActive, isLeader, isAdmin]);

  const recentEntries = myTodayEntries.slice(0, 5);

  return (
    <div className="pui-cockpit anim-fade-up">
      {/* Cabeçalho compacto de cockpit */}
      <div className="pui-cockpit-head">
        <div>
          <h1 className="pui-cockpit-title">
            {greeting}, {firstName}
          </h1>
          <p className="pui-cockpit-sub">
            {currentOperator?.job_title || (isLeader ? "Liderança operacional" : "Operação logística")}
            {currentOperator?.code ? ` · Código ${currentOperator.code}` : ""}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {onOpenCommandPalette && (
            <button
              type="button"
              className="pui-cmd-trigger"
              onClick={onOpenCommandPalette}
            >
              <IconSearch size={13} />
              <span>Busca rápida</span>
              <kbd className="pui-kbd">Ctrl K</kbd>
            </button>
          )}
          <span className="pui-clock-pill">
            <IconClock size={13} />
            <span>{dateLabel} · {clockLabel}</span>
          </span>
        </div>
      </div>

      {/* Faixa de atividade em andamento */}
      {myActive && (
        <div className="pui-active-banner">
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", opacity: 0.85 }}>
              Atividade em andamento
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
              {myActive.activity}
              {myActive.order_number ? ` · Pedido ${myActive.order_number}` : ""}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onSelectTab?.("kiosk")}
          >
            <span>Abrir apontamento</span>
            <IconChevronRight size={14} />
          </button>
        </div>
      )}

      {/* Métricas do turno em tabular-nums */}
      <div className="pui-kpi-strip">
        <div className="pui-kpi-card">
          <div className="pui-kpi-lbl">Suas atividades hoje</div>
          <div className="pui-kpi-val">{myTodayEntries.length}</div>
        </div>
        <div className="pui-kpi-card">
          <div className="pui-kpi-lbl">Tempo apontado hoje</div>
          <div className="pui-kpi-val">{fmtDuration(myTodayTotalSec)}</div>
        </div>
        <div className="pui-kpi-card">
          <div className="pui-kpi-lbl">Status atual</div>
          <div className="pui-kpi-val" style={{ fontSize: 16, marginTop: 8 }}>
            {myActive ? "Em atividade" : "Disponível"}
          </div>
        </div>
        <div className="pui-kpi-card">
          <div className="pui-kpi-lbl">Operadores ativos no CD</div>
          <div className="pui-kpi-val">{teamActiveCount}</div>
        </div>
      </div>

      {/* Grupos de trabalho organizados por domínio */}
      {groups.map((group) => (
        <section key={group.title} className="pui-group">
          <h2 className="pui-group-title">{group.title}</h2>
          <div className="pui-group-grid">
            {group.items.map(({ key, label, desc, Icon, primary }) => (
              <button
                key={key}
                type="button"
                className={`pui-action-tile ${primary ? "is-primary" : ""}`}
                onClick={() => onSelectTab?.(key)}
              >
                <span className="pui-action-ico" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <span className="pui-action-meta">
                  <span className="pui-action-name" style={{ display: "block" }}>{label}</span>
                  <span className="pui-action-desc" style={{ display: "block" }}>{desc}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}

      {/* Últimas atividades registradas hoje pelo colaborador */}
      {recentEntries.length > 0 && (
        <section className="pui-feed">
          <div className="pui-feed-head">
            <h2 className="pui-group-title" style={{ margin: 0 }}>
              Seus registros recentes de hoje
            </h2>
            <button
              type="button"
              className="btn-small"
              onClick={() => onSelectTab?.("my-profile")}
            >
              Ver histórico completo
            </button>
          </div>
          <div className="pui-feed-rows">
            {recentEntries.map((entry) => (
              <div key={entry.id} className="pui-feed-row">
                <div>
                  <strong>{entry.activity}</strong>
                  {entry.order_number ? ` · Pedido ${entry.order_number}` : ""}
                </div>
                <div className="tabular-nums" style={{ color: "var(--text-muted)", fontSize: 12 }}>
                  {fmtClockHM(entry.start_time)} · {fmtDuration(entry.duration_seconds || 0)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
