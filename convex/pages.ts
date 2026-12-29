import { ConvexError, v } from "convex/values";
import { query, mutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireAdmin } from "./adminAuth";
import { pageBlock, type PageBlock } from "./schema";

const pageType = v.union(v.literal("landing"), v.literal("simple"), v.literal("info"));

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

// Written into Markdown so text can't end the link or image early: a "]" in a label or a ")"
// in a URL would otherwise let the rest become Markdown of its own, like a javascript: link.
const markdownText = (text: string) => text.replace(/[\\[\]]/g, "\\$&");
const markdownUrl = (url: string) =>
  url.trim().replace(/[()<>\s]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
const markdownImage = (alt: string, src: string) => `![${markdownText(alt)}](${markdownUrl(src)})`;

// "#content" links scroll to the page body, which v5 already has its own button for.
const linksMarkdown = (links: Link[]) =>
  links
    .filter((link) => link.label.trim() && link.href.trim() && link.href !== "#content")
    .map((link) => `[${markdownText(link.label)}](${markdownUrl(link.href)})`)
    .join(" · ");

const heading = (level: string, title: string) => title && `${level} ${title}`;

function blockMarkdown(block: PageBlock): string[] {
  switch (block.type) {
    case "hero":
      return [
        heading("#", block.title),
        block.image && markdownImage(block.title, block.image),
        block.subtitle,
        linksMarkdown(block.links),
      ];
    case "text":
      return [block.markdown];
    case "features":
      return [heading("##", block.title), ...block.items.flatMap((item) => [heading("###", item.title), item.body])];
    case "image":
      return block.src ? [markdownImage(block.alt, block.src), block.caption && `*${block.caption}*`] : [];
    case "faq":
      return [heading("##", block.title), ...block.items.flatMap((item) => [heading("###", item.question), item.answer])];
    case "cta":
      return [heading("##", block.title), block.body, linksMarkdown(block.links)];
  }
}

/**
 * The blocks as the v5 site's fields: a hero with an image becomes its landing page, the rest one
 * Markdown body. An older "info" page stays "info" unless it becomes a landing page.
 */
function v5Fields(title: string, blocks: PageBlock[], was?: Doc<"pages">["page_type"]) {
  const [first, ...rest] = blocks;
  const landing = first?.type === "hero" && first.image ? first : null;
  const parts = landing
    ? [landing.title === title ? "" : heading("#", landing.title), landing.subtitle, linksMarkdown(landing.links), ...rest.flatMap(blockMarkdown)]
    : blocks.flatMap(blockMarkdown);
  return {
    page_type: landing ? ("landing" as const) : was === "info" ? ("info" as const) : ("simple" as const),
    markdown_content: parts.filter((part) => part.trim()).join("\n\n"),
    landing_image: landing?.image,
  };
}

// ============ QUERIES ============

/** Unpublished edits stay out of the queries anyone can call. The admin reads them with the secret. */
function live(page: Doc<"pages">): Omit<Doc<"pages">, "draft"> {
  const { draft: _, ...rest } = page;
  return rest;
}

export const list = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query("pages").order("desc").collect()).map(live),
});

export const listWithDrafts = query({
  args: { secret: v.string() },
  handler: async (ctx, args) => {
    requireAdmin(args.secret);
    return await ctx.db.query("pages").order("desc").collect();
  },
});

export const listPublished = query({
  args: {},
  handler: async (ctx) =>
    await ctx.db
      .query("pages")
      .withIndex("by_status", (q) => q.eq("status", "published"))
      .order("desc")
      .collect()
      .then((pages) => pages.map(live)),
});

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const page = await findBySlug(ctx, args.slug);
    return page && live(page);
  },
});

export const getWithDraft = query({
  args: { slug: v.string(), secret: v.string() },
  handler: async (ctx, args) => {
    requireAdmin(args.secret);
    return await findBySlug(ctx, args.slug);
  },
});

/** Used by the v5 site. */
export const getPublishedBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const page = await findBySlug(ctx, args.slug);
    return page?.status === "published" ? live(page) : null;
  },
});

/** What the public site can show: published pages, plus archived ones (rendered with a banner). */
export const getPublicBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const page = await findBySlug(ctx, args.slug);
    return page && page.status !== "draft" ? live(page) : null;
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
// create / update / publish / unpublish / archive keep their v5-field arguments, so older
// admin builds keep working against these functions. The block editor uses createWithBlocks, saveDraft,
// publishChanges and discardDraft.

async function insertDraft(ctx: MutationCtx, page: Omit<Doc<"pages">, "_id" | "_creationTime" | "status" | "created_at" | "updated_at">) {
  // /system-admin/pages/new is the new-page form, so a page there could never be opened.
  if (page.slug === "new") throw new ConvexError("The URL /pages/new/ is reserved. Pick another one.");
  // Slugs are public URLs, so enforce uniqueness before creating a draft.
  if (await findBySlug(ctx, page.slug)) {
    throw new ConvexError("A page with this slug already exists");
  }
  const now = Date.now();
  return await ctx.db.insert("pages", { ...page, status: "draft", created_at: now, updated_at: now });
}

