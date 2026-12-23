import { describe, it, expect } from "vitest";
import {
  LUNCH_ALLOWED_MINUTES,
  isEligibleForLunch,
  computeExpectedEnd,
  evaluateActiveLunch,
  evaluateLunchReturn,
} from "../lunchBreak";

describe("lunchBreak: regra de 1h16 (76 min) sem tolerância", () => {
  it("calcula previsão exata de retorno (saída + 1h16)", () => {
    const start = "2026-12-22T14:30:00.000Z";
    const expected = computeExpectedEnd(start);
    expect(expected).toBe("2026-12-22T15:46:00.000Z");
    expect(LUNCH_ALLOWED_MINUTES).toBe(76);
  });

  it("classifica retorno dentro de 1h16 como no horário", () => {
    const res = evaluateLunchReturn(
      "2026-12-22T11:30:00.000Z",
      "2026-12-22T12:42:00.000Z"
    );
    expect(res.status).toBe("on_time");
    expect(res.exceededSeconds).toBe(0);
    expect(res.durationSeconds).toBe(72 * 60);
    expect(res.belowLegalMin).toBe(false);
  });

  it("classifica retorno exatamente em 1h16 como no horário", () => {
    const res = evaluateLunchReturn(
      "2026-12-22T11:30:00.000Z",
      "2026-12-22T12:46:00.000Z"
    );
    expect(res.status).toBe("on_time");
    expect(res.exceededSeconds).toBe(0);
  });

  it("sem tolerância: 1 minuto acima de 1h16 já marca excedido", () => {
    const res = evaluateLunchReturn(
      "2026-12-22T11:30:00.000Z",
      "2026-12-22T12:47:00.000Z"
    );
    expect(res.status).toBe("exceeded");
    expect(res.exceededSeconds).toBe(60);
    expect(res.headline).toContain("Excedeu");
  });

  it("gera alerta trabalhista se retornar com menos de 1h00", () => {
    const res = evaluateLunchReturn(
      "2026-12-22T11:30:00.000Z",
      "2026-12-22T12:20:00.000Z"
    );
    expect(res.status).toBe("early");
    expect(res.belowLegalMin).toBe(true);
    expect(res.exceededSeconds).toBe(0);
  });

  it("detecta estados ao vivo: normal, aviso preventivo (<=5 min) e atrasado (>76 min)", () => {
    const rec = { start_time: "2026-12-22T11:00:00.000Z", allowed_minutes: 76 };

    const ok = evaluateActiveLunch(rec, new Date("2026-12-22T11:40:00.000Z").getTime());
    expect(ok.state).toBe("ok");
    expect(ok.isOverdue).toBe(false);

    const warn = evaluateActiveLunch(rec, new Date("2026-12-22T12:12:00.000Z").getTime());
    expect(warn.state).toBe("warning");
    expect(warn.isOverdue).toBe(false);

    const overdue = evaluateActiveLunch(rec, new Date("2026-12-22T12:18:00.000Z").getTime());
    expect(overdue.state).toBe("overdue");
    expect(overdue.isOverdue).toBe(true);
    expect(overdue.exceededSec).toBe(120);
  });

  it("exclui funcionários de meio período (Manhã/Tarde) da regra de almoço de 1h16", () => {
    expect(isEligibleForLunch({ code: "384", active: true, shift: "Integral" })).toBe(true);
    expect(isEligibleForLunch({ code: "362", active: true, shift: "Manhã" })).toBe(false);
    expect(isEligibleForLunch({ code: "387", active: true, shift: "Tarde" })).toBe(false);
    expect(isEligibleForLunch({ code: "158", active: false, shift: "Integral" })).toBe(false);
  });
});
