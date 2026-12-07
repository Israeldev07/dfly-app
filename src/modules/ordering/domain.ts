import type { OrderStatus, OutboxKind, OutboxStatus, StoreCategory } from "@/generated/prisma/enums";
import { generateCode } from "@/lib/codes";

/** Estados en los que el cliente todavía espera respuesta del comercio. */
export const WAITING_STATUSES: readonly OrderStatus[] = ["PENDING", "SENT_TO_STORE"];

/** Transiciones permitidas de la máquina de estados del pedido. */
const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ["SENT_TO_STORE", "CANCELLED"],
  SENT_TO_STORE: ["ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED"],
  ACCEPTED: ["ON_THE_WAY", "CANCELLED"],
  REJECTED: [],
  EXPIRED: ["CANCELLED"],
  CANCELLED: [],
  // "Ya llegó" se puede saltar si el repartidor entrega sin que el admin alcance a marcarlo.
  ON_THE_WAY: ["ARRIVED", "DELIVERED", "CANCELLED"],
  ARRIVED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus) {
  return TRANSITIONS[from].includes(to);
}

/** Estados en los que una respuesta del comercio llega tarde y hay que avisarle que no la prepare. */
export type LateReplyState = "EXPIRED" | "CANCELLED";

/**
 * Si el comercio responde y el pedido ya no está en SENT_TO_STORE: en EXPIRED o CANCELLED
 * se le avisa (y al dueño); en ACCEPTED/REJECTED es una doble pulsación y se ignora.
 */
export function lateReplyState(status: OrderStatus): LateReplyState | null {
  return status === "EXPIRED" || status === "CANCELLED" ? status : null;
}

/**
 * Si el comercio responde con el pedido aún en PENDING, el mensaje sí le llegó pero no se llegó a
 * registrar el envío (falló la transacción posterior). La respuesta no se puede aplicar todavía ni
 * descartar: hay que hacer que Meta la reintente cuando el outbox complete el paso a SENT_TO_STORE.
 */
export function storeReplyMustRetry(status: OrderStatus) {
  return status === "PENDING";
}

/**
 * El cliente cancela al instante mientras el comercio no haya aceptado: recibido, esperando
 * al comercio o sin respuesta. Una vez aceptado, solo puede pedirlo desde Ayuda.
 */
export function customerCanCancelNow(status: OrderStatus) {
  return status === "PENDING" || status === "SENT_TO_STORE" || status === "EXPIRED";
}

/** El repartidor ya retiró el pedido del comercio (va en camino o está en la puerta). */
export function pickedUpByCourier(status: OrderStatus) {
  return status === "ON_THE_WAY" || status === "ARRIVED";
}

/**
 * Pedido aceptado: la cancelación se solicita y la decide Dfly. Una vez que el repartidor lo retiró,
 * la comida preparada ya no se puede devolver, así que el cliente de un restaurante ya no puede
 * solicitarla (el admin conserva la opción para casos excepcionales). Lo de Market, Farmacia,
 * Bebidas sí se puede devolver: el cliente la solicita hasta la entrega.
 */
export function customerCanRequestCancel(status: OrderStatus, category: StoreCategory) {
  if (status === "ACCEPTED") return true;
  return pickedUpByCourier(status) && category !== "RESTAURANT";
}

/** Estados de la entrega: el comercio aceptó y el pedido aún no se entrega. */
export const DELIVERY_STATUSES = ["ACCEPTED", "ON_THE_WAY", "ARRIVED"] as const satisfies readonly OrderStatus[];
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/** El comercio aceptó el pedido (cuenta como venta), esté en preparación, en camino o entregado. */
export const CONFIRMED_STATUSES: readonly OrderStatus[] = [...DELIVERY_STATUSES, "DELIVERED"];

export function isDeliveryInProgress(status: OrderStatus): status is DeliveryStatus {
  return (DELIVERY_STATUSES as readonly OrderStatus[]).includes(status);
}

export type DeliveryStep = "ON_THE_WAY" | "ARRIVED" | "DELIVERED";

/** Pasos de la entrega que el admin puede marcar desde el estado actual, el principal primero. */
export function nextDeliverySteps(status: OrderStatus): DeliveryStep[] {
  if (status === "ACCEPTED") return ["ON_THE_WAY"];
  if (status === "ON_THE_WAY") return ["ARRIVED", "DELIVERED"];
  if (status === "ARRIVED") return ["DELIVERED"];
  return [];
}

/**
 * Pasos que marca el repartidor desde su enlace, siempre en orden: en camino → ya llegó → entregado
 * (él no se salta "Ya llegué": ese aviso es el que hace salir al cliente). El admin conserva todos los
 * botones en el panel para los casos excepcionales.
 */
export function courierNextStep(status: OrderStatus): DeliveryStep | null {
  if (status === "ACCEPTED") return "ON_THE_WAY";
  if (status === "ON_THE_WAY") return "ARRIVED";
  if (status === "ARRIVED") return "DELIVERED";
  return null;
}

/** Aviso por WhatsApp al cliente en cada paso de la entrega (entregar no avisa: ya lo tiene en la mano). */
export function deliveryNoticeKind(step: DeliveryStep): OutboxKind | null {
  if (step === "ON_THE_WAY") return "CUSTOMER_ON_THE_WAY";
  if (step === "ARRIVED") return "CUSTOMER_ARRIVED";
  return null;
}

export const phoneDigits = (phone: string) => phone.replace(/\D/g, "");

/**
 * Solo puede responder por un pedido el número al que se le envió (el `to` de su STORE_REQUEST):
 * ahí llegaron los botones. No se compara con el número actual del comercio porque el admin
 * puede cambiarlo con el pedido en curso.
 */
export function isStoreSender(fromPhone: string, recipients: readonly string[]) {
  const from = phoneDigits(fromPhone);
  return from.length > 0 && recipients.some((to) => phoneDigits(to) === from);
}

export type PricedLine ={ unitPriceCents: number; quantity: number };

export function computeTotals(lines: PricedLine[], deliveryFeeCents: number) {
  const subtotalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
  return { subtotalCents, deliveryFeeCents, totalCents: subtotalCents + deliveryFeeCents };
}

/** Código corto del pedido que ve el cliente y se dicta por teléfono. */
export function generatePublicCode() {
  return generateCode(5);
}

/** Costo de envío fijo (centavos de USD): $2.00 por defecto, configurable por entorno. */
export function deliveryFeeCents() {
  const raw = Number(process.env.DELIVERY_FEE_CENTS ?? "200");
  return Number.isInteger(raw) && raw >= 0 ? raw : 200;
}

type StoreMessage = { kind: OutboxKind; status: OutboxStatus; partsSent: number };

/**
 * Si al cancelar hay que avisar al comercio: solo si recibió el pedido (salió entero o al menos su primer
 * mensaje, en pedidos largos) y aún no se le dijo que no lo prepare (al vencer ya recibió ese aviso).
 * La usan la cancelación y el texto de confirmación del panel, para que digan lo mismo.
 */
export function storeNeedsCancelNotice(messages: readonly StoreMessage[], status: OrderStatus) {
  // Si el repartidor ya lo retiró, el comercio ya cumplió: "no lo prepares" solo lo confundiría.
  if (pickedUpByCourier(status)) return false;
  const contacted = messages.some((m) => m.kind === "STORE_REQUEST" && (m.status === "SENT" || m.partsSent > 0));
  const alreadyTold = messages.some((m) => m.kind === "STORE_CANCELLED" || m.kind === "STORE_LATE_RESPONSE");
  return contacted && !alreadyTold;
}
