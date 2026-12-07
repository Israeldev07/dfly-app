"use client";

import { useMemo, useRef, useState } from "react";
import { Crosshair, LoaderCircle, LocateFixed, MapPin } from "lucide-react";
import { OTAVALO_CENTER } from "@/modules/ordering/service-area";
import { LeafletMap, type MapPoint } from "./leaflet-map";

type Props = {
  /** Ubicación guardada de la última entrega, si la hay. */
  initial: MapPoint | null;
  error?: string;
  /** Se llama con el punto que dio "Usar mi ubicación" (no al tocar el mapa). */
  onLocated?: (point: MapPoint) => void;
};

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Pin de entrega del checkout. Obligatorio: los campos ocultos quedan vacíos hasta que el cliente toca
 * el mapa, arrastra el pin o usa su ubicación, y el servidor rechaza el pedido sin ellos.
 */
export function LocationPicker({ initial, error, onLocated }: Props) {
  const [point, setPoint] = useState<MapPoint | null>(initial);
  const [focus, setFocus] = useState<MapPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const centerRef = useRef<(() => MapPoint | null) | null>(null);

  const markers = useMemo(
    () => (point ? [{ id: "home", kind: "home" as const, label: "Lugar de entrega", ...point }] : []),
    [point],
  );

  function pick(p: MapPoint) {
    setGeoError(null);
    setPoint({ lat: round(p.lat), lng: round(p.lng) });
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setGeoError("Tu navegador no comparte la ubicación. Marca el lugar tocando el mapa.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) };
        setPoint(p);
        setFocus(p);
        onLocated?.(p);
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? "No diste permiso para usar tu ubicación. Marca el lugar tocando el mapa."
            : "No pudimos obtener tu ubicación. Marca el lugar tocando el mapa.",
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  const message = geoError ?? error;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <span className="flex flex-col gap-0.5">
          <span className="text-[14px] font-semibold">Ubicación en el mapa</span>
          <span className="text-[13px] text-ink-soft">Toca el mapa o arrastra el pin hasta tu puerta.</span>
        </span>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="inline-flex min-h-10 items-center gap-2 rounded-control px-3.5 text-[14px] font-semibold text-store ring-1 ring-store/30 transition-colors duration-150 hover:bg-store/[0.06] disabled:cursor-progress disabled:opacity-70"
        >
          {locating ? (
            <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <Crosshair aria-hidden className="size-4" strokeWidth={2} />
          )}
          {locating ? "Buscando…" : "Usar mi ubicación"}
        </button>
      </div>

      <LeafletMap
        center={initial ?? OTAVALO_CENTER}
        zoom={initial ? 17 : 15}
        markers={markers}
        onPick={pick}
        focus={focus}
        centerRef={centerRef}
        className="h-72 sm:h-80"
        ariaLabel="Mapa para marcar el lugar de entrega. Muévelo con las flechas y usa Marcar el centro del mapa, o usa Usar mi ubicación."
      />

      {/* Sin ratón ni GPS: se mueve el mapa con las flechas (o arrastrando) y se marca su centro. */}
      <button
        type="button"
        onClick={() => {
          const c = centerRef.current?.();
          if (c) pick(c);
        }}
        className="inline-flex min-h-10 w-fit items-center gap-2 rounded-control px-3 text-[14px] font-semibold text-ink ring-1 ring-ink/15 hover:bg-ink/[0.05]"
      >
        <LocateFixed aria-hidden className="size-4 text-store" strokeWidth={2} />
        Marcar el centro del mapa
      </button>

      <input type="hidden" name="lat" value={point ? String(point.lat) : ""} />
      <input type="hidden" name="lng" value={point ? String(point.lng) : ""} />

      <p
        role={message ? "alert" : undefined}
        className={`flex items-center gap-1.5 text-[13.5px] ${message ? "font-medium text-brand-deep" : "text-ink-soft"}`}
      >
        <MapPin aria-hidden className="size-4 flex-none" strokeWidth={2} />
        {message ?? (point ? "Listo: el repartidor llegará a este punto." : "Aún no marcas el lugar de entrega.")}
      </p>
    </div>
  );
}
