import { z } from "zod";
import { consumeRateLimit } from "@/lib/rate-limit";
import { parseCourierToken } from "@/modules/ordering/courier-link";
import { saveCourierLocation } from "@/modules/ordering/delivery";

const bodySchema = z.object({
  token: z.string().min(1).max(80),
  lat: z.number(),
  lng: z.number(),
});

/**
 * Ubicación del repartidor desde su enlace (`/r/<token>`). Sin sesión: la autoriza la firma del enlace,
 * que solo vale para ese pedido, mientras esté en entrega y hasta que el admin genere uno nuevo. El matcher del proxy excluye `/api`.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  const link = parseCourierToken(parsed.data.token);
  if (!link) return Response.json({ error: "invalid" }, { status: 404 });
  const { orderId, version } = link;

  // Por enlace, no por pedido: un enlace ya reemplazado no gasta el cupo del repartidor nuevo.
  const limit = await consumeRateLimit("courier-location:order", `${orderId}:${version}`);
  if (!limit.ok) return Response.json({ error: "rate-limited" }, { status: 429 });

  const result = await saveCourierLocation(orderId, version, parsed.data.lat, parsed.data.lng);
  if (result === "inactive") return Response.json({ error: "inactive" }, { status: 410 });
  if (result === "out-of-area") return Response.json({ error: "out-of-area" }, { status: 422 });
  return Response.json({ ok: true });
}
