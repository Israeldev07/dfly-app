import { after } from "next/server";
import { extractInboundToken } from "@/modules/identity/inbound-phone";
import { verifyPhoneFromWhatsApp, type InboundPhoneResult } from "@/modules/identity/phone-verification";
import { parseActionPayload } from "@/modules/messaging/action-payload";
import { replyText } from "@/modules/messaging/inbound-reply";
import { dispatchOrderMessages } from "@/modules/ordering/dispatch";
import { extractButtonTaps, extractTextMessages, isValidSignature } from "@/modules/messaging/webhook";
import { applyStoreResponse, StoreReplyTooEarlyError } from "@/modules/ordering/store-response";

/** Respuesta al cliente tras su mensaje de verificación (texto libre: va dentro de su ventana de 24 h). */
const INBOUND_REPLIES: Partial<Record<InboundPhoneResult, string>> = {
  verified: "✅ Listo, tu número quedó verificado en Dfly. Vuelve a la página para continuar con tu pedido.",
  unknown: "Ese código no es válido o ya venció. Genera uno nuevo en la página de Dfly y vuelve a enviarlo.",
  "not-ecuador": "Por ahora Dfly solo acepta celulares de Ecuador (+593).",
};

/** Verificación del webhook que hace Meta al configurarlo. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (verifyToken && params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === verifyToken) {
    return new Response(params.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  const appSecret = process.env.WHATSAPP_APP_SECRET;

  if (appSecret) {
    if (!isValidSignature(raw, request.headers.get("x-hub-signature-256"), appSecret)) {
      return new Response("Invalid signature", { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[webhook] WHATSAPP_APP_SECRET no configurado");
    return new Response("Not configured", { status: 500 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const taps = extractButtonTaps(body, process.env.WHATSAPP_PHONE_NUMBER_ID);
  const touchedOrders = new Set<string>();
  let failed = false;

  for (const tap of taps) {
    const action = parseActionPayload(tap.payload);
    if (!action) {
      console.warn(`[webhook] payload no reconocido de ${tap.from}`);
      continue;
    }
    try {
      const result = await applyStoreResponse(action.orderId, action.action, tap.from, tap.messageId);
      console.info(`[webhook] pedido ${action.orderId}: ${action.action} → ${result}`);
      if (result === "applied" || result === "late-noticed") touchedOrders.add(action.orderId);
    } catch (error) {
      // Se siguen procesando las demás; la fallida no quedó registrada y se reintenta.
      if (error instanceof StoreReplyTooEarlyError) {
        // Se despacha el outbox para que el pedido pase a SENT_TO_STORE antes del reintento de Meta.
        console.warn(`[webhook] ${error.message}; se pide a Meta que reintente ${action.action}`);
        touchedOrders.add(action.orderId);
      } else {
        console.error(`[webhook] error al aplicar ${action.action} al pedido ${action.orderId}`, error);
      }
      failed = true;
    }
  }

  // Verificación del celular: el cliente nos escribe un mensaje con su token (ver `identity/inbound-phone.ts`).
  const replies: { to: string; body: string }[] = [];
  for (const msg of extractTextMessages(body, process.env.WHATSAPP_PHONE_NUMBER_ID)) {
    const token = extractInboundToken(msg.text);
    if (!token) continue;
    try {
      const result = await verifyPhoneFromWhatsApp(token, msg.from, msg.messageId);
      console.info(`[webhook] verificación de celular desde ${msg.from}: ${result}`);
      const reply = INBOUND_REPLIES[result];
      if (reply) replies.push({ to: msg.from, body: reply });
    } catch (error) {
      console.error(`[webhook] error al verificar el celular de ${msg.from}`, error);
      failed = true;
    }
  }
  if (replies.length > 0) {
    after(async () => {
      for (const { to, body: text } of replies) {
        await replyText(to, text).catch((error) => console.error(`[webhook] no se pudo responder a ${to}`, error));
      }
    });
  }

  if (touchedOrders.size > 0) {
    after(async () => {
      for (const orderId of touchedOrders) await dispatchOrderMessages({ orderId });
    });
  }
  // Meta reintenta ante cualquier código distinto de 200; las ya aplicadas quedan deduplicadas.
  if (failed) return new Response("Retry", { status: 500 });
  return new Response("OK", { status: 200 });
}
