import type { APIRoute } from "astro";
import { api } from "../../../../../convex/_generated/api";
import { convex } from "../../../../lib/convex";
import { blocksProblem, type PageBlock } from "../../../../lib/pageBlocks";
import { adminSecret, errorMessage } from "../../../../lib/admin/utils";

export type PageContent = { title: string; description: string; blocks: PageBlock[] };

// Convex checks every field against the schema, so the body only needs its shape here.
// base: the page revision the editor is working from.
export type PageRequest =
    | ({ intent: "save" | "publish"; base: number } & PageContent)
    | { intent: "discard"; base: number }
    | { intent: "unpublish" | "archive" | "republish" | "delete" };

export type PageResponse = { base?: number; status?: "published" | "archived" };

export const POST: APIRoute = async ({ params, request }) => {
    const slug = params.slug ?? "";
    const secret = adminSecret();
    try {
        const body: PageRequest = await request.json();
        let result: PageResponse = {};
        switch (body.intent) {
            case "save": {
                const { intent: _, ...draft } = body;
                result.base = await convex.mutation(api.pages.saveDraft, { secret, slug, ...draft });
                break;
            }
            case "publish": {
                const { intent: _, ...page } = body;
                if (!page.title.trim()) throw new Error("The page needs a title.");
                const problem = blocksProblem(page.blocks);
                if (problem) throw new Error(problem);
                const published = await convex.mutation(api.pages.publishChanges, {
                    ...page,
                    secret,
                    slug,
                    title: page.title.trim(),
                    description: page.description.trim(),
                });
                result = { base: published.revision, status: published.status };
                break;
            }
            case "discard":
                result.base = await convex.mutation(api.pages.discardDraft, { secret, slug, base: body.base });
                break;
            case "unpublish":
                await convex.mutation(api.pages.unpublish, { secret, slug });
                break;
            case "archive":
                await convex.mutation(api.pages.archive, { secret, slug });
                break;
            case "republish":
                await convex.mutation(api.pages.publish, { secret, slug });
                break;
            case "delete":
                await convex.mutation(api.pages.remove, { secret, slug });
                break;
            default:
                throw new Error("Unknown intent.");
        }
        return Response.json(result);
    } catch (error) {
        return Response.json({ error: errorMessage(error) }, { status: 400 });
    }
};
