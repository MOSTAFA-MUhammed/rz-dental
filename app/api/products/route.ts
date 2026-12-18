import { getLivePrices, getProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const pricesOnly = new URL(request.url).searchParams.get("fields") === "prices";
  const products = pricesOnly ? await getLivePrices() : await getProducts();

  return Response.json(products, { headers: { "Cache-Control": "no-store" } });
}
