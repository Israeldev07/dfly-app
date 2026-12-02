import { getImageProps } from "next/image";
import type { ReactNode } from "react";
import horizontal from "../../public/auth/fondo-login.webp";
import vertical from "../../public/auth/login.webp";

/** Calidad con que Next.js sirve el fondo; debe estar en `images.qualities` de `next.config.ts`. */
const QUALITY = 80;

/**
 * Fondo de login, registro, recuperar y verificar: textil con comida, bajo la tarjeta. Dos ilustraciones
 * según la forma de la pantalla: la vertical (celular, tablet de pie) y la horizontal (computadora), para
 * no ampliar ni recortar de más ninguna. Los originales son WebP sin pérdida en alta resolución (~1,3 MB):
 * Next.js entrega a cada pantalla una copia de su ancho, comprimida una sola vez. El color de respaldo es el
 * tono medio del textil, para que no se vea un salto mientras carga.
 */
export function AuthBackdrop({ children, className = "" }: { children: ReactNode; className?: string }) {
  const common = { alt: "", fill: true, sizes: "100vw", quality: QUALITY, loading: "eager", fetchPriority: "high" } as const;
  const landscape = getImageProps({ ...common, src: horizontal }).props.srcSet;
  const {
    props: { srcSet: portrait, ...img },
  } = getImageProps({ ...common, src: vertical });

  return (
    <main data-auth-backdrop className={`relative isolate flex flex-1 bg-[#ba927a] ${className}`}>
      <picture>
        <source media="(orientation: landscape)" srcSet={landscape} sizes="100vw" />
        <source media="(orientation: portrait)" srcSet={portrait} sizes="100vw" />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- decorativa: `alt=""` viene en `img` */}
        <img {...img} className="-z-10 object-cover" />
      </picture>
      {children}
    </main>
  );
}
