// Puro: arma la calle a partir de la dirección que devuelve Nominatim (geocodificación inversa de OpenStreetMap).

/** Parte de `address` de la respuesta `jsonv2` de Nominatim que nos interesa (las claves siguen el etiquetado de OSM). */
export type OsmAddress = Partial<Record<"road" | "pedestrian" | "footway" | "path" | "house_number", unknown>>;

const MAX_LENGTH = 160; // el mismo tope que `addressLine` en el checkout

/** "Calle Bolívar 5-12", "Calle Bolívar" o null si el punto no cae en una calle con nombre. */
export function streetFromOsmAddress(address: OsmAddress | null | undefined): string | null {
  if (!address) return null;
  const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  const road = text(address.road) || text(address.pedestrian) || text(address.footway) || text(address.path);
  if (!road) return null;
  const number = text(address.house_number);
  return (number ? `${road} ${number}` : road).slice(0, MAX_LENGTH);
}
