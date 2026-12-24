import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import ThemeToggle from "./ThemeToggle";
import BrandMark from "./BrandMark";
import { StatusBadge } from "./ui/StateBlock";
import {
  IconTv,
  IconChevronRight,
  IconLock,
  IconCheck,
} from "./Icons";

const SPRING_SNAPPY = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 };
const SPRING_SMOOTH = { type: "spring", stiffness: 180, damping: 28, mass: 0.9 };
const EASE_EDITORIAL = [0.16, 1, 0.3, 1];

const MATRIX_PILLARS = [
  {
    num: "01",
    tag: "VISIBILIDADE",
    title: "Operação lida no instante em que acontece",
    desc: "Substitua planilhas e conferências tardias por um retrato vivo de quem está operando, em qual tarefa e há quanto tempo.",
    figure: "Tempo real",
    caption: "Piso + Painel TV sincronizados",
  },
  {
    num: "02",
    tag: "RASTREABILIDADE",
    title: "Cada pedido com responsável e horário auditáveis",
    desc: "Da separação à conferência, o sistema registra quem executou, quem validou e qualquer divergência encontrada na hora.",
    figure: "100%",
    caption: "Histórico completo por ocorrência",
  },
  {
    num: "03",
    tag: "PRECISÃO",
    title: "Endereçamento exato em planta 2D e 3D",
    desc: "Localize SKUs em segundos por rua, coluna e nível sem depender da memória da equipe ou perder minutos procurando mercadoria.",
    figure: "2D / 3D",
    caption: "Planta sincronizada do galpão",
  },
  {
    num: "04",
    tag: "PREVISIBILIDADE",
    title: "Alertas progressivos antes que o atraso aconteça",
    desc: "A liderança recebe sinais antecipados quando uma atividade ou fila se aproxima do limite, agindo antes do gargalo travar a expedição.",
    figure: "80% → 100%",
    caption: "Escalonamento preventivo",
  },
];

const FLOW_STAGES = [
  {
    num: "01",
    title: "Recebimento e Doca",
    desc: "Controle de janelas programadas, registro imediato de chegada por fornecedor e liberação organizada para armazenagem.",
    code: "DOCA-01",
    status: "done",
    statusLabel: "Conferido",
    rows: [
      { left: "Agenda de recebimento do turno", right: "Sincronizada" },
      { left: "Registro de nota fiscal e fornecedor", right: "Auditado" },
    ],
  },
  {
    num: "02",
    title: "Armazenagem e Mapa Vivo",
    desc: "Cada produto vinculado ao endereço físico na planta 2D e 3D, pronto para consulta instantânea na separação.",
    code: "1C1105EA",
    status: "in_progress",
    statusLabel: "Indexado",
    rows: [
      { left: "Endereço principal + reserva", right: "Rua C · Nível 1" },
      { left: "Atualização por coleta no celular", right: "Tempo real" },
    ],
  },
  {
    num: "03",
    title: "Separação e Conferência",
    desc: "Apontamento ágil compatível com leitor de código de barras, fila de conferência priorizada e apontamento imediato de faltas.",
    code: "MESA-CONF",
    status: "pending",
    statusLabel: "Prioridade ativa",
    rows: [
      { left: "Leitura por código + Enter confirma", right: "Offline-first" },
      { left: "Alerta automático de fila > 10 min", right: "Monitorado" },
    ],
  },
  {
    num: "04",
    title: "Expedição e Indicadores",
    desc: "Faturamento, emissão de etiquetas e leitura consolidada de produtividade, erros e ritmo da equipe por turno.",
    code: "EXP-LIVE",
    status: "done",
    statusLabel: "Pronto p/ saída",
    rows: [
      { left: "Produtividade e metas do turno", right: "Atualizado" },
      { left: "Exibição contínua no Painel TV", right: "Ao vivo" },
    ],
  },
];

const RACK_SAMPLE = [
  "1A01", "1A02", "1A03", "1A04", "1A05", "1A06",
  "1B01", "1B02", "1B03", "1B04", "1B05", "1B06",
  "1C01", "1C02", "1C05", "1C06", "1C07", "1C08",
];

