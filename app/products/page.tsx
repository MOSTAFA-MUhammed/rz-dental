import { Suspense } from "react";

import { ProductsPage } from "@/components/products-page";
import { getProductCatalog } from "@/lib/products";

export const metadata = {
  title: "Products | RZ Dental",
  description: "Browse premium dental products and add them to your booking cart.",
};

export default async function Page() {
  const { products, categoryPaths } = await getProductCatalog();

  return (
    <Suspense fallback={null}>
      <ProductsPage initialProducts={products} categoryPaths={categoryPaths} />
    </Suspense>
  );
}
