"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { OrderStatus } from "@/generated/prisma/enums";
import { useCart } from "@/modules/ordering/cart-store";

/** Tiempo para leer "Entregado" antes de ir a los comercios. */
const DELIVERED_REDIRECT_MS = 4000;

/**
 * Refresca la página cada `refreshMs` mientras el pedido sigue vivo (esperando al comercio o en
 * entrega; solo con la pestaña visible),
 * y vacía el carrito cuando el pedido se acaba de crear. Luego quita `?nuevo=1` de la URL
 * (replace, sin entrada nueva en el historial): al volver o recargar no se vacía un carrito
 * nuevo ni reaparece "¡Pedido enviado!".
 * Si el pedido pasa a "Entregado" con la página abierta (aunque el cliente vuelva a la pestaña horas
 * después), se muestra "Entregado" un momento y lleva a los comercios para seguir pidiendo. Abrir un
 * pedido que ya estaba entregado no redirige.
 */
export function OrderLive({
  refreshMs,
  justCreated,
  status,
}: {
  refreshMs: number | null;
  justCreated: boolean;
  status: OrderStatus;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const firstStatus = useRef(status);

  useEffect(() => {
    if (!justCreated) return;
    useCart.getState().clear();
    router.replace(pathname, { scroll: false });
  }, [justCreated, pathname, router]);

  useEffect(() => {
    if (!refreshMs) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, refreshMs);
    return () => window.clearInterval(id);
  }, [refreshMs, router]);

  useEffect(() => {
    if (status !== "DELIVERED" || firstStatus.current === "DELIVERED") return;
    const id = window.setTimeout(() => router.push("/comercios"), DELIVERED_REDIRECT_MS);
    return () => window.clearTimeout(id);
  }, [status, router]);

  return null;
}