function fmtTick(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function LandingPage({
  mode = "auth", // "auth" | "operator" | "authenticated"
  operators = [],
  onEnterLogin,
  onEnterEmployeeArea,
  onOperatorLogin,
  onBackToLanding,
  standaloneGate = false,
  isAuthenticated = false,
  onOpenMap2D,
  onOpenMap3D,
}) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [shake, setShake] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [empFieldsUnlocked, setEmpFieldsUnlocked] = useState(false);
  const [stageTab, setStageTab] = useState("operacao"); // "operacao" | "estoque" | "qualidade" | "turno"
  const [selectedRack, setSelectedRack] = useState("1C05");
  const [activeFlowIdx, setActiveFlowIdx] = useState(0);
  const [liveTick, setLiveTick] = useState(0);
  const inputRef = useRef(null);
  const pageRef = useRef(null);
  const heroRef = useRef(null);

  const isOperatorGate = mode === "operator";
  const activeOperatorsCount = operators.filter((o) => o.active !== false).length;
  const currentYear = new Date().getFullYear();

  // Física de scroll real no Palco do Hero (Ambi / Linear feel)
  const { scrollYProgress } = useScroll({
    container: pageRef,
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 140, damping: 24, mass: 0.4 });
  const stageScale = useTransform(smoothProgress, [0, 0.5], [1, 0.975]);
  const stageY = useTransform(smoothProgress, [0, 1], [0, -28]);

  useEffect(() => {
    if (standaloneGate) return undefined;
    const iv = setInterval(() => setLiveTick((t) => t + 1), 1000);
    return () => clearInterval(iv);
  }, [standaloneGate]);

  useEffect(() => {
    if (!authModalOpen && !standaloneGate) return undefined;
    setCode("");
    setPassword("");
    setCodeError("");
    setEmpFieldsUnlocked(false);
    const t = setTimeout(() => {
      setEmpFieldsUnlocked(true);
      inputRef.current?.focus();
    }, 120);
    const onKey = (e) => {
      if (e.key === "Escape" && authModalOpen) setAuthModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [authModalOpen, standaloneGate]);

  function handleHeroPointerMove(e) {
    if (!heroRef.current) return;
    const rect = heroRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    heroRef.current.style.setProperty("--mx", `${x.toFixed(1)}%`);
    heroRef.current.style.setProperty("--my", `${y.toFixed(1)}%`);
  }

  function openEmployeeArea(e) {
    if (e) e.preventDefault();
    if (onEnterEmployeeArea) {
      onEnterEmployeeArea();
      return;
    }
    if (isOperatorGate) {
      setCodeError("");
      setAuthModalOpen(true);
    } else {
      onEnterLogin?.();
    }
  }

  function triggerError(msg) {
    setCodeError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 450);
  }

  function handleCodeSubmit(e) {
    if (e) e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanPass = password.trim().toUpperCase();
    if (!cleanCode) {
      triggerError("Digite seu código de funcionário.");
      return;
    }
    if (!cleanPass) {
      triggerError("Digite sua senha.");
      return;
    }
    const found = (operators || []).find(
      (op) => String(op.code || "").trim().toUpperCase() === cleanCode && op.active !== false
    );
    if (!found) {
      triggerError(`Código "${cleanCode}" não encontrado ou inativo.`);
      return;
    }
    const expectedPass = String(found.password || found.code || "").trim().toUpperCase();
    if (cleanPass !== expectedPass) {
      triggerError("Senha incorreta. (Dica: use os números do seu código.)");
      return;
    }
    setCodeError("");
    setAuthModalOpen(false);
    onOperatorLogin?.(found);
  }

  // Página dedicada em /funcionario para o colaborador entrar com código + senha
  if (standaloneGate) {
    return (
      <div className="login-page">
        <div className="login-theme-corner">
          <ThemeToggle compact showColors={false} />
        </div>

        <div className={`br-modal-card ${shake ? "shake" : ""}`} style={{ maxWidth: 440 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <BrandMark variant="lockup" />
            {onBackToLanding && (
              <a
                href="/"
                className="btn-small"
                style={{ textDecoration: "none" }}
                onClick={(e) => {
                  e.preventDefault();
                  onBackToLanding();
                }}
              >
                Voltar ao início
              </a>
            )}
          </div>

          <div className="br-operator-head" style={{ marginBottom: 18 }}>
            <div className="br-operator-icon">
              <IconLock size={18} />
            </div>
            <div>
              <h2 id="employee-modal-title">Área do Funcionário</h2>
              <p>Informe seu código e sua senha para acessar</p>
            </div>
          </div>

          <form onSubmit={handleCodeSubmit} autoComplete="off" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <label className="br-field-label" htmlFor="emp-code-standalone">Código do funcionário</label>
              <input
                id="emp-code-standalone"
                name="aponta_emp_code_guard"
                ref={inputRef}
                type="text"
                inputMode="numeric"
                className="br-code-input"
                placeholder="Digite seu código"
                value={code}
                readOnly={!empFieldsUnlocked}
                onFocus={() => setEmpFieldsUnlocked(true)}
                onPointerDown={() => setEmpFieldsUnlocked(true)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.includes("@")) return;
                  setCodeError("");
                  setCode(val);
                }}
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
              />
            </div>

            <div>
              <label className="br-field-label" htmlFor="emp-pass-standalone">Senha</label>
              <div style={{ position: "relative" }}>
                <input
                  id="emp-pass-standalone"
                  name="aponta_emp_pass_guard"
                  type={showPass ? "text" : "password"}
                  inputMode="numeric"
                  className="br-code-input"
                  style={{ paddingRight: 78 }}
                  placeholder="••••"
                  value={password}
                  readOnly={!empFieldsUnlocked}
                  onFocus={() => setEmpFieldsUnlocked(true)}
                  onPointerDown={() => setEmpFieldsUnlocked(true)}
                  onChange={(e) => {
                    setCodeError("");
                    setPassword(e.target.value);
                  }}
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                />
                <button
                  type="button"
                  className="br-pass-toggle"
                  onClick={() => setShowPass((v) => !v)}
                >
                  {showPass ? "Ocultar" : "Ver"}
                </button>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 5 }}>
                Primeiro acesso: use os números do seu próprio código como senha.
              </div>
            </div>

            {codeError && (
              <div className="login-error" role="alert" style={{ margin: 0 }}>
                {codeError}
              </div>
            )}

            <button type="submit" className="br-submit-btn" style={{ marginTop: 4 }}>
              <span>Entrar no sistema</span>
              <IconChevronRight size={16} />
            </button>
          </form>

          {activeOperatorsCount === 0 && onOperatorLogin && (
            <button
              type="button"
              className="btn-small"
              style={{ width: "100%", marginTop: 12, justifyContent: "center" }}
              onClick={() => onOperatorLogin({ code: "ADMIN", name: "Administrador", role: "lider" })}
            >
              Primeiro acesso (cadastrar equipe)
            </button>
          )}

          <div className="br-operator-foot" style={{ justifyContent: "center" }}>
            <span><IconCheck size={13} /> Acesso protegido</span>
          </div>
        </div>
      </div>
    );
  }

  const activeStage = FLOW_STAGES[activeFlowIdx] || FLOW_STAGES[0];

  return (
    <MotionConfig reducedMotion="user">
      <div ref={pageRef} className={`za-page ${isAuthenticated ? "is-embedded" : ""}`}>
        {/* ============ HEADER EDITORIAL ============ */}
        {!isAuthenticated && (
          <header className="za-header">
            <div className="za-header-inner">
              <a href="#topo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
                <BrandMark variant="lockup" />
              </a>

              <nav className="za-nav" aria-label="Navegação principal">
                <a href="#controle">Controle</a>
                <a href="#fluxo">Fluxo operacional</a>
                <a href="/tv" target="_blank" rel="noopener noreferrer">Painel TV</a>
              </nav>

              <div className="za-header-actions">
                <ThemeToggle compact showColors={false} />
                <a
                  href="/funcionario"
                  className="za-btn za-btn-primary"
                  onClick={openEmployeeArea}
                >
                  <span>Área do Funcionário</span>
                  <IconChevronRight size={15} />
                </a>
              </div>
            </div>
          </header>
        )}

        <main>
          {/* ============ SEÇÃO 1: HERO + PALCO COM FÍSICA DE SCROLL ============ */}
          <section
            id="topo"
            ref={heroRef}
            className="za-hero"
            onPointerMove={handleHeroPointerMove}
          >
            <div className="za-hero-grid-bg" aria-hidden="true" />
            <div className="za-ambient-orb za-ambient-orb--1" aria-hidden="true" />
            <div className="za-ambient-orb za-ambient-orb--2" aria-hidden="true" />
            <div className="za-cursor-glow" aria-hidden="true" />

            <div className="za-wrap">
              <div className="za-hero-center">
                <h1 className="za-h1">
                  <span className="za-h1-line">
                    <motion.span
                      initial={{ y: "105%", opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.72, ease: EASE_EDITORIAL }}
                    >
                      Controle total da logística,
                    </motion.span>
                  </span>
                  <span className="za-h1-line">
                    <motion.span
                      initial={{ y: "105%", opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.72, delay: 0.1, ease: EASE_EDITORIAL }}
                    >
                      <em className="za-h1-serif">em tempo real.</em>
                    </motion.span>
                  </span>
                </h1>

                <motion.p
                  className="za-lead"
                  initial={{ y: 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.65, delay: 0.2, ease: EASE_EDITORIAL }}
                >
                  Dê à sua operação visibilidade imediata sobre cada tarefa, endereço e entrega — do
                  recebimento na doca à expedição, sem planilhas paralelas.
                </motion.p>

                <motion.div
                  className="za-hero-cta"
                  initial={{ y: 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.65, delay: 0.28, ease: EASE_EDITORIAL }}
                >
                  <a
                    href="/funcionario"
                    className="za-btn za-btn-primary za-btn-lg"
                    onClick={openEmployeeArea}
                  >
                    <span>Entrar na Área do Funcionário</span>
                    <IconChevronRight size={17} />
                  </a>

                  {isAuthenticated && onOpenMap2D && onOpenMap3D ? (
                    <>
                      <button type="button" className="za-btn za-btn-outline za-btn-lg" onClick={onOpenMap2D}>
                        Mapa 2D
                      </button>
                      <button type="button" className="za-btn za-btn-outline za-btn-lg" onClick={onOpenMap3D}>
                        Mapa 3D
                      </button>
                    </>
                  ) : (
                    <a
                      href="/tv"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="za-btn za-btn-outline za-btn-lg"
                    >
                      <IconTv size={17} />
                      <span>Abrir Painel TV</span>
                    </a>
                  )}
                </motion.div>
              </div>

              {/* Palco Interativo com física de scroll + layoutId nas abas */}
              <motion.div
                className="za-stage-shell"
                style={{ scale: stageScale, y: stageY }}
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.32, ease: EASE_EDITORIAL }}
              >
                <span className="za-crosshair tl" aria-hidden="true">+</span>
                <span className="za-crosshair tr" aria-hidden="true">+</span>
                <span className="za-crosshair bl" aria-hidden="true">+</span>
                <span className="za-crosshair br" aria-hidden="true">+</span>

                <div className="za-stage" aria-label="Demonstração interativa do Aponta CD">
                  <div className="za-stage-head">
                    <div className="za-stage-tabs" role="tablist" aria-label="Visões operacionais">
                      {[
                        { id: "operacao", label: "Operação ao vivo" },
                        { id: "estoque", label: "Inteligência de estoque" },
                        { id: "qualidade", label: "Qualidade & conferência" },
                        { id: "turno", label: "Gestão de turno" },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          role="tab"
                          aria-selected={stageTab === t.id}
                          className={`za-stage-tab ${stageTab === t.id ? "is-active" : ""}`}
                          onClick={() => setStageTab(t.id)}
                        >
                          <span>{t.label}</span>
                          {stageTab === t.id && (
                            <motion.span
                              layoutId="stage-tab-underline"
                              className="za-stage-tab-underline"
                              transition={SPRING_SNAPPY}
                            />
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="za-stage-status">
                      <span className="za-live-dot" aria-hidden="true" />
                      <span>
                        AO VIVO · {activeOperatorsCount > 0 ? `${activeOperatorsCount} OPERADORES` : "SINCRONIZADO"}
                      </span>
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={stageTab}
                      className="za-stage-body"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                    >
                      {stageTab === "operacao" && (
                        <>
                          <div className="za-stage-left">
                            <div>
                              <div className="za-index-label">01 / Execução no piso</div>
                              <h2 className="za-stage-title">Saiba exatamente o que está acontecendo agora</h2>
                              <p className="za-stage-desc">
                                Cada tarefa aberta registra operador, tempo decorrido e ritmo de execução,
                                sinalizando desvios para a liderança antes do atraso.
                              </p>
                            </div>
                            <div className="za-stage-stats">
                              <div>
                                <div className="za-stat-num">{activeOperatorsCount > 0 ? activeOperatorsCount : 20}</div>
                                <div className="za-stat-lbl">Colaboradores integrados</div>
                              </div>
                              <div>
                                <div className="za-stat-num">100%</div>
                                <div className="za-stat-lbl">Continuidade offline-first</div>
                              </div>
                            </div>
                          </div>

                          <div className="za-stage-right">
                            <div className="za-ledger">
                              <div className="za-live-row">
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                    <span className="za-mono-tag">SEP</span>
                                    <strong>Separação · Pedido #4875</strong>
                                  </div>
                                  <div className="za-progress-track">
                                    <motion.div
                                      className="za-progress-fill"
                                      animate={{ width: `${64 + (liveTick % 18)}%` }}
                                      transition={SPRING_SMOOTH}
                                    />
                                  </div>
                                </div>
                                <span className="za-live-timer">{fmtTick(842 + liveTick)}</span>
                              </div>

                              <div className="za-live-row">
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                  <span className="za-mono-tag">CONF</span>
                                  <strong>Mesa de conferência</strong>
                                </div>
                                <span className="za-live-timer">{fmtTick(315 + liveTick)}</span>
                              </div>

                              <div className="za-live-row">
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                  <span className="za-mono-tag">EXP</span>
                                  <strong>Expedição e faturamento</strong>
                                </div>
                                <StatusBadge status="done" label="Sincronizado" />
                              </div>
                            </div>
                          </div>
                        </>
                      )}

                      {stageTab === "estoque" && (
                        <>
                          <div className="za-stage-left">
                            <div>
                              <div className="za-index-label">02 / Mapa 2D e 3D</div>
                              <h2 className="za-stage-title">Cada item no endereço certo, sem perda de tempo</h2>
                              <p className="za-stage-desc">
                                Consulte ruas, níveis e posições do galpão em segundos e mantenha a planta
                                sempre alinhada com a movimentação real do estoque.
                              </p>
                            </div>
                            <div className="za-stage-stats">
                              <div>
                                <div className="za-stat-num">{selectedRack}EA</div>
                                <div className="za-stat-lbl">Endereço selecionado</div>
                              </div>
                              <div>
                                <div className="za-stat-num">2D / 3D</div>
                                <div className="za-stat-lbl">Planta sincronizada</div>
                              </div>
                            </div>
                          </div>

                          <div className="za-stage-right">
                            <div className="za-live-row" style={{ borderTop: "1px solid var(--za-line)", marginBottom: 10 }}>
                              <span>Selecione uma posição do galpão</span>
                              <span className="za-mono-tag">{selectedRack}EA</span>
                            </div>
                            <div className="za-rack-grid" role="grid" aria-label="Mapa de endereços">
                              {RACK_SAMPLE.map((rack) => (
                                <motion.button
                                  key={rack}
                                  type="button"
                                  whileTap={{ scale: 0.94 }}
                                  className={`za-rack-cell ${selectedRack === rack ? "is-selected" : ""}`}
                                  onClick={() => setSelectedRack(rack)}
                                >
                                  {rack}
                                </motion.button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {stageTab === "qualidade" && (
                        <>
                          <div className="za-stage-left">
                            <div>
                              <div className="za-index-label">03 / Controle de qualidade</div>
                              <h2 className="za-stage-title">Reduza divergências antes da carga sair da doca</h2>
                              <p className="za-stage-desc">
                                Conferência priorizada por tempo de espera, apontamento imediato de faltas
                                e auditoria completa de quem separou e quem conferiu.
                              </p>
                            </div>
                            <div className="za-stage-stats">
                              <div>
                                <div className="za-stat-num">10 min</div>
                                <div className="za-stat-lbl">Alerta preventivo na fila</div>
                              </div>
                              <div>
                                <div className="za-stat-num">100%</div>
                                <div className="za-stat-lbl">Trilha auditável</div>
                              </div>
                            </div>
                          </div>

                          <div className="za-stage-right">
                            <div className="za-ledger">
                              <div className="za-live-row">
                                <strong>Conferência sem divergência</strong>
                                <StatusBadge status="done" label="Concluído" />
                              </div>
                              <div className="za-live-row">
                                <strong>Fila próxima do tempo limite</strong>
                                <StatusBadge status="pending" label="Atenção" />
                              </div>
                              <div className="za-live-row">
                                <strong>Divergência ou falta apontada</strong>
                                <StatusBadge status="divergence" label="Divergência" />
                              </div>
                            </div>
                          </div>
                        </>
                      )}

                      {stageTab === "turno" && (
                        <>
                          <div className="za-stage-left">
                            <div>
                              <div className="za-index-label">04 / Liderança e ritmo</div>
                              <h2 className="za-stage-title">Decisões rápidas com indicadores vivos do turno</h2>
                              <p className="za-stage-desc">
                                Acompanhe produtividade por operador, rotinas diárias, escalas e alertas
                                progressivos em um painel feito para quem coordena o CD.
                              </p>
                            </div>
                            <div className="za-stage-stats">
                              <div>
                                <div className="za-stat-num">80%</div>
                                <div className="za-stat-lbl">Aviso antes do estouro</div>
                              </div>
                              <div>
                                <div className="za-stat-num">TV</div>
                                <div className="za-stat-lbl">Painel público no galpão</div>
                              </div>
                            </div>
                          </div>

                          <div className="za-stage-right">
                            <div className="za-ledger">
                              <div className="za-live-row">
                                <strong>Abertura e rotina do turno</strong>
                                <StatusBadge status="done" label="Verificado" />
                              </div>
                              <div className="za-live-row">
                                <strong>Ritmo e produtividade da equipe</strong>
                                <span className="za-live-timer">{fmtTick(1240 + liveTick)}</span>
                              </div>
                              <div className="za-live-row">
                                <strong>Alertas automáticos para liderança</strong>
                                <StatusBadge status="in_progress" label="Monitorado" />
                              </div>
                            </div>
                          </div>
                        </>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </motion.div>
            </div>
          </section>

          {/* ============ SEÇÃO 2: MATRIZ ARQUITETÔNICA ZARO ============ */}
          <section id="controle" className="za-section">
            <div className="za-wrap">
              <motion.div
                className="za-section-head"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.6, ease: EASE_EDITORIAL }}
              >
                <div>
                  <div className="za-index-label">Infraestrutura de controle</div>
                  <h2 className="za-h2">Feito para quem exige precisão na operação</h2>
                </div>
                <p className="za-sub">
                  Menos ruído visual, mais clareza operacional para o operador no piso e para o
                  gestor que conduz o turno.
                </p>
              </motion.div>

              <div className="za-matrix">
                {MATRIX_PILLARS.map((item, idx) => (
                  <motion.article
                    key={item.num}
                    className="za-matrix-cell"
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.55, delay: idx * 0.06, ease: EASE_EDITORIAL }}
                  >
                    <div>
                      <div className="za-matrix-meta">
                        <span>{item.num}</span>
                        <span>{item.tag}</span>
                      </div>
                      <h3 className="za-matrix-title">{item.title}</h3>
                      <p className="za-matrix-desc">{item.desc}</p>
                    </div>
                    <div className="za-matrix-readout">
                      <span className="za-matrix-figure">{item.figure}</span>
                      <span className="za-matrix-caption">{item.caption}</span>
                    </div>
                  </motion.article>
                ))}
              </div>
            </div>
          </section>

          {/* ============ SEÇÃO 3: TIMELINE INTERATIVA AMBI (LAYOUTID + CENA ABERTA) ============ */}
          <section id="fluxo" className="za-section">
            <div className="za-wrap">
              <motion.div
                className="za-section-head"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.6, ease: EASE_EDITORIAL }}
              >
                <div>
                  <div className="za-index-label">Fluxo ponta a ponta</div>
                  <h2 className="za-h2">Do recebimento à expedição em uma linha única</h2>
                </div>
                <p className="za-sub">
                  Clique em cada etapa para ver como o sistema conecta o piso do galpão sem perda de
                  informação entre setores.
                </p>
              </motion.div>

              <div className="za-split">
                <div className="za-timeline" role="tablist" aria-label="Etapas da operação">
                  {FLOW_STAGES.map((step, idx) => (
                    <button
                      key={step.num}
                      type="button"
                      role="tab"
                      aria-selected={activeFlowIdx === idx}
                      className={`za-tl-item ${activeFlowIdx === idx ? "is-active" : ""}`}
                      onClick={() => setActiveFlowIdx(idx)}
                    >
                      {activeFlowIdx === idx && (
                        <motion.span
                          layoutId="flow-active-bar"
                          className="za-tl-bar"
                          transition={SPRING_SNAPPY}
                        />
                      )}
                      <div className="za-tl-head">
                        <span className="za-tl-num">{step.num}</span>
                        <h3 className="za-tl-title">{step.title}</h3>
                      </div>
                      <p className="za-tl-desc">{step.desc}</p>
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStage.num}
                    className="za-scene-frame"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                  >
                    <div className="za-scene-top">
                      <span>ETAPA {activeStage.num} / 04</span>
                      <span className="za-mono-tag">{activeStage.code}</span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <h3 style={{ margin: 0, fontSize: 24, fontWeight: 500, letterSpacing: "-0.025em" }}>
                        {activeStage.title}
                      </h3>
                      <StatusBadge status={activeStage.status} label={activeStage.statusLabel} />
                    </div>

                    <svg className="za-scene-svg" viewBox="0 0 460 64" aria-hidden="true">
                      <line x1="20" y1="32" x2="440" y2="32" className="za-flow-line" />
                      <line x1="20" y1="32" x2="440" y2="32" className="za-flow-pulse" />
                      {[40, 173, 306, 420].map((cx, i) => (
                        <circle
                          key={cx}
                          cx={cx}
                          cy={32}
                          r={i === activeFlowIdx ? 6 : 3.5}
                          fill={i <= activeFlowIdx ? "var(--za-brand)" : "var(--za-line-strong)"}
                        />
                      ))}
                    </svg>

                    <div className="za-ledger">
                      {activeStage.rows.map((r) => (
                        <div key={r.left} className="za-live-row">
                          <span>{r.left}</span>
                          <span className="za-mono-tag">{r.right}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </section>

          {/* ============ SEÇÃO 4: CHAMADA FINAL ARQUITETÔNICA ============ */}
          <section className="za-closing">
            <motion.div
              className="za-wrap za-closing-bar"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, ease: EASE_EDITORIAL }}
            >
              <div>
                <div className="za-index-label">Acesso operacional</div>
                <h2 className="za-h2">Comece o turno com visibilidade total.</h2>
              </div>

              <div className="za-hero-cta">
                <a
                  href="/funcionario"
                  className="za-btn za-btn-primary za-btn-lg"
                  onClick={openEmployeeArea}
                >
                  <span>Área do Funcionário</span>
                  <IconChevronRight size={17} />
                </a>
                <a
                  href="/tv"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="za-btn za-btn-outline za-btn-lg"
                >
                  <IconTv size={17} />
                  <span>Abrir Painel TV</span>
                </a>
              </div>
            </motion.div>
          </section>
        </main>

        {/* ============ RODAPÉ MINIMALISTA ============ */}
        <footer className="za-footer">
          <div className="za-wrap za-footer-inner">
            <span>© {currentYear} Aponta CD</span>
            <div className="za-footer-links">
              <a href="#topo">Início</a>
              <a href="#controle">Controle</a>
              <a href="#fluxo">Fluxo operacional</a>
              <a href="/funcionario" onClick={openEmployeeArea}>Área do Funcionário</a>
              <a href="/tv" target="_blank" rel="noopener noreferrer">Painel TV</a>
            </div>
          </div>
        </footer>

        {/* ============ MODAL ÁREA DO FUNCIONÁRIO (CÓDIGO + SENHA) ============ */}
        {isOperatorGate && authModalOpen && (
          <div className="br-modal-backdrop" onClick={() => setAuthModalOpen(false)}>
            <div
              className={`br-modal-card ${shake ? "shake" : ""}`}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="employee-modal-title"
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <BrandMark variant="lockup" />
                <button
                  type="button"
                  className="br-modal-close"
                  onClick={() => setAuthModalOpen(false)}
                  aria-label="Fechar"
                >
                  ×
                </button>
              </div>

              <div className="br-operator-head" style={{ marginBottom: 18 }}>
                <div className="br-operator-icon">
                  <IconLock size={18} />
                </div>
                <div>
                  <h2 id="employee-modal-title">Área do Funcionário</h2>
                  <p>Informe seu código e sua senha para acessar</p>
                </div>
              </div>

              <form onSubmit={handleCodeSubmit} autoComplete="off" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <label className="br-field-label" htmlFor="emp-code">Código do funcionário</label>
                  <input
                    id="emp-code"
                    name="aponta_emp_code_guard"
                    ref={inputRef}
                    type="text"
                    inputMode="numeric"
                    className="br-code-input"
                    placeholder="Digite seu código"
                    value={code}
                    readOnly={!empFieldsUnlocked}
                    onFocus={() => setEmpFieldsUnlocked(true)}
                    onPointerDown={() => setEmpFieldsUnlocked(true)}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.includes("@")) return;
                      setCodeError("");
                      setCode(val);
                    }}
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                  />
                </div>

                <div>
                  <label className="br-field-label" htmlFor="emp-pass">Senha</label>
                  <div style={{ position: "relative" }}>
                    <input
                      id="emp-pass"
                      name="aponta_emp_pass_guard"
                      type={showPass ? "text" : "password"}
                      inputMode="numeric"
                      className="br-code-input"
                      style={{ paddingRight: 78 }}
                      placeholder="••••"
                      value={password}
                      readOnly={!empFieldsUnlocked}
                      onFocus={() => setEmpFieldsUnlocked(true)}
                      onPointerDown={() => setEmpFieldsUnlocked(true)}
                      onChange={(e) => {
                        setCodeError("");
                        setPassword(e.target.value);
                      }}
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-form-type="other"
                    />
                    <button
                      type="button"
                      className="br-pass-toggle"
                      onClick={() => setShowPass((v) => !v)}
                    >
                      {showPass ? "Ocultar" : "Ver"}
                    </button>
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 5 }}>
                    Primeiro acesso: use os números do seu próprio código como senha.
                  </div>
                </div>

                {codeError && (
                  <div className="login-error" role="alert" style={{ margin: 0 }}>
                    {codeError}
                  </div>
                )}

                <button type="submit" className="br-submit-btn" style={{ marginTop: 4 }}>
                  <span>Entrar no sistema</span>
                  <IconChevronRight size={16} />
                </button>
              </form>

              {activeOperatorsCount === 0 && onOperatorLogin && (
                <button
                  type="button"
                  className="btn-small"
                  style={{ width: "100%", marginTop: 12, justifyContent: "center" }}
                  onClick={() => {
                    setAuthModalOpen(false);
                    onOperatorLogin({ code: "ADMIN", name: "Administrador", role: "lider" });
                  }}
                >
                  Primeiro acesso (cadastrar equipe)
                </button>
              )}

              <div className="br-operator-foot" style={{ justifyContent: "center" }}>
                <span><IconCheck size={13} /> Acesso protegido</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
