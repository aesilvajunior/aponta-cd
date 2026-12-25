import { describe, it, expect, beforeEach } from "vitest";
import {
  summarizeDeliveryItems,
  buildDeliveryRecord,
  readOfflineDeliveryQueue,
  writeOfflineDeliveryQueue,
} from "../truckDelivery";

describe("truckDelivery", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("summarizes ok volumes and divergences accurately", () => {
    const okSummary = summarizeDeliveryItems([
      { code: "VOL-01", status: "ok" },
      { code: "VOL-02", status: "ok" },
    ]);
    expect(okSummary).toEqual({
      totalVolumes: 2,
      checkedVolumes: 2,
      divergenceCount: 0,
      status: "concluido",
    });

    const divSummary = summarizeDeliveryItems([
      { code: "VOL-01", status: "ok" },
      { code: "VOL-02", status: "falta" },
      { code: "VOL-03", status: "avaria" },
    ]);
    expect(divSummary.divergenceCount).toBe(2);
    expect(divSummary.status).toBe("divergencia");
  });

  it("builds a clean normalized delivery record and persists offline queue", () => {
    const rec = buildDeliveryRecord({
      order_number: "4875",
      vehicle_plate: "abc1d23",
      driver_name: "Carlos",
      receiver_name: "Eng. Marcos",
      items: [{ code: "7894200152560", status: "ok" }],
    });
    expect(rec.vehicle_plate).toBe("ABC1D23");
    expect(rec.total_volumes).toBe(1);
    expect(rec.status).toBe("concluido");

    writeOfflineDeliveryQueue([rec]);
    expect(readOfflineDeliveryQueue()).toHaveLength(1);
    expect(readOfflineDeliveryQueue()[0].order_number).toBe("4875");
  });
});
