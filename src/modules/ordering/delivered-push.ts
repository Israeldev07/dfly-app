import "server-only";
import { prisma } from "@/lib/db";
import { sendPushToUser } from "@/modules/messaging/push";

/**
 * Notificación push al cliente cuando su pedido se marca "Entregado" (lo marque el repartidor o el admin).
 * No va por WhatsApp ni por el outbox: es un aviso de cortesía en los navegadores donde el cliente lo
 * activó. Se llama con `after()`, después de que el cambio de estado ya quedó guardado.
 */
export async function notifyOrderDelivered(orderId: string) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { status: true, userId: true, publicCode: true, store: { select: { name: true } } },
    });
    if (order?.status !== "DELIVERED") return;
    await sendPushToUser(order.userId, {
      title: "¡Tu pedido fue entregado!",
      body: `Disfruta tu pedido de ${order.store.name}. Gracias por pedir en Dfly.`,
      url: "/comercios",
      tag: `pedido-${order.publicCode}`,
    });
  } catch (err) {
    console.error("[push] Falló el aviso de pedido entregado", err);
  }
}