export const create = mutation({
  args: {
    title: v.string(),
    slug: v.string(),
    page_type: pageType,
    markdown_content: v.string(),
    landing_image: v.optional(v.string()),
    writer: v.string(),
    secret: v.string(),
  },
  handler: async (ctx, { secret, ...page }) => {
    requireAdmin(secret);
    return await insertDraft(ctx, page);
  },
});

export const createWithBlocks = mutation({
  args: {
    title: v.string(),
    slug: v.string(),
    blocks: v.array(pageBlock),
    writer: v.string(),
    secret: v.string(),
  },
  handler: async (ctx, { secret, ...page }) => {
    requireAdmin(secret);
    return await insertDraft(ctx, { ...page, ...v5Fields(page.title, page.blocks) });
  },
});

/** Edits the v5 fields directly, so the blocks and any draft based on them no longer apply and are dropped. */
export const update = mutation({
  args: {
    slug: v.string(),
    title: v.string(),
    page_type: pageType,
    markdown_content: v.string(),
    landing_image: v.optional(v.string()),
    secret: v.string(),
  },
  handler: async (ctx, { slug, secret, ...fields }) => {
    const page = await requirePage(ctx, secret, slug);
    await ctx.db.patch(page._id, {
      ...fields,
      blocks: undefined,
      draft: undefined,
      revision: (page.revision ?? 0) + 1,
      updated_at: Date.now(),
    });
  },
});

const content = {
  title: v.string(),
  description: v.string(),
  blocks: v.array(pageBlock),
};

/** The editor sends the revision it's working from, so two tabs can't overwrite each other. */
function nextRevision(page: Doc<"pages">, base: number) {
  if ((page.revision ?? 0) !== base) {
    throw new ConvexError("This page was changed somewhere else. Reload to get the latest version.");
  }
  return base + 1;
}

/** Saves edits without touching the live page. Returns the new revision. */
export const saveDraft = mutation({
  args: { slug: v.string(), ...content, base: v.number(), secret: v.string() },
  handler: async (ctx, { slug, secret, base, ...draft }) => {
    const page = await requirePage(ctx, secret, slug);
    const revision = nextRevision(page, base);
    await ctx.db.patch(page._id, { draft: { ...draft, edited_at: Date.now() }, revision });
    return revision;
  },
});

/** Makes these edits the live page. Archived pages stay archived, everything else goes live. */
export const publishChanges = mutation({
  args: { slug: v.string(), ...content, base: v.number(), secret: v.string() },
  handler: async (ctx, { slug, secret, base, description, ...fields }) => {
    const page = await requirePage(ctx, secret, slug);
    const revision = nextRevision(page, base);
    const status = page.status === "archived" ? ("archived" as const) : ("published" as const);
    await ctx.db.patch(page._id, {
      ...fields,
      ...v5Fields(fields.title, fields.blocks, page.page_type),
      description: description || undefined,
      draft: undefined,
      revision,
      status,
      updated_at: Date.now(),
    });
    return { revision, status };
  },
});

export const discardDraft = mutation({
  args: { slug: v.string(), base: v.number(), secret: v.string() },
  handler: async (ctx, { slug, secret, base }) => {
    const page = await requirePage(ctx, secret, slug);
    const revision = nextRevision(page, base);
    await ctx.db.patch(page._id, { draft: undefined, revision });
    return revision;
  },
});

export const publish = mutation({
  args: { slug: v.string(), secret: v.string() },
  handler: async (ctx, args) => {
    const page = await requirePage(ctx, args.secret, args.slug);
    await ctx.db.patch(page._id, { status: "published", updated_at: Date.now() });
  },
});

export const unpublish = mutation({
  args: { slug: v.string(), secret: v.string() },
  handler: async (ctx, args) => {
    const page = await requirePage(ctx, args.secret, args.slug);
    await ctx.db.patch(page._id, { status: "draft", updated_at: Date.now() });
  },
});

/** Keeps the page online but marks it as no longer maintained. */
export const archive = mutation({
  args: { slug: v.string(), secret: v.string() },
  handler: async (ctx, args) => {
    const page = await requirePage(ctx, args.secret, args.slug);
    await ctx.db.patch(page._id, { status: "archived", updated_at: Date.now() });
  },
});

export const remove = mutation({
  args: { slug: v.string(), secret: v.string() },
  handler: async (ctx, args) => {
    const page = await requirePage(ctx, args.secret, args.slug);
    await ctx.db.delete(page._id);
  },
});
