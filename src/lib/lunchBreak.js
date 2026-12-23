// ============================================================================
// Aponta CD — Regras do Controle de Almoço (1h16 = 76 minutos, sem tolerância)
// ============================================================================

export const LUNCH_ALLOWED_MINUTES = 76; // 1h16
export const LUNCH_ALLOWED_SECONDS = LUNCH_ALLOWED_MINUTES * 60; // 4560s
export const LUNCH_LEGAL_MIN_SECONDS = 60 * 60; // 1h00 mínimo legal intrajornada
export const LUNCH_WARNING_BEFORE_SECONDS = 5 * 60; // aviso preventivo 5 min antes

/**
 * Apenas colaboradores de jornada integral entram na regra do almoço de 1h16.
 * Meio período (Manhã 08h/13h, Tarde 14h/18h) fica fora do controle.
 */
export function isEligibleForLunch(op) {
  if (!op || op.active === false) return false;
  const shift = String(op.shift || "").trim().toLowerCase();
  if (shift.includes("manh") || shift.includes("tard") || shift.includes("meio")) {
    return false;
  }
  return true;
}

export function computeExpectedEnd(startTime, allowedMinutes = LUNCH_ALLOWED_MINUTES) {
  const startMs = new Date(startTime).getTime();
  return new Date(startMs + allowedMinutes * 60 * 1000).toISOString();
}

export function fmtMinutesShort(seconds) {
  const abs = Math.max(0, Math.round(Math.abs(seconds)));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  if (h > 0) return `${h}h${String(m).padStart(2, "0")}`;
  if (m > 0) return `${m}min`;
  return `${s}s`;
}

export function fmtClockHM(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function fmtTimerHMS(totalSeconds) {
  const abs = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Avalia um almoço em andamento no instante `nowMs` (sem tolerância).
 */
export function evaluateActiveLunch(record, nowMs = Date.now()) {
  const startMs = new Date(record.start_time).getTime();
  const allowedSec = (record.allowed_minutes || LUNCH_ALLOWED_MINUTES) * 60;
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const remainingSec = allowedSec - elapsedSec;
  const exceededSec = Math.max(0, elapsedSec - allowedSec);
  const progressPct = Math.min(100, Math.round((elapsedSec / allowedSec) * 100));

  let state = "ok"; // "ok" | "warning" | "overdue"
  if (exceededSec > 0) state = "overdue";
  else if (remainingSec <= LUNCH_WARNING_BEFORE_SECONDS) state = "warning";

  return {
    elapsedSec,
    remainingSec,
    exceededSec,
    progressPct,
    state,
    isOverdue: exceededSec > 0,
    isWarning: state === "warning",
  };
}

/**
 * Calcula o resultado final ao registrar o retorno do almoço (sem tolerância).
 * - > 76 min (qualquer segundo acima de 4560s): status = "exceeded"
 * - < 60 min (abaixo do mínimo legal de 1h): status = "early" (alerta trabalhista)
 * - 60 min .. 76 min: status = "on_time"
 */
export function evaluateLunchReturn(startTime, endTime, allowedMinutes = LUNCH_ALLOWED_MINUTES) {
  const startMs = new Date(startTime).getTime();
  const endMs = new Date(endTime).getTime();
  const durationSeconds = Math.max(0, Math.round((endMs - startMs) / 1000));
  const allowedSeconds = allowedMinutes * 60;
  const diffSeconds = durationSeconds - allowedSeconds;
  const exceededSeconds = Math.max(0, diffSeconds);
  const earlyBySeconds = Math.max(0, allowedSeconds - durationSeconds);
  const belowLegalMin = durationSeconds < LUNCH_LEGAL_MIN_SECONDS;

  let status = "on_time";
  let headline = "";
  let detail = "";

  if (exceededSeconds > 0) {
    status = "exceeded";
    const excMin = Math.ceil(exceededSeconds / 60);
    headline = `Excedeu ${fmtMinutesShort(exceededSeconds)}`;
    detail = `Total de ${fmtMinutesShort(durationSeconds)} (+${excMin} min acima de 1h16).`;
  } else if (belowLegalMin) {
    status = "early";
    headline = `Retorno antecipado (${fmtMinutesShort(durationSeconds)})`;
    detail = `Atenção trabalhista: menos de 1h00 de intervalo (faltaram ${fmtMinutesShort(earlyBySeconds)} para 1h16).`;
  } else if (exceededSeconds === 0 && earlyBySeconds < 60) {
    status = "on_time";
    headline = "Retornou no limite exato (1h16)";
    detail = `Total de ${fmtMinutesShort(durationSeconds)} dentro do horário.`;
  } else {
    status = "on_time";
    headline = "Retornou no horário";
    detail = `Total de ${fmtMinutesShort(durationSeconds)} (${fmtMinutesShort(earlyBySeconds)} antes do limite de 1h16).`;
  }

  return {
    durationSeconds,
    exceededSeconds,
    earlyBySeconds,
    belowLegalMin,
    status,
    headline,
    detail,
  };
}

/**
 * Converte um horário "HH:MM" na data local de referência para ISO string.
 */
export function timeInputToIso(hhmm, baseDateStr) {
  const [hh, mm] = String(hhmm || "").split(":").map((n) => parseInt(n, 10));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return new Date().toISOString();
  const d = baseDateStr ? new Date(`${baseDateStr}T00:00:00`) : new Date();
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}
