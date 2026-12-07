// Solo navegador: lo usa el menú al cerrar sesión.
import { deletePushSubscriptionAction } from "./push-actions";

/**
 * Da de baja las notificaciones push de este navegador antes de cerrar sesión: en un equipo compartido,
 * quien entre después no debe recibir los avisos de los pedidos de esta cuenta. Nunca bloquea el cierre
 * de sesión: si algo falla o tarda más de 2 s, se sigue igual.
 */
export async function forgetPushSubscription() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const work = (async () => {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const sub = await registration?.pushManager.getSubscription();
    if (!sub) return;
    // Primero en el servidor (aún con la sesión abierta), luego en el navegador.
    await deletePushSubscriptionAction({ endpoint: sub.endpoint });
    await sub.unsubscribe();
  })().catch(() => {});
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 2000))]);
}
