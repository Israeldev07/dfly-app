import { describe, expect, it } from "vitest";
import { checkoutSchema } from "./checkout";

const base = {
  storeId: "store1",
  addressLine: "Calle Bolívar 123",
  sector: "Centro",
  paymentMethod: "CASH",
  expectedTotalCents: "1000",
  lat: "0.2343",
  lng: "-78.2617",
};
const parse = (items: unknown[]) => checkoutSchema.safeParse({ ...base, items: JSON.stringify(items) });
const itemsError = (items: unknown[]) => {
  const result = parse(items);
  return result.success ? null : result.error.issues.find((i) => i.path[0] === "items")?.message;
};

describe("checkoutSchema · tope de unidades", () => {
  it("acepta 50 unidades en una línea", () => {
    expect(parse([{ productId: "p1", quantity: 50 }]).success).toBe(true);
  });

  it("rechaza saltarse el tope repitiendo la misma línea", () => {
    expect(itemsError([{ productId: "p1", quantity: 50 }, { productId: "p1", quantity: 1 }])).toBe(
      "Máximo 50 unidades por producto",
    );
  });

  it("trata las mismas opciones en otro orden como la misma línea", () => {
    const items = [
      { productId: "p1", quantity: 30, optionIds: ["a", "b"] },
      { productId: "p1", quantity: 30, optionIds: ["b", "a"] },
    ];
    expect(itemsError(items)).toBe("Máximo 50 unidades por producto");
  });

  it("permite el mismo producto con otras opciones como otra línea", () => {
    const items = [
      { productId: "p1", quantity: 50, optionIds: ["a"] },
      { productId: "p1", quantity: 50, optionIds: ["b"] },
    ];
    expect(parse(items).success).toBe(true);
  });
});

describe("checkoutSchema · pin del mapa", () => {
  const items = JSON.stringify([{ productId: "p1", quantity: 1 }]);
  const latError = (extra: Record<string, string>) => {
    const result = checkoutSchema.safeParse({ ...base, items, ...extra });
    return result.success ? null : result.error.issues.find((i) => i.path[0] === "lat")?.message;
  };

  it("guarda el pin como número", () => {
    const result = checkoutSchema.safeParse({ ...base, items });
    expect(result.success && [result.data.lat, result.data.lng]).toEqual([0.2343, -78.2617]);
  });

  it("es obligatorio", () => {
    expect(latError({ lat: "", lng: "" })).toBe("Marca en el mapa dónde entregamos tu pedido");
    expect(latError({ lat: "abc" })).toBe("Marca en el mapa dónde entregamos tu pedido");
  });

  it("rechaza un punto fuera de Otavalo", () => {
    expect(latError({ lat: "-0.1807", lng: "-78.4678" })).toBe("Ese punto está fuera de nuestra zona de entrega en Otavalo.");
  });
});
