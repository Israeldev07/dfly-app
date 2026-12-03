"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle, Navigation, NavigationOff } from "lucide-react";
import { LeafletMap, type MapMarker, type MapPoint } from "@/components/map/leaflet-map";
import { OTAVALO_CENTER } from "@/modules/ordering/service-area";

/** Cada cuánto se manda la posición a Dfly (el GPS puede avisar mucho más seguido). */
const SEND_EVERY_MS = 15_000;

/**
 * Enlace que estaba compartiendo la ubicación. Si el navegador cerró la pestaña con la pantalla apagada
 * (falta de memoria) y el repartidor la vuelve a abrir, se retoma sola sin volver a pulsar el botón.
 */
const SHARING_KEY = "dfly:courier-sharing";

function rememberSharing(token: string | null) {
  try {
    if (token) localStorage.setItem(SHARING_KEY, token);
    else localStorage.removeItem(SHARING_KEY);
  } catch {
    // Navegación privada sin almacenamiento: solo no se retoma sola.
  }
}

type Status =
  | { kind: "idle" }
  | { kind: "starting" }
  | { kind: "sharing"; sentAt: number | null }
  | { kind: "error"; message: string }
  /** El pedido ya se entregó o canceló: el enlace dejó de servir. */
  | { kind: "ended" };

/**
 * Comparte la ubicación del repartidor mientras la página esté abierta (`watchPosition`) y pide a la
 * pantalla que no se apague (Wake Lock, si el navegador lo permite). El navegador solo da la ubicación
 * en HTTPS (o localhost) y con permiso del repartidor.
 */
export function CourierShare({ token, home }: { token: string; home: MapPoint | null }) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [position, setPosition] = useState<MapPoint | null>(null);
  const watchRef = useRef<number | null>(null);
  const lastSentRef = useRef(0);
  const wakeRef = useRef<WakeLockSentinel | null>(null);

  const markers = useMemo(() => {
    const list: MapMarker[] = [];
    if (home) list.push({ id: "home", kind: "home", label: "Cliente", ...home });
    if (position) list.push({ id: "courier", kind: "courier", label: "Tú", ...position });
    return list;
  }, [home, position]);

  function stop() {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    void wakeRef.current?.release().catch(() => {});
    wakeRef.current = null;
  }

  useEffect(() => stop, []);

  // Retomar si este enlace ya compartía y el permiso sigue concedido (no aparece ningún aviso del navegador).
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    let wasSharing = false;
    try {
      wasSharing = localStorage.getItem(SHARING_KEY) === token;
    } catch {}
    if (!wasSharing || !navigator.permissions) return;
    let cancelled = false;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((p) => {
        if (!cancelled && p.state === "granted") startRef.current();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Al volver a la pestaña, el navegador suelta el Wake Lock: se vuelve a pedir.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === "visible" && watchRef.current !== null && !wakeRef.current) void keepAwake();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  async function keepAwake() {
    try {
      wakeRef.current = (await navigator.wakeLock?.request("screen")) ?? null;
      wakeRef.current?.addEventListener("release", () => {
        wakeRef.current = null;
      });
    } catch {
      // Sin Wake Lock (o batería baja): solo se avisa en el texto que mantenga la pantalla encendida.
    }
  }

  async function send(p: MapPoint) {
    lastSentRef.current = Date.now();
    try {
      const res = await fetch("/api/repartidor/ubicacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, lat: p.lat, lng: p.lng }),
      });
      if (res.status === 410 || res.status === 404) {
        stop();
        rememberSharing(null);
        setStatus({ kind: "ended" });
        return;
      }
      if (res.status === 422) {
        stop();
        setStatus({ kind: "error", message: "Tu ubicación aparece fuera de Otavalo. Revisa el GPS del celular." });
        return;
      }
      if (res.ok) setStatus({ kind: "sharing", sentAt: Date.now() });
    } catch {
      // Sin señal: se reintenta con la próxima posición.
    }
  }

  function start() {
    if (!("geolocation" in navigator)) {
      setStatus({ kind: "error", message: "Este navegador no comparte la ubicación. Abre el enlace en Chrome." });
      return;
    }
    // Nunca dos vigilancias del GPS a la vez (p. ej. si se reintenta tras un error).
    stop();
    setStatus({ kind: "starting" });
    rememberSharing(token);
    void keepAwake();
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPosition(p);
        setStatus((s) => (s.kind === "starting" ? { kind: "sharing", sentAt: null } : s));
        if (Date.now() - lastSentRef.current >= SEND_EVERY_MS) void send(p);
      },
      (err) => {
        stop();
        if (err.code === err.PERMISSION_DENIED) rememberSharing(null);
        setStatus({
          kind: "error",
          message:
            err.code === err.PERMISSION_DENIED
              ? "No diste permiso de ubicación. Actívalo en el navegador y vuelve a intentar."
              : "No pudimos leer tu ubicación. Revisa que el GPS esté encendido.",
        });
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
  }

  const sharing = status.kind === "sharing" || status.kind === "starting";

  return (
    <section className="flex flex-col gap-3 rounded-surface bg-surface p-5 shadow-lift ring-1 ring-line">
      <LeafletMap
        center={home ?? OTAVALO_CENTER}
        markers={markers}
        className="h-64"
        ariaLabel="Mapa: pin rojo, el lugar de entrega; punto azul, tu ubicación."
      />

      {status.kind === "ended" ? (
        <p role="status" className="text-[15px] font-semibold">
          Este pedido ya terminó. Puedes cerrar esta página.
        </p>
      ) : sharing ? (
        <div className="flex flex-col gap-2">
          <p role="status" className="flex items-center gap-2 text-[15px] font-semibold text-store">
            {status.kind === "starting" ? (
              <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-route motion-reduce:animate-none" />
            )}
            {status.kind === "starting" ? "Buscando tu ubicación…" : "Compartiendo tu ubicación con Dfly"}
          </p>
          <p className="text-[13.5px] text-ink-soft">Deja esta página abierta y la pantalla encendida hasta entregar.</p>
          <button
            type="button"
            onClick={() => {
              stop();
              rememberSharing(null);
              setStatus({ kind: "idle" });
            }}
            className="inline-flex h-11 w-fit items-center gap-2 rounded-control px-4 text-[15px] font-semibold text-ink ring-1 ring-ink/20 hover:bg-ink/[0.05]"
          >
            <NavigationOff aria-hidden className="size-4" strokeWidth={2} />
            Dejar de compartir
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={start}
            className="press inline-flex h-12 items-center justify-center gap-2 rounded-control bg-route px-5 text-[16px] font-bold text-ink hover:bg-route-deep"
          >
            <Navigation aria-hidden className="size-[18px]" strokeWidth={2} />
            Compartir mi ubicación
          </button>
          {status.kind === "error" ? (
            <p role="alert" className="text-[13.5px] font-medium text-brand-deep">
              {status.message}
            </p>
          ) : (
            <p className="text-[13.5px] text-ink-soft">Así Dfly ve cuándo llegas y avisa al cliente que salga.</p>
          )}
        </div>
      )}
    </section>
  );
}
