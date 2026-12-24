import type { APIRoute } from "astro";
import { dangerouslyDeleteByTag } from "@vercel/functions";
import {
  authorizeAdminRequest,
  jsonResponse,
} from "../../../../lib/admin/serverAuth";
import { ALL_CATALOGUE_CACHE_TAGS } from "../../../../lib/catalogueCache";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (request.headers.get("Sec-Fetch-Site") === "cross-site") {
    return jsonResponse({ error: "Cross-site publishing is not allowed." }, 403);
  }

  try {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    const body = await request.json().catch(() => ({}));
    const requested: unknown[] = Array.isArray(body?.tags) ? body.tags : [];
    const tags = [...new Set(
      requested
        .filter((value): value is string => typeof value === "string")
        .filter((tag) => ALL_CATALOGUE_CACHE_TAGS.has(tag)),
    )];

    if (!tags.length) {
      return jsonResponse({ error: "No valid catalogue cache tags provided." }, 400);
    }

    await Promise.all(
      tags.map((tag) =>
        dangerouslyDeleteByTag(tag, { revalidationDeadlineSeconds: 0 }),
      ),
    );

    return jsonResponse({ refreshed: true, tags });
  } catch (error) {
    console.error("[catalogue] Cache refresh failed:", error);
    return jsonResponse({ error: "Could not refresh catalogue pages." }, 502);
  }
};
