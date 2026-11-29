import Link from "next/link";
import type { CancellationRequestStatus, OrderStatus, StoreCategory } from "@/generated/prisma/enums";
import { customerCanCancelNow, customerCanRequestCancel, pickedUpByCourier } from "@/modules/ordering/domain";
import { CancelMyOrder, RequestCancelForm } from "./order-cancel";

type Props = {
  code: string;
  status: OrderStatus;
  /** En camino, solo lo que no es comida preparada se puede devolver. */
  category: StoreCategory;
  request: { status: CancellationRequestStatus } | null;
  /** En Ayuda se muestra el formulario; en la página del pedido, un enlace a Ayuda. */
  place: "order" | "help";
};

/** Qué puede hacer el cliente para cancelar, según el estado del pedido. Server Component. */
export function OrderCancelOptions({ code, status, category, request, place }: Props) {
  if (customerCanCancelNow(status)) return <CancelMyOrder code={code} />;

  if (request?.status === "PENDING") {
    return (
      <p className="text-[15px] leading-snug">
        <span className="font-semibold">Solicitaste cancelar este pedido.</span> Lo estamos revisando y te avisamos por
        WhatsApp.
      </p>
    );
  }
  if (request?.status === "REJECTED") {
    return (
      <p className="text-[15px] leading-snug">
        <span className="font-semibold">Tu solicitud de cancelación no fue aprobada.</span> Si tienes dudas,
        escríbenos por WhatsApp.
      </p>
    );
  }

  if (customerCanRequestCancel(status, category)) {
    if (place === "help") return <RequestCancelForm code={code} />;
    return (
      <p className="text-[15px] leading-snug">
        {pickedUpByCourier(status)
          ? "Tu pedido ya va en camino, así que no se puede cancelar al instante. Dfly revisará si se puede devolver."
          : "El comercio ya lo aceptó, así que no se puede cancelar al instante."}{" "}
        <Link href={`/ayuda/pedido/${code}`} className="font-semibold text-brand underline underline-offset-2 hover:text-brand-deep">
          Solicitar la cancelación en Ayuda
        </Link>
      </p>
    );
  }

  if (place !== "help") return null;
  return (
    <p className="text-[15px] text-ink-soft">
      {pickedUpByCourier(status)
        ? "Tu pedido ya va en camino y la comida preparada no se puede devolver, así que ya no se puede cancelar. Si hay un problema, escríbenos por WhatsApp."
        : "Este pedido ya terminó, así que no se puede cancelar."}
    </p>
  );
}
