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
import {
  IconChevronRight,
  IconLock,
  IconCheck,
} from "./Icons";

const EASE_LUXE = [0.16, 1, 0.3, 1];
const SPRING_RAIL = { type: "spring", stiffness: 360, damping: 34, mass: 0.8 };

const FLOW_CHAPTERS = [
  {
    num: "01",
    label: "Recebimento",
    statement: "Cada carga entra na doca com janela definida, nota vinculada e visibilidade imediata para o restante do galpão.",
    code: "DOCA · ENTRADA",
    signal: "Agenda sincronizada",
    sla: "Zero espera oculta",
  },
  {
    num: "02",
    label: "Estoque",
    statement: "Planta viva em 2D e 3D com endereçamento exato por rua e nível — qualquer item localizado em segundos.",
    code: "PLANTA · 2D / 3D",
    signal: "Endereçamento ativo",
    sla: "Precisão de inventário",
  },
  {
    num: "03",
    label: "Separação",
    statement: "Apontamento instantâneo por código ou leitor, com fila de conferência priorizada e alertas antes do atraso.",
    code: "PISO · TEMPO REAL",
    signal: "Offline-first contínuo",
    sla: "Alerta preventivo 80%",
  },
  {
    num: "04",
    label: "Expedição",
    statement: "Faturamento, etiquetas e leitura consolidada do turno exibidos ao vivo para a equipe e para a liderança.",
    code: "SAÍDA · PAINEL TV",
    signal: "Trilha 100% auditável",
    sla: "Ritmo em tempo real",
  },
];

