import React, { useState } from "react";
import { supabase } from "../supabaseClient";
import BrandMark from "./BrandMark";
import ThemeToggle from "./ThemeToggle";

export default function LoginScreen({ onBackToLanding }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return setError("Digite seu e-mail.");
    if (!password) return setError("Digite sua senha.");

    setLoading(true);
    const { error: err } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setLoading(false);

    if (err) {
      if (err.message.includes("Invalid login credentials")) {
        setError("E-mail ou senha incorretos.");
      } else if (err.message.includes("Email not confirmed")) {
        setError("E-mail ainda não confirmado. Fale com o administrador.");
      } else {
        setError(err.message || "Erro ao entrar. Tente novamente.");
      }
      return;
    }
  }

  return (
    <div className="za-auth-page">
      <header className="za-auth-topbar">
        <div className="za-auth-topbar-left">
          <BrandMark variant="wordmark" />
        </div>
        <div className="za-auth-topbar-right">
          {onBackToLanding && (
            <button
              type="button"
              className="za-auth-back"
              onClick={onBackToLanding}
            >
              ← Início
            </button>
          )}
          <ThemeToggle compact showColors={false} />
        </div>
      </header>

      <main className="za-auth-main">
        <div className="za-auth-shell">
          <div className="za-auth-head">
            <h1 className="za-auth-title">Entrar</h1>
            <p className="za-auth-sub">Acesso restrito à equipe do CD.</p>
          </div>

          <form onSubmit={handleLogin} className="za-auth-form">
            <div className="za-auth-field">
              <label className="za-auth-label" htmlFor="login-email">E-mail</label>
              <input
                id="login-email"
                type="email"
                className="za-auth-input"
                placeholder="nome@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
                autoComplete="email"
                disabled={loading}
              />
            </div>

            <div className="za-auth-field">
              <label className="za-auth-label" htmlFor="login-pass">Senha</label>
              <div className="za-auth-pass-wrap">
                <input
                  id="login-pass"
                  type={showPassword ? "text" : "password"}
                  className="za-auth-input za-auth-input-pass"
                  placeholder="••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  disabled={loading}
                />
                <button
                  type="button"
                  className="za-auth-pass-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? "Ocultar" : "Ver"}
                </button>
              </div>
            </div>

            {error && (
              <div className="za-auth-error" role="alert">{error}</div>
            )}

            <button
              type="submit"
              className="za-auth-submit"
              disabled={loading}
            >
              {loading ? "Entrando..." : "Entrar"}
            </button>
          </form>

          <p className="za-auth-foot-note">
            Sem acesso? Fale com o líder ou administrador do CD.
          </p>
        </div>
      </main>
    </div>
  );
}