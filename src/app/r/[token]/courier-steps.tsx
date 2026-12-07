"use client";

import { useActionState, useState } from "react";
import { Bike, LoaderCircle, MapPinCheck, PackageCheck } from "lucide-react";
import { courierStepAction, type CourierStepState } from "@/modules/ordering/courier-actions";

const STEPS = {
  ACCEPTED: {
    label: "Voy en camino",
    confirm: "¿Ya retiraste el pedido? Le avisaremos al cliente que va en camino.",
    yes: "Sí, avisar",
    pending: "Avisando al cliente…",
    Icon: Bike,
  },
  ON_THE_WAY: {
    label: "Ya llegué",
    confirm: "¿Estás en la dirección del cliente? Le avisaremos que salga a recibirlo.",
    yes: "Sí, avisar",
    pending: "Avisando al cliente…",
    Icon: MapPinCheck,
  },
  ARRIVED: {
    label: "Entregado",
    confirm: "¿Ya le entregaste el pedido al cliente? Con esto se cierra la entrega.",
    yes: "Sí, entregado",
    pending: "Cerrando la entrega…",
    Icon: PackageCheck,
  },
} as const;

/**
 * Botón del siguiente paso de la entrega para el repartidor. Pide confirmar antes de enviar, porque ningún
 * paso se puede deshacer (un toque sin querer con el celular en el bolsillo).
 */
export function CourierSteps({ token, status }: { token: string; status: keyof typeof STEPS }) {
  const [state, action, pending] = useActionState<CourierStepState, FormData>(courierStepAction, {});
  const [confirming, setConfirming] = useState(false);
  const { label, confirm, yes, pending: pendingLabel, Icon } = STEPS[status];

  return (
    <form action={action} className="flex flex-col gap-2" onSubmit={() => setConfirming(false)}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="from" value={status} />
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-surface bg-surface p-4 ring-1 ring-line">
          <p className="text-[15px] font-semibold">{confirm}</p>
          <div className="flex gap-2">
            <button
              type="submit"
              className="press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-control bg-store px-4 text-[16px] font-bold text-white hover:bg-store/90"
            >
              {yes}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="inline-flex h-12 items-center justify-center rounded-control px-4 text-[15px] font-semibold text-ink ring-1 ring-ink/20 hover:bg-ink/[0.05]"
            >
              No
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(true)}
          className="press inline-flex h-14 items-center justify-center gap-2 rounded-control bg-store px-5 text-[17px] font-bold text-white hover:bg-store/90 disabled:opacity-70"
        >
          {pending ? (
            <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
          ) : (
            <Icon aria-hidden className="size-5" strokeWidth={2} />
          )}
          {pending ? pendingLabel : label}
        </button>
      )}
      {state.error ? (
        <p role="alert" className="text-[13.5px] font-medium text-brand-deep">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
