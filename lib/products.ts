import "server-only";

import { access } from "node:fs/promises";
import path from "node:path";

import ExcelJS from "exceljs";

import {
  getLegacyCategoryPaths,
  getTabCategoryPath,
  type CategoryRoute,
} from "@/lib/product-categories";
import type { Product } from "@/types";

const DEFAULT_SHEET_ID = "1yW8veicvPfHoByYHMx8NuRI9DSQYB7DyafuaLU-Xa6k";
const DEFAULT_SHEET_NAME = "Sheet1";
const SUBCATEGORIES_TAB = "subcategories";

type GoogleSheetCell = {
  f?: string;
  v?: string | number | boolean | null;
};

type GoogleSheetTable = {
  cols?: Array<{ label?: string }>;
  rows?: Array<{ c?: Array<GoogleSheetCell | null> }>;
};

type GoogleSheetResponse = {
  status?: string;
  table?: GoogleSheetTable;
};

type ParsedSheetRow = Record<string, string>;
type ProductCatalog = {
  products: Product[];
  categoryPaths: string[][];
};

type ProductEntry = {
  product: Product;
  rowNumber: number;
  tab: string;
  explicitId: boolean;
  legacy: boolean;
};

type ProductImageAsset = {
  buffer: Buffer;
  contentType: string;
};

const DEFAULT_EXCEL_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "data",
  "products.xlsx",
);

function toSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseNumber(value: string | undefined) {
  if (!value) {
    return 0;
  }

  const normalized = value.replace(/[^0-9.-]/g, "");
  const parsed = Number(normalized);

  return Number.isFinite(parsed) ? parsed : 0;
}

function parseBoolean(value: string | undefined) {
  const normalized = value?.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes";
}

function parseCategoryTags(value: string | undefined) {
  if (!value) {
    return ["Dental Products"];
  }

  const seen = new Set<string>();

  return value
    .split("-")
    .map((segment) => segment.trim())
    .filter(Boolean)
    .filter((segment) => {
      const normalized = segment.toLowerCase();

      if (seen.has(normalized)) {
        return false;
      }

      seen.add(normalized);
      return true;
    });
}

function resolvePrice(priceValue: string, offerPriceValue: string) {
  const price = parseNumber(priceValue);
  const offerPrice = parseNumber(offerPriceValue);

  if (offerPrice <= 0 || offerPrice >= price) {
    return { originalPrice: undefined, price };
  }

  return {
    originalPrice: price,
    price: offerPrice,
  };
}

function normalizeImagePath(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return "/products/composite-kit.svg";
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/")) {
    return trimmed;
  }

  return `/products/${trimmed}`;
}

function getExcelFilePath() {
  return process.env.PRODUCTS_EXCEL_PATH || DEFAULT_EXCEL_PATH;
}

function getContentTypeFromExtension(extension: string | undefined) {
  switch ((extension || "").toLowerCase()) {
    case "jpeg":
    case "jpg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "svg":
      return "image/svg+xml";
    case "png":
    default:
      return "image/png";
  }
}

function stringifyExcelCell(value: ExcelJS.CellValue | undefined, useHyperlink = false) {
  if (value == null) {
    return "";
  }

  if (typeof value === "object") {
    if ("hyperlink" in value) return useHyperlink ? value.hyperlink : value.text;
    if ("richText" in value) return value.richText.map((part) => part.text).join("");
    if ("result" in value) return stringifyExcelCell(value.result);
    if ("formula" in value || "sharedFormula" in value || "error" in value) return "";
  }

  return String(value);
}

function parseGoogleSheetRows(payload: string) {
  const match = payload.trim().match(/setResponse\(([\s\S]+)\);?$/);

  if (!match?.[1]) {
    throw new Error("Invalid Google Sheets response format.");
  }

  const parsed = JSON.parse(match[1]) as GoogleSheetResponse;
  if (parsed.status === "error" || !parsed.table) {
    throw new Error("Google Sheets did not return a product table.");
  }

  const cols = parsed.table.cols ?? [];
  const rows = parsed.table.rows ?? [];

  return rows.map((row) => {
    const record: ParsedSheetRow = {};

    row.c?.forEach((cell, index) => {
      const rawLabel = cols[index]?.label?.trim() || `column_${index}`;
      const normalizedLabel = rawLabel.toLowerCase().replace(/\s+/g, "_");
      record[normalizedLabel] = String(cell?.v ?? cell?.f ?? "").trim();
    });

    return record;
  });
}

