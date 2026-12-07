"use server";

import { z } from "zod";
import { auth } from "@/auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { deletePushSubscription, savePushSubscription } from "./push";

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** El navegador del cliente aceptó las notificaciones: se guarda su suscripción en su cuenta. */
export async function savePushSubscriptionAction(input: unknown): Promise<{ ok: boolean }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false };
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  if (!(await consumeRateLimit("push-subscribe:user", session.user.id)).ok) return { ok: false };
  return { ok: await savePushSubscription(session.user.id, parsed.data) };
}

export async function deletePushSubscriptionAction(input: unknown): Promise<{ ok: boolean }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false };
  const parsed = z.object({ endpoint: z.string().max(1000) }).safeParse(input);
  if (!parsed.success) return { ok: false };
  await deletePushSubscription(session.user.id, parsed.data.endpoint);
  return { ok: true };
}
