"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product } from "@/types";

type Price = Pick<Product, "id" | "price" | "originalPrice">;

export function useLivePrices<T extends Product>(items: T[], enabled = true, checkOnMount = false) {
  const [prices, setPrices] = useState<Map<string, Price>>();

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let pending = false;

    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetch("/api/products?fields=prices", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data: Price[] = await response.json();
        setPrices(new Map(data.map((entry) => [entry.id, entry])));
      } catch (error) {
        if (!controller.signal.aborted) console.error("Price refresh failed", error);
      } finally {
        pending = false;
      }
    }

    if (checkOnMount) void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, checkOnMount]);

  return useMemo(() => {
    if (!enabled || !prices) return items;
    return items.map((item) => {
      const current = prices.get(item.id);
      if (!current) return item;
      return { ...item, price: current.price, originalPrice: current.originalPrice };
    });
  }, [enabled, items, prices]);
}
