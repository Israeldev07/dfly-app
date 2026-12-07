"use server";

import { after } from "next/server";
import { refresh } from "next/cache";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/rate-limit";
import { parseCourierToken } from "./courier-link";
import { advanceDelivery } from "./delivery";
import { notifyOrderDelivered } from "./delivered-push";
import { dispatchOrderMessages } from "./dispatch";
import { courierNextStep } from "./domain";

export type CourierStepState = { ok?: boolean; error?: string };

const schema = z.object({
  token: z.string().min(1).max(80),
  from: z.enum(["ACCEPTED", "ON_THE_WAY", "ARRIVED"]),
});

const ERRORS = {
  "not-found": "Este enlace ya no está activo.",
  "not-allowed": "Ese paso ya no aplica a este pedido.",
  "changed-meanwhile": "Dfly ya actualizó el pedido. Revisa el estado arriba.",
  "cancel-pending": "El cliente pidió cancelar este pedido. Llama a Dfly antes de entregarlo.",
} as const;

/**
 * "Voy en camino" / "Ya llegué" / "Entregado" desde el enlace del repartidor (sin sesión: lo autoriza la
 * firma del enlace, vigente y con el pedido en entrega). El paso sale del estado que vio, nunca del
 * formulario, así que no puede saltarse pasos. El aviso al cliente (si el paso lo lleva) sale por el outbox.
 */
export async function courierStepAction(_prev: CourierStepState, formData: FormData): Promise<CourierStepState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Paso inválido." };
  const link = parseCourierToken(parsed.data.token);
  if (!link) return { error: ERRORS["not-found"] };
  const step = courierNextStep(parsed.data.from);
  if (!step) return { error: ERRORS["not-allowed"] };

  // Por enlace, no por pedido: un enlace ya reemplazado no gasta el cupo del repartidor nuevo.
  const limit = await consumeRateLimit("courier-step:order", `${link.orderId}:${link.version}`);
  if (!limit.ok) return { error: "Demasiados intentos. Espera unos minutos o escríbele a Dfly." };

  const result = await advanceDelivery(link.orderId, parsed.data.from, step, {
    actor: "COURIER",
    courierLinkVersion: link.version,
  });
  refresh();
  if (result !== "advanced") return { error: ERRORS[result] };
  after(() => dispatchOrderMessages({ orderId: link.orderId }));
  if (step === "DELIVERED") after(() => notifyOrderDelivered(link.orderId));
  return { ok: true };
}
