import type { Metadata } from "next";
import Link from "next/link";
import { safeCallbackUrl } from "@/lib/safe-callback";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function RegisterPage({ searchParams }: PageProps<"/registro">) {
  const { callbackUrl } = await searchParams;
  const next = safeCallbackUrl(typeof callbackUrl === "string" ? callbackUrl : undefined);

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2.5">
        <h1 className="font-display text-[2.125rem] leading-[1.05] tracking-[-0.03em]">Crea tu cuenta</h1>
        <p className="text-body text-ink-soft">Tarda un minuto. Después confirmas tu correo y tu celular con un código, una sola vez.</p>
      </div>
      <div className="flex flex-col gap-5">
        <RegisterForm callbackUrl={next} />
      </div>
      <p className="text-center text-body text-ink-soft">
        ¿Ya tienes cuenta?{" "}
        <Link
          href={next ? `/login?callbackUrl=${encodeURIComponent(next)}` : "/login"}
          className="font-semibold text-brand underline hover:text-brand-deep"
        >
          Inicia sesión
        </Link>
      </p>
    </div>
  );
}
