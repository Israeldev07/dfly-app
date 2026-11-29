import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Enlace del repartidor: `/r/<orderId>.<versión>.<firma>`. Sin cuenta ni contraseña: quien lo tiene ve los
 * datos de entrega del pedido y comparte su ubicación. La firma (HMAC con `ORDER_ACTION_SECRET`, propósito
 * propio para no confundirse con los botones del comercio) impide fabricarlo para otro pedido o versión.
 * Deja de servir cuando el pedido se entrega o se cancela (`isDeliveryInProgress`) o cuando el admin genera
 * uno nuevo (sube `Order.courierLinkVersion`; quien consulta compara la versión con la de la BD).
 */
function secret() {
  const value = process.env.ORDER_ACTION_SECRET;
  if (!value) throw new Error("ORDER_ACTION_SECRET no está configurado");
  return value;
}

function sign(orderId: string, version: number) {
  return createHmac("sha256", secret()).update(`courier:${orderId}:${version}`).digest("base64url").slice(0, 27);
}

export function courierToken(orderId: string, version: number) {
  return `${orderId}.${version}.${sign(orderId, version)}`;
}

/** Pedido y versión si la firma es válida; `null` si el enlace está mal o lo fabricó alguien. */
export function parseCourierToken(token: string): { orderId: string; version: number } | null {
  const match = /^([a-z0-9]{10,40})\.(0|[1-9]\d{0,5})\.([A-Za-z0-9_-]{27})$/.exec(token);
  if (!match) return null;
  const [, orderId, rawVersion, signature] = match;
  const version = Number(rawVersion);
  const expected = Buffer.from(sign(orderId, version));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  return { orderId, version };
}
