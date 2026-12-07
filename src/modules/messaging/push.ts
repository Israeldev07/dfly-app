import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { prisma } from "@/lib/db";
import { isAllowedPushEndpoint } from "./push-endpoint";

/** Lo que muestra el service worker (`public/sw.js`). `url`: a dónde lleva tocar la notificación. */
export type PushPayload = { title: string; body: string; url: string; tag?: string };

export type PushSubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Suscripciones que se guardan por cuenta (celular, computadora…): las más antiguas se descartan. */
const MAX_SUBSCRIPTIONS_PER_USER = 5;

function vapidDetails() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  // El servicio de push contacta aquí si hay un problema con nuestros envíos. Solo vale mailto: o https:
  // (`web-push` rechaza http:, como el APP_URL de desarrollo): sin uno válido, se trata como sin configurar.
  const appUrl = process.env.APP_URL?.startsWith("https:") ? process.env.APP_URL : undefined;
  const subject = process.env.VAPID_SUBJECT || appUrl;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

/** Guarda (o reasigna a esta cuenta) la suscripción del navegador. */
export async function savePushSubscription(userId: string, sub: PushSubscriptionInput) {
  if (!isAllowedPushEndpoint(sub.endpoint)) return false;
  const data = { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth };
  await prisma.pushSubscription.upsert({ where: { endpoint: sub.endpoint }, create: { endpoint: sub.endpoint, ...data }, update: data });

  const extra = await prisma.pushSubscription.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    skip: MAX_SUBSCRIPTIONS_PER_USER,
    select: { id: true },
  });
  if (extra.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: extra.map((s) => s.id) } } });
  return true;
}

export async function deletePushSubscription(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

/**
 * Envía la notificación a todos los navegadores suscritos del usuario. Es un aviso de cortesía: si
 * falla no se reintenta (la página del pedido ya muestra el estado), y la suscripción que el servicio
 * da por muerta (404/410) se borra. Sin claves VAPID, en desarrollo se registra en la consola.
 */
export async function sendPushToUser(userId: string, payload: PushPayload) {
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  if (!subs.length) return;
  const vapid = vapidDetails();
  if (!vapid) {
    if (process.env.NODE_ENV !== "production") console.info(`[push:dev] ${subs.length} suscripción(es) de ${userId}:`, payload);
    else console.error("[push] Faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY: no se envió la notificación");
    return;
  }

  await Promise.all(
    subs.map(async (s) => {
      // Por si se guardó antes de restringir los hosts: nunca se llama a una URL fuera de la lista.
      if (!isAllowedPushEndpoint(s.endpoint)) {
        await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        return;
      }
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          vapidDetails: vapid,
          TTL: 60 * 60, // pasada una hora, un "ya te entregamos" llega tarde: mejor que no llegue
          urgency: "high",
          timeout: 10_000,
        });
      } catch (err) {
        if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) {
          await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        } else {
          console.error("[push] No se pudo enviar la notificación", err instanceof WebPushError ? err.statusCode : err);
        }
      }
    }),
  );
}
