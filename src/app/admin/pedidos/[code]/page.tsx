import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import { DeliveryPanel } from "@/components/admin/delivery-panel";
import { CancelOrder, RejectCancelRequest, RetryMessage } from "@/components/admin/order-actions";
import { StatusLabel } from "@/components/admin/status";
import { formatUsd } from "@/lib/money";
import { ACTOR, ADMIN_STATUS, MESSAGE_KIND, MESSAGE_STATUS, PAYMENT, dateTime, timeOnly } from "@/modules/admin/copy";
import { canAdminCancel, canRetryMessage } from "@/modules/admin/domain";
import { getAdminOrder } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/identity/session";
import { appUrl } from "@/lib/email";
import { googleMapsDirections } from "@/lib/maps";
import { courierToken } from "@/modules/ordering/courier-link";
import { isDeliveryInProgress, nextDeliverySteps, pickedUpByCourier, storeNeedsCancelNotice } from "@/modules/ordering/domain";

// Día en Ecuador, para mostrar la fecha de un mensaje solo si no es del mismo día que el pedido.
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" });

export async function generateMetadata({ params }: PageProps<"/admin/pedidos/[code]">): Promise<Metadata> {
  const { code } = await params;
  return { title: `Pedido #${code.toUpperCase()}` };
}

const previewText = (value: unknown) =>
  value && typeof value === "object" && "preview" in value && typeof value.preview === "string" ? value.preview : null;

/** Texto del mensaje y, en pedidos largos, de sus continuaciones. */
function previewOf(payload: unknown) {
  const main = previewText(payload);
  if (!main) return null;
  const continuation =
    payload && typeof payload === "object" && "continuation" in payload && Array.isArray(payload.continuation)
      ? payload.continuation.map(previewText).filter((p): p is string => p !== null)
      : [];
  return [main, ...continuation].join(" · ");
}

