import { describe, expect, it } from "vitest";
import { streetFromOsmAddress } from "./street-name";

describe("streetFromOsmAddress", () => {
  it("usa la calle y el número si los hay", () => {
    expect(streetFromOsmAddress({ road: "Calle Bolívar", house_number: "5-12" })).toBe("Calle Bolívar 5-12");
  });

  it("sin número deja solo la calle", () => {
    expect(streetFromOsmAddress({ road: "  Calle   Sucre " })).toBe("Calle Sucre");
  });

  it("acepta calles peatonales o senderos si no hay `road`", () => {
    expect(streetFromOsmAddress({ pedestrian: "Plaza de Ponchos" })).toBe("Plaza de Ponchos");
  });

  it("sin calle con nombre devuelve null", () => {
    expect(streetFromOsmAddress({ house_number: "12" })).toBeNull();
    expect(streetFromOsmAddress({ road: 42 })).toBeNull();
    expect(streetFromOsmAddress(null)).toBeNull();
  });

  it("recorta al tope del campo", () => {
    expect(streetFromOsmAddress({ road: "a".repeat(300) })).toHaveLength(160);
  });
});
