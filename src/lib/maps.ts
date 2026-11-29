export type LatLng = { lat: number; lng: number };

/** Enlace para abrir la ruta en Google Maps (en el celular abre la app). */
export function googleMapsDirections(point: LatLng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`;
}
