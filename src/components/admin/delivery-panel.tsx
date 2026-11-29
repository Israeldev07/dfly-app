"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { Bike, Check, Copy, House, LoaderCircle, MapPinned, RefreshCw, Send } from "lucide-react";
import { LeafletMap, type MapMarker } from "@/components/map/leaflet-map";
import { advanceDeliveryAction, renewCourierLinkAction, type AdminFormState } from "@/modules/admin/actions";
import { DELIVERY_STEP_COPY } from "@/modules/admin/copy";
import type { DeliveryStatus, DeliveryStep } from "@/modules/ordering/domain";
import { COURIER_LOCATION_STALE_MS } from "@/modules/ordering/service-area";

type Point = { lat: number; lng: number };

type Props = {
  orderId: string;
  publicCode: string;
  status: DeliveryStatus;
  steps: DeliveryStep[];
  home: Point | null;
  courier: (Point & { at: string }) | null;
  courierUrl: string;
};

const REFRESH_MS = 15_000;

const STEP_ICON = { ON_THE_WAY: Bike, ARRIVED: House, DELIVERED: Check } as const;

function StepButton({ step, primary }: { step: DeliveryStep; primary: boolean }) {
  const { pending, data } = useFormStatus();
  const mine = pending && data?.get("step") === step;
  const copy = DELIVERY_STEP_COPY[step];
  const Icon = STEP_ICON[step];
  return (
    <button
      type="submit"
      name="step"
      value={step}
      disabled={pending}
      aria-busy={mine || undefined}
      className={
        primary
          ? "press inline-flex h-12 w-full items-center justify-center gap-2 rounded-control bg-route px-4 text-[16px] font-bold text-ink hover:bg-route-deep disabled:cursor-progress disabled:opacity-70"
          : "inline-flex h-11 w-full items-center justify-center gap-2 rounded-control px-4 text-[15px] font-semibold text-ink ring-1 ring-ink/20 transition-colors duration-150 hover:bg-ink/[0.05] disabled:cursor-progress disabled:opacity-70"
      }
    >
      {mine ? (
        <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
      ) : (
        <Icon aria-hidden className="size-[18px]" strokeWidth={2} />
      )}
      {mine ? copy.pending : copy.label}
    </button>
  );
}

/**
 * Invalida el enlace actual en dos pasos (sin modal): el primer clic explica qué pasa y pide confirmación.
 * Al confirmar, el enlace anterior deja de abrir y hay que mandarle el nuevo al repartidor.
 */
