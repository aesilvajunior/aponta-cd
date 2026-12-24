import React, { useEffect, useRef, useState } from "react";
import ThemeToggle from "./ThemeToggle";
import BrandMark from "./BrandMark";
import { StatusBadge } from "./ui/StateBlock";
import {
  IconTv,
  IconChevronRight,
  IconLock,
  IconCheck,
  IconActivity,
  IconMapPin,
  IconClipboardCheck,
  IconTrendingUp,
} from "./Icons";

const PILLARS = [
  {
    num: "01",
    title: "Visibilidade sem pontos cegos",
    desc: "Acompanhe cada operador, doca e tarefa em andamento no instante em que acontece, sem depender de planilhas ou relatórios do dia seguinte.",
    footLeft: "Monitoramento em tempo real",
    footRight: "Piso + TV",
    Icon: IconActivity,
  },
  {
    num: "02",
    title: "Rastreabilidade de ponta a ponta",
    desc: "Do recebimento na doca até a conferência e expedição, cada etapa registra responsável, horário e eventuais divergências automaticamente.",
    footLeft: "Trilha auditável por pedido",
    footRight: "Zero retrabalho",
    Icon: IconClipboardCheck,
  },
  {
    num: "03",
    title: "Precisão de estoque e endereçamento",
    desc: "Localize qualquer SKU em segundos na planta 2D e 3D sincronizada do galpão, reduzindo tempo de busca e erros de separação.",
    footLeft: "Planta viva do CD",
    footRight: "2D & 3D",
    Icon: IconMapPin,
  },
  {
    num: "04",
    title: "Decisões orientadas por dados do turno",
    desc: "Identifique gargalos antes que virem atraso, compare produtividade entre turnos e direcione a equipe com alertas progressivos.",
    footLeft: "Indicadores e alertas ativos",
    footRight: "Gestão ágil",
    Icon: IconTrendingUp,
  },
];

const FLOW_STEPS = [
  {
    num: "01",
    title: "Recebimento",
    desc: "Agenda de entregas, registro de entrada por fornecedor e controle imediato da doca.",
  },
  {
    num: "02",
    title: "Armazenagem",
    desc: "Endereçamento padronizado no mapa 2D/3D para encontrar qualquer item sem percorrer o galpão.",
  },
  {
    num: "03",
    title: "Separação e Conferência",
    desc: "Apontamento ágil por código ou leitor, fila de conferência priorizada e registro imediato de faltas.",
  },
  {
    num: "04",
    title: "Expedição e Controle",
    desc: "Faturamento, emissão de etiquetas e acompanhamento ao vivo dos indicadores do turno.",
  },
];

