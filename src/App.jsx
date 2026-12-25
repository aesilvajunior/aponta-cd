import React, { Suspense, useEffect, useRef, useState } from "react";
import { missingConfig, supabase } from "./supabaseClient";
import { useAuth } from "./context/AuthContext";
import { isPushEnabled, notifyLateActivity, notifyLateLunch } from "./lib/pushNotifications";
import { evaluateActiveLunch } from "./lib/lunchBreak";
import { useAppData, DEFAULT_ALERT_THRESHOLD } from "./hooks/useAppData";
import { startAutoSync } from "./lib/offlineSync";
import { checkAdminSession, lockAdminSession } from "./lib/api";
import { lazyWithRetry } from "./lib/lazyWithRetry";
import { registerServiceWorker } from "./lib/registerSW";
import { useMediaQuery, MOBILE_QUERY } from "./hooks/useMediaQuery";
import { fmtDate, shiftFor } from "./lib/format";
import { IconCloudSun, IconSun, IconMapPin, IconLayers, IconHistory, IconClock, IconSearch } from "./components/Icons";

// Telas que todo mundo usa logo ao abrir: carregam junto com o app.
import Sidebar from "./components/Sidebar";
import Kiosk from "./components/Kiosk";
import AdminGate from "./components/AdminGate";
import CommandPalette from "./components/CommandPalette";
import PushSetup from "./components/PushSetup";
import LoginScreen from "./components/LoginScreen";
import LandingPage from "./components/LandingPage";
import EmployeeHome from "./components/EmployeeHome";
import StatusBar from "./components/StatusBar";
import ThemeToggle from "./components/ThemeToggle";

// Todas as outras telas só são baixadas quando alguém abre a aba.
// (O operador no kiosk não precisa baixar Painel, Mapa de Estoque, etc.)
const ErrorKiosk = lazyWithRetry(() => import("./components/ErrorKiosk"));
const Panel = lazyWithRetry(() => import("./components/Panel"));
const TeamManager = lazyWithRetry(() => import("./components/TeamManager"));
const ManualEntry = lazyWithRetry(() => import("./components/ManualEntry"));
const AuditLog = lazyWithRetry(() => import("./components/AuditLog"));
const ExecutiveView = lazyWithRetry(() => import("./components/ExecutiveView"));
const ScheduleManager = lazyWithRetry(() => import("./components/ScheduleManager"));
const SalesTeamQuery = lazyWithRetry(() => import("./components/SalesTeamQuery"));
const SalesTeamManager = lazyWithRetry(() => import("./components/SalesTeamManager"));
const ShortagePanel = lazyWithRetry(() => import("./components/ShortagePanel"));
const ConferenceTable = lazyWithRetry(() => import("./components/ConferenceTable"));
const AdminMaster = lazyWithRetry(() => import("./components/AdminMaster"));
const RotationManager = lazyWithRetry(() => import("./components/RotationManager"));
const GoalsManager = lazyWithRetry(() => import("./components/GoalsManager"));
const GoalsDashboard = lazyWithRetry(() => import("./components/GoalsDashboard"));
const CsvImport = lazyWithRetry(() => import("./components/CsvImport"));
const FraudPanel = lazyWithRetry(() => import("./components/FraudPanel"));
const ReportsScheduler = lazyWithRetry(() => import("./components/ReportsScheduler"));
const StockMap = lazyWithRetry(() => import("./components/StockMap"));
const CdChecklist = lazyWithRetry(() => import("./components/CdChecklist"));
const TurnComparison = lazyWithRetry(() => import("./components/TurnComparison"));
const SupplierShortages = lazyWithRetry(() => import("./components/SupplierShortages"));
const SoundSettings = lazyWithRetry(() => import("./components/SoundSettings"));
const AlertSettings = lazyWithRetry(() => import("./components/AlertSettings"));
const TeamGoals = lazyWithRetry(() => import("./components/TeamGoals"));
const Achievements = lazyWithRetry(() => import("./components/Achievements"));
const EquipmentManager = lazyWithRetry(() => import("./components/EquipmentManager"));
const StockMapHistory = lazyWithRetry(() => import("./components/StockMapHistory"));
const MonthlyReport = lazyWithRetry(() => import("./components/MonthlyReport"));
const DailyRoutine = lazyWithRetry(() => import("./components/DailyRoutine"));
const RoutineSettings = lazyWithRetry(() => import("./components/RoutineSettings"));
const Workload = lazyWithRetry(() => import("./components/Workload"));
const PauseReasons = lazyWithRetry(() => import("./components/PauseReasons"));
const SystemHealth = lazyWithRetry(() => import("./components/SystemHealth"));
const BadgePrinter = lazyWithRetry(() => import("./components/BadgePrinter"));
const OperatorProfile = lazyWithRetry(() => import("./components/OperatorProfile"));
const StockScan = lazyWithRetry(() => import("./components/StockScan"));
const StockMap3D = lazyWithRetry(() => import("./components/StockMap3D"));
const AddressLabels = lazyWithRetry(() => import("./components/AddressLabels"));
const ZplLabelConverter = lazyWithRetry(() => import("./components/ZplLabelConverter"));
const MeliExpeditionHub = lazyWithRetry(() => import("./components/MeliExpeditionHub"));
const LunchControl = lazyWithRetry(() => import("./components/LunchControl"));
const ProductQr3DScanner = lazyWithRetry(() => import("./components/ProductQr3DScanner"));
const TruckDeliveryCheck = lazyWithRetry(() => import("./components/TruckDeliveryCheck"));

