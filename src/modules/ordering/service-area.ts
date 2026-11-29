// Puro y sin dependencias de Node: lo usan también los componentes del mapa en el navegador.

/**
 * Zona en la que Dfly entrega: el cantón Otavalo y alrededores, con margen. Un pin fuera de aquí es un
 * error del cliente (o un envío manipulado): se rechaza en el checkout y en la ubicación del repartidor.
 */
export const SERVICE_AREA = { minLat: -0.05, maxLat: 0.5, minLng: -78.6, maxLng: -77.95 } as const;
/** Centro de Otavalo (parque Bolívar), para abrir el mapa si no hay ubicación guardada. */
export const OTAVALO_CENTER = { lat: 0.2343, lng: -78.2617 } as const;

export function inServiceArea(lat: number, lng: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= SERVICE_AREA.minLat &&
    lat <= SERVICE_AREA.maxLat &&
    lng >= SERVICE_AREA.minLng &&
    lng <= SERVICE_AREA.maxLng
  );
}

/** Pasado este tiempo, la posición del repartidor se muestra como desactualizada. */
export const COURIER_LOCATION_STALE_MS = 2 * 60_000;