export default async function AdminOrderPage({ params }: PageProps<"/admin/pedidos/[code]">) {
  const { code } = await params;
  await requireAdmin(`/admin/pedidos/${code}`);
  const order = await getAdminOrder(code.toUpperCase());
  if (!order) notFound();

  const status = ADMIN_STATUS[order.status];
  const storeWillBeNotified = storeNeedsCancelNotice(order.messages, order.status);
  const sameDay = (d: Date) => dayKey.format(d) === dayKey.format(order.createdAt);
  const phoneDigits = order.customerPhone.replace(/\D/g, "");
  const request = order.cancellationRequest;
  const requestPending = request?.status === "PENDING";
  const foodOnTheWay = order.store.category === "RESTAURANT" && pickedUpByCourier(order.status);
  const home = order.deliveryLat != null && order.deliveryLng != null ? { lat: order.deliveryLat, lng: order.deliveryLng } : null;
  const courier =
    order.courierLat != null && order.courierLng != null && order.courierLocatedAt
      ? { lat: order.courierLat, lng: order.courierLng, at: order.courierLocatedAt.toISOString() }
      : null;

  return (
    <main className="flex flex-col gap-6">
      <Link
        href="/admin/pedidos"
        className="inline-flex w-fit items-center gap-2 text-[14px] font-medium text-ink/70 no-underline hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" strokeWidth={2} />
        Pedidos
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-2">
          <h1 className="tabular font-display text-[30px] leading-none tracking-[-0.03em] sm:text-[36px]">#{order.publicCode}</h1>
          <p className="text-[15px] text-ink-soft">
            <span className="font-semibold text-ink">{order.store.name}</span> · {order.store.sector} · {dateTime.format(order.createdAt)}
          </p>
        </div>
        <StatusLabel {...status} className="text-[16px]" />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="productos" className="rounded-surface bg-surface p-5 ring-1 ring-line sm:p-6">
            <h2 id="productos" className="mb-4 text-[17px] font-bold">
              Productos
            </h2>
            <ul className="flex flex-col gap-2.5">
              {order.items.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-4 text-[15px]">
                  <span>
                    <span className="tabular font-semibold">{i.quantity} ×</span> {i.nameSnapshot}
                    {i.optionsSummary ? <span className="block text-[13px] text-ink-soft">{i.optionsSummary}</span> : null}
                  </span>
                  <span className="tabular flex-none">{formatUsd(i.unitPriceCents * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-[15px]">
              <div className="flex justify-between">
                <dt className="text-ink-soft">Productos</dt>
                <dd className="tabular">{formatUsd(order.subtotalCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">Envío</dt>
                <dd className="tabular">{formatUsd(order.deliveryFeeCents)}</dd>
              </div>
              <div className="flex justify-between pt-1 text-[17px] font-bold">
                <dt>Total · {PAYMENT[order.paymentMethod]}</dt>
                <dd className="tabular">{formatUsd(order.totalCents)}</dd>
              </div>
            </dl>
            {order.notes ? (
              <p className="mt-4 rounded-control bg-muted px-4 py-3 text-[14.5px]">
                <span className="font-semibold">Indicaciones del cliente:</span> {order.notes}
              </p>
            ) : null}
          </section>

          <section aria-labelledby="mensajes" className="flex flex-col gap-3">
            <h2 id="mensajes" className="text-[17px] font-bold">
              Mensajes de WhatsApp
            </h2>
            {order.messages.length === 0 ? (
              <p className="text-[14.5px] text-ink-soft">Este pedido no tiene mensajes registrados.</p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-surface bg-surface ring-1 ring-line">
                {order.messages.map((m) => {
                  const ms = MESSAGE_STATUS[m.status];
                  const preview = previewOf(m.payload);
                  return (
                    <li key={m.id} className="flex flex-col gap-1.5 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <span className="text-[15px] font-semibold">{MESSAGE_KIND[m.kind]}</span>
                        <StatusLabel {...ms} />
                      </div>
                      {preview ? <p className="text-[14px] leading-snug text-ink-soft">{preview}</p> : null}
                      <p className="tabular text-[13px] text-ink-soft">
                        {(sameDay(m.updatedAt) ? timeOnly : dateTime).format(m.updatedAt)}
                        {m.attempts > 0 ? ` · ${m.attempts === 1 ? "1 intento" : `${m.attempts} intentos`}` : ""}
                      </p>
                      {m.lastError && m.status !== "SENT" ? (
                        <p className="text-[13.5px] font-medium break-words text-brand-deep">{m.lastError}</p>
                      ) : null}
                      {canRetryMessage(m.kind, m.status, order.status, m.partsSent) ? (
                        <div className="pt-1">
                          <RetryMessage messageId={m.id} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="historial" className="flex flex-col gap-3">
            <h2 id="historial" className="text-[17px] font-bold">
              Historial
            </h2>
            <ol className="flex flex-col gap-0 rounded-surface bg-surface px-5 py-2 ring-1 ring-line">
              {order.events.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4 border-b border-line py-3 text-[14.5px] last:border-b-0">
                  <span>
                    <span className="font-semibold">{e.from === null ? "Pedido creado" : ADMIN_STATUS[e.to].label}</span>
                    <span className="text-ink-soft"> · {ACTOR[e.actor]}</span>
                  </span>
                  <span className="tabular flex-none text-[13.5px] text-ink-soft">{dateTime.format(e.createdAt)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="flex flex-col gap-5 rounded-surface bg-surface p-5 shadow-lift ring-1 ring-line sm:p-6 lg:sticky lg:top-24">
          <div className="flex flex-col gap-1">
            <h2 className="text-[13px] font-medium text-ink-soft">Cliente</h2>
            <p className="text-[17px] font-bold">{order.customerName}</p>
            <p className="text-[14px] [overflow-wrap:anywhere] text-ink-soft">{order.user.email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${order.customerPhone}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-control px-3.5 text-[15px] font-semibold text-ink no-underline ring-1 ring-ink/15 hover:bg-ink/[0.05]"
            >
              <Phone aria-hidden className="size-4 text-store" strokeWidth={2} />
              <span className="tabular">{order.customerPhone}</span>
            </a>
            <a
              href={`https://wa.me/${phoneDigits}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-control px-3.5 text-[15px] font-semibold text-ink no-underline ring-1 ring-ink/15 hover:bg-ink/[0.05]"
            >
              <MessageCircle aria-hidden className="size-4 text-store" strokeWidth={2} />
              WhatsApp
            </a>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-[13px] font-medium text-ink-soft">Entrega</h2>
            <p className="text-[15px] leading-snug">{order.deliveryAddress}</p>
            {home ? (
              <a
                href={googleMapsDirections(home)}
                target="_blank"
                rel="noreferrer"
                className="w-fit text-[14px] font-semibold text-store underline hover:text-ink"
              >
                Abrir en Google Maps
              </a>
            ) : null}
          </div>
          {isDeliveryInProgress(order.status) ? (
            <DeliveryPanel
              orderId={order.id}
              publicCode={order.publicCode}
              status={order.status}
              steps={nextDeliverySteps(order.status)}
              home={home}
              courier={courier}
              courierUrl={`${appUrl()}/r/${courierToken(order.id, order.courierLinkVersion)}`}
            />
          ) : null}
          {order.respondedAt ? (
            <div className="flex flex-col gap-1">
              <h2 className="text-[13px] font-medium text-ink-soft">Respuesta del comercio</h2>
              <p className="tabular text-[15px]">{dateTime.format(order.respondedAt)}</p>
            </div>
          ) : null}
          {request ? (
            <div className="flex flex-col gap-3 border-t border-line pt-5">
              <h2 className="text-[13px] font-medium text-ink-soft">Solicitud de cancelación del cliente</h2>
              <p className="rounded-control bg-muted px-4 py-3 text-[14.5px] leading-snug break-words">
                <span className="font-semibold">Motivo:</span> {request.reason}
              </p>
              <p className="tabular text-[13.5px] text-ink-soft">
                {dateTime.format(request.createdAt)}
                {request.status === "APPROVED" ? " · Aprobada (pedido cancelado)" : ""}
                {request.status === "REJECTED" ? " · Rechazada: el pedido sigue en curso" : ""}
              </p>
            </div>
          ) : null}
          {canAdminCancel(order.status) || requestPending ? (
            <div className="flex flex-col gap-2 border-t border-line pt-5">
              {canAdminCancel(order.status) ? (
                <>
                  {foodOnTheWay ? (
                    <p className="text-[13.5px] leading-snug text-ink-soft">
                      La comida ya va en camino y no se puede devolver: cancela solo en casos excepcionales (el cliente
                      no aparece, dirección falsa). El comercio no recibe aviso.
                    </p>
                  ) : null}
                  <CancelOrder
                    orderId={order.id}
                    storeWillBeNotified={storeWillBeNotified}
                    label={requestPending ? "Aprobar y cancelar pedido" : "Cancelar pedido"}
                  />
                </>
              ) : null}
              {requestPending ? <RejectCancelRequest orderId={order.id} /> : null}
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
