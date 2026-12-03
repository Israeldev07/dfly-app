import { describe, expect, it } from "vitest";
import {
  canTransition,
  courierNextStep,
  customerCanCancelNow,
  customerCanRequestCancel,
  deliveryNoticeKind,
  isDeliveryInProgress,
  nextDeliverySteps,
  pickedUpByCourier,
} from "./domain";
import { inServiceArea, OTAVALO_CENTER } from "./service-area";

describe("entrega del pedido", () => {
  it("sigue aceptado → en camino → llegó → entregado", () => {
    expect(canTransition("ACCEPTED", "ON_THE_WAY")).toBe(true);
    expect(canTransition("ON_THE_WAY", "ARRIVED")).toBe(true);
    expect(canTransition("ARRIVED", "DELIVERED")).toBe(true);
    // "Ya llegó" se puede saltar, pero no se vuelve atrás ni se salta "en camino".
    expect(canTransition("ON_THE_WAY", "DELIVERED")).toBe(true);
    expect(canTransition("ACCEPTED", "ARRIVED")).toBe(false);
    expect(canTransition("ACCEPTED", "DELIVERED")).toBe(false);
    expect(canTransition("ARRIVED", "ON_THE_WAY")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
  });

  it("el admin puede cancelar mientras no se entregue", () => {
    expect(canTransition("ON_THE_WAY", "CANCELLED")).toBe(true);
    expect(canTransition("ARRIVED", "CANCELLED")).toBe(true);
  });

  it("ofrece al admin solo el siguiente paso, el principal primero", () => {
    expect(nextDeliverySteps("SENT_TO_STORE")).toEqual([]);
    expect(nextDeliverySteps("ACCEPTED")).toEqual(["ON_THE_WAY"]);
    expect(nextDeliverySteps("ON_THE_WAY")).toEqual(["ARRIVED", "DELIVERED"]);
    expect(nextDeliverySteps("ARRIVED")).toEqual(["DELIVERED"]);
    expect(nextDeliverySteps("DELIVERED")).toEqual([]);
    for (const status of ["ACCEPTED", "ON_THE_WAY", "ARRIVED"] as const) {
      for (const step of nextDeliverySteps(status)) expect(canTransition(status, step)).toBe(true);
    }
  });

  it("avisa al cliente al salir y al llegar, no al entregar", () => {
    expect(deliveryNoticeKind("ON_THE_WAY")).toBe("CUSTOMER_ON_THE_WAY");
    expect(deliveryNoticeKind("ARRIVED")).toBe("CUSTOMER_ARRIVED");
    expect(deliveryNoticeKind("DELIVERED")).toBeNull();
  });

  it("el enlace del repartidor solo vale durante la entrega", () => {
    expect(isDeliveryInProgress("ACCEPTED")).toBe(true);
    expect(isDeliveryInProgress("ARRIVED")).toBe(true);
    expect(isDeliveryInProgress("DELIVERED")).toBe(false);
    expect(isDeliveryInProgress("CANCELLED")).toBe(false);
    expect(isDeliveryInProgress("SENT_TO_STORE")).toBe(false);
  });

  it("en camino, la comida ya no se puede solicitar cancelar; lo demás, hasta la entrega", () => {
    expect(customerCanCancelNow("ON_THE_WAY")).toBe(false);
    for (const status of ["ON_THE_WAY", "ARRIVED"] as const) {
      expect(customerCanRequestCancel(status, "RESTAURANT")).toBe(false);
      for (const category of ["MARKET", "PHARMACY", "LIQUOR", "PETS"] as const) {
        expect(customerCanRequestCancel(status, category)).toBe(true);
      }
    }
    expect(customerCanRequestCancel("DELIVERED", "PHARMACY")).toBe(false);
  });

  it("el admin conserva la cancelación de comida en camino para casos excepcionales", () => {
    expect(canTransition("ON_THE_WAY", "CANCELLED")).toBe(true);
    expect(pickedUpByCourier("ON_THE_WAY")).toBe(true);
    expect(pickedUpByCourier("ARRIVED")).toBe(true);
    expect(pickedUpByCourier("ACCEPTED")).toBe(false);
  });
});

describe("zona de entrega", () => {
  it("acepta Otavalo y rechaza puntos lejanos o inválidos", () => {
    expect(inServiceArea(OTAVALO_CENTER.lat, OTAVALO_CENTER.lng)).toBe(true);
    expect(inServiceArea(-0.1807, -78.4678)).toBe(false); // Quito
    expect(inServiceArea(0, 0)).toBe(false);
    expect(inServiceArea(Number.NaN, -78.26)).toBe(false);
  });
});

describe("courierNextStep", () => {
  it("el repartidor solo marca en camino y ya llegué; entregado queda para Dfly", () => {
    expect(courierNextStep("ACCEPTED")).toBe("ON_THE_WAY");
    expect(courierNextStep("ON_THE_WAY")).toBe("ARRIVED");
    expect(courierNextStep("ARRIVED")).toBeNull();
    expect(courierNextStep("DELIVERED")).toBeNull();
    expect(courierNextStep("CANCELLED")).toBeNull();
  });
});
