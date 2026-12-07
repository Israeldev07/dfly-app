"use client";

import { useActionState, useState } from "react";
import { Field, FormError, SubmitButton } from "@/components/forms";
import { registerAction, type RegisterState } from "@/modules/identity/auth-actions";
import { RegisterCodeStep } from "./register-code-step";

export function RegisterForm({ callbackUrl }: { callbackUrl?: string }) {
  const [state, action] = useActionState<RegisterState, FormData>(registerAction, {});
  // "Usar otro correo" vuelve al formulario con los datos que ya escribió.
  const [editing, setEditing] = useState(false);
  const [lastPending, setLastPending] = useState(state.pending);
  if (state.pending !== lastPending) {
    setLastPending(state.pending);
    setEditing(false);
  }

  if (state.pending && !editing) {
    return <RegisterCodeStep pending={state.pending} callbackUrl={callbackUrl} onChangeEmail={() => setEditing(true)} />;
  }

  const optInError = state.fieldErrors?.whatsappOptIn;
  // Tras un error, la casilla sigue lo que se envió (React reinicia el formulario al terminar la action).
  const optedIn = state.values?.whatsappOptIn === "on";

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormError message={state.error} />
      {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
      <Field
        label="Nombre"
        name="name"
        autoComplete="name"
        required
        defaultValue={state.values?.name}
        error={state.fieldErrors?.name}
      />
      <Field
        label="Correo"
        name="email"
        check="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <Field
        label="Celular (WhatsApp)"
        name="phone"
        check="phone"
        type="tel"
        autoComplete="tel-national"
        inputMode="tel"
        placeholder="099 123 4567"
        required
        defaultValue={state.values?.phone}
        error={state.fieldErrors?.phone}
        hint="Lo confirmarás por WhatsApp. El comercio nunca ve tu número."
      />
      <Field
        label="Contraseña"
        name="password"
        check="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        error={state.fieldErrors?.password}
        hint="Mínimo 8 caracteres."
      />

      <div className="flex flex-col gap-1.5">
        <label className="flex cursor-pointer items-start gap-3 text-small leading-snug text-ink">
          <input
            type="checkbox"
            name="whatsappOptIn"
            defaultChecked={optedIn}
            key={String(optedIn)}
            required
            aria-invalid={optInError ? true : undefined}
            aria-describedby={optInError ? "optin-error" : undefined}
            className="mt-0.5 size-5 flex-none cursor-pointer accent-route-deep"
          />
          Acepto recibir por WhatsApp la confirmación y el estado de mis pedidos.
        </label>
        {optInError ? (
          <p id="optin-error" className="pl-8 text-small font-medium text-brand-deep">
            {optInError}
          </p>
        ) : null}
      </div>

      <p className="text-small leading-snug text-ink-soft">
        Al crear tu cuenta confirmas que eres mayor de 18 años, aceptas los{" "}
        <a href="/terminos" target="_blank" className="font-semibold text-store underline underline-offset-2">
          Términos y condiciones
        </a>{" "}
        y declaras haber leído la{" "}
        <a href="/privacidad" target="_blank" className="font-semibold text-store underline underline-offset-2">
          Política de privacidad
        </a>
        .
      </p>

      <SubmitButton pendingLabel="Creando tu cuenta…">Crear cuenta</SubmitButton>
    </form>
  );
}
