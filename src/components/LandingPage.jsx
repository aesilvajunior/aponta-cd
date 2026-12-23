import React, { useEffect, useRef, useState } from "react";
import ThemeToggle from "./ThemeToggle";
import BrandMark from "./BrandMark";
import {
  IconTv,
  IconChevronRight,
  IconLock,
  IconCheck,
} from "./Icons";

const M3_MODULES = [
  {
    id: "mapas-picking",
    title: "Mapa 2D e 3D do galpão",
    desc: "Planta sincronizada em tempo real com rotação livre de 0° a 360°, múltiplos andares e busca rápida de endereços.",
    cta: "Abrir mapa operacional",
    image: "/images/stitch-hero-warehouse.jpg",
    alt: "Visualização 3D do centro de distribuição no Aponta CD",
    action: "map3d",
  },
  {
    id: "apontamento",
    title: "Apontamento e conferência",
    desc: "Registro de separação, conferência e erros por código numérico, funcionando mesmo quando o Wi-Fi oscila no galpão.",
    cta: "Acessar área do funcionário",
    image: "/images/showcase-kiosk.jpg",
    alt: "Terminal de apontamento operacional no Aponta CD",
    action: "employee",
  },
  {
    id: "etiquetas-ml",
    title: "Expedição Mercado Livre e ZPL",
    desc: "Faturamento NF-e sem ERP, folha de separação com endereço do CD e conversão de etiquetas ZPL para folha A4 ou Zebra.",
    cta: "Abrir expedição",
    image: "/images/showcase-labels.jpg",
    alt: "Etiquetas de endereçamento e envio no Aponta CD",
    action: "employee",
  },
  {
    id: "indicadores",
    title: "Indicadores, almoço e turnos",
    desc: "Painel ao vivo de produtividade por operador, controle de intervalo de 1h16, curva ABC e modo TV dedicado.",
    cta: "Abrir Painel TV",
    image: "/images/showcase-analytics.jpg",
    alt: "Painel de indicadores e produtividade no Aponta CD",
    action: "tv",
  },
];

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
  const inputRef = useRef(null);

  const isOperatorGate = mode === "operator";
  const activeOperatorsCount = operators.filter((o) => o.active !== false).length;
  const currentYear = new Date().getFullYear();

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

  function handleModuleAction(mod) {
    if (mod.action === "map3d" && isAuthenticated && onOpenMap3D) {
      onOpenMap3D();
      return;
    }
    if (mod.action === "tv") {
      window.open("/tv", "_blank", "noopener,noreferrer");
      return;
    }
    openEmployeeArea();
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
                placeholder="Ex.: 384"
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

          <div className="br-operator-foot">
            <span><IconCheck size={13} /> Teclado numérico</span>
            <span><IconCheck size={13} /> Acesso protegido</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`m3-page ${isAuthenticated ? "m3-embedded" : ""}`}>
      {/* ============ M3 TOP APP BAR ============ */}
      {!isAuthenticated && (
        <header className="m3-appbar">
          <div className="m3-appbar-inner">
            <a href="#topo" className="m3-brand">
              <img
                src="/logo-aponta-cd-animado.gif"
                alt="Aponta CD"
                className="m3-brand-gif"
              />
              <div>
                <div className="m3-brand-name">Aponta CD</div>
                <div className="m3-brand-sub">Logística Hidráulica</div>
              </div>
            </a>

            <nav className="m3-nav" aria-label="Navegação principal">
              <a href="#topo" className="is-active">Início</a>
              <a href="#modulos">Módulos</a>
              <a href="#operacao">Operação</a>
              <a href="/tv" target="_blank" rel="noopener noreferrer">Painel TV</a>
            </nav>

            <div className="m3-appbar-actions">
              <ThemeToggle compact showColors={false} />
              <a
                href="/tv"
                target="_blank"
                rel="noopener noreferrer"
                className="m3-btn m3-btn-tonal m3-hide-sm"
              >
                <IconTv size={16} />
                <span>Painel TV</span>
              </a>
              <a
                href="/funcionario"
                className="m3-btn m3-btn-filled"
                onClick={openEmployeeArea}
              >
                <span>Área do Funcionário</span>
                <IconChevronRight size={16} />
              </a>
            </div>
          </div>
        </header>
      )}

      <main>
        {/* ============ M3 CANONICAL EXPRESSIVE HERO CARD ============ */}
        <section id="topo" className="m3-container m3-hero-wrap">
          <div className="m3-hero-surface">
            <div>
              <h1 className="m3-hero-title">
                Controle operacional completo para o centro de distribuição.
              </h1>
              <p className="m3-hero-lead">
                Apontamento por código, planta 2D e 3D em 360°, expedição Mercado Livre, controle de almoço e indicadores do turno em uma única plataforma.
              </p>

              <div className="m3-hero-actions">
                <a
                  href="/funcionario"
                  className="m3-btn m3-btn-filled m3-btn-lg"
                  onClick={openEmployeeArea}
                >
                  <span>Área do Funcionário</span>
                  <IconChevronRight size={18} />
                </a>

                {isAuthenticated && onOpenMap2D && onOpenMap3D ? (
                  <>
                    <button type="button" className="m3-btn m3-btn-tonal m3-btn-lg" onClick={onOpenMap2D}>
                      Mapa 2D
                    </button>
                    <button type="button" className="m3-btn m3-btn-outlined m3-btn-lg" onClick={onOpenMap3D}>
                      Mapa 3D
                    </button>
                  </>
                ) : (
                  <a
                    href="/tv"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="m3-btn m3-btn-tonal m3-btn-lg"
                  >
                    <IconTv size={18} />
                    <span>Abrir Painel TV</span>
                  </a>
                )}
              </div>

              <div className="m3-hero-chips">
                {activeOperatorsCount > 0 && (
                  <span className="m3-chip">{activeOperatorsCount} operadores ativos</span>
                )}
                <span className="m3-chip">Planta 2D e 3D</span>
                <span className="m3-chip">Etiquetas ZPL em A4</span>
                <span className="m3-chip">Operação offline-first</span>
              </div>
            </div>

            <div className="m3-hero-media">
              <img
                src="/images/stitch-hero-warehouse.jpg"
                alt="Centro de distribuição Aponta CD com visualização 3D de corredores e empilhadeiras"
              />
            </div>
          </div>
        </section>

        {/* ============ M3 CANONICAL FEED GRID (MÓDULOS) ============ */}
        <section id="modulos" className="m3-container m3-section">
          <div className="m3-section-head">
            <h2 className="m3-h2">Módulos do sistema</h2>
            <p className="m3-section-sub">
              Cada rotina do galpão organizada em superfícies claras para reduzir erros na separação, conferência e expedição.
            </p>
          </div>

          <div className="m3-feed-grid">
            {M3_MODULES.map((mod) => (
              <article
                key={mod.id}
                id={mod.id}
                className="m3-feed-card"
                onClick={() => handleModuleAction(mod)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleModuleAction(mod);
                  }
                }}
              >
                <div className="m3-feed-media">
                  <img src={mod.image} alt={mod.alt} loading="lazy" />
                </div>
                <div className="m3-feed-body">
                  <h3>{mod.title}</h3>
                  <p>{mod.desc}</p>
                  <div className="m3-feed-meta">
                    <span>{mod.cta}</span>
                    <IconChevronRight size={16} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ============ M3 CANONICAL SUPPORTING PANE (COMPARATIVO) ============ */}
        <section id="operacao" className="m3-container m3-section">
          <div className="m3-section-head">
            <h2 className="m3-h2">Feito para materiais hidráulicos e construção</h2>
            <p className="m3-section-sub">
              Tubos longos, conexões miúdas e conferência fracionada exigem controle direto no piso do galpão.
            </p>
          </div>

          <div className="m3-pane-grid">
            <div className="m3-pane-card">
              <h3>Rotina manual com planilhas e ERP</h3>
              <ul>
                <li>Dificuldade para distinguir bitolas similares durante a separação rápida.</li>
                <li>Faturamento e emissão de etiquetas do Mercado Livre feitos pedido por pedido.</li>
                <li>Falta de visibilidade em tempo real sobre intervalos de almoço e atividades abertas.</li>
              </ul>
            </div>

            <div className="m3-pane-card is-tonal">
              <h3>Operação integrada no Aponta CD</h3>
              <ul>
                <li>Endereçamento compacto no padrão 1C1105EA com mapa 2D e 3D sincronizados.</li>
                <li>Expedição Mercado Livre com emissão de NF-e, separação e conversão ZPL para A4 ou Zebra.</li>
                <li>Acompanhamento de produtividade, faltas, conferência e controle de almoço de 1h16.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ============ M3 CALLOUT BANNER ============ */}
        <section className="m3-container m3-section">
          <div className="m3-callout">
            <div>
              <h2>Pronto para iniciar o turno?</h2>
              <p>
                Entre com seu código numérico na Área do Funcionário ou abra o Painel TV para o monitor da expedição.
              </p>
            </div>

            <div className="m3-callout-actions">
              <a
                href="/funcionario"
                className="m3-btn m3-btn-filled m3-btn-lg"
                onClick={openEmployeeArea}
              >
                <span>Acessar Área do Funcionário</span>
                <IconChevronRight size={18} />
              </a>
              <a
                href="/tv"
                target="_blank"
                rel="noopener noreferrer"
                className="m3-btn m3-btn-outlined m3-btn-lg"
              >
                <IconTv size={18} />
                <span>Abrir Painel TV</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ============ M3 FOOTER ============ */}
      <footer className="m3-footer">
        <div className="m3-container">
          <div className="m3-footer-grid">
            <div className="m3-footer-col">
              <div className="m3-footer-title">Aponta CD</div>
              <p>
                Plataforma de apontamento operacional, planta 2D/3D, expedição Mercado Livre e indicadores para centros de distribuição.
              </p>
            </div>

            <div className="m3-footer-col">
              <div className="m3-footer-title">Navegação</div>
              <a href="#topo">Início</a>
              <a href="#modulos">Módulos</a>
              <a href="#operacao">Operação</a>
            </div>

            <div className="m3-footer-col">
              <div className="m3-footer-title">Acesso</div>
              <a href="/funcionario" onClick={openEmployeeArea}>Área do Funcionário</a>
              <a href="/tv" target="_blank" rel="noopener noreferrer">Painel TV ao vivo</a>
            </div>
          </div>

          <div className="m3-footer-bottom">
            <span>© {currentYear} Aponta CD Logística</span>
            <span>Material Design 3 · Operação em tempo real</span>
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
                  placeholder="Ex.: 384"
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

            <div className="br-operator-foot">
              <span><IconCheck size={13} /> Teclado numérico</span>
              <span><IconCheck size={13} /> Acesso protegido</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
