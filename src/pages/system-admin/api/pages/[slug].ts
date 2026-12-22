import type { APIRoute } from "astro";
import { api } from "../../../../../convex/_generated/api";
import type { Doc } from "../../../../../convex/_generated/dataModel";
import { convex } from "../../../../lib/convex";
import { blocksProblem, type PageBlock } from "../../../../lib/pageBlocks";
import { adminSecret, errorMessage } from "../../../../lib/admin/utils";

// Convex checks every field against the schema, so the body only needs its shape here.
export type PageRequest =
    | { intent: "save"; title: string; description: string; blocks: PageBlock[] }
    | { intent: "status"; status: Doc<"pages">["status"] }
    | { intent: "delete" };

const statusMutations = {
    published: api.pages.publish,
    draft: api.pages.unpublish,
    archived: api.pages.archive,
};

export const POST: APIRoute = async ({ params, request }) => {
    const slug = params.slug ?? "";
    const secret = adminSecret();
    try {
        const body: PageRequest = await request.json();
        switch (body.intent) {
            case "save":
                if (!body.title.trim()) throw new Error("The page needs a title.");
                const problem = blocksProblem(body.blocks);
                if (problem) throw new Error(problem);
                await convex.mutation(api.pages.saveBlocks, {
                    secret,
                    slug,
                    title: body.title.trim(),
                    description: body.description.trim(),
                    blocks: body.blocks,
                });
                break;
            case "status":
                await convex.mutation(statusMutations[body.status], { secret, slug });
                break;
            case "delete":
                await convex.mutation(api.pages.remove, { secret, slug });
                break;
            default:
                throw new Error("Unknown intent.");
        }
        return Response.json({ ok: true });
    } catch (error) {
        return Response.json({ error: errorMessage(error) }, { status: 400 });
    }
};
