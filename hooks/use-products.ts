"use client";

import { useEffect, useState } from "react";

import type { Product } from "@/types";
import { useLivePrices } from "@/hooks/use-live-prices";

export function useProducts(initialProducts: Product[]) {
  const [isLoading, setIsLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setProducts(initialProducts);
      setIsLoading(false);
    }, 280);

    return () => window.clearTimeout(timeoutId);
  }, [initialProducts]);

  const liveProducts = useLivePrices(products);
  return { isLoading, products: liveProducts };
}
