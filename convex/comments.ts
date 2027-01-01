import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireAdmin } from "./adminAuth";

function thread(ctx: QueryCtx, slug: string) {
  return ctx.db.query("comments")
    .withIndex("by_article", q => q.eq("article_id", slug))
    .order("desc");
}

// v5 uses the URL slug and expects an array, including replies.
export const listByArticle = query({
  args: { article_id: v.string() },
  handler: (ctx, args) => thread(ctx, args.article_id).collect(),
});

export const page = query({
  args: { slug: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const result = await thread(ctx, args.slug).paginate(args.paginationOpts);
    // A reply can be on a different page from its parent.
    const page = await Promise.all(result.page.map(async row => {
      const parent = row.parent_id ? await ctx.db.get(row.parent_id) : null;
      const quote = parent?.article_id === row.article_id ? parent.comment.slice(0, 120) : null;
      return { ...row, quote };
    }));
    return { ...result, page };
  },
});

async function checkComment(ctx: MutationCtx, owner: string, text: string) {
  const comment = text.trim();
  if (!comment || comment.length > 2000) throw new ConvexError("Invalid comment");
  const latest = await ctx.db.query("comments")
    .withIndex("by_author", q => q.eq("clerk_user", owner))
    .order("desc").first();
  if (latest && Date.now() - latest._creationTime < 10000) {
    throw new ConvexError("Too fast");
  }
  return comment;
}

// v5's plain ConvexProvider sends no session. Treat its client-provided IDs
// as unverified and keep them separate from server-verified GitHub identities.
export const create = mutation({
  args: {
    article_id: v.string(), clerk_user: v.string(), comment: v.string(),
    parent_id: v.optional(v.id("comments")),
  },
  handler: async (ctx, args) => {
    if (!/^user_[a-zA-Z0-9]{1,100}$/.test(args.clerk_user) || !args.article_id || args.article_id.length > 256) {
      throw new ConvexError("Invalid comment");
    }
    if (args.parent_id && (await ctx.db.get(args.parent_id))?.article_id !== args.article_id) {
      throw new ConvexError("Invalid parent");
    }
    const comment = await checkComment(ctx, args.clerk_user, args.comment);
    return ctx.db.insert("comments", { ...args, comment, created_at: Date.now() });
  },
});

export const remove = mutation({
  args: { id: v.id("comments") },
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id);
    if (!row?.clerk_user.startsWith("user_")) throw new ConvexError("Unauthorized");
    await ctx.db.delete(id);
  },
});

// Astro verifies the Better Auth session. Namespace the stable provider ID in
// the existing owner column so both clients read the same documents.
const reader = { secret: v.string(), githubId: v.string() };

export const post = mutation({
  args: {
    ...reader, slug: v.string(), author: v.string(), comment: v.string(),
    parent_id: v.optional(v.id("comments")),
  },
  handler: async (ctx, args) => {
    requireAdmin(args.secret);
    if (args.parent_id) {
      const parent = await ctx.db.get(args.parent_id);
      if (!parent || parent.article_id !== args.slug || parent.parent_id) {
        throw new ConvexError("Invalid parent");
      }
    }
    const owner = "github:" + args.githubId;
    const comment = await checkComment(ctx, owner, args.comment);
    return ctx.db.insert("comments", {
      article_id: args.slug,
      clerk_user: owner,
      author: args.author,
      parent_id: args.parent_id,
      comment,
      created_at: Date.now(),
    });
  },
});

export const deleteOwn = mutation({
  args: { ...reader, id: v.id("comments") },
  handler: async (ctx, args) => {
    requireAdmin(args.secret);
    if ((await ctx.db.get(args.id))?.clerk_user !== "github:" + args.githubId) {
      throw new ConvexError("Unauthorized");
    }
    await ctx.db.delete(args.id);
  },
});