// Campo cinético 60fps sutil e reativo ao cursor (estética Ambi × Zaro)
function KineticFieldCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return undefined;

    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const pointer = { x: 0.5, y: 0.45, tx: 0.5, ty: 0.45 };

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function onPointerMove(e) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.tx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      pointer.ty = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let t = 0;
    function draw() {
      t += 0.008;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;

      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      ctx.clearRect(0, 0, width, height);

      const cx = width * (0.5 + (pointer.x - 0.5) * 0.08);
      const cy = height * (0.46 + (pointer.y - 0.5) * 0.08);

      // Brilho atmosférico suave em camadas (Ambi)
      const g1 = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.46);
      if (isDark) {
        g1.addColorStop(0, "rgba(115, 173, 255, 0.14)");
        g1.addColorStop(0.45, "rgba(72, 201, 240, 0.06)");
        g1.addColorStop(1, "rgba(7, 9, 13, 0)");
      } else {
        g1.addColorStop(0, "rgba(27, 82, 153, 0.09)");
        g1.addColorStop(0.48, "rgba(0, 115, 148, 0.04)");
        g1.addColorStop(1, "rgba(250, 249, 246, 0)");
      }
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      // 5 ondas arquitetônicas finas em movimento orgânico
      const lineColor = isDark ? "rgba(148, 185, 255, 0.13)" : "rgba(27, 82, 153, 0.11)";
      ctx.lineWidth = 1;

      for (let w = 0; w < 5; w++) {
        ctx.beginPath();
        const baseY = height * (0.28 + w * 0.115);
        const amp = 18 + w * 6;
        const freq = 0.0028 + w * 0.0005;
        for (let x = 0; x <= width; x += 18) {
          const dist = (x / Math.max(1, width) - pointer.x) * 2.2;
          const pull = Math.exp(-dist * dist) * (pointer.y - 0.5) * 44;
          const y =
            baseY +
            Math.sin(x * freq + t * (0.9 + w * 0.18) + w) * amp +
            Math.cos(x * freq * 0.5 - t * 0.6) * (amp * 0.4) +
            pull;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = lineColor;
        ctx.stroke();
      }

      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return <canvas ref={canvasRef} className="za-kinetic-canvas" aria-hidden="true" />;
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
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const inputRef = useRef(null);
  const pageRef = useRef(null);
  const heroRef = useRef(null);

  const isOperatorGate = mode === "operator";
  const activeOperatorsCount = operators.filter((o) => o.active !== false).length;
  const currentYear = new Date().getFullYear();

  const { scrollYProgress } = useScroll({
    container: pageRef,
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const smoothScroll = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  const heroY = useTransform(smoothScroll, [0, 1], [0, -64]);
  const heroOpacity = useTransform(smoothScroll, [0, 0.85], [1, 0.25]);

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

  const chapter = FLOW_CHAPTERS[activeChapterIdx] || FLOW_CHAPTERS[0];

  return (
    <MotionConfig reducedMotion="user">
      <div ref={pageRef} className={`za-page ${isAuthenticated ? "is-embedded" : ""}`}>
        {/* ============ HEADER ULTRAMINIMALISTA ============ */}
        {!isAuthenticated && (
          <header className="za-header">
            <div className="za-header-inner">
              <a href="#topo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
                <BrandMark variant="lockup" />
              </a>

              <nav className="za-nav" aria-label="Navegação principal">
                <a href="#visao">Visão</a>
                <a href="#fluxo">Operação</a>
                <a href="/tv" target="_blank" rel="noopener noreferrer">Painel TV</a>
              </nav>

              <div className="za-header-actions">
                <ThemeToggle compact showColors={false} />
                <a
                  href="/funcionario"
                  className="za-btn-pill"
                  onClick={openEmployeeArea}
                >
                  <span>Entrar</span>
                  <IconChevronRight size={14} />
                </a>
              </div>
            </div>
          </header>
        )}

        <main>
          {/* ============ HERO ESCULTURAL FULL-VIEWPORT (CANVAS 60FPS + TIPOGRAFIA PURA) ============ */}
          <section id="topo" ref={heroRef} className="za-hero">
            <KineticFieldCanvas />

            <motion.div
              className="za-wrap za-hero-inner"
              style={{ y: heroY, opacity: heroOpacity }}
            >
              <motion.div
                className="za-hero-index"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: EASE_LUXE }}
              >
                Aponta CD · Inteligência Operacional
              </motion.div>

              <h1 className="za-h1">
                <span className="za-h1-mask">
                  <motion.span
                    style={{ display: "inline-block" }}
                    initial={{ y: "108%" }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.9, ease: EASE_LUXE }}
                  >
                    Controle absoluto
                  </motion.span>
                </span>
                <span className="za-h1-mask">
                  <motion.span
                    style={{ display: "inline-block" }}
                    initial={{ y: "108%" }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.9, delay: 0.12, ease: EASE_LUXE }}
                  >
                    da sua <em className="za-h1-serif">logística.</em>
                  </motion.span>
                </span>
              </h1>

              <motion.p
                className="za-lead"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.28, ease: EASE_LUXE }}
              >
                Visibilidade silenciosa em tempo real sobre cada tarefa, endereço e entrega — do
                piso do galpão à decisão da liderança.
              </motion.p>

              <motion.div
                className="za-hero-actions"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.4, ease: EASE_LUXE }}
              >
                <a
                  href="/funcionario"
                  className="za-btn-pill za-btn-pill-lg"
                  onClick={openEmployeeArea}
                >
                  <span>Área do Funcionário</span>
                  <IconChevronRight size={16} />
                </a>

                {isAuthenticated && onOpenMap2D && onOpenMap3D ? (
                  <>
                    <button type="button" className="za-link-quiet" onClick={onOpenMap2D}>
                      Mapa 2D →
                    </button>
                    <button type="button" className="za-link-quiet" onClick={onOpenMap3D}>
                      Mapa 3D →
                    </button>
                  </>
                ) : (
                  <a
                    href="/tv"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="za-link-quiet"
                  >
                    Abrir Painel TV →
                  </a>
                )}
              </motion.div>
            </motion.div>

            <div className="za-scroll-cue" aria-hidden="true">
              <div className="za-scroll-line" />
            </div>
          </section>

          {/* ============ MANIFESTO EDITORIAL (ZERO BLOCOS) ============ */}
          <section id="visao" className="za-manifesto">
            <div className="za-wrap">
              <motion.p
                className="za-manifesto-text"
                initial={{ opacity: 0.18, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.9, ease: EASE_LUXE }}
              >
                Um centro de distribuição não pode depender de planilhas do dia seguinte. O Aponta CD
                transforma cada movimento do piso em{" "}
                <span className="za-manifesto-serif">clareza imediata</span> para quem opera e para
                quem lidera.
              </motion.p>

              <div className="za-metrics-bare">
                {[
                  {
                    num: activeOperatorsCount > 0 ? String(activeOperatorsCount).padStart(2, "0") : "20",
                    desc: "Operadores conectados no mesmo turno, com rastreabilidade individual e alertas preventivos.",
                  },
                  {
                    num: "2D / 3D",
                    desc: "Planta sincronizada do galpão para localizar qualquer endereço em segundos.",
                  },
                  {
                    num: "100%",
                    desc: "Continuidade operacional mesmo quando o Wi-Fi oscila, sincronizando ao reconectar.",
                  },
                ].map((m, idx) => (
                  <motion.div
                    key={m.num}
                    className="za-metric-col"
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{ duration: 0.7, delay: idx * 0.1, ease: EASE_LUXE }}
                  >
                    <div className="za-metric-num">{m.num}</div>
                    <div className="za-metric-desc">{m.desc}</div>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* ============ FLUXO CINÉTICO EM TRILHO ÚNICO (ZERO CARDS) ============ */}
          <section id="fluxo" className="za-flow-section">
            <div className="za-wrap">
              <motion.div
                className="za-flow-head"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.75, ease: EASE_LUXE }}
              >
                <h2 className="za-h2">
                  Do piso à expedição,
                  <br />
                  <em className="za-h1-serif">sem pontos cegos.</em>
                </h2>
              </motion.div>

              <div className="za-flow-rail" role="tablist" aria-label="Fases da operação">
                {FLOW_CHAPTERS.map((item, idx) => (
                  <button
                    key={item.num}
                    type="button"
                    role="tab"
                    aria-selected={activeChapterIdx === idx}
                    className={`za-flow-node ${activeChapterIdx === idx ? "is-active" : ""}`}
                    onClick={() => setActiveChapterIdx(idx)}
                    onMouseEnter={() => setActiveChapterIdx(idx)}
                  >
                    {activeChapterIdx === idx && (
                      <motion.span
                        layoutId="za-rail-active"
                        className="za-flow-active-line"
                        transition={SPRING_RAIL}
                      />
                    )}
                    <span className="za-flow-num">{item.num}</span>
                    <span className="za-flow-label">{item.label}</span>
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={chapter.num}
                  className="za-flow-detail"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: EASE_LUXE }}
                >
                  <p className="za-flow-statement">{chapter.statement}</p>
                  <div className="za-flow-meta">
                    <div className="za-flow-meta-line">
                      <span>SETOR</span>
                      <strong>{chapter.code}</strong>
                    </div>
                    <div className="za-flow-meta-line">
                      <span>SINAL</span>
                      <strong>{chapter.signal}</strong>
                    </div>
                    <div className="za-flow-meta-line">
                      <span>CONTROLE</span>
                      <strong>{chapter.sla}</strong>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </section>

          {/* ============ FECHAMENTO SILENCIOSO ============ */}
          <section className="za-closing">
            <motion.div
              className="za-wrap"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.85, ease: EASE_LUXE }}
            >
              <h2 className="za-closing-title">
                Sua operação, sob <em className="za-h1-serif">controle absoluto.</em>
              </h2>
              <div className="za-hero-actions">
                <a
                  href="/funcionario"
                  className="za-btn-pill za-btn-pill-lg"
                  onClick={openEmployeeArea}
                >
                  <span>Área do Funcionário</span>
                  <IconChevronRight size={16} />
                </a>
                <a
                  href="/tv"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="za-link-quiet"
                >
                  Abrir Painel TV →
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
              <a href="#visao">Visão</a>
              <a href="#fluxo">Operação</a>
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
