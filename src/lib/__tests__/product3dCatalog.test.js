import { describe, it, expect } from "vitest";
import {
  classifyHydraulicPart,
  detectProductBrand,
  extractDimensions,
  splitPickingAndSuperStock,
} from "../product3dCatalog";

describe("product3dCatalog", () => {
  it("detects hydraulic brands and extracts dimensions", () => {
    expect(detectProductBrand("Joelho 90 Soldavel 25mm Tigre")?.label).toBe("Tigre");
    expect(detectProductBrand("Cuba de Sobrepor Deca 40x40cm")?.label).toBe("Deca");
    expect(detectProductBrand("Registro Esfera Estrela 3/4")?.label).toBe("Estrela");
    expect(extractDimensions("Cuba Deca 40x40cm 25mm")).toContain("40x40cm");
  });

  it("classifies hydraulic 3D shapes accurately", () => {
    expect(classifyHydraulicPart({ product_name: "Joelho 90 PVC 25mm Tigre" }).shape).toBe("elbow");
    expect(classifyHydraulicPart({ product_name: "Tubo PVC Esgoto 100mm" }).shape).toBe("pipe");
    expect(classifyHydraulicPart({ product_name: "Te Soldavel 32mm Krona" }).shape).toBe("tee");
    expect(classifyHydraulicPart({ product_name: "Registro Gaveta Deca 3/4" }).shape).toBe("valve");
    expect(classifyHydraulicPart({ product_name: "Cuba Sobrepor Deca 40x40cm" }).shape).toBe("basin");
  });

  it("splits picking locations and super estoque locations cleanly", () => {
    const areasById = {
      "1": { id: 1, code: "1C", floor: "terreo" },
      "2": { id: 2, code: "SE-01", floor: "superior" },
    };
    const items = [
      { id: "a", area_id: 1, slot: "1105EA", quantity: 12, note: "" },
      { id: "b", area_id: 1, slot: "N4-02", quantity: 60, note: "" },
      { id: "c", area_id: 2, slot: "P01", quantity: 120, note: "Super Estoque palete" },
    ];
    const result = splitPickingAndSuperStock(items, areasById);
    expect(result.picking).toHaveLength(1);
    expect(result.superStock).toHaveLength(2);
    expect(result.pickingQty).toBe(12);
    expect(result.superStockQty).toBe(180);
    expect(result.totalQty).toBe(192);
  });
});
