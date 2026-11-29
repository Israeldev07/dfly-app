import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { OutboxKind } from "@/generated/prisma/enums";

export const DELIVERY_NOTICE_KINDS = ["CUSTOMER_ON_THE_WAY", "CUSTOMER_ARRIVED"] as const satisfies readonly OutboxKind[];

/**
 * Descarta los avisos de entrega al cliente que aún no salieron (en cola o fallidos): si el pedido
 * avanzó o se canceló, un reintento le diría "sal a recibirlo" a destiempo.
 */
export function skipDeliveryNotices(
  tx: Prisma.TransactionClient,
  orderId: string,
  kinds: readonly OutboxKind[],
  reason: string,
) {
  return tx.outboxMessage.updateMany({
    where: { orderId, kind: { in: [...kinds] }, status: { in: ["PENDING", "FAILED"] } },
    data: { status: "SKIPPED", lastError: reason },
  });
}
