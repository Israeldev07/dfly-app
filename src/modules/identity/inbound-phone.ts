/**
 * Verificación del celular "al revés": el cliente nos escribe por WhatsApp un mensaje con un token y el
 * número que lo envía (lo garantiza WhatsApp, no se puede falsificar) queda verificado. No necesita
 * plantillas: los mensajes entrantes no cuestan y la respuesta va dentro de la ventana de 24 h que abre él.
 * Puro (sin BD) para poder testearlo; la parte de servidor está en `phone-verification.ts`.
 */
import { createHmac, randomInt } from "node:crypto";

/** Sin 0/O ni 1/I/L: se puede dictar o reescribir a mano sin confusiones. */
const TOKEN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** 8 caracteres ≈ 40 bits: adivinarlo por WhatsApp en los 10 minutos que vive es inviable. */
export const INBOUND_TOKEN_LENGTH = 8;
export const INBOUND_TOKEN_PREFIX = "DFLY-";

/**
 * `VerificationCode.target` de un token pendiente: el número aún no se conoce (será el que escriba),
 * así que se marca con esto en vez de un celular.
 */
export const INBOUND_TARGET = "whatsapp:inbound";

export function generateInboundToken() {
  let token = "";
  for (let i = 0; i < INBOUND_TOKEN_LENGTH; i++) token += TOKEN_ALPHABET[randomInt(TOKEN_ALPHABET.length)];
  return token;
}

/** Se busca por este hash (`VerificationCode.codeHash` es único): el token nunca se guarda en claro. */
export function hashInboundToken(token: string, secret: string) {
  return createHmac("sha256", secret).update(`inbound-phone:${token}`).digest("hex");
}

/** Texto que el cliente envía desde WhatsApp (va precargado en el enlace wa.me). */
export function inboundMessageText(token: string) {
  return `Hola Delivery flymoto, quiero verificar mi número. Código: ${INBOUND_TOKEN_PREFIX}${token}`;
}

const TOKEN_IN_TEXT = new RegExp(`DFLY[-\\s]?([${TOKEN_ALPHABET}]{${INBOUND_TOKEN_LENGTH}})(?![A-Z0-9])`);

/** Token dentro de un mensaje (aunque lo haya editado o cambiado mayúsculas); null si no trae ninguno. */
export function extractInboundToken(text: string): string | null {
  return text.toUpperCase().match(TOKEN_IN_TEXT)?.[1] ?? null;
}

/**
 * `from` del webhook ("5939XXXXXXXX", sin "+") → E.164. Solo celulares de Ecuador, como en el resto de la app;
 * null para cualquier otro número.
 */
export function phoneFromWhatsAppId(from: string): string | null {
  return /^5939\d{8}$/.test(from) ? `+${from}` : null;
}

/** Enlace que abre WhatsApp con el mensaje escrito, dirigido al número de Dfly (E.164 o solo dígitos). */
export function whatsappLink(businessPhone: string, text: string) {
  return `https://wa.me/${businessPhone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
