import type { APIRoute } from "astro";
import { getEntry } from "astro:content";
import { ADMIN_API_SECRET } from "astro:env/server";
import { ConvexError } from "convex/values";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { convex } from "../../lib/convex";
import { commentAuth } from "../../lib/commentAuth";

async function viewer(request: Request) {
    if (!commentAuth || !ADMIN_API_SECRET) return null;
    const session = await commentAuth.api.getSession({ headers: request.headers });
    return session?.user.githubId ? session.user : null;
}

export const GET: APIRoute = async ({ request, url }) => {
    const post = await getEntry("blog", url.searchParams.get("slug") ?? "");
    if (post?.data.status !== "published") return new Response(null, { status: 404 });
    const [user, result] = await Promise.all([
        viewer(request),
        convex.query(api.comments.page, {
            slug: post.id,
            paginationOpts: { numItems: 20, cursor: url.searchParams.get("cursor") },
        }),
    ]);
    return Response.json({
        enabled: Boolean(commentAuth && ADMIN_API_SECRET),
        viewer: user?.name,
        cursor: result.isDone ? null : result.continueCursor,
        comments: result.page.map(row => ({
            id: row._id, text: row.comment, quote: row.quote, parentId: row.parent_id, author: row.author,
            time: row.created_at, mine: !!user && row.clerk_user === "github:" + user.githubId,
        })),
    }, { headers: { "Cache-Control": "private, no-store" } });
};

export const POST: APIRoute = async ({ request, url }) => {
    if (request.headers.get("origin") !== url.origin ||
        request.headers.get("content-type") !== "application/json") {
        return new Response(null, { status: 403 });
    }
    const user = await viewer(request);
    if (!user || !ADMIN_API_SECRET) return new Response(null, { status: 401 });
    const reader = { secret: ADMIN_API_SECRET, githubId: user.githubId };
    const body = await request.json().catch(() => null);
    try {
        if (body?.action === "delete" && typeof body.id === "string") {
            await convex.mutation(api.comments.deleteOwn, { ...reader, id: body.id as Id<"comments"> });
        } else if (body?.action === "post" && typeof body.slug === "string" &&
            typeof body.text === "string" && body.text.trim() && body.text.length <= 2000) {
            if (body.parentId !== undefined && typeof body.parentId !== "string") return new Response(null, { status: 400 });
            const post = await getEntry("blog", body.slug);
            if (post?.data.status !== "published") return new Response(null, { status: 404 });
            await convex.mutation(api.comments.post, {
                ...reader, slug: post.id, author: user.name, comment: body.text,
                parent_id: body.parentId,
            });
        } else {
            return new Response(null, { status: 400 });
        }
        return new Response(null, { status: 204 });
    } catch (error) {
        const data = error instanceof ConvexError && error.data;
        return new Response(null, { status: data === "Too fast" ? 429 : data === "Unauthorized" ? 403 : 500 });
    }
};
