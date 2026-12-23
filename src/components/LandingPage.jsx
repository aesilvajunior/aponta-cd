import React, { useEffect, useRef, useState } from "react";
import ThemeToggle from "./ThemeToggle";
import BrandMark from "./BrandMark";
import {
  IconTv,
  IconChevronRight,
  IconLock,
  IconCheck,
  IconActivity,
  IconMapPin,
  IconTruck,
  IconClock,
} from "./Icons";

const PRODUCT_SHOWCASE = [
  {
    id: "apontamento",
    title: "Apontamento de piso em segundos",
    desc: "Separação, conferência e registro de erros por código numérico, com fila offline que sincroniza sozinha quando o Wi-Fi volta.",
    snippetLeft: "OP-073 · Separação",
    snippetRight: "14m 22s · Ativo",
    cta: "Abrir apontamento",
    Icon: IconActivity,
    action: "employee",
  },
  {
    id: "mapas-picking",
    title: "Planta 2D e 3D sincronizada",
    desc: "Endereçamento compacto por rua, coluna e nível com busca instantânea de SKU e rotação 360° da planta real do galpão.",
    snippetLeft: "END 1C1105EA · Rua C",
    snippetRight: "Nível 1 · Ativo",
    cta: "Abrir mapa do estoque",
    Icon: IconMapPin,
    action: "map3d",
  },
  {
    id: "etiquetas-ml",
    title: "Expedição Mercado Livre e ZPL",
    desc: "Faturamento NF-e integrado sem depender de passos manuais no ERP e conversão nativa de etiquetas ZPL para folha A4 (PDF ou DOCX).",
    snippetLeft: "ML #200002004271 · NF-e",
    snippetRight: "ZPL → A4 pronto",
    cta: "Abrir expedição",
    Icon: IconTruck,
    action: "employee",
  },
  {
    id: "almoco-tv",
    title: "Controle de almoço 1h16 e Painel TV",
    desc: "Acompanhamento exato de 76 minutos sem tolerância com alerta automático para líderes e exibição ao vivo na TV da expedição.",
    snippetLeft: "Limite 1h16 · 0 tolerância",
    snippetRight: "Realtime ativo",
    cta: "Abrir Painel TV",
    Icon: IconClock,
    action: "tv",
  },
];

