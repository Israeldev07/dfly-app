"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCart } from "@/modules/ordering/cart-store";

/**
 * Refresca la página cada `refreshMs` mientras el pedido sigue vivo (esperando al comercio o en
 * entrega; solo con la pestaña visible),
 * y vacía el carrito cuando el pedido se acaba de crear. Luego quita `?nuevo=1` de la URL
 * (replace, sin entrada nueva en el historial): al volver o recargar no se vacía un carrito
 * nuevo ni reaparece "¡Pedido enviado!".
 */
export function OrderLive({ refreshMs, justCreated }: { refreshMs: number | null; justCreated: boolean }) {
  const router = useRouter();
  const pathname = usePathname();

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

  return null;
}