const MARQUEE_SIGNALS = [
  "Visibilidade em tempo real",
  "Rastreabilidade por operador",
  "Planta 2D & 3D sincronizada",
  "Conferência sem gargalo",
  "Operação contínua offline-first",
  "Alertas preventivos de atraso",
  "Indicadores vivos do turno",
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
  const [liveTick, setLiveTick] = useState(0);
  const inputRef = useRef(null);
  const pageRef = useRef(null);
  const heroRef = useRef(null);

  const isOperatorGate = mode === "operator";
  const activeOperatorsCount = operators.filter((o) => o.active !== false).length;
  const currentYear = new Date().getFullYear();

  // Relógio vivo no palco interativo (sensação Ambi de operação em tempo real)
  useEffect(() => {
    if (standaloneGate) return undefined;
    const iv = setInterval(() => setLiveTick((t) => t + 1), 1000);
    return () => clearInterval(iv);
  }, [standaloneGate]);

  // Coreografia de entrada no scroll (IntersectionObserver)
  useEffect(() => {
    if (standaloneGate || !pageRef.current || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    const nodes = pageRef.current.querySelectorAll(".za-reveal");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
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

  return (
    <div ref={pageRef} className={`za-page ${isAuthenticated ? "is-embedded" : ""}`}>
      {/* ============ HEADER ENXUTO (ZARO + AMBI) ============ */}
      {!isAuthenticated && (
        <header className="za-header">
          <div className="za-header-inner">
            <a href="#topo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              <BrandMark variant="lockup" />
            </a>

            <nav className="za-nav" aria-label="Navegação principal">
              <a href="#pilares">Controle</a>
              <a href="#fluxo">Fluxo</a>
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
        {/* ============ SEÇÃO 1: HERO IMERSIVO + PALCO VIVO ============ */}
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
              <div className="za-live-pill">
                <span className="za-live-dot" aria-hidden="true" />
                <span>OPERAÇÃO LOGÍSTICA EM TEMPO REAL</span>
              </div>

              <h1 className="za-h1">
                <span className="za-h1-line">
                  <span>Controle total da logística,</span>
                </span>
                <span className="za-h1-line">
                  <span>
                    <em className="za-h1-serif">em tempo real.</em>
                  </span>
                </span>
              </h1>

              <p className="za-lead">
                Dê à sua operação visibilidade imediata sobre cada tarefa, endereço e entrega — do
                recebimento na doca à expedição, sem planilhas paralelas.
              </p>

              <div className="za-hero-cta">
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
              </div>
            </div>

            {/* Palco Interativo Vivo com Crosshairs Zaro + Relógio Vivo Ambi */}
            <div className="za-stage-shell">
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
                        {t.label}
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

                <div key={stageTab} className="za-stage-body">
                  {stageTab === "operacao" && (
                    <>
                      <div>
                        <div className="za-stage-kicker">Execução no piso</div>
                        <h2 className="za-stage-title">Saiba exatamente o que está acontecendo agora</h2>
                        <p className="za-stage-desc">
                          Cada tarefa aberta registra operador, tempo decorrido e ritmo de execução,
                          sinalizando desvios para a liderança antes do atraso.
                        </p>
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

                      <div className="za-stage-panel">
                        <div className="za-live-row">
                          <div style={{ flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <span className="za-mono-tag">SEP</span>
                              <strong>Separação · Pedido #4875</strong>
                            </div>
                            <div className="za-progress-track">
                              <div className="za-progress-fill" style={{ width: `${64 + (liveTick % 18)}%` }} />
                            </div>
                          </div>
                          <span className="za-live-timer">{fmtTick(842 + liveTick)}</span>
                        </div>

                        <div className="za-live-row">
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span className="za-mono-tag">CONF</span>
                            <strong>Mesa de conferência</strong>
                          </div>
                          <span className="za-live-timer">{fmtTick(315 + liveTick)}</span>
                        </div>

                        <div className="za-live-row">
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span className="za-mono-tag">EXP</span>
                            <strong>Expedição e faturamento</strong>
                          </div>
                          <StatusBadge status="done" label="Sincronizado" />
                        </div>
                      </div>
                    </>
                  )}

                  {stageTab === "estoque" && (
                    <>
                      <div>
                        <div className="za-stage-kicker">Mapa 2D e 3D</div>
                        <h2 className="za-stage-title">Cada item no endereço certo, sem perda de tempo</h2>
                        <p className="za-stage-desc">
                          Consulte ruas, níveis e posições do galpão em segundos e mantenha a planta
                          sempre alinhada com a movimentação real do estoque.
                        </p>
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

                      <div className="za-stage-panel">
                        <div className="za-live-row">
                          <span>Clique em um endereço para inspecionar</span>
                          <span className="za-mono-tag">{selectedRack}EA</span>
                        </div>
                        <div className="za-rack-grid" role="grid" aria-label="Mapa de endereços">
                          {RACK_SAMPLE.map((rack) => (
                            <button
                              key={rack}
                              type="button"
                              className={`za-rack-cell ${selectedRack === rack ? "is-selected" : ""}`}
                              onClick={() => setSelectedRack(rack)}
                            >
                              {rack}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {stageTab === "qualidade" && (
                    <>
                      <div>
                        <div className="za-stage-kicker">Controle de qualidade</div>
                        <h2 className="za-stage-title">Reduza divergências antes da carga sair da doca</h2>
                        <p className="za-stage-desc">
                          Conferência priorizada por tempo de espera, apontamento imediato de faltas
                          e auditoria completa de quem separou e quem conferiu.
                        </p>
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

                      <div className="za-stage-panel">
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
                    </>
                  )}

                  {stageTab === "turno" && (
                    <>
                      <div>
                        <div className="za-stage-kicker">Liderança e ritmo</div>
                        <h2 className="za-stage-title">Decisões rápidas com indicadores vivos do turno</h2>
                        <p className="za-stage-desc">
                          Acompanhe produtividade por operador, rotinas diárias, escalas e alertas
                          progressivos em um painel feito para quem coordena o CD.
                        </p>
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

                      <div className="za-stage-panel">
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
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ MARQUEE CONTÍNUO ============ */}
        <div className="za-marquee" aria-hidden="true">
          <div className="za-marquee-track">
            {[...MARQUEE_SIGNALS, ...MARQUEE_SIGNALS].map((sig, idx) => (
              <span key={`${sig}-${idx}`} className="za-marquee-item">
                <span className="za-marquee-sep" />
                <span>{sig}</span>
              </span>
            ))}
          </div>
        </div>

        {/* ============ SEÇÃO 2: GRADE BENTO DOS 4 PILARES (ZARO) ============ */}
        <section id="pilares" className="za-section">
          <div className="za-wrap">
            <div className="za-section-head za-reveal">
              <div className="za-stage-kicker">Por que o Aponta CD</div>
              <h2 className="za-h2">Feito para elevar o controle da sua operação logística</h2>
              <p className="za-sub">
                Menos ruído operacional, mais clareza para quem executa no piso e para quem decide
                na liderança.
              </p>
            </div>

            <div className="za-bento">
              {PILLARS.map((item, idx) => {
                const Icon = item.Icon;
                return (
                  <article
                    key={item.num}
                    className="za-bento-card za-reveal"
                    style={{ transitionDelay: `${idx * 80}ms` }}
                  >
                    <div>
                      <div className="za-bento-top">
                        <span className="za-bento-ico" aria-hidden="true">
                          <Icon size={18} />
                        </span>
                        <span className="za-bento-num">{item.num}</span>
                      </div>
                      <h3 className="za-bento-title">{item.title}</h3>
                      <p className="za-bento-desc">{item.desc}</p>
                    </div>
                    <div className="za-bento-foot">
                      <span>{item.footLeft}</span>
                      <strong>{item.footRight}</strong>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============ SEÇÃO 3: FLUXO ANIMADO COM PULSO SVG ============ */}
        <section id="fluxo" className="za-section">
          <div className="za-wrap">
            <div className="za-section-head za-reveal">
              <div className="za-stage-kicker">Fluxo contínuo</div>
              <h2 className="za-h2">Do recebimento à expedição em uma linha única</h2>
              <p className="za-sub">
                Cada etapa alimenta a próxima automaticamente, mantendo o time sincronizado do início
                ao fim do turno.
              </p>
            </div>

            {/* Linha SVG com pulso luminoso contínuo percorrendo o fluxo */}
            <div className="za-flow-svg-wrap za-reveal" aria-hidden="true">
              <svg viewBox="0 0 1136 24" width="100%" height="24" preserveAspectRatio="none">
                <line x1="20" y1="12" x2="1116" y2="12" className="za-flow-line" />
                <line x1="20" y1="12" x2="1116" y2="12" className="za-flow-pulse" />
                <circle cx="140" cy="12" r="4" fill="var(--za-brand)" />
                <circle cx="425" cy="12" r="4" fill="var(--za-brand)" />
                <circle cx="710" cy="12" r="4" fill="var(--za-brand)" />
                <circle cx="995" cy="12" r="4" fill="var(--za-brand)" />
              </svg>
            </div>

            <div className="za-flow-grid">
              {FLOW_STEPS.map((step, idx) => (
                <div
                  key={step.num}
                  className="za-flow-step za-reveal"
                  style={{ transitionDelay: `${idx * 90}ms` }}
                >
                  <span className="za-flow-num">{step.num}</span>
                  <h3 className="za-flow-title">{step.title}</h3>
                  <p className="za-flow-desc">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ SEÇÃO 4: CHAMADA FINAL ============ */}
        <section className="za-closing">
          <div className="za-wrap">
            <div className="za-closing-card za-reveal">
              <div className="za-stage-kicker">Pronto para operar</div>
              <h2 className="za-h2" style={{ marginBottom: 14 }}>
                Comece o turno com visibilidade total
              </h2>
              <p className="za-sub" style={{ maxWidth: "48ch", margin: "0 auto 30px" }}>
                Acesse a Área do Funcionário com seu código numérico ou abra o Painel TV para o
                acompanhamento ao vivo no galpão.
              </p>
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
            </div>
          </div>
        </section>
      </main>

      {/* ============ RODAPÉ MINIMALISTA ============ */}
      <footer className="za-footer">
        <div className="za-wrap za-footer-inner">
          <span>© {currentYear} Aponta CD</span>
          <div className="za-footer-links">
            <a href="#topo">Início</a>
            <a href="#pilares">Controle</a>
            <a href="#fluxo">Fluxo</a>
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
  );
}