const TAB_LABELS = {
  welcome: "Início operacional",
  kiosk: "Apontar atividade",
  "errors-kiosk": "Apontar erro",
  conference: "Conferência",
  "meli-expedition": "Expedição Mercado Livre",
  "zpl-labels": "Etiquetas ZPL → A4",
  "stock-map": "Mapa do estoque (2D)",
  "stock-map-3d": "Mapa do estoque (3D)",
  "stock-map-history": "Histórico do mapa",
  "stock-scan": "Coletar endereços",
  "product-qr-3d": "Scan QR 3D & Super Estoque",
  "truck-delivery": "Conferência de Entrega na Obra",
  schedules: "Agenda de recebimentos",
  "lunch-control": "Controle de Almoço (1h16)",
  checklist: "Checklist do CD",
  rotation: "Rotação de tarefas",
  "daily-routine": "Rotina do Líder",
  panel: "Indicadores",
  "my-profile": "Meu perfil",
  badges: "Crachás",
  equipment: "Equipamentos",
  "sales-query": "Equipe comercial",
  shortages: "Faltas de material",
  "admin-master": "Central de controle",
  team: "Cadastros",
  audit: "Auditoria",
};

function ScreenFallback() {
  return (
    <div className="screen-fallback" role="status" aria-live="polite">
      <div className="loading-spinner" />
      <div>Carregando tela...</div>
    </div>
  );
}

