"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle, MessageCircle } from "lucide-react";
import { LinkButton } from "@/components/code-field";
import { FormError, SubmitButton } from "@/components/forms";
import { displayPhone } from "@/modules/identity/account-rules";
import { phoneStatusAction, startWhatsAppVerificationAction, type WhatsAppVerificationState } from "@/modules/identity/phone-actions";

type Props = {
  /** Celular guardado (E.164) o vacío. */
  phone: string;
  verified: boolean;
};

/** Cada cuánto se pregunta si ya llegó el mensaje (y al volver a la pestaña desde WhatsApp). */
const POLL_MS = 3000;

/**
 * Verificación del celular por mensaje entrante: el cliente nos escribe por WhatsApp un mensaje ya
 * preparado y el número desde el que lo envía queda verificado. La página se entera sola.
 */
export function PhoneWhatsAppVerification({ phone, verified: initialVerified }: Props) {
  const router = useRouter();
  const [verified, setVerified] = useState(initialVerified);
  const [shownPhone, setShownPhone] = useState(phone);
  const [editing, setEditing] = useState(!initialVerified);
  const [expired, setExpired] = useState(false);
  // Token ya usado: al pulsar "Cambiar número" no se vuelve a esperar ese mismo mensaje.
  const [usedIssuedAt, setUsedIssuedAt] = useState<string | null>(null);

  const [session, startAction] = useActionState<WhatsAppVerificationState, FormData>(async () => {
    setExpired(false);
    return startWhatsAppVerificationAction();
  }, {});
  const waiting = Boolean(session.link) && !expired && editing && session.issuedAt !== usedIssuedAt;

  useEffect(() => {
    if (!waiting || !session.issuedAt || !session.expiresAt) return;
    const issuedAt = new Date(session.issuedAt).getTime();
    // Se mide con el reloj del navegador desde ahora: el del servidor puede no coincidir.
    const deadline = Date.now() + (new Date(session.expiresAt).getTime() - issuedAt);
    let stopped = false;

    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      if (Date.now() > deadline) {
        setExpired(true);
        return;
      }
      const status = await phoneStatusAction().catch(() => null);
      if (stopped || !status?.verifiedAt || new Date(status.verifiedAt).getTime() < issuedAt) return;
      stopped = true;
      setUsedIssuedAt(session.issuedAt ?? null);
      setVerified(true);
      setShownPhone(status.phone ?? "");
      setEditing(false);
      router.refresh();
    };

    const timer = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [waiting, session.issuedAt, session.expiresAt, router]);

  if (verified && !editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" className="flex items-center gap-2 text-[15px]">
          <CheckCircle2 aria-hidden className="size-[18px] flex-none text-route-deep" strokeWidth={2.25} />
          <span>
            <span className="tabular font-semibold">{displayPhone(shownPhone)}</span>
            <span className="text-ink-soft"> · verificado</span>
          </span>
        </p>
        <LinkButton onClick={() => setEditing(true)}>Cambiar número</LinkButton>
      </div>
    );
  }

  if (waiting && session.link) {
    return (
      <div className="flex flex-col gap-4">
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-[14.5px]">
          <li>Abre WhatsApp en el celular que quieres registrar.</li>
          <li>Envía el mensaje tal como aparece, sin cambiar el código.</li>
        </ol>
        <a
          href={session.link}
          target="_blank"
          rel="noopener noreferrer"
          className="press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-control bg-route px-6 text-[15px] font-bold text-ink no-underline hover:bg-route-deep sm:w-72"
        >
          <MessageCircle aria-hidden className="size-[18px]" strokeWidth={2.25} />
          Abrir WhatsApp
        </a>
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-[14.5px] font-semibold">
          <LoaderCircle aria-hidden className="size-[18px] flex-none animate-spin text-route-deep motion-reduce:animate-none" />
          Esperando tu mensaje… Esta página se actualiza sola.
        </p>
        <div className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
          <p>
            ¿No se abre WhatsApp? Envía este mensaje al{" "}
            <span className="tabular font-semibold whitespace-nowrap text-ink">{displayPhone(session.businessPhone ?? "")}</span>.
            Vence en 10 minutos.
          </p>
          <p className="rounded-control bg-paper px-3 py-2 font-mono text-[13px] break-words text-ink select-all">{session.text}</p>
        </div>
        <form action={startAction}>
          <LinkButton type="submit">Generar otro código</LinkButton>
        </form>
      </div>
    );
  }

  return (
    <form action={startAction} noValidate className="flex flex-col gap-4">
      <FormError message={session.error ?? (expired ? "El código venció sin recibir tu mensaje. Genera uno nuevo." : undefined)} />
      <p className="text-[14.5px] text-ink-soft">
        Envíanos un mensaje por WhatsApp desde tu celular y quedará verificado. Ahí mismo te avisaremos del estado de tus
        pedidos; el comercio nunca ve tu número.
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="w-full sm:w-72">
          <SubmitButton pendingLabel="Preparando…">
            <MessageCircle aria-hidden className="size-[18px]" strokeWidth={2.25} />
            Verificar con WhatsApp
          </SubmitButton>
        </div>
        {verified ? <LinkButton onClick={() => setEditing(false)}>Mantener el número actual</LinkButton> : null}
      </div>
    </form>
  );
}
