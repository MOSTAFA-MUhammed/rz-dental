export type CategoryRoute = {
  path: string[];
  legacyTags: string[];
};

export function getLegacyCategoryPaths(tags: string[], routes: CategoryRoute[]) {
  return tags.map((tag) => {
    const key = tag.toLowerCase();
    const alias = routes.find((route) => route.legacyTags.includes(key));
    if (alias) return alias.path;

    const matches = routes.filter(({ path }) => path.at(-1)?.toLowerCase() === key);
    return matches.find(({ path }) => path.length === 1)?.path ??
      (matches.length === 1 ? matches[0].path : [tag]);
  });
}

export function getTabCategoryPath(tab: string, row: Record<string, string>) {
  const year = row.year?.match(/^[1-5]$/);
  const subcategory = row.specialty || (year ? `Year ${year[0]}` : row.year) || row.subcategory;
  const child = row.specialty ? row.subcategory || row.child : row.university || row.child;

  return subcategory ? [tab, subcategory, ...(child ? [child] : [])] : [tab];
}
