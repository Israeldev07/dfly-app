import "server-only";
import { prisma } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sendAuthCode } from "@/modules/messaging/auth-code";
import { samePhone } from "./account-rules";
import {
  generateInboundToken,
  hashInboundToken,
  INBOUND_TARGET,
  inboundMessageText,
  phoneFromWhatsAppId,
  whatsappLink,
} from "./inbound-phone";
import { CODE_TTL_MIN } from "./verification-code";
import { authSecret, checkCode, discardCode, issueCode, type CheckCodeResult } from "./verification-store";

/**
 * Cómo se verifica el celular. `whatsapp` (por defecto): el cliente nos escribe un mensaje con un token
 * (no necesita plantillas). `code`: Dfly le envía un código con la plantilla de autenticación
 * `codigo_verificacion` (requiere que Meta la apruebe).
 */
export function phoneVerificationMode(): "whatsapp" | "code" {
  return process.env.PHONE_VERIFICATION_MODE === "code" ? "code" : "whatsapp";
}

/**
 * Envía por WhatsApp un código al número que el usuario dice tener. El número guardado no cambia
 * hasta que escriba el código: así un número verificado no se pierde por pedir uno para otro.
 * Si ya estaba verificado ese mismo número, no hace falta código.
 */
export async function sendPhoneCode(userId: string, phone: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true, phoneVerifiedAt: true } });
  if (user.phoneVerifiedAt && user.phone && samePhone(user.phone, phone)) return { verified: true as const };

  const { code, expiresAt } = await issueCode(userId, "PHONE", phone);
  try {
    await sendAuthCode(phone, code);
  } catch (error) {
    await discardCode(userId, "PHONE");
    throw error;
  }
  return { verified: false as const, expiresAt };
}

/**
 * Acertar el código demuestra que el número es suyo: queda guardado y verificado. Pedir el código por
 * WhatsApp es una acción explícita del usuario, así que cuenta también como consentimiento.
 */
export async function verifyPhoneCode(userId: string, code: string): Promise<CheckCodeResult> {
  return checkCode(userId, "PHONE", code, async (tx, target) => {
    await markPhoneVerified(tx, userId, target);
  });
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function markPhoneVerified(tx: Tx, userId: string, phone: string) {
  const now = new Date();
  await tx.user.update({ where: { id: userId }, data: { phone, phoneVerifiedAt: now }, select: { id: true } });
  await tx.user.updateMany({ where: { id: userId, whatsappOptInAt: null }, data: { whatsappOptInAt: now } });
}

/** Número de WhatsApp de Dfly al que escribe el cliente (el de la Cloud API). */
export function businessWhatsAppPhone(): string | null {
  return process.env.WHATSAPP_PUBLIC_PHONE?.trim() || null;
}

/**
 * Prepara la verificación por mensaje entrante: crea un token (reemplaza cualquier código de celular
 * pendiente) y devuelve el enlace wa.me con el mensaje ya escrito. El número guardado no cambia hasta
 * que llegue el mensaje.
 */
export async function startInboundPhoneVerification(userId: string, businessPhone: string) {
  const token = generateInboundToken();
  const data = {
    target: INBOUND_TARGET,
    codeHash: hashInboundToken(token, authSecret()),
    expiresAt: new Date(Date.now() + CODE_TTL_MIN.PHONE * 60_000),
    attempts: 0,
  };
  await prisma.verificationCode.upsert({
    where: { userId_purpose: { userId, purpose: "PHONE" } },
    create: { userId, purpose: "PHONE", ...data },
    update: data,
    select: { id: true },
  });
  const text = inboundMessageText(token);
  return { link: whatsappLink(businessPhone, text), text, issuedAt: new Date(), expiresAt: data.expiresAt };
}

export type InboundPhoneResult = "verified" | "unknown" | "not-ecuador" | "rate-limited" | "duplicate";

/**
 * Llega por el webhook un mensaje con un token: si es vigente, el número que lo envió queda guardado y
 * verificado en la cuenta que lo pidió. Escribirnos es una acción explícita, así que cuenta como
 * consentimiento para los avisos por WhatsApp. Idempotente: Meta puede reenviar el mismo mensaje.
 */
export async function verifyPhoneFromWhatsApp(token: string, from: string, messageId: string): Promise<InboundPhoneResult> {
  if (await prisma.webhookEvent.findUnique({ where: { waMessageId: messageId }, select: { id: true } })) return "duplicate";

  // Si no se aplica, se registra igual para no responder dos veces a un reenvío de Meta.
  const remember = () => prisma.webhookEvent.createMany({ data: { waMessageId: messageId }, skipDuplicates: true });

  const phone = phoneFromWhatsAppId(from);
  if (!phone) {
    await remember();
    return "not-ecuador";
  }
  // Frena a quien pruebe tokens al azar desde su número.
  const limit = await consumeRateLimit("phone-inbound:from", phone);
  if (!limit.ok) {
    await remember();
    return "rate-limited";
  }

  const row = await prisma.verificationCode.findUnique({
    where: { codeHash: hashInboundToken(token, authSecret()) },
    select: { id: true, userId: true, purpose: true, target: true, expiresAt: true, codeHash: true },
  });
  if (!row || row.purpose !== "PHONE" || row.target !== INBOUND_TARGET || row.expiresAt <= new Date()) {
    await remember();
    return "unknown";
  }

  const applied = await prisma.$transaction(async (tx) => {
    // Si se pidió otro token mientras tanto, el hash ya no está y no se aplica.
    const { count } = await tx.verificationCode.deleteMany({ where: { id: row.id, codeHash: row.codeHash } });
    if (count === 0) return false;
    await tx.webhookEvent.create({ data: { waMessageId: messageId } });
    await markPhoneVerified(tx, row.userId, phone);
    return true;
  });
  if (!applied) await remember();
  return applied ? "verified" : "unknown";
}
