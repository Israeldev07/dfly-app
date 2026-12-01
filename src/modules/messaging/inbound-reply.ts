import "server-only";
import { getTransport } from "./transport";

/**
 * Responde con texto libre a quien acaba de escribirnos (dentro de la ventana de 24 h que abre su mensaje,
 * así que no necesita plantilla). Como `auth-code.ts`, no pasa por el outbox: no depende de ningún cambio
 * de estado y es solo una confirmación de cortesía; si falla, la página ya muestra el resultado.
 */
export async function replyText(to: string, body: string): Promise<void> {
  await getTransport().sendText(to, body);
}
