import type { MetadataRoute } from "next";

/**
 * Manifiesto de la app: permite instalar Dfly en la pantalla de inicio (Android la ofrece sola; en iPhone,
 * Compartir → "Agregar a inicio"). Instalada en iPhone, además puede recibir las notificaciones push.
 * Íconos en `public/icons` (generados desde `src/app/icon.png`; los `maskable` llevan fondo completo
 * para que Android pueda recortarlos en círculo, gota, etc.).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Dfly · Delivery en Otavalo",
    short_name: "Dfly",
    description: "Restaurantes, víveres, farmacia y bebidas de Otavalo en un solo lugar. Pide y te lo llevamos.",
    lang: "es-EC",
    start_url: "/comercios",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f2f2",
    theme_color: "#f2f2f2",
    categories: ["food", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
