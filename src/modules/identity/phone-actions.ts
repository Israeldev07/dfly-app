"use server";

import { headers } from "next/headers";
import { auth } from "@/auth";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { retryAfterLabel } from "@/lib/rate-limit-rules";
import { phoneSchema } from "@/lib/validations/auth";
import { codeResultState, fieldErrorsFrom, SESSION_EXPIRED, type CodeState } from "./form-errors";
import { getVerification } from "./queries";
import { businessWhatsAppPhone, sendPhoneCode, startInboundPhoneVerification, verifyPhoneCode } from "./phone-verification";
import { normalizeCode } from "./verification-code";

export type PhoneCodeState = CodeState & {
  fieldErrors?: Partial<Record<string, string>>;
  /** Número (E.164) al que se envió el código. */
  phone?: string;
  values?: { phone: string };
};

/** Envía por WhatsApp un código de 6 dígitos al celular indicado. */
export async function sendPhoneCodeAction(_prev: PhoneCodeState, formData: FormData): Promise<PhoneCodeState> {
  const session = await auth();
  if (!session?.user?.id) return { error: SESSION_EXPIRED };

  const raw = { phone: String(formData.get("phone") ?? "") };
  const parsed = phoneSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues), values: raw };
  const { phone } = parsed.data;

  // Cada envío cuesta: se limita por cuenta, por número de destino y por conexión.
  const checks = [
    await consumeRateLimit("phone-code:user", session.user.id),
    await consumeRateLimit("phone-code:phone", phone),
    await consumeRateLimit("phone-code:ip", clientIp(await headers())),
  ];
  const blocked = checks.find((c) => !c.ok);
  if (blocked && !blocked.ok) {
    return { error: `Pediste varios códigos seguidos. Inténtalo en ${retryAfterLabel(blocked.retryAfterSec)}.`, values: raw };
  }

  try {
    const result = await sendPhoneCode(session.user.id, phone);
    if (result.verified) return { verified: true, values: raw };
  } catch (error) {
    console.error("[phone] no se pudo enviar el código por WhatsApp", error);
    return { error: "No pudimos enviarte el código por WhatsApp. Revisa el número o inténtalo en unos minutos.", values: raw };
  }
  return { sent: true, phone, values: raw };
}

export async function verifyPhoneCodeAction(prev: PhoneCodeState, formData: FormData): Promise<PhoneCodeState> {
  const session = await auth();
  if (!session?.user?.id) return { error: SESSION_EXPIRED };

  const code = normalizeCode(String(formData.get("code") ?? ""));
  if (!code) return { ...prev, sent: true, error: "Escribe los 6 dígitos del código." };

  const result = codeResultState(await verifyPhoneCode(session.user.id, code));
  return { ...result, phone: prev.phone, values: prev.values };
}

export type WhatsAppVerificationState = {
  error?: string;
  /** Enlace wa.me con el mensaje ya escrito y ese mismo texto (por si WhatsApp no se abre). */
  link?: string;
  text?: string;
  /** Número de Dfly al que se escribe (E.164). */
  businessPhone?: string;
  issuedAt?: string;
  expiresAt?: string;
};

/** Prepara la verificación por mensaje: el cliente nos escribe por WhatsApp y su número queda verificado. */
export async function startWhatsAppVerificationAction(): Promise<WhatsAppVerificationState> {
  const session = await auth();
  if (!session?.user?.id) return { error: SESSION_EXPIRED };

  const businessPhone = businessWhatsAppPhone();
  if (!businessPhone) {
    console.error("[phone] falta WHATSAPP_PUBLIC_PHONE");
    return { error: "La verificación por WhatsApp no está disponible en este momento. Inténtalo más tarde." };
  }

  const checks = [
    await consumeRateLimit("phone-code:user", session.user.id),
    await consumeRateLimit("phone-code:ip", clientIp(await headers())),
  ];
  const blocked = checks.find((c) => !c.ok);
  if (blocked && !blocked.ok) {
    return { error: `Generaste varios códigos seguidos. Inténtalo en ${retryAfterLabel(blocked.retryAfterSec)}.` };
  }

  const result = await startInboundPhoneVerification(session.user.id, businessPhone);
  return {
    link: result.link,
    text: result.text,
    businessPhone,
    issuedAt: result.issuedAt.toISOString(),
    expiresAt: result.expiresAt.toISOString(),
  };
}

/** Estado del celular para la página que espera el mensaje (consulta periódica). */
export async function phoneStatusAction(): Promise<{ phone: string | null; verified: boolean; verifiedAt: string | null } | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  const v = await getVerification(session.user.id);
  return { phone: v.phone, verified: v.phoneVerified, verifiedAt: v.phoneVerifiedAt?.toISOString() ?? null };
}