export default function App() {
  const { session, loading: authLoading } = useAuth();

  const [tab, setTab] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("code")) return "meli-expedition";
      const savedTab = params.get("tab");
      if (savedTab && /^[a-z0-9-]+$/i.test(savedTab)) return savedTab;
    }
    return "welcome";
  });
  const [isAdmin, setIsAdmin] = useState(false);

  // Roteamento simples por URL:
  // "/" = Tela Inicial (apresentação)
  // "/funcionario" = Área do Funcionário (login por código + painel operacional)
  // "/tv" = Painel TV (tratado em main.jsx)
  const [routePath, setRoutePath] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname.replace(/\/+$/, "") || "/" : "/"
  );

  function navigateTo(nextPath) {
    const clean = nextPath === "/" ? "/" : nextPath.replace(/\/+$/, "");
    if (typeof window !== "undefined" && window.location.pathname !== clean) {
      window.history.pushState({}, "", clean);
    }
    setRoutePath(clean);
  }

  useEffect(() => {
    function onPopState() {
      setRoutePath(window.location.pathname.replace(/\/+$/, "") || "/");
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const isEmployeeRoute = routePath === "/funcionario" || routePath.startsWith("/funcionario/");

  const [cmdOpen, setCmdOpen] = useState(false);
  const [mapFocusAreaId, setMapFocusAreaId] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const menuButtonRef = useRef(null);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [globalFilter, setGlobalFilter] = useState(null);
  const [profileOperator, setProfileOperator] = useState(null);
  const [overdueLunches, setOverdueLunches] = useState([]);
  const lunchAlertedRef = useRef(new Set());

  const {
    loaded, connectionError, actionError, usingDefaults, realtimeStatus,
    operators, activities, errorTypes, vehicles, shortages, alertThreshold,
    entries, activeSessions, separationErrors,
    loadAll, loadEntries, resetEntries, resetSeparationErrors, resetShortages,
  } = useAppData(session);

  // Operador logado (controla tela inicial por código e role: 'operator' | 'lider' | 'admin')
  const [currentOperator, setCurrentOperator] = useState(() => {
    try {
      const saved = sessionStorage.getItem("aponta_current_operator");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  function handleOperatorLogin(op) {
    setCurrentOperator(op);
    try {
      sessionStorage.setItem("aponta_current_operator", JSON.stringify(op));
      sessionStorage.setItem(
        "aponta_schedule_operator",
        JSON.stringify({ code: op.code, name: op.name, role: op.role })
      );
    } catch { /* ignora */ }
    setTab("welcome");
    navigateTo("/funcionario");
  }

  function handleOperatorLogout() {
    setCurrentOperator(null);
    setIsAdmin(false);
    try {
      sessionStorage.removeItem("aponta_current_operator");
      sessionStorage.removeItem("aponta_schedule_operator");
    } catch { /* ignora */ }
    lockAdminSession();
    navigateTo("/funcionario");
  }

  // Líder/Gestor OU admin pode acessar Checklist, Rotação e Rotina do Líder
  const isLeader =
    isAdmin ||
    currentOperator?.role === "lider" ||
    currentOperator?.role === "gestor" ||
    currentOperator?.role === "admin" ||
    (Array.isArray(currentOperator?.roles) &&
      (currentOperator.roles.includes("lider") || currentOperator.roles.includes("gestor")));

  const alertedRef = useRef(new Set());

  const [updateReady, setUpdateReady] = useState(null);
  useEffect(() => registerServiceWorker({ onUpdateReady: setUpdateReady }), []);

  // Girou a tela / redimensionou para largura de desktop: fecha a gaveta
  // (senão o fundo escuro ficaria cobrindo a tela).
  useEffect(() => {
    if (!isMobile) setMobileMenuOpen(false);
  }, [isMobile]);

  // Persiste a aba atual na URL (?tab=...) para manter o módulo aberto ao atualizar (F5)
  useEffect(() => {
    if (typeof window === "undefined" || !isEmployeeRoute) return;
    const url = new URL(window.location.href);
    if (tab === "welcome") {
      url.searchParams.delete("tab");
    } else {
      url.searchParams.set("tab", tab);
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.replaceState({}, "", nextUrl);
    }
  }, [tab, isEmployeeRoute]);

  // Atalhos rápidos de teclado para operação ágil (Alt+1..5)
  useEffect(() => {
    if (!isEmployeeRoute || (!currentOperator && !isAdmin)) return undefined;
    const onShortcut = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const map = {
        "1": "kiosk",
        "2": "conference",
        "3": "meli-expedition",
        "4": "stock-map",
        "5": isLeader || isAdmin ? "lunch-control" : "zpl-labels",
      };
      const targetTab = map[e.key];
      if (targetTab) {
        e.preventDefault();
        setTab(targetTab);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [isEmployeeRoute, currentOperator, isAdmin, isLeader]);

  // Gaveta aberta: Esc fecha (e devolve o foco ao botão) e o fundo não rola.
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  // Admin: trava sozinho depois de 30 min sem uso e confere no servidor se a
  // sessão de admin (aberta pelo PIN) ainda vale. Se expirou, volta ao PIN.
  const lastActivityRef = useRef(Date.now());
  useEffect(() => {
    if (!isAdmin) return undefined;
    const IDLE_MS = 30 * 60 * 1000;
    lastActivityRef.current = Date.now();
    const touch = () => { lastActivityRef.current = Date.now(); };
    const events = ["pointerdown", "keydown", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));

    const iv = setInterval(async () => {
      if (Date.now() - lastActivityRef.current > IDLE_MS) {
        setIsAdmin(false);
        setTab("kiosk");
        lockAdminSession();
        return;
      }
      const stillValid = await checkAdminSession();
      if (stillValid === false) {
        setIsAdmin(false);
        setTab("kiosk");
      }
    }, 60 * 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touch));
      clearInterval(iv);
    };
  }, [isAdmin]);

  // Reenvia o que ficou guardado offline (iniciar/finalizar atividade)
  useEffect(() => {
    if (!session) return undefined;
    return startAutoSync(() => { loadEntries(); });
  }, [session, loadEntries]);

  // Sincroniza currentOperator com a lista atualizada de operadores do banco
  useEffect(() => {
    if (!currentOperator || !operators.length) return;
    const found = operators.find((o) => String(o.code) === String(currentOperator.code));
    if (found && found !== currentOperator) {
      setCurrentOperator(found);
      try {
        sessionStorage.setItem("aponta_current_operator", JSON.stringify(found));
      } catch { /* ignora */ }
    }
  }, [operators, currentOperator]);

  useEffect(() => {
    if (!isPushEnabled()) return;
    const iv = setInterval(() => {
      const now = Date.now();
      activeSessions.forEach((s) => {
        const pausedSecs = s.total_paused_seconds || 0;
        const elapsed = Math.max(0, Math.round((now - new Date(s.start_time).getTime()) / 1000) - pausedSecs);
        const cfg = activities.find((a) => a.name === s.activity);
        const threshold = cfg?.target_seconds || alertThreshold || DEFAULT_ALERT_THRESHOLD;
        if (elapsed > threshold && !alertedRef.current.has(s.operator_code)) {
          alertedRef.current.add(s.operator_code);
          notifyLateActivity(s, elapsed);
        }
        if (elapsed <= threshold && alertedRef.current.has(s.operator_code)) {
          alertedRef.current.delete(s.operator_code);
        }
      });
    }, 60 * 1000);
    return () => clearInterval(iv);
  }, [activeSessions, activities, alertThreshold]);

  // Monitor global de almoço atrasado (> 1h16 sem tolerância) — exclusivo para Líder / Admin
  useEffect(() => {
    if (!session || !(isLeader || isAdmin)) {
      setOverdueLunches([]);
      return undefined;
    }
    let cancelled = false;
    async function checkLunchOverdue() {
      try {
        const { data } = await supabase
          .from("lunch_breaks")
          .select("id, operator_code, operator_name, start_time, allowed_minutes, status")
          .eq("status", "in_progress");
        if (cancelled) return;
        const now = Date.now();
        const late = [];
        for (const r of data || []) {
          const ev = evaluateActiveLunch(r, now);
          if (ev.isOverdue) {
            late.push({ ...r, exceededSec: ev.exceededSec });
            if (!lunchAlertedRef.current.has(r.id)) {
              lunchAlertedRef.current.add(r.id);
              notifyLateLunch(r, ev.exceededSec, () => setTab("lunch-control"));
            }
          }
        }
        setOverdueLunches(late);
      } catch {
        /* silencia se offline */
      }
    }
    checkLunchOverdue();
    const iv = setInterval(checkLunchOverdue, 30 * 1000);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [session, isLeader, isAdmin]);

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Atalhos entre o mapa 2D, o mapa 3D, inventário cíclico e a coleta por código de barras
  function goScanArea(area) {
    try { sessionStorage.setItem("aponta_scan_prefill", JSON.stringify({ areaId: area.id })); } catch { /* ignora */ }
    setTab("stock-scan");
  }
  function goScanTask(task) {
    try {
      if (task?.id) {
        sessionStorage.setItem("aponta_scan_prefill", JSON.stringify({ cyclicTaskId: task.id, areaId: task.area_id }));
      }
    } catch { /* ignora */ }
    setTab("stock-scan");
  }
  function goMapArea(area) {
    setMapFocusAreaId(area.id);
    setTab("stock-map");
  }

  function lockAdmin() {
    setIsAdmin(false);
    setTab("kiosk");
    lockAdminSession(); // encerra também a sessão de admin no servidor
  }
  function handleViewOperator(op) { setProfileOperator(op); setTab("panel"); }
  function handleApplyFilter({ type, value }) { setGlobalFilter({ type, value, ts: Date.now() }); }
  function handleOpenAdminMaster(payload) {
    setIsAdmin(true);
    setTab("admin-master");
    void payload;
  }

  // Rota "/" sempre mostra a Tela Inicial editorial (link independente de /funcionario e /tv)
  if (!isEmployeeRoute) {
    return (
      <LandingPage
        mode={session ? "operator" : "auth"}
        operators={operators}
        currentOperator={currentOperator}
        onEnterEmployeeArea={() => navigateTo("/funcionario")}
        onEnterLogin={() => {
          setShowLogin(true);
          navigateTo("/funcionario");
        }}
        onOperatorLogin={handleOperatorLogin}
      />
    );
  }

  if (authLoading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <div>Verificando sessão...</div>
      </div>
    );
  }

  if (!session) {
    return <LoginScreen onBackToLanding={() => navigateTo("/")} />;
  }

  if (!loaded) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <div>Carregando...</div>
      </div>
    );
  }

  // Em /funcionario, se ainda não identificou o operador, abre direto o acesso por código + senha
  if (!currentOperator && !isAdmin) {
    return (
      <LandingPage
        mode="operator"
        operators={operators}
        onOperatorLogin={handleOperatorLogin}
        onBackToLanding={() => navigateTo("/")}
        standaloneGate
      />
    );
  }

  const adminTabs = [
    "executive", "panel", "team", "manual", "audit", "sales-team",
    "admin-master", "goals", "csv-import", "fraud", "reports-scheduler",
    "stock-map-edit", "turn-comparison", "sound-settings",
    "alert-settings", "team-goals", "achievements",
    "stock-map-history", "monthly-report", "workload", "pauses", "health", "address-labels",
    "routine-settings",
  ];

  const isMorningNow = new Date().getHours() < 13;
  const isMapTab = tab === "stock-map" || tab === "stock-map-3d" || tab === "stock-map-history";

  const shortagesByEntry = (() => {
    const m = {};
    (shortages || []).forEach((s) => {
      if (!m[s.entry_id]) m[s.entry_id] = [];
      m[s.entry_id].push(s);
    });
    return m;
  })();

  return (
    <div className="app-shell">
      {missingConfig && (
        <div className="global-banner">
          Supabase NÃO está configurado — nenhum dado está sendo salvo.
        </div>
      )}

      {/* ↓↓↓ NOVO: Sidebar recebe currentOperator para filtrar itens ↓↓↓ */}
      {/* Botão hambúrguer: só aparece no celular (via CSS) */}
      <button
        ref={menuButtonRef}
        className="mobile-menu-btn"
        type="button"
        onClick={() => setMobileMenuOpen(true)}
        aria-label="Abrir menu"
        aria-expanded={mobileMenuOpen}
        aria-controls="app-sidebar"
      >
        ☰
      </button>

      {/* Fundo escuro atrás da gaveta; tocar nele fecha o menu */}
      {mobileMenuOpen && (
        <div
          className="mobile-menu-backdrop visible"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <Sidebar
        id="app-sidebar"
        tab={tab}
        setTab={(t) => {
          setTab(t);
          setMobileMenuOpen(false);
        }}
        isAdmin={isAdmin}
        onLock={lockAdmin}
        onOperatorLogout={handleOperatorLogout}
        currentOperator={currentOperator}
        mobileOpen={mobileMenuOpen}
      />

      <main className="main">
        <div className="pui-topbar">
          <div className="pui-topbar-left">
            {tab !== "welcome" && (
              <button
                type="button"
                className="btn-small"
                onClick={() => setTab("welcome")}
                title="Voltar para o início operacional"
              >
                ← Início
              </button>
            )}
            <span className="pui-topbar-crumb">
              {TAB_LABELS[tab] || "Aponta CD"}
            </span>
          </div>

          <div className="pui-topbar-right">
            <span
              className={`pui-sync-pill ${
                realtimeStatus === "offline"
                  ? "is-offline"
                  : realtimeStatus === "connecting"
                  ? "is-warn"
                  : ""
              }`}
              title="Status da sincronização em tempo real"
            >
              <span className="pui-sync-dot" aria-hidden="true" />
              <span>
                {realtimeStatus === "offline"
                  ? "Offline"
                  : realtimeStatus === "connecting"
                  ? "Reconectando"
                  : "Sincronizado"}
              </span>
            </span>

            <button
              type="button"
              className="pui-cmd-trigger"
              onClick={() => setCmdOpen(true)}
              title="Abrir busca rápida (Ctrl+K)"
            >
              <IconSearch size={13} />
              <span>Ir para…</span>
              <kbd className="pui-kbd">Ctrl K</kbd>
            </button>

            <span className="pui-clock-pill">
              {isMorningNow ? <IconCloudSun size={13} /> : <IconSun size={13} />}
              <span>Turno {shiftFor(new Date())}</span>
              <span style={{ opacity: 0.45 }}>·</span>
              <span>{fmtDate(new Date())}</span>
            </span>
          </div>
        </div>
        {import.meta.env.VITE_APP_ENV && import.meta.env.VITE_APP_ENV !== "production" && (
          <div className="env-banner" role="note">AMBIENTE DE {String(import.meta.env.VITE_APP_ENV).toUpperCase()}: os dados daqui não são os reais</div>
        )}
        <StatusBar realtimeStatus={realtimeStatus} updateReady={updateReady} />
        {connectionError && (
          <div className="alert-card alert-danger">
            <strong>Sem conexão com o banco de dados.</strong>
            <p className="alert-detail">
              Detalhe técnico: <code>{connectionError}</code>
            </p>
            <button className="btn btn-secondary btn-sm" onClick={loadAll}>Tentar novamente</button>
          </div>
        )}

        {usingDefaults && !connectionError && (
          <div className="alert-card alert-warning">
            Exibindo dados padrão — o banco está vazio.
          </div>
        )}

        {actionError && <div className="alert-card alert-danger">{actionError}</div>}

        {(isLeader || isAdmin) && overdueLunches.length > 0 && tab !== "lunch-control" && (
          <div className="lunch-global-alert" role="alert">
            <div className="lunch-global-alert-left">
              <IconClock size={17} />
              <span>
                <strong>Almoço excedido (&gt; 1h16):</strong>{" "}
                {overdueLunches
                  .map((l) => `${l.operator_name} (+${Math.ceil(l.exceededSec / 60)} min)`)
                  .join(", ")}
              </span>
            </div>
            <button
              type="button"
              className="btn-small"
              onClick={() => setTab("lunch-control")}
            >
              Abrir Controle de Almoço
            </button>
          </div>
        )}

        <Suspense fallback={<ScreenFallback />}>
        {isMapTab && (
          <div className="card" style={{ padding: "10px 14px", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className={`quick-filter-btn ${tab === "stock-map" ? "active" : ""}`}
                onClick={() => setTab("stock-map")}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <IconMapPin size={14} /> Mapa 2D
              </button>
              <button
                type="button"
                className={`quick-filter-btn ${tab === "stock-map-3d" ? "active" : ""}`}
                onClick={() => setTab("stock-map-3d")}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <IconLayers size={14} /> Mapa 3D
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className={`quick-filter-btn ${tab === "stock-map-history" ? "active" : ""}`}
                  onClick={() => setTab("stock-map-history")}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <IconHistory size={14} /> Histórico do Mapa
                </button>
              )}
            </div>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {isAdmin ? "Modo Admin: visualização e edição liberadas" : "Modo consulta: visualização e pesquisa"}
            </span>
          </div>
        )}
        <div key={tab} className="tab-stage">
          {tab === "welcome" && (
            <EmployeeHome
              currentOperator={currentOperator}
              isLeader={isLeader}
              isAdmin={isAdmin}
              entries={entries}
              activeSessions={activeSessions}
              onSelectTab={setTab}
              onOpenCommandPalette={() => setCmdOpen(true)}
            />
          )}
          {tab === "landing" && (
            <LandingPage
              mode="authenticated"
              isAuthenticated
              currentOperator={currentOperator}
              onEnterLogin={() => setTab("welcome")}
              onOpenMap2D={() => setTab("stock-map")}
              onOpenMap3D={() => setTab("stock-map-3d")}
            />
          )}
          {tab === "kiosk" && (
            <Kiosk
              operators={operators}
              activities={activities}
              vehicles={vehicles}
              entries={entries}
              activeSessions={activeSessions}
              alertThreshold={alertThreshold}
              isAdmin={isAdmin}
              currentOperator={currentOperator}
              refreshEntries={loadEntries}
            />
          )}
          {tab === "errors-kiosk" && (
            <ErrorKiosk operators={operators} errorTypes={errorTypes} currentOperator={currentOperator} />
          )}
          {tab === "schedules" && (
            <ScheduleManager operators={operators} isAdmin={isAdmin} currentOperator={currentOperator} />
          )}
          {tab === "conference" && (
            <ConferenceTable
              operators={operators}
              isAdmin={isAdmin}
              currentOperator={currentOperator}
              activeSessions={activeSessions}
            />
          )}
          {tab === "shortages" && (
            <ShortagePanel initialScope="all" onOpenScanTask={goScanTask} />
          )}
          {tab === "transfer-shortages" && (
            <ShortagePanel initialScope="transferencia" onOpenScanTask={goScanTask} />
          )}
          {tab === "supplier-shortages" && (
            <SupplierShortages />
          )}
          {tab === "checklist" && (isLeader || isAdmin) && (
            <CdChecklist operators={operators} isAdmin={isAdmin} currentOperator={currentOperator} />
          )}
          {tab === "equipment" && (
            <EquipmentManager isAdmin={isAdmin} operators={operators} />
          )}
          {tab === "my-profile" && currentOperator && (
            <OperatorProfile
              operator={currentOperator}
              entries={entries}
              activities={activities}
              separationErrors={separationErrors}
              shortagesByEntry={shortagesByEntry}
              editable
            />
          )}
          {tab === "badges" && (
            <BadgePrinter
              operators={operators}
              currentOperator={currentOperator}
              isAdmin={isAdmin}
              onManageOperators={() => setTab("team")}
              onRefreshOperators={loadAll}
            />
          )}
          {tab === "sales-query" && (
            <SalesTeamQuery />
          )}
          {tab === "rotation" && (isLeader || isAdmin) && (
            <RotationManager
              operators={operators}
              isAdmin={isAdmin}
              currentOperator={currentOperator}
            />
          )}
          {tab === "goals-dashboard" && (
            <GoalsDashboard />
          )}
          {tab === "stock-map" && (
            <StockMap isAdmin={isAdmin} onScanArea={goScanArea} focusAreaId={mapFocusAreaId} entries={entries} shortages={shortages} />
          )}
          {tab === "zpl-labels" && (
            <ZplLabelConverter />
          )}
          {tab === "meli-expedition" && (
            <MeliExpeditionHub />
          )}

          {/* ↓↓↓ Rotina do Líder e Controle de Almoço (líder/gestor ou admin) ↓↓↓ */}
          {tab === "daily-routine" && (isLeader || isAdmin) && (
            <DailyRoutine currentOperator={currentOperator} onOpenScanTask={goScanTask} />
          )}
          {tab === "lunch-control" && (isLeader || isAdmin) && (
            <LunchControl
              operators={operators}
              activeSessions={activeSessions}
              currentOperator={currentOperator}
              isAdmin={isAdmin}
            />
          )}

          {(adminTabs.includes(tab) || ((tab === "checklist" || tab === "rotation" || tab === "daily-routine" || tab === "lunch-control") && !isLeader)) && !isAdmin && (
            <AdminGate onUnlock={() => setIsAdmin(true)} />
          )}

          {tab === "executive" && isAdmin && (
            <ExecutiveView entries={entries} activities={activities} operators={operators} activeSessions={activeSessions} separationErrors={separationErrors} shortages={shortages} onViewOperator={handleViewOperator} />
          )}
          {tab === "panel" && isAdmin && (
            <Panel
              entries={entries}
              activities={activities}
              operators={operators}
              activeSessions={activeSessions}
              separationErrors={separationErrors}
              shortages={shortages}
              alertThreshold={alertThreshold}
              isAdmin={isAdmin}
              onResetEntries={resetEntries}
              onResetSeparationErrors={resetSeparationErrors}
              onResetShortages={resetShortages}
              externalProfileOperator={profileOperator}
              onExternalProfileHandled={() => setProfileOperator(null)}
              externalFilter={globalFilter}
              onExternalFilterHandled={() => setGlobalFilter(null)}
              onOpenAdminMaster={handleOpenAdminMaster}
            />
          )}
          {tab === "turn-comparison" && isAdmin && (
            <TurnComparison
              entries={entries}
              activities={activities}
              separationErrors={separationErrors}
              shortagesByEntry={shortagesByEntry}
            />
          )}
          {tab === "team-goals" && isAdmin && (
            <TeamGoals />
          )}
          {tab === "achievements" && isAdmin && (
            <Achievements operators={operators} />
          )}
          {tab === "stock-map-history" && isAdmin && (
            <StockMapHistory />
          )}
          {tab === "monthly-report" && isAdmin && (
            <MonthlyReport />
          )}
          {tab === "alert-settings" && isAdmin && (
            <AlertSettings />
          )}
          {tab === "manual" && isAdmin && (
            <ManualEntry operators={operators} activities={activities} refreshEntries={loadEntries} />
          )}
          {tab === "admin-master" && isAdmin && (
            <AdminMaster operators={operators} />
          )}
          {tab === "team" && isAdmin && (
            <TeamManager operators={operators} activities={activities} errorTypes={errorTypes} vehicles={vehicles} alertThreshold={alertThreshold} refreshConfig={loadAll} />
          )}
          {tab === "sound-settings" && isAdmin && (
            <SoundSettings />
          )}
          {tab === "stock-map-3d" && <StockMap3D isAdmin={isAdmin} onScanArea={goScanArea} onOpenMap={goMapArea} entries={entries} shortages={shortages} />}
          {tab === "stock-scan" && <StockScan operators={operators} currentOperator={currentOperator} onOpenMap={goMapArea} />}
          {tab === "product-qr-3d" && (
            <ProductQr3DScanner
              onOpenMap2D={goMapArea}
              onOpenMap3D={(areaId) => {
                setMapFocusAreaId(areaId);
                setTab("stock-map-3d");
              }}
            />
          )}
          {tab === "truck-delivery" && (
            <TruckDeliveryCheck currentOperator={currentOperator} vehicles={vehicles} />
          )}
          {tab === "address-labels" && isAdmin && <AddressLabels />}
          {tab === "workload" && isAdmin && <Workload entries={entries} activeSessions={activeSessions} onNavigate={setTab} />}
          {tab === "pauses" && isAdmin && <PauseReasons activeSessions={activeSessions} />}
          {tab === "health" && isAdmin && (
            <SystemHealth realtimeStatus={realtimeStatus} entriesCount={entries.length} updateReady={updateReady} />
          )}
          {tab === "audit" && isAdmin && (
            <AuditLog />
          )}
          {tab === "sales-team" && isAdmin && (
            <SalesTeamManager />
          )}
          {tab === "goals" && isAdmin && (
            <GoalsManager operators={operators} isAdmin={isAdmin} />
          )}
          {tab === "csv-import" && isAdmin && (
            <CsvImport />
          )}
          {tab === "fraud" && isAdmin && (
            <FraudPanel operators={operators} />
          )}
          {tab === "reports-scheduler" && isAdmin && (
            <ReportsScheduler />
          )}
          {/* ↓↓↓ NOVO: Config. Rotina (só admin) ↓↓↓ */}
          {tab === "routine-settings" && isAdmin && (
            <RoutineSettings />
          )}
        </div>
        </Suspense>

        <div className="footer-note">
          Aponta CD
        </div>
      </main>

      <PushSetup
        activeSessions={activeSessions}
        entries={entries}
        isLeader={isLeader}
        isAdmin={isAdmin}
        onNavigate={setTab}
      />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        operators={operators}
        entries={entries}
        activities={activities}
        isAdmin={isAdmin}
        isLeader={isLeader}
        onNavigate={setTab}
        onViewOperator={handleViewOperator}
        onApplyFilter={handleApplyFilter}
      />
    </div>
  );
}