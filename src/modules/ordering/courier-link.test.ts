import { beforeAll, describe, expect, it, vi } from "vitest";
import { buildActionPayload } from "@/modules/messaging/action-payload";
import { courierToken, parseCourierToken } from "./courier-link";

vi.mock("server-only", () => ({}));

beforeAll(() => {
  process.env.ORDER_ACTION_SECRET = "secreto-de-prueba";
});

describe("enlace del repartidor", () => {
  it("devuelve el pedido y la versión de un enlace válido", () => {
    expect(parseCourierToken(courierToken("cm1abcdefghijk", 0))).toEqual({ orderId: "cm1abcdefghijk", version: 0 });
    expect(parseCourierToken(courierToken("cm1abcdefghijk", 3))).toEqual({ orderId: "cm1abcdefghijk", version: 3 });
  });

  it("rechaza la firma de otro pedido, de otra versión o alterada", () => {
    const sig = courierToken("cm1abcdefghijk", 0).split(".")[2];
    expect(parseCourierToken(`cm1zzzzzzzzzzz.0.${sig}`)).toBeNull();
    // Subir la versión a mano no sirve: la firma la incluye.
    expect(parseCourierToken(`cm1abcdefghijk.1.${sig}`)).toBeNull();
    expect(parseCourierToken(courierToken("cm1abcdefghijk", 0).slice(0, -1) + "x")).toBeNull();
    expect(parseCourierToken("basura")).toBeNull();
  });

  it("no acepta la firma de un botón del comercio", () => {
    const sig = buildActionPayload("cm1abcdefghijk", "accept").split(":")[3];
    expect(parseCourierToken(`cm1abcdefghijk.0.${sig}`)).toBeNull();
  });
});
