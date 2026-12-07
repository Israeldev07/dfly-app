import "server-only";
import type { OrderActor, OrderStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { customerDeliveryMessage } from "@/modules/messaging/messages";
import { enqueue } from "@/modules/messaging/outbox";
import { DELIVERY_STATUSES, deliveryNoticeKind, isDeliveryInProgress, nextDeliverySteps, type DeliveryStep } from "./domain";
import { inServiceArea } from "./service-area";
import { DELIVERY_NOTICE_KINDS, skipDeliveryNotices } from "./delivery-notices";
import { transitionOrder } from "./transitions";

export type AdvanceDeliveryResult = "advanced" | "not-found" | "not-allowed" | "changed-meanwhile" | "cancel-pending";

/**
 * Marca un paso de la entrega (en camino, ya llegó, entregado): el admin desde el panel o el repartidor
 * desde su enlace. `expected` es el estado que vio en pantalla: si cambió entre medias (el otro lo marcó,
 * una cancelación), no se salta ningún paso y el cliente no recibe el aviso dos veces. El aviso al
 * cliente se encola en la misma transacción que el cambio de estado. Con `courierLinkVersion`, el enlace
 * debe seguir vigente (si Dfly generó uno nuevo, el anterior ya no mueve el pedido).
 */
export async function advanceDelivery(
  orderId: string,
  expected: OrderStatus,
  step: DeliveryStep,
  by: { actor: Extract<OrderActor, "ADMIN"> } | { actor: Extract<OrderActor, "COURIER">; courierLinkVersion: number } = {
    actor: "ADMIN",
  },
): Promise<AdvanceDeliveryResult> {
  const order = await prisma.order.findUnique({
    where: by.actor === "COURIER" ? { id: orderId, courierLinkVersion: by.courierLinkVersion } : { id: orderId },
    select: { status: true, publicCode: true, customerName: true, customerPhone: true, store: { select: { name: true } } },
  });
  if (!order) return "not-found";
  if (order.status !== expected) return "changed-meanwhile";
  if (!nextDeliverySteps(order.status).includes(step)) return "not-allowed";

  const outcome = await prisma.$transaction(async (tx): Promise<AdvanceDeliveryResult> => {
    if (by.actor === "COURIER") {
      // Vuelve a comprobar el enlace dentro de la transacción y bloquea la fila: si Dfly genera uno nuevo
      // a la vez, o espera a que termine este paso o este paso ve el enlace ya reemplazado.
      const { count } = await tx.order.updateMany({
        where: { id: orderId, courierLinkVersion: by.courierLinkVersion },
        data: { courierLinkVersion: by.courierLinkVersion },
      });
      if (count === 0) return "not-found";
      // Con una solicitud de cancelación sin resolver, "Entregado" la cerraría como rechazada sin que Dfly
      // decida: el repartidor debe llamar a Dfly. El admin sí puede entregar (ve la solicitud en el panel).
      if (step === "DELIVERED" && (await tx.cancellationRequest.count({ where: { orderId, status: "PENDING" } }))) {
        return "cancel-pending";
      }
    }
    const ok = await transitionOrder(tx, orderId, expected, step, by.actor);
    if (!ok) return "changed-meanwhile";
    // Un aviso anterior que siga en cola o fallido ya no aplica ("va en camino" cuando ya llegó).
    if (step === "ARRIVED") await skipDeliveryNotices(tx, orderId, ["CUSTOMER_ON_THE_WAY"], "El pedido ya llegó");
    if (step === "DELIVERED") {
      await skipDeliveryNotices(tx, orderId, DELIVERY_NOTICE_KINDS, "El pedido ya se entregó");
      // Una solicitud de cancelación sin resolver se cierra: el cliente ya tiene el pedido. Sin aviso
      // por WhatsApp (lo recibió en la mano); su página muestra que no se aprobó.
      await tx.cancellationRequest.updateMany({
        where: { orderId, status: "PENDING" },
        data: { status: "REJECTED", resolvedAt: new Date() },
      });
    }
    const kind = deliveryNoticeKind(step);
    if (kind && step !== "DELIVERED") {
      const firstName = order.customerName.split(/\s+/)[0] ?? order.customerName;
      await enqueue(
        tx,
        orderId,
        kind,
        order.customerPhone,
        customerDeliveryMessage(step, order.publicCode, firstName, order.store.name),
      );
    }
    return "advanced";
  });
  return outcome;
}

export type CourierLocationResult = "saved" | "out-of-area" | "inactive";

/**
 * Guarda la última posición del repartidor, solo mientras el pedido esté en entrega y con el enlace
 * vigente (`version`): un enlace reemplazado ya no mueve el punto del mapa.
 */
export async function saveCourierLocation(
  orderId: string,
  version: number,
  lat: number,
  lng: number,
): Promise<CourierLocationResult> {
  if (!inServiceArea(lat, lng)) return "out-of-area";
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, courierLinkVersion: version, status: { in: [...DELIVERY_STATUSES] } },
    data: { courierLat: lat, courierLng: lng, courierLocatedAt: new Date() },
  });
  return count > 0 ? "saved" : "inactive";
}

/** Lo que ve el repartidor en su enlace. `null` si el pedido ya no está en entrega o el enlace se reemplazó. */
export async function getCourierOrder(orderId: string, version: number) {
  const order = await prisma.order.findUnique({
    where: { id: orderId, courierLinkVersion: version },
    select: {
      publicCode: true,
      status: true,
      totalCents: true,
      paymentMethod: true,
      customerName: true,
      customerPhone: true,
      deliveryAddress: true,
      deliveryLat: true,
      deliveryLng: true,
      courierLocatedAt: true,
      cancellationRequest: { select: { status: true } },
      store: { select: { name: true, sector: true } },
      items: { select: { id: true, nameSnapshot: true, optionsSummary: true, quantity: true } },
    },
  });
  if (!order) return null;
  const { status, cancellationRequest, ...rest } = order;
  // Solo si hay una solicitud pendiente, nunca el motivo que escribió el cliente.
  const cancelRequested = cancellationRequest?.status === "PENDING";
  return isDeliveryInProgress(status) ? { ...rest, status, cancelRequested } : null;
}

/**
 * ¿Este enlace (vigente) es de un pedido ya entregado? Para que el repartidor vea "Entrega cerrada" tras
 * pulsar "Entregado", en lugar de "enlace no activo". No devuelve ningún dato del pedido ni del cliente.
 */
export async function isCourierDeliveryClosed(orderId: string, version: number) {
  const order = await prisma.order.findUnique({
    where: { id: orderId, courierLinkVersion: version },
    select: { status: true },
  });
  return order?.status === "DELIVERED";
}

export type NewCourierLinkResult = "renewed" | "not-found" | "not-in-delivery";

/**
 * "Generar enlace nuevo": el enlace anterior deja de servir (p. ej. se reenvió o cambió el repartidor)
 * y se borra la última posición, que era de quien lo tenía.
 */
export async function renewCourierLink(orderId: string): Promise<NewCourierLinkResult> {
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, status: { in: [...DELIVERY_STATUSES] } },
    data: { courierLinkVersion: { increment: 1 }, courierLat: null, courierLng: null, courierLocatedAt: null },
  });
  if (count > 0) return "renewed";
  const exists = await prisma.order.count({ where: { id: orderId } });
  return exists ? "not-in-delivery" : "not-found";
}
