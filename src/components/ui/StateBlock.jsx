import React from "react";
import { IconClock, IconActivity, IconCheck, IconAlertTriangle, IconInbox } from "../Icons";

const STATUS_META = {
  pending: {
    defaultLabel: "Pendente",
    className: "ui-status is-pending",
    Icon: IconClock,
  },
  in_progress: {
    defaultLabel: "Em andamento",
    className: "ui-status is-progress",
    Icon: IconActivity,
  },
  done: {
    defaultLabel: "Concluído",
    className: "ui-status is-done",
    Icon: IconCheck,
  },
  divergence: {
    defaultLabel: "Divergência",
    className: "ui-status is-divergence",
    Icon: IconAlertTriangle,
  },
};

export function StatusBadge({ status = "pending", label }) {
  const meta = STATUS_META[status] || STATUS_META.pending;
  const Icon = meta.Icon;
  return (
    <span className={meta.className}>
      <Icon size={13} aria-hidden="true" />
      <span>{label || meta.defaultLabel}</span>
    </span>
  );
}

export function AuditStamp({ actor, at, manual = false, prefix = "Por" }) {
  if (!actor && !at && !manual) return null;
  return (
    <span className="ui-audit-stamp">
      {actor && (
        <span>
          {prefix} <strong>{actor}</strong>
        </span>
      )}
      {at && <span className="tabular-nums">{actor ? ` · ${at}` : at}</span>}
      {manual && <span className="ui-audit-manual">Ajuste manual</span>}
    </span>
  );
}

export function ProgressiveAlertBanner({
  level = "warn", // "warn" | "critical"
  title,
  detail,
  actionLabel,
  onAction,
}) {
  const isCritical = level === "critical";
  const Icon = isCritical ? IconAlertTriangle : IconClock;
  return (
    <div
      className={`ui-prog-alert ${isCritical ? "is-critical" : "is-warn"}`}
      role={isCritical ? "alert" : "status"}
      aria-live={isCritical ? "assertive" : "polite"}
    >
      <div className="ui-prog-alert-main">
        <span className="ui-prog-alert-ico" aria-hidden="true">
          <Icon size={16} />
        </span>
        <div>
          <strong className="ui-prog-alert-title">{title}</strong>
          {detail && <span className="ui-prog-alert-detail">{detail}</span>}
        </div>
      </div>
      {actionLabel && onAction && (
        <button type="button" className="btn-small" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function StateBlock({
  variant = "empty", // "loading" | "empty" | "error"
  title,
  detail,
  actionLabel,
  onAction,
}) {
  if (variant === "loading") {
    return (
      <div className="ui-state-block is-loading" role="status" aria-live="polite">
        <div className="loading-spinner" aria-hidden="true" />
        <div className="ui-state-title">{title || "Carregando dados…"}</div>
        {detail && <p className="ui-state-detail">{detail}</p>}
      </div>
    );
  }

  const isError = variant === "error";
  const Icon = isError ? IconAlertTriangle : IconInbox;

  return (
    <div
      className={`ui-state-block ${isError ? "is-error" : "is-empty"}`}
      role={isError ? "alert" : "status"}
    >
      <span className="ui-state-icon" aria-hidden="true">
        <Icon size={20} />
      </span>
      <div className="ui-state-title">
        {title || (isError ? "Não foi possível carregar" : "Nenhum registro encontrado")}
      </div>
      {detail && <p className="ui-state-detail">{detail}</p>}
      {actionLabel && onAction && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
