import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { IconCheck, IconAlertTriangle, IconInfo, IconX } from "../components/Icons";

const ToastContext = createContext(null);

let toastSeq = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input, options = {}) => {
      const normalized =
        typeof input === "string"
          ? { title: input, ...options }
          : { ...input, ...options };

      const id = toastSeq++;
      const duration = normalized.duration ?? (normalized.tone === "danger" ? 6000 : 3800);
      const item = {
        id,
        tone: normalized.tone || "info", // "ok" | "warn" | "danger" | "info"
        title: normalized.title || "",
        detail: normalized.detail || "",
      };

      setToasts((prev) => [...prev.slice(-3), item]);
      if (duration > 0) {
        const timer = setTimeout(() => dismissToast(id), duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast]
  );

  const confirm = useCallback((opts) => {
    const normalized = typeof opts === "string" ? { title: opts } : opts || {};
    return new Promise((resolve) => {
      setConfirmState({
        title: normalized.title || "Confirmar ação",
        detail: normalized.detail || "",
        confirmLabel: normalized.confirmLabel || "Confirmar",
        cancelLabel: normalized.cancelLabel || "Cancelar",
        tone: normalized.tone || "primary", // "primary" | "danger"
        resolve,
      });
    });
  }, []);

  const closeConfirm = useCallback((result) => {
    setConfirmState((curr) => {
      if (curr?.resolve) curr.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!confirmState) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeConfirm(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmState, closeConfirm]);

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      for (const timer of map.values()) clearTimeout(timer);
      map.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismissToast, confirm }}>
      {children}

      {/* Pilha global de notificações não-bloqueantes */}
      {toasts.length > 0 && (
        <div className="pui-toast-stack" role="region" aria-label="Notificações do sistema">
          {toasts.map((t) => (
            <div
              key={t.id}
              role={t.tone === "danger" ? "alert" : "status"}
              aria-live={t.tone === "danger" ? "assertive" : "polite"}
              className={`pui-toast is-${t.tone}`}
            >
              <span className="pui-toast-icon" aria-hidden="true">
                {t.tone === "ok" ? (
                  <IconCheck size={15} />
                ) : t.tone === "danger" || t.tone === "warn" ? (
                  <IconAlertTriangle size={15} />
                ) : (
                  <IconInfo size={15} />
                )}
              </span>
              <div className="pui-toast-body">
                {t.title && <div className="pui-toast-title">{t.title}</div>}
                {t.detail && <div className="pui-toast-detail">{t.detail}</div>}
              </div>
              <button
                type="button"
                className="pui-toast-close"
                aria-label="Fechar notificação"
                onClick={() => dismissToast(t.id)}
              >
                <IconX size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Diálogo global de confirmação acessível */}
      {confirmState && (
        <div className="br-modal-backdrop" onClick={() => closeConfirm(false)}>
          <div
            className="card pui-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="pui-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="pui-confirm-title" className="pui-confirm-title">
              {confirmState.title}
            </h3>
            {confirmState.detail && <p className="pui-confirm-detail">{confirmState.detail}</p>}
            <div className="pui-confirm-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => closeConfirm(false)}
              >
                {confirmState.cancelLabel}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${
                  confirmState.tone === "danger" ? "btn-danger" : "btn-primary"
                }`}
                autoFocus
                onClick={() => closeConfirm(true)}
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: () => {},
      dismissToast: () => {},
      confirm: async (opts) => window.confirm(typeof opts === "string" ? opts : opts?.title || "Confirmar?"),
    };
  }
  return ctx;
}
