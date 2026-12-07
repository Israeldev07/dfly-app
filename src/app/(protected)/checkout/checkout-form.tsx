"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Banknote, Landmark, Plus, ShieldCheck } from "lucide-react";
import { Field, FormError, SubmitButton } from "@/components/forms";
import { LocationPicker } from "@/components/map/location-picker";
import { formatUsd } from "@/lib/money";
import { createOrderAction, quoteCartAction, type CheckoutState } from "@/modules/ordering/actions";
import { streetFromLocationAction } from "@/modules/ordering/location-actions";
import type { CartChange, CartQuote } from "@/modules/ordering/cart-sync";
import { cartSummary, useCart, useCartHydrated } from "@/modules/ordering/cart-store";

type Props = {
  deliveryFeeCents: number;
  /** Sin celular verificado no se puede pedir (el servidor también lo exige). */
  phoneVerified: boolean;
  emailVerified: boolean;
  defaults: { addressLine: string; sector: string; reference: string };
  /** Pin de la última entrega, para precargar el mapa. */
  defaultLocation: { lat: number; lng: number } | null;
};

export function CheckoutForm({ deliveryFeeCents, phoneVerified, emailVerified, defaults, defaultLocation }: Props) {
  const blocker = !emailVerified
    ? "Verifica tu correo para poder hacer tu pedido."
    : !phoneVerified
      ? "Verifica tu celular para poder hacer tu pedido."
      : null;
  const hydrated = useCartHydrated();
  const store = useCart((s) => s.store);
  const lines = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const [changes, setChanges] = useState<CartChange[]>([]);
  const formRef = useRef<HTMLFormElement>(null);

  const autoFilledStreet = useRef<string | null>(null);

  // "Usar mi ubicación" precarga la calle; el cliente la corrige o le añade el número si hace falta.
  // Nunca pisa lo que escribió él (ni la dirección guardada de su último pedido): solo rellena un campo
  // vacío o el que rellenamos antes, y no si lo editó mientras se buscaba la calle.
  async function fillStreet(point: { lat: number; lng: number }) {
    const field = () => {
      const input = formRef.current?.elements.namedItem("addressLine");
      return input instanceof HTMLInputElement ? input : null;
    };
    const before = field()?.value ?? "";
    if (before.trim() !== "" && before !== autoFilledStreet.current) return;
    const { street } = await streetFromLocationAction(point).catch(() => ({ street: null }));
    const input = field();
    if (!street || !input || input.value !== before) return;
    input.value = street;
    autoFilledStreet.current = street;
  }

  // El carrito guarda el precio de cuando se agregó: se pone al día con la BD antes de mostrar el total.
  function applyQuote(quote: CartQuote) {
    setChanges(useCart.getState().syncPrices(quote));
  }

  const [state, action] = useActionState<CheckoutState, FormData>(async (prev, formData) => {
    const next = await createOrderAction(prev, formData);
    if (next.quote) applyQuote(next.quote);
    return next;
  }, {});
  const fe = state.fieldErrors ?? {};
  const v = { ...defaults, notes: "", paymentMethod: "CASH", ...state.values };
  const feeCents = state.deliveryFeeCents ?? deliveryFeeCents;
  // Pin inicial del mapa. Tras un error el selector conserva su propio estado; esto cubre el caso de que se vuelva a montar.
  const keptLat = Number(state.values?.lat);
  const keptLng = Number(state.values?.lng);
  const location = state.values?.lat && Number.isFinite(keptLat) && Number.isFinite(keptLng) ? { lat: keptLat, lng: keptLng } : defaultLocation;

  const storeId = store?.id;
  useEffect(() => {
    if (!hydrated || !storeId) return;
    let cancelled = false;
    const productIds = [...new Set(useCart.getState().lines.map((l) => l.productId))];
    quoteCartAction({ storeId, productIds })
      .then(({ quote }) => {
        if (!cancelled && quote) setChanges(useCart.getState().syncPrices(quote));
      })
      // Sin cotización se sigue con el carrito guardado: el servidor revisa el total al enviar.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hydrated, storeId]);

  if (!hydrated) {
    return <div aria-busy className="h-96 animate-pulse rounded-surface bg-ink/[0.05] motion-reduce:animate-none" />;
  }

  if (!store || lines.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-surface bg-surface p-6 ring-1 ring-line sm:p-8">
        <CartChangesNotice changes={changes} />
        <p className="text-[17px] font-semibold">Tu carrito está vacío.</p>
        <p className="text-[15px] text-ink-soft">Elige un comercio de Otavalo y agrega lo que necesitas.</p>
        <Link
          href="/comercios"
          className="press mt-1 inline-flex h-12 items-center rounded-control bg-route px-6 text-[15px] font-bold text-ink no-underline hover:bg-route-deep"
        >
          Ver comercios
        </Link>
      </div>
    );
  }

  const { subtotalCents } = cartSummary(lines);
  const items = JSON.stringify(lines.map((l) => ({ productId: l.productId, quantity: l.quantity, optionIds: l.optionIds })));
  const totalCents = subtotalCents + feeCents;

  return (
    <form ref={formRef} action={action} noValidate className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
      <input type="hidden" name="storeId" value={store.id} />
      <input type="hidden" name="items" value={items} />
      <input type="hidden" name="expectedTotalCents" value={totalCents} />

      <div className="flex flex-col gap-8">
        <FormError message={state.error} />

        <fieldset className="flex flex-col gap-4 rounded-surface bg-surface p-5 ring-1 ring-line sm:p-7">
          <legend className="float-left mb-1 text-[18px] font-bold">¿A dónde lo llevamos?</legend>
          <Field
            label="Calle y número"
            name="addressLine"
            autoComplete="street-address"
            placeholder="Ej. Calle Bolívar 5-12"
            defaultValue={v.addressLine}
            required
            error={fe.addressLine}
          />
          <Field
            label="Barrio o sector"
            name="sector"
            placeholder="Ej. Centro, San Juan"
            defaultValue={v.sector}
            required
            error={fe.sector}
          />
          <LocationPicker initial={location} error={fe.lat ?? fe.lng} onLocated={fillStreet} />
          <Field
            label="Referencia (opcional)"
            name="reference"
            placeholder="Casa azul, junto a la panadería"
            defaultValue={v.reference}
            error={fe.reference}
          />
          <p className="flex items-start gap-2 text-[13px] text-ink-soft">
            <ShieldCheck aria-hidden className="mt-px size-4 flex-none text-store" strokeWidth={2} />
            Tu nombre, celular y dirección solo los ve Dfly. El comercio recibe únicamente tu pedido.
          </p>
        </fieldset>

        <fieldset className="flex flex-col gap-4 rounded-surface bg-surface p-5 ring-1 ring-line sm:p-7">
          <legend className="float-left mb-1 text-[18px] font-bold">¿Cómo vas a pagar?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { value: "CASH", label: "Efectivo", hint: "Al recibir tu pedido", Icon: Banknote },
              { value: "TRANSFER", label: "Transferencia", hint: "Te enviamos los datos por WhatsApp", Icon: Landmark },
            ].map(({ value, label, hint, Icon }) => (
              <label
                key={value}
                className="flex cursor-pointer items-start gap-3 rounded-control p-4 ring-1 ring-ink/20 transition-shadow duration-150 hover:ring-ink/40 has-checked:ring-2 has-checked:ring-route-deep"
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value={value}
                  defaultChecked={value === v.paymentMethod}
                  className="mt-1 size-4 accent-route-deep"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-[15px] font-semibold">
                    <Icon aria-hidden className="size-[18px] text-store" strokeWidth={1.75} />
                    {label}
                  </span>
                  <span className="text-[13px] text-ink-soft">{hint}</span>
                </span>
              </label>
            ))}
          </div>
          {fe.paymentMethod ? <p className="text-[13.5px] font-medium text-brand-deep">{fe.paymentMethod}</p> : null}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="notes" className="text-[14px] font-semibold">
              Indicaciones para el comercio (opcional)
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              maxLength={300}
              defaultValue={v.notes}
              placeholder="Ej. Sin cebolla, bien cocido"
              className="w-full resize-y rounded-control bg-surface px-4 py-3 text-[16px] ring-1 ring-ink/20 outline-none placeholder:text-ink-soft focus-visible:ring-2 focus-visible:ring-route-deep"
            />
            <p className="text-[13px] text-ink-soft">No incluyas tu número ni tu dirección: aquí solo va lo que el comercio necesita.</p>
          </div>
        </fieldset>
      </div>

      <div className="flex flex-col gap-3 lg:sticky lg:top-24">
        <Link
          href={`/comercios/${store.slug}`}
          className="press inline-flex h-12 items-center justify-center gap-2 rounded-control bg-surface px-5 text-[15px] font-semibold text-ink no-underline ring-1 ring-ink/20 hover:ring-ink/40"
        >
          <Plus aria-hidden className="size-[18px]" strokeWidth={2} />
          Buscar más productos
        </Link>
        <aside className="flex flex-col gap-5 rounded-surface bg-surface p-5 shadow-lift ring-1 ring-line sm:p-7">
          <div>
            <p className="text-[13px] font-medium text-ink-soft">Tu pedido en</p>
            <p className="text-[19px] font-bold tracking-[-0.01em]">{store.name}</p>
          </div>
          <ul className="flex flex-col gap-3">
            {lines.map((l) => (
              <li key={l.key} className="flex items-start justify-between gap-3 text-[15px]">
                <span className="min-w-0">
                  <span className="tabular font-semibold">{l.quantity} ×</span> {l.name}
                  {l.optionsSummary ? <span className="block text-[13px] text-ink-soft">{l.optionsSummary}</span> : null}
                  <button
                    type="button"
                    onClick={() => setQuantity(l.key, 0)}
                    className="ml-2 text-[13px] font-medium text-brand underline hover:text-brand-deep"
                  >
                    Quitar
                  </button>
                </span>
                <span className="tabular flex-none font-semibold">{formatUsd(l.priceCents * l.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="flex flex-col gap-2 border-t border-line pt-4 text-[15px]">
            <div className="flex justify-between">
              <dt className="text-ink-soft">Productos</dt>
              <dd className="tabular">{formatUsd(subtotalCents)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-soft">Envío</dt>
              <dd className="tabular">{formatUsd(feeCents)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-[18px] font-bold">
              <dt>Total</dt>
              <dd className="tabular">{formatUsd(totalCents)}</dd>
            </div>
          </dl>

          <CartChangesNotice changes={changes} />

          <SubmitButton pendingLabel="Enviando tu pedido…" disabled={blocker !== null}>
            Hacer pedido · {formatUsd(totalCents)}
          </SubmitButton>
          <p className={`text-center text-[12.5px] ${blocker ? "font-semibold text-brand-deep" : "text-ink-soft"}`}>
            {blocker ?? "Te avisaremos por WhatsApp cuando el comercio confirme."}
          </p>
        </aside>
      </div>
    </form>
  );
}

/** Qué cambió al poner el carrito al día con los precios actuales. */
function CartChangesNotice({ changes }: { changes: CartChange[] }) {
  if (changes.length === 0) return null;
  return (
    <div role="status" className="flex flex-col gap-2 self-stretch rounded-control bg-surface p-4 ring-2 ring-route">
      <p className="text-[15px] font-bold">Actualizamos tu carrito</p>
      <ul className="flex flex-col gap-1.5 text-[14px] leading-snug">
        {changes.map((c, i) => (
          <li key={`${c.kind}-${c.name}-${i}`}>
            {c.kind === "price" ? (
              <>
                <span className="font-semibold">{c.name}</span> ahora cuesta{" "}
                <span className="tabular font-semibold">{formatUsd(c.toCents)}</span>{" "}
                <span className="text-ink-soft">
                  (antes <span className="tabular">{formatUsd(c.fromCents)}</span>)
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold">{c.name}</span> cambió o ya no está disponible y lo quitamos.
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-ink-soft">Revisa el total antes de hacer tu pedido.</p>
    </div>
  );
}
