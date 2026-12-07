import type { Metadata } from "next";
import { Banknote, Landmark, MapPin, PackageCheck, Phone, Store } from "lucide-react";
import { googleMapsDirections } from "@/lib/maps";
import { formatUsd } from "@/lib/money";
import { parseCourierToken } from "@/modules/ordering/courier-link";
import { getCourierOrder, isCourierDeliveryClosed } from "@/modules/ordering/delivery";
import { CourierShare } from "./courier-share";
import { CourierSteps } from "./courier-steps";

export const metadata: Metadata = {
  title: "Entrega",
  // El enlace lleva datos del cliente: que nunca lo indexe un buscador.
  robots: { index: false, follow: false },
  // Fuera del sitio (tiles de OpenStreetMap, que piden un Referer) solo sale el dominio, nunca el token.
  referrer: "strict-origin",
};

const STATUS_LINE = {
  ACCEPTED: "El comercio está preparando el pedido. Cuando lo retires, pulsa “Voy en camino”.",
  ON_THE_WAY: "En camino al cliente. Al llegar, pulsa “Ya llegué” para que salga a recibirlo.",
  ARRIVED: "Dfly ya avisó al cliente que salga a recibirlo. Al entregárselo, pulsa “Entregado”.",
} as const;

/**
 * Página del repartidor (sin cuenta): datos de entrega del pedido y botón para compartir su ubicación
 * con Dfly. Deja de funcionar cuando el pedido se entrega o se cancela.
 */
export default async function CourierPage({ params }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const link = parseCourierToken(token);
  const order = link ? await getCourierOrder(link.orderId, link.version) : null;

  if (!order && link && (await isCourierDeliveryClosed(link.orderId, link.version))) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-4 pt-12 pb-20 sm:px-8">
        <h1 className="flex items-center gap-3 font-display text-[1.875rem] leading-[1.05] tracking-[-0.03em]">
          <PackageCheck aria-hidden className="size-8 flex-none text-route-deep" strokeWidth={2} />
          Entrega cerrada
        </h1>
        <p className="text-body text-ink-soft">¡Gracias! El pedido quedó marcado como entregado. Ya puedes cerrar esta página.</p>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-4 pt-12 pb-20 sm:px-8">
        <h1 className="font-display text-[1.875rem] leading-[1.05] tracking-[-0.03em]">Este enlace ya no está activo</h1>
        <p className="text-body text-ink-soft">
          El pedido ya se entregó o se canceló, o Dfly generó un enlace nuevo. Si crees que es un error, escríbele a
          Dfly.
        </p>
      </main>
    );
  }

  const home = order.deliveryLat != null && order.deliveryLng != null ? { lat: order.deliveryLat, lng: order.deliveryLng } : null;
  const cash = order.paymentMethod === "CASH";

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 pt-8 pb-20 sm:px-8">
      <div className="flex flex-col gap-2">
        <p className="text-small font-medium text-ink-soft">Entrega de Dfly</p>
        <h1 className="tabular font-display text-[2.125rem] leading-[1.05] tracking-[-0.03em]">#{order.publicCode}</h1>
        <p className="text-body text-ink/75">{STATUS_LINE[order.status]}</p>
      </div>

      {order.cancelRequested ? (
        <p role="alert" className="rounded-control bg-brand/[0.08] px-4 py-3 text-body font-semibold text-brand-deep ring-1 ring-brand/30">
          El cliente pidió cancelar este pedido. Llama a Dfly antes de entregarlo.
        </p>
      ) : null}

      <CourierSteps token={token} status={order.status} />

      <CourierShare token={token} home={home} />

      <section className="flex flex-col gap-4 rounded-surface bg-surface p-5 ring-1 ring-line">
        <div className="flex flex-col gap-1">
          <h2 className="text-micro font-medium text-ink-soft">Entregar a</h2>
          <p className="text-[1.125rem] font-bold">{order.customerName}</p>
          <p className="flex items-start gap-2 text-body leading-snug">
            <MapPin aria-hidden className="mt-0.5 size-4 flex-none text-brand" strokeWidth={2} />
            {order.deliveryAddress}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`tel:${order.customerPhone}`}
            className="tap inline-flex min-h-11 items-center gap-2 rounded-control px-3.5 text-body font-semibold text-ink no-underline ring-1 ring-ink/15 hover:bg-ink/[0.05]"
          >
            <Phone aria-hidden className="size-4 text-store" strokeWidth={2} />
            Llamar al cliente
          </a>
          {home ? (
            <a
              href={googleMapsDirections(home)}
              target="_blank"
              rel="noreferrer"
              className="tap inline-flex min-h-11 items-center gap-2 rounded-control bg-store px-3.5 text-body font-semibold text-white no-underline hover:bg-store/90"
            >
              <MapPin aria-hidden className="size-4" strokeWidth={2} />
              Cómo llegar
            </a>
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-surface bg-surface p-5 ring-1 ring-line">
        <h2 className="flex items-center gap-2 text-micro font-medium text-ink-soft">
          <Store aria-hidden className="size-4 text-store" strokeWidth={2} />
          Retirar en {order.store.name} · {order.store.sector}
        </h2>
        <ul className="flex flex-col gap-2">
          {order.items.map((i) => (
            <li key={i.id} className="text-body">
              <span className="tabular font-semibold">{i.quantity} ×</span> {i.nameSnapshot}
              {i.optionsSummary ? <span className="block text-micro text-ink-soft">{i.optionsSummary}</span> : null}
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-2 border-t border-line pt-3 text-lead font-bold">
          {cash ? (
            <Banknote aria-hidden className="size-5 text-store" strokeWidth={1.75} />
          ) : (
            <Landmark aria-hidden className="size-5 text-store" strokeWidth={1.75} />
          )}
          {cash ? `Cobrar en efectivo: ${formatUsd(order.totalCents)}` : `Pago por transferencia (${formatUsd(order.totalCents)}): no cobres en efectivo`}
        </p>
      </section>
    </main>
  );
}
