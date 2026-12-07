"use client";

import { useEffect, useState } from "react";
import { BellRing, Check, LoaderCircle } from "lucide-react";
import { isIOS, isStandalone } from "@/components/install/install-state";
import { savePushSubscriptionAction } from "@/modules/messaging/push-actions";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

type State = "checking" | "unsupported" | "ios-install" | "idle" | "subscribing" | "subscribed" | "denied" | "error";

function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** ¿La suscripción se hizo con la clave pública actual? Si no se puede saber, se da por buena. */
function sameKey(sub: PushSubscription, publicKey: string) {
  const key = sub.options.applicationServerKey;
  if (!key) return true;
  const current = urlBase64ToUint8Array(publicKey);
  const saved = new Uint8Array(key);
  return saved.length === current.length && saved.every((b, i) => b === current[i]);
}

async function registerWorker() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

/**
 * "Avisarme cuando me entreguen": activa la notificación push del navegador para cuando el pedido se
 * marque entregado. En iPhone solo funciona con Dfly agregada a la pantalla de inicio; donde no hay
 * soporte, no se muestra nada.
 */
export function DeliveredPushOptIn() {
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!PUBLIC_KEY) return "unsupported" as const;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iPhone solo permite notificaciones con Dfly instalada en la pantalla de inicio.
        return isIOS() && !isStandalone() ? ("ios-install" as const) : ("unsupported" as const);
      }
      if (Notification.permission === "denied") return "denied" as const;
      // Solo se mira si ya hay un service worker: se instala al pulsar "Avisarme", no al abrir la página.
      const registration = await navigator.serviceWorker.getRegistration("/");
      const sub = await registration?.pushManager.getSubscription();
      if (sub && !sameKey(sub, PUBLIC_KEY)) {
        // Suscripción hecha con otras claves (se rotaron): ya no sirve. Se da de baja y se ofrece activar de nuevo.
        await sub.unsubscribe().catch(() => {});
        return "idle" as const;
      }
      if (sub && Notification.permission === "granted") {
        // Ya activadas en este navegador: se vuelve a asociar a esta cuenta (pudo cambiar de cuenta).
        await savePushSubscriptionAction(sub.toJSON());
        return "subscribed" as const;
      }
      return "idle" as const;
    }
    check()
      .then((s) => !cancelled && setState(s))
      .catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  async function subscribe() {
    if (!PUBLIC_KEY) return;
    setState("subscribing");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "idle");
        return;
      }
      const registration = await registerWorker();
      await navigator.serviceWorker.ready;
      let sub = await registration.pushManager.getSubscription();
      if (sub && !sameKey(sub, PUBLIC_KEY)) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY),
      });
      const { ok } = await savePushSubscriptionAction(sub.toJSON());
      setState(ok ? "subscribed" : "error");
    } catch {
      setState("error");
    }
  }

  if (state === "checking" || state === "unsupported") return null;

  if (state === "ios-install") {
    return (
      <p className="text-micro text-ink-soft">
        ¿Quieres un aviso cuando te entreguen? En iPhone, instala Dfly: toca Compartir y luego “Agregar a inicio”, y
        abre tu pedido desde ahí.
      </p>
    );
  }

  if (state === "subscribed") {
    return (
      <p className="flex items-center gap-2 rounded-control bg-store/[0.07] px-4 py-3 text-small font-medium text-ink">
        <Check aria-hidden className="size-4 flex-none text-store" strokeWidth={2.25} />
        Te enviaremos una notificación a este dispositivo cuando te entreguen el pedido.
      </p>
    );
  }

  if (state === "denied") {
    return (
      <p className="text-micro text-ink-soft">
        Las notificaciones de Dfly están bloqueadas en este navegador. Si quieres recibirlas, actívalas en los
        ajustes del sitio.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={subscribe}
        disabled={state === "subscribing"}
        className="press inline-flex min-h-12 w-fit items-center gap-2 rounded-control px-4 text-body font-semibold text-ink ring-1 ring-ink/20 hover:ring-ink/40 disabled:cursor-progress disabled:opacity-70"
      >
        {state === "subscribing" ? (
          <LoaderCircle aria-hidden className="size-[18px] animate-spin motion-reduce:animate-none" />
        ) : (
          <BellRing aria-hidden className="size-[18px] text-store" strokeWidth={2} />
        )}
        Avisarme cuando me entreguen
      </button>
      {state === "error" ? (
        <p role="alert" className="text-micro font-medium text-brand-deep">
          No pudimos activar las notificaciones. Inténtalo de nuevo.
        </p>
      ) : null}
    </div>
  );
}
