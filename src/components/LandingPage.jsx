import React, { useEffect, useRef, useState } from "react";
import ThemeToggle from "./ThemeToggle";
import BrandMark from "./BrandMark";
import { StatusBadge } from "./ui/StateBlock";
import {
  IconTv,
  IconChevronRight,
  IconLock,
  IconCheck,
} from "./Icons";

const MODULES = [
  {
    num: "01",
    id: "apontamento",
    title: "Apontamento de atividades e erros",
    desc: "Separação, conferência, recebimento e ocorrências por código numérico ou leitor de crachá, com fila offline que sincroniza ao reconectar.",
    cta: "Abrir apontamento",
    action: "employee",
  },
  {
    num: "02",
    id: "mapas-picking",
    title: "Planta do estoque em 2D e 3D",
    desc: "Endereçamento compacto por rua, coluna e nível (ex.: 1C1105EA) com busca de produto e visualização sincronizada do galpão.",
    cta: "Abrir mapa",
    action: "map3d",
  },
  {
    num: "03",
    id: "etiquetas-ml",
    title: "Expedição Mercado Livre e etiquetas ZPL",
    desc: "Separação com endereço do CD, faturamento NF-e sem etapas manuais no ERP e conversão de etiquetas ZPL para folha A4 (PDF ou DOCX).",
    cta: "Abrir expedição",
    action: "employee",
  },
  {
    num: "04",
    id: "almoco-tv",
    title: "Controle de almoço 1h16 e Painel TV",
    desc: "Acompanhamento de intervalo sem tolerância com alerta imediato ao líder e monitor público em tempo real para a expedição.",
    cta: "Abrir Painel TV",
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
    <div className={`ed-page ${isAuthenticated ? "is-embedded" : ""}`}>
      {/* ============ CABEÇALHO EDITORIAL ============ */}
      {!isAuthenticated && (
        <header className="ed-header">
          <div className="ed-header-inner">
            <a href="#topo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              <BrandMark variant="lockup" />
            </a>

            <nav className="ed-nav" aria-label="Navegação principal">
              <a href="#modulos">Módulos</a>
              <a href="#estados">Leitura de status</a>
              <a href="/tv" target="_blank" rel="noopener noreferrer">Painel TV</a>
            </nav>

            <div className="ed-header-actions">
              <ThemeToggle compact showColors={false} />
              <a
                href="/funcionario"
                className="ed-btn ed-btn-primary"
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
        {/* ============ HERO EDITORIAL ============ */}
        <section id="topo" className="ed-hero">
          <div className="ed-container">
            <div className="ed-kicker">Aponta CD · Operação de Centro de Distribuição</div>

            <div className="ed-hero-grid">
              <div>
                <h1 className="ed-h1">
                  Apontamento direto no piso do galpão, sem ruído.
                </h1>

                <p className="ed-lead">
                  Separação, conferência, planta 2D/3D, expedição Mercado Livre e controle de
                  almoço de 1h16 reunidos em uma interface pensada para leitura rápida à distância.
                </p>

                <div className="ed-cta-row">
                  <a
                    href="/funcionario"
                    className="ed-btn ed-btn-primary ed-btn-lg"
                    onClick={openEmployeeArea}
                  >
                    <span>Entrar na Área do Funcionário</span>
                    <IconChevronRight size={18} />
                  </a>

                  {isAuthenticated && onOpenMap2D && onOpenMap3D ? (
                    <>
                      <button type="button" className="ed-btn ed-btn-secondary ed-btn-lg" onClick={onOpenMap2D}>
                        Mapa 2D
                      </button>
                      <button type="button" className="ed-btn ed-btn-secondary ed-btn-lg" onClick={onOpenMap3D}>
                        Mapa 3D
                      </button>
                    </>
                  ) : (
                    <a
                      href="/tv"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ed-btn ed-btn-secondary ed-btn-lg"
                    >
                      <IconTv size={18} />
                      <span>Abrir Painel TV</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Bloco de contraste tipográfico: números grandes, rótulos pequenos */}
              <div className="ed-telemetry" aria-label="Resumo operacional">
                <div className="ed-telemetry-row">
                  <div>
                    <div className="ed-label-sm">Equipe ativa cadastrada</div>
                    <div className="ed-metric-value">
                      {activeOperatorsCount > 0 ? activeOperatorsCount : 20}
                    </div>
                  </div>
                  <StatusBadge status="done" label="Sincronizado" />
                </div>

                <div className="ed-telemetry-row">
                  <div>
                    <div className="ed-label-sm">Regra de intervalo</div>
                    <div className="ed-metric-value">1h 16m</div>
                  </div>
                  <StatusBadge status="in_progress" label="Sem tolerância" />
                </div>

                <div className="ed-telemetry-row">
                  <div>
                    <div className="ed-label-sm">Padrão de endereçamento</div>
                    <div className="ed-order-num">1C1105EA</div>
                  </div>
                  <StatusBadge status="pending" label="Offline-first" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ MÓDULOS EM GRID EDITORIAL ============ */}
        <section id="modulos" className="ed-section">
          <div className="ed-container ed-section-grid">
            <div>
              <div className="ed-kicker">Operação integrada</div>
              <h2 className="ed-h2">Quatro frentes que movem o turno</h2>
              <p className="ed-sub">
                Cada módulo mantém o fluxo que a equipe já usa, com foco em velocidade no coletor,
                no celular e no computador da expedição.
              </p>
            </div>

            <div className="ed-module-list">
              {MODULES.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  className="ed-module-row"
                  onClick={() => handleModuleAction(mod)}
                >
                  <span className="ed-module-index">{mod.num}</span>
                  <div>
                    <h3 className="ed-module-title">{mod.title}</h3>
                    <p className="ed-module-desc">{mod.desc}</p>
                  </div>
                  <span className="ed-module-arrow">
                    <span>{mod.cta}</span>
                    <IconChevronRight size={15} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ============ PADRÃO DE STATUS OPERACIONAIS ============ */}
        <section id="estados" className="ed-section">
          <div className="ed-container">
            <div className="ed-kicker">Leitura inequívoca no piso</div>
            <h2 className="ed-h2" style={{ marginBottom: 32 }}>
              Um único padrão de status em todo o sistema
            </h2>

            <div className="ed-status-grid">
              <div className="ed-status-col">
                <StatusBadge status="pending" label="Pendente" />
                <p>Pedidos na fila de separação, conferência ou itens aguardando envio offline.</p>
              </div>
              <div className="ed-status-col">
                <StatusBadge status="in_progress" label="Em andamento" />
                <p>Atividades abertas no cronômetro do operador ou intervalos de almoço ativos.</p>
              </div>
              <div className="ed-status-col">
                <StatusBadge status="done" label="Concluído" />
                <p>Separações finalizadas no prazo, etiquetas emitidas e retornos no horário.</p>
              </div>
              <div className="ed-status-col">
                <StatusBadge status="divergence" label="Divergência" />
                <p>Faltas de material, erros de separação ou atrasos acima de 1h16.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ FECHAMENTO ============ */}
        <section className="ed-closing">
          <div className="ed-container ed-closing-inner">
            <div>
              <div className="ed-kicker">Acesso rápido</div>
              <h2 className="ed-h2" style={{ marginBottom: 0 }}>
                Pronto para apontar o turno?
              </h2>
            </div>

            <div className="ed-cta-row">
              <a
                href="/funcionario"
                className="ed-btn ed-btn-primary ed-btn-lg"
                onClick={openEmployeeArea}
              >
                <span>Área do Funcionário</span>
                <IconChevronRight size={18} />
              </a>
              <a
                href="/tv"
                target="_blank"
                rel="noopener noreferrer"
                className="ed-btn ed-btn-secondary ed-btn-lg"
              >
                <IconTv size={18} />
                <span>Painel TV</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ============ RODAPÉ ============ */}
      <footer className="ed-footer">
        <div className="ed-container ed-footer-inner">
          <span>© {currentYear} Aponta CD</span>
          <div className="ed-footer-links">
            <a href="#topo">Início</a>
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