function mapSheetRowToProduct(
  row: ParsedSheetRow,
  tab?: string,
  routes: CategoryRoute[] = [],
): Product | null {
  const name = row.name?.trim();

  if (!name) {
    return null;
  }

  const id = row.id?.trim() || toSlug(name) || name;
  const description = row.description || row.descrption || "No description available yet.";
  const tabPath = tab ? getTabCategoryPath(tab, row) : [];
  const legacyCategory = row.category?.trim();
  const category = tabPath.join(" / ") || legacyCategory || "Dental Products";
  const legacyTags = legacyCategory ? parseCategoryTags(legacyCategory) : [];
  const categoryTags = legacyTags.length ? legacyTags : tabPath.length ? tabPath : [category];
  const categoryPaths = getLegacyCategoryPaths(legacyTags, routes);
  if (tabPath.length) categoryPaths.push(tabPath);
  const brand = row.brand?.trim() || undefined;
  const image = normalizeImagePath(row.image || "");
  const { originalPrice, price } = resolvePrice(row.price || "", row.offer_price || "");
  const inStock = parseBoolean(row.stock);
  const warranty = row.warranty?.trim() || undefined;

  return {
    brand,
    category: legacyCategory || category,
    categoryPaths: categoryPaths.length ? categoryPaths : [[category]],
    categoryTags,
    description,
    id,
    image,
    inStock,
    name,
    originalPrice,
    price,
    size: row.size?.trim() || undefined,
    warranty,
  };
}

function readWorksheetRows(worksheet: ExcelJS.Worksheet, requiredHeaders: string[] = []) {
  const headerRow = worksheet.getRow(1);
  const columnMap = new Map<number, string>();

  headerRow.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
    const rawLabel = stringifyExcelCell(cell.value).trim() || `column_${columnNumber}`;
    const normalizedLabel = rawLabel.toLowerCase().replace(/\s+/g, "_");
    columnMap.set(columnNumber, normalizedLabel);
  });

  const headers = [...columnMap.values()];
  if (!requiredHeaders.every((header) => headers.includes(header))) {
    return null;
  }

  const rows: { record: ParsedSheetRow; rowNumber: number }[] = [];

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;

    const record: ParsedSheetRow = {};

    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      const label = columnMap.get(columnNumber) || `column_${columnNumber}`;
      record[label] = stringifyExcelCell(cell.value, label === "image").trim();
    });

    rows.push({ record, rowNumber });
  });

  return rows;
}

function readWorksheetProducts(worksheet: ExcelJS.Worksheet, tab?: string, routes: CategoryRoute[] = []): ProductEntry[] {
  const headers = tab ? ["name", "price"] : [];
  return (readWorksheetRows(worksheet, headers) ?? []).flatMap(({ record, rowNumber }) => {
    const product = mapSheetRowToProduct(record, tab, routes);
    return product ? [{
      product,
      rowNumber,
      tab: worksheet.name,
      explicitId: Boolean(record.id),
      legacy: Boolean(record.category),
    }] : [];
  });
}

async function loadProductsFromExcel(): Promise<{
  images: Map<string, ProductImageAsset>;
  products: Product[];
} | null> {
  const excelPath = getExcelFilePath();

  try {
    await access(excelPath);
  } catch {
    return null;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(excelPath);

  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    return { images: new Map(), products: [] };
  }

  const mediaEntries = ((workbook.model as unknown as { media?: Array<{
    buffer?: Buffer;
    extension?: string;
    type?: string;
  }> }).media || []);

  const rowImages = new Map<number, ProductImageAsset>();

  for (const worksheetImage of worksheet.getImages()) {
    const imageIndex = Number(worksheetImage.imageId);
    const medium = mediaEntries[imageIndex] || mediaEntries[imageIndex - 1];

    if (!medium?.buffer || medium.type !== "image") {
      continue;
    }

    const asset = {
      buffer: Buffer.from(medium.buffer),
      contentType: getContentTypeFromExtension(medium.extension),
    };

    const topRow = Math.floor(worksheetImage.range.tl.row) + 1;
    const bottomRow = worksheetImage.range.br
      ? Math.ceil(worksheetImage.range.br.row)
      : topRow;

    for (let rowNumber = topRow; rowNumber <= bottomRow; rowNumber += 1) {
      if (!rowImages.has(rowNumber)) {
        rowImages.set(rowNumber, asset);
      }
    }
  }

  const images = new Map<string, ProductImageAsset>();
  const products: Product[] = [];

  for (const { product, rowNumber } of readWorksheetProducts(worksheet)) {
    const imageAsset = rowImages.get(rowNumber);

    if (imageAsset) {
      images.set(product.id, imageAsset);
      product.image = `/api/products/image/${encodeURIComponent(product.id)}`;
    }

    products.push(product);
  }

  return { images, products };
}

function getSpreadsheetUrl() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_PRODUCTS_ID || DEFAULT_SHEET_ID;
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
}

// Price checks must never overwrite current prices with a backup catalog.
export async function getLivePrices() {
  const { products } = await loadGoogleWorkbook(getSpreadsheetUrl());
  return products.map(({ id, price, originalPrice }) => ({ id, price, originalPrice }));
}

