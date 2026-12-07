"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { z } from "zod";
import { ecuadorMobileSchema, emailSchema, passwordSchema } from "@/lib/validations/auth";

/**
 * Validación al escribir con los mismos esquemas que usa el servidor (mismos mensajes). Se elige por
 * nombre, no con una función, para poder usarla también desde Server Components.
 */
const CHECKS = { email: emailSchema, phone: ecuadorMobileSchema, password: passwordSchema } satisfies Record<string, z.ZodType>;
export type FieldCheck = keyof typeof CHECKS;

/** Mensaje del primer error, o null si el valor es válido o está vacío (vacío lo dice el servidor al enviar). */
function checkValue(el: HTMLInputElement, check: FieldCheck | undefined): string | null {
  const value = el.value;
  if (!value.trim()) return null;
  if (check) {
    const result = CHECKS[check].safeParse(value);
    return result.success ? null : (result.error.issues[0]?.message ?? "Revisa este dato");
  }
  if (el.validity.typeMismatch && el.type === "email") return "Ingresa un email válido";
  if (el.validity.tooShort) return `Mínimo ${el.minLength} caracteres`;
  if (el.validity.patternMismatch) return el.title || "Revisa el formato";
  return null;
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  /** Valida al salir del campo (y de nuevo al corregir) con el esquema del servidor. */
  check?: FieldCheck;
};

export function Field({ label, name, error: serverError, hint, id, check, onBlur, onChange, ...input }: FieldProps) {
  const inputId = id ?? name;
  // Al salir del campo se revisa el formato; una vez marcado, se vuelve a revisar con cada tecla para que
  // el error desaparezca en cuanto se corrige. El error del servidor se muestra si no hay uno propio.
  const [clientError, setClientError] = useState<string | null>(null);
  const error = clientError ?? serverError;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-small font-semibold text-ink">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="h-12 w-full rounded-control bg-surface px-4 text-lead text-ink ring-1 ring-ink/20 transition-shadow duration-150 outline-none placeholder:text-ink-soft hover:ring-ink/35 focus-visible:ring-2 focus-visible:ring-route-deep focus-visible:outline-none aria-invalid:ring-2 aria-invalid:ring-brand"
        {...input}
        onBlur={(e) => {
          setClientError(checkValue(e.currentTarget, check));
          onBlur?.(e);
        }}
        onChange={(e) => {
          if (clientError) setClientError(checkValue(e.currentTarget, check));
          onChange?.(e);
        }}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-small font-medium text-brand-deep">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-micro text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const controlRing =
  "rounded-control bg-surface text-lead text-ink ring-1 ring-ink/20 transition-shadow duration-150 outline-none placeholder:text-ink-soft hover:ring-ink/35 focus-visible:ring-2 focus-visible:ring-route-deep focus-visible:outline-none aria-invalid:ring-2 aria-invalid:ring-brand";

function FieldShell({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-small font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-small font-medium text-brand-deep">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-micro text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

type TextareaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; name: string; error?: string; hint?: ReactNode };

export function TextareaField({ label, name, error, hint, id, rows = 3, ...rest }: TextareaFieldProps) {
  const fieldId = id ?? name;
  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint}>
      <textarea
        id={fieldId}
        name={name}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        className={`w-full resize-y px-4 py-3 ${controlRing}`}
        {...rest}
      />
    </FieldShell>
  );
}

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  error?: string;
  hint?: ReactNode;
};

export function SelectField({ label, name, options, error, hint, id, ...rest }: SelectFieldProps) {
  const fieldId = id ?? name;
  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint}>
      <select
        id={fieldId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        className={`h-12 w-full px-3.5 ${controlRing}`}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function CheckboxField({ label, name, hint, defaultChecked }: { label: string; name: string; hint?: ReactNode; defaultChecked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-body leading-snug">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-5 flex-none accent-route-deep" />
      <span>
        <span className="font-semibold">{label}</span>
        {hint ? <span className="block text-micro text-ink-soft">{hint}</span> : null}
      </span>
    </label>
  );
}

export function SubmitButton({
  children,
  pendingLabel,
  disabled = false,
}: {
  children: ReactNode;
  pendingLabel: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending || undefined}
      className="press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-control bg-route px-6 text-body font-bold text-ink hover:bg-route-deep disabled:cursor-progress disabled:opacity-70"
    >
      {pending ? (
        <>
          <LoaderCircle aria-hidden className="size-[18px] animate-spin motion-reduce:animate-none" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-control bg-brand/[0.08] px-4 py-3 text-small font-medium text-brand-deep">
      {message}
    </p>
  );
}
