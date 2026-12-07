"use client";

import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { promptInstall, useInstallMode } from "./install-state";

const DISMISS_KEY = "dfly:install-dismissed";
/** Tras cerrar la tarjeta, no se vuelve a mostrar en este tiempo. */
const DISMISS_MS = 14 * 24 * 60 * 60 * 1000;

function dismissedRecently() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(at) && Date.now() - at < DISMISS_MS;
  } catch {
    return false; // sin localStorage (navegación privada): se muestra
  }
}

/**
 * Tarjeta "Instala Dfly" en la lista de comercios. En Android abre el diálogo de instalación de Chrome;
 * en iPhone explica cómo agregarla a inicio (Apple no deja instalar con un botón). No aparece si ya
 * está instalada, si el navegador no lo permite o si el cliente la cerró hace poco.
 */
export function InstallAppCard() {
  const mode = useInstallMode();
  const storedDismiss = useSyncExternalStore(
    () => () => {},
    dismissedRecently,
    () => true, // en el servidor no se muestra: evita un parpadeo al hidratar
  );
  const [closing, setClosing] = useState(false);
  const [closed, setClosed] = useState(false);

  if (!mode || storedDismiss || closed) return null;

  // Se encoge y se desvanece antes de salir, para que la lista de abajo suba sin un salto. El margen
  // negativo absorbe el gap-8 de la página. Por si no llega el transitionend, se quita igual a los 400 ms.
  function close() {
    setClosing(true);
    window.setTimeout(() => setClosed(true), 400);
  }

  function dismiss() {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Sin localStorage solo se cierra por ahora.
    }
    close();
  }

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-(--ease-out) motion-reduce:transition-opacity ${
        closing ? "-mb-8 grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]"
      }`}
      inert={closing}
      onTransitionEnd={(e) => {
        if (closing && e.target === e.currentTarget) setClosed(true);
      }}
    >
      {/* p-px/-m-px: deja ver el anillo de la tarjeta, que se dibuja por fuera de su caja. */}
      <div className="-m-px min-h-0 overflow-hidden p-px">
        <section
          aria-labelledby="install-dfly-title"
          className="relative flex flex-col gap-4 rounded-surface bg-surface p-4 pr-12 ring-1 ring-line sm:flex-row sm:items-center sm:p-5 sm:pr-14"
        >
          <div className="flex items-center gap-3.5">
            <Image src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 flex-none rounded-[12px]" />
            <div className="flex flex-col gap-0.5">
              <h2 id="install-dfly-title" className="text-lead font-bold tracking-[-0.01em]">
                Instala Dfly en tu celular
              </h2>
              <p className="text-small text-ink-soft">
                Ábrela desde tu pantalla de inicio, como una app, y recibe el aviso cuando te entreguen.
              </p>
            </div>
          </div>

          {mode === "android" ? (
            <button
              type="button"
              onClick={async () => {
                if (await promptInstall()) close();
              }}
              className="press inline-flex h-11 flex-none items-center justify-center gap-2 rounded-control bg-route px-5 text-body font-bold text-ink hover:bg-route-deep sm:ml-auto"
            >
              <Download aria-hidden className="size-[18px]" strokeWidth={2} />
              Instalar
            </button>
          ) : (
            <ol className="flex flex-col gap-1.5 text-small sm:ml-auto sm:flex-none">
              <li className="flex items-center gap-2">
                <span className="tabular font-bold">1.</span> Toca
                <Share aria-label="Compartir" className="size-[18px] text-store" strokeWidth={2} />
                <span className="font-semibold">Compartir</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="tabular font-bold">2.</span> Elige
                <SquarePlus aria-hidden className="size-[18px] text-store" strokeWidth={2} />
                <span className="font-semibold">Agregar a inicio</span>
              </li>
            </ol>
          )}

          <button
            type="button"
            onClick={dismiss}
            aria-label="Cerrar, no instalar ahora"
            className="absolute top-2 right-2 inline-flex size-10 items-center justify-center rounded-control text-ink-soft hover:bg-ink/[0.06] hover:text-ink"
          >
            <X aria-hidden className="size-[18px]" strokeWidth={2} />
          </button>
        </section>
      </div>
    </div>
  );
}