const MINI_RACKS = [
  "1A01", "1A02", "1A03", "1A04", "1A05", "1A06",
  "1B01", "1B02", "1B03", "1B04", "1B05", "1B06",
  "1C01", "1C02", "1C05", "1C06", "1C07", "1C08",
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
  const [previewTab, setPreviewTab] = useState("operacao"); // "operacao" | "planta" | "almoco"
  const [selectedRack, setSelectedRack] = useState("1C05");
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
    <div className={`pui-landing ${isAuthenticated ? "is-embedded" : ""}`}>
      {/* ============ HEADER ============ */}
      {!isAuthenticated && (
        <header className="pui-header">
          <div className="pui-header-inner">
            <a href="#topo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              <BrandMark variant="lockup" />
            </a>

            <nav className="pui-nav" aria-label="Navegação principal">
              <a href="#topo">Visão geral</a>
              <a href="#modulos">Módulos</a>
              <a href="/tv" target="_blank" rel="noopener noreferrer">Painel TV</a>
            </nav>

            <div className="pui-header-actions">
              <ThemeToggle compact showColors={false} />
              <a
                href="/funcionario"
                className="pui-btn pui-btn-primary"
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
        {/* ============ HERO + LIVE PRODUCT FRAME ============ */}
        <section id="topo" className="pui-hero">
          <div className="pui-wrap pui-hero-grid">
            <div>
              <div className="pui-eyebrow">
                <span className="pui-eyebrow-dot" aria-hidden="true" />
                <span>Operação em tempo real · CD Logística</span>
              </div>

              <h1 className="pui-h1">
                Controle operacional de ponta a ponta no piso do galpão.
              </h1>

              <p className="pui-lead">
                Apontamento por código, planta 2D/3D sincronizada, expedição Mercado Livre com
                etiquetas ZPL em folha A4 e controle exato de almoço em uma única interface rápida.
              </p>

              <div className="pui-hero-cta">
                <a
                  href="/funcionario"
                  className="pui-btn pui-btn-primary pui-btn-lg"
                  onClick={openEmployeeArea}
                >
                  <span>Área do Funcionário</span>
                  <IconChevronRight size={17} />
                </a>

                {isAuthenticated && onOpenMap2D && onOpenMap3D ? (
                  <>
                    <button type="button" className="pui-btn pui-btn-tonal pui-btn-lg" onClick={onOpenMap2D}>
                      Mapa 2D
                    </button>
                    <button type="button" className="pui-btn pui-btn-tonal pui-btn-lg" onClick={onOpenMap3D}>
                      Mapa 3D
                    </button>
                  </>
                ) : (
                  <a
                    href="/tv"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pui-btn pui-btn-tonal pui-btn-lg"
                  >
                    <IconTv size={17} />
                    <span>Abrir Painel TV</span>
                  </a>
                )}
              </div>

              <div className="pui-hero-footnote">
                {activeOperatorsCount > 0 && (
                  <span><strong>{activeOperatorsCount}</strong> colaboradores ativos</span>
                )}
                <span><strong>Offline-first</strong> com fila local</span>
                <span><strong>1h16</strong> sem tolerância</span>
              </div>
            </div>

            {/* Live interactive UI preview (real software interface, not AI stock image) */}
            <div className="pui-app-frame" aria-label="Prévia interativa do Aponta CD">
              <div className="pui-frame-bar">
                <div className="pui-frame-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="pui-frame-tabs" role="tablist" aria-label="Módulos em destaque">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === "operacao"}
                    className={`pui-frame-tab ${previewTab === "operacao" ? "is-active" : ""}`}
                    onClick={() => setPreviewTab("operacao")}
                  >
                    Operação
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === "planta"}
                    className={`pui-frame-tab ${previewTab === "planta" ? "is-active" : ""}`}
                    onClick={() => setPreviewTab("planta")}
                  >
                    Planta 2D
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === "almoco"}
                    className={`pui-frame-tab ${previewTab === "almoco" ? "is-active" : ""}`}
                    onClick={() => setPreviewTab("almoco")}
                  >
                    Almoço 1h16
                  </button>
                </div>
              </div>

              <div className="pui-frame-body">
                {previewTab === "operacao" && (
                  <>
                    <div className="pui-frame-metrics">
                      <div className="pui-frame-metric">
                        <div className="pui-frame-metric-lbl">Equipe ativa</div>
                        <div className="pui-frame-metric-val">
                          {activeOperatorsCount > 0 ? activeOperatorsCount : 20}
                        </div>
                      </div>
                      <div className="pui-frame-metric">
                        <div className="pui-frame-metric-lbl">Sincronização</div>
                        <div className="pui-frame-metric-val">Ao vivo</div>
                      </div>
                      <div className="pui-frame-metric">
                        <div className="pui-frame-metric-lbl">Etiqueta ML</div>
                        <div className="pui-frame-metric-val">ZPL → A4</div>
                      </div>
                    </div>

                    <div className="pui-frame-list">
                      <div className="pui-frame-row">
                        <div className="pui-frame-row-left">
                          <span className="pui-code-tag">SEP</span>
                          <span>Separação · Pedido #487537</span>
                        </div>
                        <span className="pui-status-tag is-ok">Em andamento</span>
                      </div>
                      <div className="pui-frame-row">
                        <div className="pui-frame-row-left">
                          <span className="pui-code-tag">CONF</span>
                          <span>Mesa de conferência · Fila ativa</span>
                        </div>
                        <span className="pui-status-tag is-accent">Sincronizado</span>
                      </div>
                      <div className="pui-frame-row">
                        <div className="pui-frame-row-left">
                          <span className="pui-code-tag">NF-e</span>
                          <span>Expedição Mercado Livre · XML + ZPL</span>
                        </div>
                        <span className="pui-status-tag is-ok">Pronto A4</span>
                      </div>
                    </div>
                  </>
                )}

                {previewTab === "planta" && (
                  <>
                    <div className="pui-frame-row">
                      <div className="pui-frame-row-left">
                        <span className="pui-code-tag">{selectedRack}EA</span>
                        <span>Endereço selecionado no mapa do galpão</span>
                      </div>
                      <span className="pui-status-tag is-accent">Térreo · 2D/3D</span>
                    </div>
                    <div className="pui-mini-map" role="grid" aria-label="Prévia de endereços">
                      {MINI_RACKS.map((rack) => (
                        <button
                          key={rack}
                          type="button"
                          className={`pui-mini-rack ${selectedRack === rack ? "is-hit" : ""}`}
                          onClick={() => setSelectedRack(rack)}
                        >
                          {rack}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {previewTab === "almoco" && (
                  <>
                    <div className="pui-frame-metrics">
                      <div className="pui-frame-metric">
                        <div className="pui-frame-metric-lbl">Regra</div>
                        <div className="pui-frame-metric-val">1h16</div>
                      </div>
                      <div className="pui-frame-metric">
                        <div className="pui-frame-metric-lbl">Tolerância</div>
                        <div className="pui-frame-metric-val">0 min</div>
                      </div>
                      <div className="pui-frame-metric">
                        <div className="pui-frame-metric-lbl">Acesso</div>
                        <div className="pui-frame-metric-val">Líderes</div>
                      </div>
                    </div>

                    <div className="pui-frame-list">
                      <div className="pui-frame-row">
                        <div className="pui-frame-row-left">
                          <span className="pui-code-tag">12:00</span>
                          <span>Retorno limite às 13:16 · Alerta automático</span>
                        </div>
                        <span className="pui-status-tag is-ok">No prazo</span>
                      </div>
                      <div className="pui-frame-row">
                        <div className="pui-frame-row-left">
                          <span className="pui-code-tag">MAN</span>
                          <span>Lançamento retroativo com cálculo de excedente</span>
                        </div>
                        <span className="pui-status-tag is-warn">Auditado</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ============ SPEC STRIP ============ */}
        <section className="pui-spec-strip">
          <div className="pui-wrap pui-spec-grid">
            <div>
              <div className="pui-spec-num">76 min</div>
              <div className="pui-spec-label">
                Controle de almoço sem tolerância para jornada integral, com notificação imediata ao líder.
              </div>
            </div>
            <div>
              <div className="pui-spec-num">1C1105EA</div>
              <div className="pui-spec-label">
                Endereçamento compacto integrado à planta 2D/3D e à folha de separação do Mercado Livre.
              </div>
            </div>
            <div>
              <div className="pui-spec-num">Offline-first</div>
              <div className="pui-spec-label">
                Apontamentos continuam salvos localmente se o Wi-Fi oscilar no galpão e sobem ao reconectar.
              </div>
            </div>
          </div>
        </section>

        {/* ============ PRODUCT SHOWCASE ============ */}
        <section id="modulos" className="pui-section">
          <div className="pui-wrap">
            <div className="pui-section-head">
              <h2 className="pui-h2">Módulos desenhados para o ritmo do CD</h2>
              <p className="pui-sub">
                Cada fluxo foi construído para reduzir cliques repetitivos na separação, conferência,
                expedição e acompanhamento de turno.
              </p>
            </div>

            <div className="pui-showcase-grid">
              {PRODUCT_SHOWCASE.map((mod) => {
                const ModIcon = mod.Icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    className="pui-showcase-card"
                    onClick={() => handleModuleAction(mod)}
                  >
                    <div>
                      <div className="pui-showcase-top">
                        <span className="pui-showcase-icon" aria-hidden="true">
                          <ModIcon size={18} />
                        </span>
                        <span className="pui-showcase-cta">
                          <span>{mod.cta}</span>
                          <IconChevronRight size={14} />
                        </span>
                      </div>
                      <h3 className="pui-showcase-title">{mod.title}</h3>
                      <p className="pui-showcase-desc">{mod.desc}</p>
                    </div>

                    <div className="pui-showcase-snippet">
                      <span>{mod.snippetLeft}</span>
                      <strong>{mod.snippetRight}</strong>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============ CLOSING CTA ============ */}
        <section className="pui-closing">
          <div className="pui-wrap">
            <div className="pui-closing-box">
              <div>
                <h2 className="pui-h2" style={{ marginBottom: 6 }}>Iniciar operação do turno</h2>
                <p className="pui-sub">
                  Entre com seu código numérico na Área do Funcionário ou abra o monitor da expedição.
                </p>
              </div>
              <div className="pui-hero-cta">
                <a
                  href="/funcionario"
                  className="pui-btn pui-btn-primary pui-btn-lg"
                  onClick={openEmployeeArea}
                >
                  <span>Área do Funcionário</span>
                  <IconChevronRight size={17} />
                </a>
                <a
                  href="/tv"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pui-btn pui-btn-tonal pui-btn-lg"
                >
                  <IconTv size={17} />
                  <span>Painel TV</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="pui-footer">
        <div className="pui-wrap pui-footer-inner">
          <span>© {currentYear} Aponta CD</span>
          <div className="pui-footer-links">
            <a href="#topo">Visão geral</a>
            <a href="#modulos">Módulos</a>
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