export async function getProductCatalog(): Promise<ProductCatalog> {
  const sheetName = process.env.GOOGLE_SHEETS_PRODUCTS_SHEET || DEFAULT_SHEET_NAME;
  const spreadsheetUrl = getSpreadsheetUrl();

  try {
    return await loadGoogleWorkbook(spreadsheetUrl);
  } catch (error) {
    console.error("Google Sheets workbook export failed. Trying the existing product tab.", error);
  }

  const params = new URLSearchParams({
    sheet: sheetName,
    tqx: "out:json",
    headers: "1",
  });

  try {
    const response = await fetch(
      `${spreadsheetUrl}/gviz/tq?${params}`,
      {
        cache: "no-store",
      },
    );

    if (!response.ok) {
      throw new Error(`Failed to load products from Google Sheets: ${response.status}`);
    }

    const payload = await response.text();
    const rows = parseGoogleSheetRows(payload);

    const products = rows
      .map((row) => mapSheetRowToProduct(row, sheetName))
      .filter((product): product is Product => product !== null);
    return { products, categoryPaths: [[sheetName]] };
  } catch (error) {
    console.error("Google Sheets product tab failed. Trying the local Excel catalog.", error);
  }

  const excelCatalog = await loadProductsFromExcel();
  const products = excelCatalog?.products ?? [];
  return { products, categoryPaths: products.flatMap((product) => product.categoryPaths ?? []) };
}

export async function getProducts() {
  const catalog = await getProductCatalog();
  return catalog.products;
}

function mergeCatalogProducts(entries: ProductEntry[]) {
  const reservedIds = new Set(entries.map(({ product }) => product.id));
  const byId = new Map<string, ProductEntry>();
  const copies = new Map<string, string>();

  for (const entry of entries) {
    const { product, tab, rowNumber } = entry;
    const identity = entry.explicitId
      ? JSON.stringify([product.id, product.name.toLowerCase(), product.size?.toLowerCase()])
      : undefined;
    const existingId = identity ? copies.get(identity) : undefined;
    const existing = existingId ? byId.get(existingId) : undefined;

    if (existing) {
      const preferred = entry.legacy ? existing : entry;
      const categoryPaths = [...new Map(
        [...(existing.product.categoryPaths ?? []), ...(product.categoryPaths ?? [])]
          .map((path) => [JSON.stringify(path), path]),
      ).values()];
      byId.set(existing.product.id, {
        ...preferred,
        product: { ...preferred.product, id: existing.product.id, categoryPaths },
      });
      continue;
    }

    if (byId.has(product.id)) {
      const baseId = `${tab}:${product.id}`;
      let uniqueId = baseId;
      let suffix = rowNumber;

      while (reservedIds.has(uniqueId) || byId.has(uniqueId)) {
        uniqueId = `${baseId}:${suffix++}`;
      }

      product.id = uniqueId;
    }

    if (identity) copies.set(identity, product.id);
    byId.set(product.id, entry);
  }

  return [...byId.values()].map(({ product }) => product);
}

async function loadGoogleWorkbook(spreadsheetUrl: string): Promise<ProductCatalog> {
  const response = await fetch(`${spreadsheetUrl}/export?format=xlsx`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Failed to export Google Sheets workbook: ${response.status}`);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());

  const configuration = workbook.worksheets.find((sheet) => sheet.name.toLowerCase() === SUBCATEGORIES_TAB);
  const visibleTabs = workbook.worksheets.filter((sheet) => sheet.state === "visible" && sheet !== configuration);
  const visibleNames = new Map(visibleTabs.map((sheet) => [sheet.name.toLowerCase(), sheet.name]));
  const layoutRows = configuration ? readWorksheetRows(configuration, ["category", "subcategory"]) : null;
  const routes = layoutRows?.flatMap(({ record }) => {
    const category = visibleNames.get(record.category?.toLowerCase());
    if (!category) return [];

    return [{
      path: getTabCategoryPath(category, record),
      legacyTags: record.legacy_tags?.toLowerCase().split("|").map((tag) => tag.trim()).filter(Boolean) ?? [],
    }];
  }) ?? [];
  const entries = visibleTabs.flatMap((sheet) => readWorksheetProducts(sheet, sheet.name, routes));

  return {
    products: mergeCatalogProducts(entries),
    categoryPaths: [...routes.map(({ path }) => path), ...visibleTabs.map((sheet) => [sheet.name])],
  };
}

export async function getFeaturedProducts() {
  const products = await getProducts();
  return products.slice(0, 3);
}

export async function getProductImageById(productId: string) {
  const excelCatalog = await loadProductsFromExcel();

  if (!excelCatalog) {
    return null;
  }

  return excelCatalog.images.get(productId) || null;
}

export function getProductsExcelPath() {
  return getExcelFilePath();
}