function RenewCourierLink({ orderId }: { orderId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState<AdminFormState, FormData>(async (prev, formData) => {
    const next = await renewCourierLinkAction(prev, formData);
    if (next.ok) setConfirming(false);
    return next;
  }, {});

  if (!confirming) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-10 w-fit items-center gap-2 rounded-control px-3 text-[14px] font-semibold text-ink-soft hover:bg-ink/[0.05] hover:text-ink"
        >
          <RefreshCw aria-hidden className="size-4" strokeWidth={2} />
          Generar enlace nuevo
        </button>
        {state.ok ? (
          <p role="status" className="text-[13px] text-ink-soft">
            Listo: el enlace anterior ya no abre. Envía el nuevo al repartidor.
          </p>
        ) : null}
        {state.error ? (
          <p role="alert" className="text-[13px] font-medium text-brand-deep">
            {state.error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-2 rounded-control bg-muted p-3">
      <input type="hidden" name="orderId" value={orderId} />
      <p className="text-[13.5px] leading-snug">
        <span className="font-semibold">¿Generar un enlace nuevo?</span> El actual deja de abrir y se borra la ubicación
        que compartía. Úsalo si el enlace se reenvió o cambió el repartidor.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="inline-flex min-h-10 items-center gap-2 rounded-control bg-ink px-3 text-[14px] font-semibold text-white hover:bg-ink/90 disabled:cursor-progress disabled:opacity-70"
        >
          {pending ? <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
          {pending ? "Generando…" : "Sí, generar enlace nuevo"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="inline-flex min-h-10 items-center rounded-control px-3 text-[14px] font-semibold text-ink hover:bg-ink/[0.06]"
        >
          No, volver
        </button>
      </div>
    </form>
  );
}

function minutesAgo(iso: string, now: number) {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  return min === 0 ? "hace un momento" : min === 1 ? "hace 1 min" : `hace ${min} min`;
}

/**
 * Entrega en el detalle del pedido del panel: botones de cada paso, enlace para el repartidor y
 * minimapa con el pin del cliente y la última posición del repartidor. La página se refresca sola
 * cada 15 s (con la pestaña visible) para ver moverse al repartidor.
 */
export function DeliveryPanel({ orderId, publicCode, status, steps, home, courier, courierUrl }: Props) {
  const router = useRouter();
  const [state, action] = useActionState<AdminFormState, FormData>(advanceDeliveryAction, {});
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setNow(Date.now());
      router.refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [router]);

  const markers = useMemo(() => {
    const list: MapMarker[] = [];
    if (home) list.push({ id: "home", kind: "home", label: "Cliente", ...home });
    if (courier) list.push({ id: "courier", kind: "courier", label: "Repartidor", lat: courier.lat, lng: courier.lng });
    return list;
  }, [home, courier]);

  const courierStale = courier ? now - new Date(courier.at).getTime() > COURIER_LOCATION_STALE_MS : false;
  const shareText = `Pedido #${publicCode} de Dfly. Abre este enlace y comparte tu ubicación mientras lo entregas: ${courierUrl}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(courierUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-5">
      <h2 className="flex items-center gap-2 text-[13px] font-medium text-ink-soft">
        <MapPinned aria-hidden className="size-4 text-store" strokeWidth={2} />
        Entrega en curso
      </h2>

      {home ? (
        <LeafletMap
          center={home}
          markers={markers}
          className="h-56"
          ariaLabel={`Mapa de la entrega: pin rojo, el cliente${courier ? "; punto azul, el repartidor" : ""}.`}
        />
      ) : (
        <p className="rounded-control bg-muted px-4 py-3 text-[14px] text-ink-soft">
          Este pedido es de antes del mapa: no tiene pin de entrega. Guíate por la dirección.
        </p>
      )}

      <p className="text-[13.5px] leading-snug text-ink-soft">
        {courier ? (
          <>
            <span className="font-semibold text-ink">Repartidor:</span> ubicación {minutesAgo(courier.at, now)}
            {courierStale ? " (puede haber cerrado el enlace)" : ""}.
          </>
        ) : (
          "El repartidor aún no comparte su ubicación. Mándale el enlace."
        )}
      </p>

      <div className="flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-10 items-center gap-2 rounded-control px-3 text-[14px] font-semibold text-ink no-underline ring-1 ring-ink/15 hover:bg-ink/[0.05]"
        >
          <Send aria-hidden className="size-4 text-store" strokeWidth={2} />
          Enviar enlace al repartidor
        </a>
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex min-h-10 items-center gap-2 rounded-control px-3 text-[14px] font-semibold text-ink ring-1 ring-ink/15 hover:bg-ink/[0.05]"
        >
          {copied ? <Check aria-hidden className="size-4 text-store" strokeWidth={2} /> : <Copy aria-hidden className="size-4 text-store" strokeWidth={2} />}
          <span aria-live="polite">{copied ? "Copiado" : "Copiar enlace"}</span>
        </button>
      </div>

      <RenewCourierLink orderId={orderId} />

      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="from" value={status} />
        {steps.map((step, i) => (
          <StepButton key={step} step={step} primary={i === 0} />
        ))}
        {steps[0] ? <p className="text-[13px] text-ink-soft">{DELIVERY_STEP_COPY[steps[0]].hint}</p> : null}
        {state.error ? (
          <p role="alert" className="text-[13.5px] font-medium text-brand-deep">
            {state.error}
          </p>
        ) : null}
      </form>
    </div>
  );
}
