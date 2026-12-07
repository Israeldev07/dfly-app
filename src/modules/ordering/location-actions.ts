"use server";

import { z } from "zod";
import { auth } from "@/auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { inServiceArea } from "./service-area";
import { streetFromOsmAddress, type OsmAddress } from "./street-name";

const locationSchema = z.object({ lat: z.number(), lng: z.number() });

/**
 * Calle del punto que marcó "Usar mi ubicación", para precargar "Calle y número" en el checkout.
 * Pasa por el servidor para identificarnos ante Nominatim (su política exige un User-Agent propio y
 * no más de una consulta por segundo para toda la app: `geocode:global`) y limitar las consultas por
 * cuenta. Cualquier fallo o límite devuelve null: el cliente escribe la calle a mano, como siempre.
 */
export async function streetFromLocationAction(input: unknown): Promise<{ street: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { street: null };
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success || !inServiceArea(parsed.data.lat, parsed.data.lng)) return { street: null };
  if (!(await consumeRateLimit("geocode:user", session.user.id)).ok) return { street: null };
  if (!(await consumeRateLimit("geocode:global", "nominatim")).ok) return { street: null };

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({
    lat: String(parsed.data.lat),
    lon: String(parsed.data.lng),
    format: "jsonv2",
    zoom: "18",
    addressdetails: "1",
    "accept-language": "es",
  }).toString();

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": `Dfly/1.0 (${process.env.APP_URL ?? "delivery app"})` },
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!res.ok) return { street: null };
    const body = (await res.json()) as { address?: OsmAddress } | null;
    return { street: streetFromOsmAddress(body?.address) };
  } catch {
    return { street: null };
  }
}
