import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { StoreAvatar } from "@/components/store-avatar";
import { ProductList } from "@/components/cart/product-list";
import { categoryLabel, categorySlug } from "@/modules/catalog/categories";
import { getStoreWithProducts } from "@/modules/catalog/queries";
import { requireUser } from "@/modules/identity/session";

export async function generateMetadata({ params }: PageProps<"/comercios/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const store = await getStoreWithProducts(slug);
  return { title: store?.name ?? "Comercio" };
}

export default async function StorePage({ params }: PageProps<"/comercios/[slug]">) {
  const { slug } = await params;
  await requireUser(`/comercios/${slug}`);
  const store = await getStoreWithProducts(slug);
  if (!store) notFound();

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 pt-8 pb-32 sm:px-8 sm:pt-12">
      <Link
        href={`/comercios?categoria=${categorySlug(store.category)}`}
        className="inline-flex w-fit items-center gap-2 text-small font-medium text-ink/70 no-underline hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" strokeWidth={2} />
        {categoryLabel(store.category)}
      </Link>

      <header className="flex items-center gap-5">
        <StoreAvatar imageUrl={store.imageUrl} px={96} className="size-20 sm:size-24" glyphClassName="size-11 sm:size-14" />
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="font-display text-[1.875rem] leading-[1.05] tracking-[-0.03em] text-balance sm:text-[2.5rem]">
            {store.name}
          </h1>
          <p className="flex flex-wrap items-center gap-x-2 text-body text-ink/70">
            <span>{store.sector === store.city ? store.city : `${store.sector}, ${store.city}`}</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-store">
              <Clock aria-hidden className="size-3.5" strokeWidth={2} />
              <span className="tabular">{store.etaMinutes}</span> min
            </span>
          </p>
          {store.description ? <p className="text-body text-ink-soft">{store.description}</p> : null}
        </div>
      </header>

      {store.products.length === 0 ? (
        <p className="rounded-surface bg-surface p-6 text-body text-ink-soft ring-1 ring-line">
          Este comercio aún no tiene productos disponibles.
        </p>
      ) : (
        <ProductList
          store={{ id: store.id, slug: store.slug, name: store.name, category: store.category }}
          products={store.products}
        />
      )}
      {store.category === "LIQUOR" ? (
        <p className="text-small text-ink-soft">
          Venta solo a mayores de 18 años.        </p>
      ) : null}
    </main>
  );
}
