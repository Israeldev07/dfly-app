import type { StoreCategory } from "@/generated/prisma/enums";

/**
 * `image`: foto de la portada de la categoría en `/comercios?categoria=…`; el archivo va
 * en `public/categorias/<slug>.jpg` (cuadrada, producto sobre fondo blanco).
 */
export const CATEGORIES: { slug: string; label: string; value: StoreCategory; image: string }[] = [
  { slug: "restaurantes", label: "Restaurantes", value: "RESTAURANT", image: "/categorias/restaurantes.jpg" },
  { slug: "market", label: "Market", value: "MARKET", image: "/categorias/market.jpg" },
  { slug: "farmacia", label: "Farmacia", value: "PHARMACY", image: "/categorias/farmacia.jpg" },
  { slug: "bebidas", label: "Bebidas", value: "LIQUOR", image: "/categorias/bebidas.jpg" },
];

/**
 * Categorías que se ofrecen. `PETS` (Mascotas) sigue en el enum de la BD para no romper pedidos
 * antiguos, pero ya no se ofrece: sus comercios no se listan ni se pueden pedir.
 */
export const ACTIVE_CATEGORY_VALUES = CATEGORIES.map((c) => c.value);

/** Categorías retiradas: solo las ve el admin, en los comercios que ya las tenían. */
export const RETIRED_CATEGORIES: { value: StoreCategory; label: string }[] = [
  { value: "PETS", label: "Mascotas (retirada)" },
];

export function isRetiredCategory(value: string) {
  return RETIRED_CATEGORIES.some((c) => c.value === value);
}

export function categoryFromSlug(slug: string | undefined) {
  return CATEGORIES.find((c) => c.slug === slug);
}

export function categoryLabel(value: StoreCategory) {
  return [...CATEGORIES, ...RETIRED_CATEGORIES].find((c) => c.value === value)?.label ?? value;
}

export function categorySlug(value: StoreCategory) {
  return CATEGORIES.find((c) => c.value === value)?.slug ?? "";
}
