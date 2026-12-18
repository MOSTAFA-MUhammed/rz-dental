"use client";

import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/button";
import { ProductCard } from "@/components/product-card";
import { useProducts } from "@/hooks/use-products";
import type { Product } from "@/types";

import {
  ArrowLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Drill,
  FlaskConical,
  GraduationCap,
  HeartPlus,
  Layers3,
  Microscope,
  Package,
  Stethoscope,
  Wrench,
  type LucideIcon,
} from "lucide-react";

type ProductsPageProps = {
  categoryPaths: string[][];
  initialProducts: Product[];
};

const PRODUCTS_PER_PAGE = 12;
const categoryIcons: Record<string, LucideIcon> = {
  Clinical: Stethoscope,
  Consumables: Package,
  Equipment: Microscope,
  "Hand Pieces Burs Stones": Drill,
  Laboratory: FlaskConical,
  "Services and Spare Parts": Wrench,
  Students: GraduationCap,
  "Oral Care System": HeartPlus,
};

function CategoryTile({ name, icon: Icon, onClick }: {
  name: string;
  icon?: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-[#e9dcc7] bg-white/85 text-left text-sm leading-snug font-semibold text-[#332719] transition hover:border-[#b58a51] hover:bg-[#fff9ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c642e] sm:gap-3 ${
        Icon ? "min-h-[4.75rem] p-2.5 sm:px-3.5 sm:py-3" : "min-h-11 px-3 py-2.5"
      }`}
    >
      {Icon ? (
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f5ebd9] text-[#835f32] sm:size-10">
          <Icon className="size-4 sm:size-5" aria-hidden="true" />
        </span>
      ) : null}
      <span className="min-w-0 flex-1 wrap-break-word">{name}</span>
      <ChevronRight className="size-3.5 shrink-0 text-[#79562a] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </button>
  );
}

function matchesCategory(path: string[], selection: string[]) {
  return selection.every((name, level) => name.toLowerCase() === path[level]?.toLowerCase());
}

function getProductCategories(product: Product) {
  return product.categoryPaths ?? product.categoryTags.map((tag) => [tag]);
}

function matchesSearch(product: Product, query: string) {
  return [product.name, product.description, product.category, product.brand, product.size]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

function updateProductsUrl(update: (params: URLSearchParams) => void) {
  const url = new URL(window.location.href);
  update(url.searchParams);
  window.history.replaceState(null, "", url);
}

export function ProductsPage({ categoryPaths, initialProducts }: ProductsPageProps) {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [isSearchMenuOpen, setIsSearchMenuOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const targetProductId = searchParams.get("product") ?? "";
  const deferredQuery = useDeferredValue(query);
  const { isLoading, products } = useProducts(initialProducts);
  const productsTopRef = useRef<HTMLDivElement | null>(null);
  const categoryHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const scrollToProductsTop = () => {
    window.requestAnimationFrame(() => {
      productsTopRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const clearProductTarget = () => {
    if (targetProductId) {
      updateProductsUrl((params) => params.delete("product"));
    }
  };

  const selectSuggestedProduct = (product: Product) => {
    setQuery(product.name);
    setCurrentPage(1);
    setIsSearchMenuOpen(false);
    setActiveSuggestionIndex(0);
    updateProductsUrl((params) => params.set("product", product.id));
  };

  const submitSearch = () => {
    clearProductTarget();
    setCurrentPage(1);
    scrollToProductsTop();
  };

  const returnToCategories = () => {
    setQuery("");
    selectCategory([]);
  };

  const goToPage = (page: number) => {
    clearProductTarget();
    setCurrentPage(page);
    scrollToProductsTop();
  };

  const allCategoryPaths = useMemo(() => {
    const tabNames = new Set(categoryPaths.map(([category]) => category.toLowerCase()));
    return [
      ...categoryPaths,
      ...initialProducts.flatMap(getProductCategories).filter((path) => tabNames.has(path[0]?.toLowerCase())),
    ];
  }, [categoryPaths, initialProducts]);

  const categorySelection = useMemo(() => {
    const selection = searchParams.getAll("category");
    if (!selection.length) return selection;

    const path = allCategoryPaths.find((path) => matchesCategory(path, selection));
    return path?.slice(0, selection.length) ?? [];
  }, [allCategoryPaths, searchParams]);

  const categoryOptions = new Map<string, string>();
  const categoryDepth = categorySelection.length;
  for (const path of allCategoryPaths) {
    const name = path[categoryDepth];
    if (name && matchesCategory(path, categorySelection) && !categoryOptions.has(name.toLowerCase())) {
      categoryOptions.set(name.toLowerCase(), name);
    }
  }

  const selectCategory = (path: string[]) => {
    updateProductsUrl((params) => {
      params.delete("product");
      params.delete("category");
      for (const name of path) params.append("category", name);
    });
    setIsSearchMenuOpen(false);
    setActiveSuggestionIndex(0);
    setCurrentPage(1);
    window.requestAnimationFrame(() => categoryHeadingRef.current?.focus());
  };

  const categoryProducts = useMemo(() => products.filter((product) =>
    getProductCategories(product).some((path) => matchesCategory(path, categorySelection)),
  ), [categorySelection, products]);

  const suggestedProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return normalizedQuery
      ? categoryProducts.filter((product) => matchesSearch(product, normalizedQuery))
      : [];
  }, [categoryProducts, query]);

  const filteredProducts = useMemo(() => {
    if (targetProductId) {
      return products.filter((product) => product.id === targetProductId);
    }

    const normalizedQuery = deferredQuery.trim().toLowerCase();
    return categoryProducts.filter((product) => matchesSearch(product, normalizedQuery));
  }, [categoryProducts, deferredQuery, products, targetProductId]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const resolvedPage = targetProductId ? 1 : currentPage;
  const safePage = Math.min(resolvedPage, totalPages);

  const paginatedProducts = useMemo(() => {
    const startIndex = (safePage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(startIndex, startIndex + PRODUCTS_PER_PAGE);
  }, [filteredProducts, safePage]);

  useEffect(() => {
    if (!targetProductId || isLoading) {
      return;
    }

    const productExists = products.some((product) => product.id === targetProductId);

    if (!productExists) {
      return;
    }

    let timeoutId: number | undefined;
    let attempts = 0;

    const scrollToTargetProduct = () => {
      const element = document.getElementById("product-" + targetProductId);

      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      attempts += 1;

      if (attempts < 8) {
        timeoutId = window.setTimeout(scrollToTargetProduct, 120);
      }
    };

    const frameId = window.requestAnimationFrame(scrollToTargetProduct);

    return () => {
      window.cancelAnimationFrame(frameId);

      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [products, safePage, isLoading, targetProductId]);

  const hasActiveSearch = query.trim().length > 0;
  const showProducts = categoryDepth > 0 || Boolean(deferredQuery.trim() || targetProductId);
  const shouldShowSearchMenu = isSearchMenuOpen && hasActiveSearch;
  const clampedActiveSuggestionIndex = Math.min(
    activeSuggestionIndex,
    Math.max(suggestedProducts.length - 1, 0),
  );

  return (
    <main className="section-shell flex flex-1 flex-col py-12">
      <div className="mb-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className="section-tag">Products</span>
          <h1 className="section-title mt-4">
            Discover modern dental supplies built for fast clinic ordering.
          </h1>
          <p className="section-copy mt-4">
            Add products to your cart and complete your purchase using your contact and address details.
          </p>
        </div>

        <form
          className="relative w-full max-w-md"
          onSubmit={(event) => {
            event.preventDefault();
            const suggestedProduct = suggestedProducts[clampedActiveSuggestionIndex];

            if (suggestedProduct) {
              selectSuggestedProduct(suggestedProduct);
              return;
            }

            submitSearch();
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setIsSearchMenuOpen(false);
            }
          }}
        >
          <label>
            <span className="sr-only">Search products</span>
            <input
              type="search"
              value={query}
              onFocus={() => setIsSearchMenuOpen(true)}
              onChange={(event) => {
                clearProductTarget();
                setQuery(event.target.value);
                setCurrentPage(1);
                setActiveSuggestionIndex(0);
                setIsSearchMenuOpen(true);
              }}
              onKeyDown={(event) => {
                if (!shouldShowSearchMenu || suggestedProducts.length === 0) {
                  return;
                }

                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  const count = suggestedProducts.length;
                  const direction = event.key === "ArrowDown" ? 1 : -1;
                  const next = (clampedActiveSuggestionIndex + direction + count) % count;
                  setActiveSuggestionIndex(next);
                  suggestionsRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
                }
              }}
              placeholder="Search by product, category, or use case"
              className="w-full rounded-full border border-[#ead8ba]/80 bg-white/85 px-5 py-4 text-sm outline-none ring-0 backdrop-blur-xl transition focus:border-[#b98a46] focus:bg-white"
            />
          </label>

          {shouldShowSearchMenu ? (
            <div className="absolute left-0 right-0 top-[calc(100%+0.75rem)] z-30 overflow-hidden rounded-[1.5rem] border border-[#ead8ba] bg-[linear-gradient(180deg,#fffdf9_0%,#fff7eb_100%)] p-2 shadow-[0_24px_70px_rgba(78,52,16,0.16)]">
              {suggestedProducts.length > 0 ? (
                <div
                  key={query}
                  ref={suggestionsRef}
                  className="max-h-[min(50dvh,26rem)] space-y-1 overflow-y-auto overscroll-contain"
                >
                  {suggestedProducts.map((product, index) => (
                    <button
                      key={product.id}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectSuggestedProduct(product)}
                      onMouseMove={() => setActiveSuggestionIndex(index)}
                      className={`flex w-full items-center justify-between gap-4 rounded-[1.1rem] px-4 py-3 text-left transition ${
                        clampedActiveSuggestionIndex === index
                          ? "bg-white text-slate-950 shadow-[0_10px_26px_rgba(103,72,26,0.08)]"
                          : "text-slate-700 hover:bg-white/90 hover:text-slate-950"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">
                          {product.name}
                        </span>
                        <span className="mt-1 block truncate text-xs uppercase tracking-[0.16em] text-[#9a7438]">
                          {product.categoryTags.slice(0, 2).join(" • ") || product.category}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-[#8f6932]">
                        EGP {product.price}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-[1.1rem] px-4 py-5 text-sm text-slate-600">
                  No matching products found.
                </div>
              )}
            </div>
          ) : null}
        </form>
      </div>

      <section aria-labelledby="product-categories-heading" className="mb-7 rounded-[1.5rem] border border-white/90 bg-[#fffcf6]/80 p-3.5 shadow-[0_12px_35px_#79562a0d] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2
            id="product-categories-heading"
            ref={categoryHeadingRef}
            tabIndex={-1}
            className="scroll-mt-24 rounded-sm text-lg font-bold tracking-tight text-[#382919] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8c642e] sm:text-xl"
          >
            {categoryDepth ? categorySelection.at(-1) : "Categories"}
          </h2>
          {categoryDepth > 0 ? (
            <button
              type="button"
              onClick={() => selectCategory(categorySelection.slice(0, -1))}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#765427] transition hover:bg-[#f6eddf] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c642e]"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to {categorySelection.at(-2) ?? "categories"}
            </button>
          ) : null}
        </div>

        {categoryOptions.size > 0 ? (
          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
            {[...categoryOptions.values()].map((name) => (
              <CategoryTile
                key={name}
                name={name}
                icon={categoryDepth === 0 ? (Object.hasOwn(categoryIcons, name) ? categoryIcons[name] : Layers3) : undefined}
                onClick={() => selectCategory([...categorySelection, name])}
              />
            ))}
          </div>
        ) : null}
      </section>

      {showProducts && (isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-3">
          {Array.from({ length: PRODUCTS_PER_PAGE }, (_, index) => (
            <div
              key={index}
              className="h-[320px] animate-pulse rounded-[1.4rem] border border-white/60 bg-white/75 sm:h-[380px] sm:rounded-[2rem]"
            />
          ))}
        </div>
      ) : (
        <>
          {filteredProducts.length > 0 ? (
            <div
              ref={productsTopRef}
              className="scroll-mt-28 mb-6 flex flex-col gap-4 rounded-[1.8rem] border border-white/60 bg-white/65 px-5 py-4 text-sm text-slate-600 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between"
            >
              <p>
                Showing <span className="font-semibold text-slate-950">{paginatedProducts.length}</span> of{" "}
                <span className="font-semibold text-slate-950">{filteredProducts.length}</span> products
              </p>
              <p>
                {targetProductId
                  ? "Selected product"
                  : categorySelection.join(" / ") || "Search results"}
              </p>
            </div>
          ) : null}

          {targetProductId ? (
            <div className="mb-6 flex justify-start">
              <Button
                variant="secondary"
                onClick={returnToCategories}
              >
                Back to Categories
              </Button>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-3">
            {paginatedProducts.map((product, index) => (
              <div
                key={product.id}
                id={`product-${product.id}`}
                data-product-id={product.id}
              >
                <ProductCard
                  product={product}
                  direction={index % 3 === 0 ? "left" : index % 3 === 1 ? "up" : "right"}
                />
              </div>
            ))}
          </div>

          {filteredProducts.length > PRODUCTS_PER_PAGE ? (
            <div className="mt-10 flex flex-col gap-4 rounded-[2rem] border border-white/60 justify-center text-center bg-white/70 p-5 backdrop-blur-xl sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => goToPage(1)}
                  disabled={safePage === 1}
                >
                  <ChevronsLeft className="h-4 w-4" />
                </Button>

                <Button
                  variant="secondary"
                  onClick={() => goToPage(safePage - 1)}
                  disabled={safePage === 1}
                >
                  {"Previous"}
                </Button>

                <span className="min-w-20 text-center text-sm font-semibold">
                  {safePage} / {totalPages}
                </span>

                <Button
                  onClick={() => goToPage(safePage + 1)}
                  disabled={safePage === totalPages}
                >
                  {"Next"}
                </Button>

                <Button
                  onClick={() => goToPage(totalPages)}
                  disabled={safePage === totalPages}
                >
                  <ChevronsRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ))}

      {showProducts && !isLoading && filteredProducts.length === 0 ? (
        <div className="glass-panel mt-8 rounded-[2rem] border border-white/60 p-8 text-center">
          <p className="text-lg font-semibold text-slate-950">
            {categoryDepth > 0 && !hasActiveSearch
              ? "No products in this category yet."
              : "No products found."}
          </p>
        </div>
      ) : null}
    </main>
  );
}
