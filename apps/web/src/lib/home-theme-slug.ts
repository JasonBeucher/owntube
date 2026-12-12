/**
 * Stable short id of a home theme from its name or from the id the LLM gave:
 * lowercase ASCII words joined by dashes ("Jeux vidéo" → "jeux-video").
 */
export function slugifyThemeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** First free slug: `base`, then `base-2`, `base-3`… */
export function uniqueThemeSlug(
  base: string,
  taken: ReadonlySet<string>,
): string {
  const root = base || "theme";
  if (!taken.has(root)) return root;
  let index = 2;
  while (taken.has(`${root}-${index}`)) index++;
  return `${root}-${index}`;
}
