export const CATALOGUE_CACHE_TAGS = {
  home: "catalogue-home",
  work: "catalogue-work",
  research: "catalogue-research",
  lab: "catalogue-lab",
  blog: "catalogue-blog",
} as const;

export type CatalogueCacheTag =
  (typeof CATALOGUE_CACHE_TAGS)[keyof typeof CATALOGUE_CACHE_TAGS];

export const ALL_CATALOGUE_CACHE_TAGS: ReadonlySet<string> = new Set(
  Object.values(CATALOGUE_CACHE_TAGS),
);

/**
 * Invalidate only the specified public catalogue pages from Vercel's CDN cache.
 * Called strictly after an admin saves, toggles, deletes, or reorders items.
 */
export async function revalidateCatalogue(
  supabase: any,
  tags: CatalogueCacheTag[],
): Promise<boolean> {
  if (!tags.length || typeof window === "undefined") return false;
  try {
    const { data, error } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (error || !token) return false;
    const response = await fetch("/api/admin/catalogue/revalidate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ tags }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
