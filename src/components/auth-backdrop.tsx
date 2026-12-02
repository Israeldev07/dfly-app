import { getImageProps } from "next/image";
import type { ReactNode } from "react";
import horizontal from "../../public/auth/loginweb.webp";
import vertical from "../../public/auth/fondo-comida.webp";

/**
 * Fondo de login, registro, recuperar y verificar: comida en los bordes y el centro libre para la
 * tarjeta. Dos ilustraciones según la forma de la pantalla: la vertical (celular, tablet de pie) y la
 * horizontal (computadora), para no ampliar ni recortar de más ninguna. Son WebP sin pérdida (~150 KB)
 * y se sirven tal cual (`unoptimized`): recomprimirlas emborronaría los bordes de los dibujos. El color
 * de respaldo es el turquesa del centro, para que no se vea un salto mientras carga.
 */
export function AuthBackdrop({ children, className = "" }: { children: ReactNode; className?: string }) {
  const common = { alt: "", fill: true, unoptimized: true, loading: "eager", fetchPriority: "high" } as const;
  const landscape = getImageProps({ ...common, src: horizontal }).props.src;
  const { props: img } = getImageProps({ ...common, src: vertical });

  return (
    <main data-auth-backdrop className={`relative isolate flex flex-1 bg-[#1fc3d3] ${className}`}>
      <picture>
        <source media="(orientation: landscape)" srcSet={landscape} />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- decorativa: `alt=""` viene en `img` */}
        <img {...img} className="-z-10 object-cover" />
      </picture>
      {children}
    </main>
  );
}
