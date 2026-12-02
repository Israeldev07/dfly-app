import { getImageProps } from "next/image";
import type { ReactNode } from "react";
import horizontal from "../../public/auth/login.webp";
import vertical from "../../public/auth/fondocarga.webp";

/**
 * Fondo de login, registro, recuperar y verificar: comida en los bordes y el centro libre para la
 * tarjeta. Dos fotos según la forma de la pantalla: la vertical (celular, tablet de pie) y la
 * horizontal (computadora), para no ampliar ni recortar de más ninguna. El color de respaldo es el
 * turquesa del centro de ambas, para que no se vea un salto mientras carga.
 */
export function AuthBackdrop({ children, className = "" }: { children: ReactNode; className?: string }) {
  const common = { alt: "", sizes: "100vw", fill: true, fetchPriority: "high" } as const;
  const {
    props: { srcSet: landscapeSrcSet },
  } = getImageProps({ ...common, src: horizontal });
  const {
    props: { srcSet: portraitSrcSet, ...img },
  } = getImageProps({ ...common, src: vertical });

  return (
    <main className={`relative isolate flex flex-1 bg-[#68e8e8] ${className}`}>
      <picture>
        <source media="(orientation: landscape)" srcSet={landscapeSrcSet} sizes="100vw" />
        <source media="(orientation: portrait)" srcSet={portraitSrcSet} sizes="100vw" />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- decorativa: `alt=""` viene en `img` */}
        <img {...img} className="-z-10 object-cover" />
      </picture>
      {children}
    </main>
  );
}
