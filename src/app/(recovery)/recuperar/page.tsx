import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function ForgotPasswordPage() {
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2.5">
        <h1 className="font-display text-[2.125rem] leading-[1.05] tracking-[-0.03em]">Recupera tu acceso</h1>
        <p className="text-body text-ink-soft">
          Escribe el correo de tu cuenta y te enviaremos un enlace para elegir una contraseña nueva.
        </p>
      </div>
      <div className="flex flex-col gap-5">
        <ForgotPasswordForm />
      </div>
      <p className="text-center text-body text-ink-soft">
        ¿Ya la recordaste?{" "}
        <Link href="/login" className="font-semibold text-brand underline hover:text-brand-deep">
          Inicia sesión
        </Link>
      </p>
    </div>
  );
}
