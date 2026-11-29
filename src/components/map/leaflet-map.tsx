"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";

export type MapPoint = { lat: number; lng: number };
export type MapMarker = MapPoint & { id: string; kind: "home" | "courier"; label: string };

type Props = {
  /** Centro inicial si no hay marcadores. */
  center: MapPoint;
  markers: MapMarker[];
  /** Con esto el mapa es editable: tocar el mapa o arrastrar el pin "home" lo mueve. */
  onPick?: (point: MapPoint) => void;
  zoom?: number;
  className?: string;
  /** Descripción para lectores de pantalla (el mapa en sí no es accesible por teclado). */
  ariaLabel: string;
  /** Cada vez que cambia, el mapa se centra ahí (p. ej. tras "Usar mi ubicación"). */
  focus?: MapPoint | null;
  /** Recibe una función que devuelve el centro actual (para marcarlo sin tocar el mapa: teclado). */
  centerRef?: React.RefObject<(() => MapPoint | null) | null>;
};

// Los íconos por defecto de Leaflet son imágenes que el bundler no resuelve: se dibujan con HTML.
const ICON_HTML = {
  home: `<span style="display:block;width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--color-brand,#eb0547);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></span>`,
  courier: `<span style="display:block;width:22px;height:22px;border-radius:50%;background:var(--color-store,#035aa6);border:3px solid #fff;box-shadow:0 0 0 4px rgba(3,90,166,.25),0 2px 6px rgba(0,0,0,.35)"></span>`,
} as const;

const ICON_SIZE = { home: [28, 28], courier: [22, 22] } as const;
const ICON_ANCHOR = { home: [14, 30], courier: [11, 11] } as const;

/**
 * Mapa de OpenStreetMap con Leaflet. Leaflet usa `window`, así que se carga dentro de un efecto
 * (nunca en el servidor). Los marcadores se sincronizan por `id` sin recrear el mapa.
 */
export function LeafletMap({ center, markers, onPick, zoom = 16, className, ariaLabel, focus, centerRef }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const libRef = useRef<typeof Leaflet | null>(null);
  const markersRef = useRef(new Map<string, Leaflet.Marker>());
  const onPickRef = useRef(onPick);
  const [ready, setReady] = useState(false);
  /** Cuántos marcadores había al último encuadre: se vuelve a encuadrar si aparece uno nuevo. */
  const fittedCountRef = useRef(0);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  // Crear el mapa una sola vez.
  useEffect(() => {
    let cancelled = false;
    const registry = markersRef.current;
    void import("leaflet").then((mod) => {
      const L = mod.default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      libRef.current = L;
      const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true }).setView(
        [center.lat, center.lng],
        zoom,
      );
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        // OpenStreetMap pide un Referer; solo el dominio, para no filtrar rutas como el enlace del repartidor.
        referrerPolicy: "strict-origin",
      }).addTo(map);
      map.on("click", (e: Leaflet.LeafletMouseEvent) => onPickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      mapRef.current = map;
      if (centerRef) {
        centerRef.current = () => {
          const c = mapRef.current?.getCenter();
          return c ? { lat: c.lat, lng: c.lng } : null;
        };
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      registry.clear();
    };
    // El centro y el zoom solo cuentan al crear el mapa; luego mandan los marcadores.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincronizar marcadores.
  useEffect(() => {
    const L = libRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;
    const registry = markersRef.current;
    const editable = Boolean(onPickRef.current);

    for (const [id, marker] of registry) {
      if (!markers.some((m) => m.id === id)) {
        marker.remove();
        registry.delete(id);
      }
    }
    for (const m of markers) {
      const existing = registry.get(m.id);
      if (existing) {
        existing.setLatLng([m.lat, m.lng]);
        continue;
      }
      const icon = L.divIcon({
        className: "",
        html: ICON_HTML[m.kind],
        iconSize: [...ICON_SIZE[m.kind]],
        iconAnchor: [...ICON_ANCHOR[m.kind]],
      });
      const draggable = editable && m.kind === "home";
      const marker = L.marker([m.lat, m.lng], { icon, draggable, title: m.label, alt: m.label, keyboard: draggable }).addTo(map);
      if (draggable) {
        marker.on("dragend", () => {
          const p = marker.getLatLng();
          onPickRef.current?.({ lat: p.lat, lng: p.lng });
        });
      }
      registry.set(m.id, marker);
    }

    // Encuadre al aparecer un marcador (p. ej. el repartidor), para que se vean todos. Mover uno no reencuadra.
    if (markers.length > fittedCountRef.current) {
      if (markers.length === 1) map.setView([markers[0].lat, markers[0].lng], zoom);
      else map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number])), { padding: [40, 40], maxZoom: 17 });
    }
    fittedCountRef.current = markers.length;
  }, [markers, ready, zoom]);

  useEffect(() => {
    if (ready && focus) mapRef.current?.setView([focus.lat, focus.lng], Math.max(mapRef.current.getZoom(), zoom));
  }, [focus, ready, zoom]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      className={`isolate z-0 overflow-hidden rounded-control bg-muted ring-1 ring-line ${className ?? "h-64"}`}
    />
  );
}
