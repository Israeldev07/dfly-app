"use client";

import { useActionState, useState } from "react";
import type { AdminFormState } from "@/modules/admin/actions";

type Props = {
  action: (prev: AdminFormState, formData: FormData) => Promise<AdminFormState>;
  /** Campo oculto con el id (`storeId`, `productId`). */
  field: string;
  id: string;
  /** Nombre de lo que se elimina, para el lector de pantalla. */
  itemName: string;
  question: string;
};

/**
 * "Eliminar" de una fila del panel (comercio, producto). Pide confirmar en la misma fila porque no se
 * puede deshacer.
 */
export function ConfirmDeleteButton({ action: serverAction, field, id, itemName, question }: Props) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(serverAction, {});
  const [confirming, setConfirming] = useState(false);

  return (
    <form action={action} className="contents" onSubmit={() => setConfirming(false)}>
      <input type="hidden" name={field} value={id} />
      {confirming ? (
        <span className="flex items-center gap-2">
          <span className="hidden text-[13.5px] font-medium text-ink-soft sm:inline">{question}</span>
          <button
            type="submit"
            aria-label={`Sí, eliminar ${itemName}`}
            className="inline-flex min-h-10 items-center rounded-control bg-brand px-3 text-[14px] font-semibold whitespace-nowrap text-white hover:bg-brand-deep"
          >
            Sí, eliminar
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="inline-flex min-h-10 items-center rounded-control px-3 text-[14px] font-semibold text-ink ring-1 ring-ink/15 hover:bg-ink/[0.05]"
          >
            No
          </button>
        </span>
      ) : (
        <button
          type="button"
          disabled={pending}
          aria-busy={pending || undefined}
          aria-label={`Eliminar ${itemName}`}
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-10 items-center rounded-control px-3 text-[14px] font-semibold whitespace-nowrap text-brand-deep ring-1 ring-brand/30 transition-colors duration-150 hover:bg-brand/[0.06] disabled:cursor-progress disabled:opacity-60"
        >
          {pending ? "Eliminando…" : "Eliminar"}
        </button>
      )}
      {state.error ? (
        <p role="alert" className="basis-full text-[13.5px] font-medium text-brand-deep">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
