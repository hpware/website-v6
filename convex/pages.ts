import { ConvexError, v } from "convex/values";
import { query, mutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireAdmin } from "./adminAuth";
import { pageBlock, type PageBlock } from "./schema";

function findBySlug(ctx: QueryCtx, slug: string) {
  return ctx.db
    .query("pages")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .first();
}

/** Mutations need the admin secret and an existing page. */
async function requirePage(ctx: MutationCtx, secret: string, slug: string) {
  requireAdmin(secret);
  const page = await findBySlug(ctx, slug);
  if (!page) throw new ConvexError("Page not found");
  return page;
}

type Link = { label: string; href: string };

// "#content" links scroll to the page body, which v5 already has its own button for.
const linksMarkdown = (links: Link[]) =>
  links
    .filter((link) => link.label.trim() && link.href.trim() && link.href !== "#content")
    .map((link) => `[${link.label}](${link.href})`)
    .join(" · ");

const heading = (level: string, title: string) => title && `${level} ${title}`;

function blockMarkdown(block: PageBlock): string[] {
  switch (block.type) {
    case "hero":
      return [heading("#", block.title), block.subtitle, linksMarkdown(block.links)];
    case "text":
      return [block.markdown];
    case "features":
      return [heading("##", block.title), ...block.items.flatMap((item) => [heading("###", item.title), item.body])];
    case "image":
      return block.src ? [`![${block.alt}](${block.src})`, block.caption && `*${block.caption}*`] : [];
    case "faq":
      return [heading("##", block.title), ...block.items.flatMap((item) => [heading("###", item.question), item.answer])];
    case "cta":
      return [heading("##", block.title), block.body, linksMarkdown(block.links)];
  }
}

/** The blocks as the v5 site's fields: a hero with an image becomes its landing page, the rest one Markdown body. */
function v5Fields(title: string, blocks: PageBlock[]) {
  const [first, ...rest] = blocks;
  const landing = first?.type === "hero" && first.image ? first : null;
  const parts = landing
    ? [landing.title === title ? "" : heading("#", landing.title), landing.subtitle, linksMarkdown(landing.links), ...rest.flatMap(blockMarkdown)]
    : blocks.flatMap(blockMarkdown);
  return {
    page_type: landing ? ("landing" as const) : ("simple" as const),
    markdown_content: parts.filter((part) => part.trim()).join("\n\n"),
    landing_image: landing?.image,
  };
}

// ============ QUERIES ============

export const list = query({
  args: {},
  handler: async (ctx) => await ctx.db.query("pages").order("desc").collect(),
});

export const listPublished = query({
  args: {},
  handler: async (ctx) =>
    await ctx.db
      .query("pages")
      .withIndex("by_status", (q) => q.eq("status", "published"))
      .order("desc")
      .collect(),
});

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => await findBySlug(ctx, args.slug),
});

/** Used by the v5 site. */
export const getPublishedBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const page = await findBySlug(ctx, args.slug);
    return page?.status === "published" ? page : null;
  },
});

/** What the public site can show: published pages, plus archived ones (rendered with a banner). */
export const getPublicBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const page = await findBySlug(ctx, args.slug);
    return page && page.status !== "draft" ? page : null;
  },
});

export const getStats = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("pages").collect();
    return {
      total: all.length,
      published: all.filter((p) => p.status === "published").length,
      drafts: all.filter((p) => p.status === "draft").length,
      archived: all.filter((p) => p.status === "archived").length,
    };
  },
});

// ============ MUTATIONS ============

export const create = mutation({
  args: {
    title: v.string(),
    slug: v.string(),
    blocks: v.array(pageBlock),
    writer: v.string(),
    secret: v.string(),
  },
  handler: async (ctx, { secret, ...args }) => {
    requireAdmin(secret);
    // Slugs are public URLs, so enforce uniqueness before creating a draft.
    if (await findBySlug(ctx, args.slug)) {
      throw new ConvexError("A page with this slug already exists");
    }

    const now = Date.now();
    return await ctx.db.insert("pages", {
      ...args,
      ...v5Fields(args.title, args.blocks),
      status: "draft",
      created_at: now,
      updated_at: now,
    });
  },
});

export const update = mutation({
  args: {
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    blocks: v.array(pageBlock),
    secret: v.string(),
  },
  handler: async (ctx, { slug, secret, description, ...fields }) => {
    const page = await requirePage(ctx, secret, slug);
    await ctx.db.patch(page._id, {
      ...fields,
      ...v5Fields(fields.title, fields.blocks),
      description: description || undefined,
      updated_at: Date.now(),
    });
  },
});

/** draft: hidden, published: live, archived: still online but marked as no longer maintained. */
export const setStatus = mutation({
  args: {
    slug: v.string(),
    status: v.union(v.literal("draft"), v.literal("published"), v.literal("archived")),
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    const page = await requirePage(ctx, args.secret, args.slug);
    await ctx.db.patch(page._id, { status: args.status, updated_at: Date.now() });
  },
});

export const remove = mutation({
  args: { slug: v.string(), secret: v.string() },
  handler: async (ctx, args) => {
    const page = await requirePage(ctx, args.secret, args.slug);
    await ctx.db.delete(page._id);
  },
});
