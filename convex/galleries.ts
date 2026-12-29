import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query, mutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireAdmin } from "./adminAuth";

export function imagesOf(ctx: QueryCtx, galleryId: Id<"galleries">) {
  return ctx.db
    .query("gallery_images")
    .withIndex("by_gallery_sort", (q) => q.eq("gallery_id", galleryId))
    .order("asc")
    .collect();
}

// ============ QUERIES ============

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("galleries")
      .order("desc")
      .collect();
  },
});

// Every gallery with the image to show for it, for the admin panel's list.
export const listWithCovers = query({
  args: {},
  handler: async (ctx) => {
    const galleries = await ctx.db.query("galleries").order("desc").collect();
    return await Promise.all(
      galleries.map(async (gallery) => {
        const firstImage = await ctx.db
          .query("gallery_images")
          .withIndex("by_gallery_sort", (q) => q.eq("gallery_id", gallery._id))
          .order("asc")
          .first();
        return { ...gallery, cover: gallery.index_image ?? firstImage?.image_url };
      }),
    );
  },
});

export const listPublished = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("galleries")
      .withIndex("by_status", (q) => q.eq("status", "published"))
      .order("desc")
      .collect();
  },
});

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("galleries")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
  },
});

export const getImages = query({
  args: { galleryId: v.id("galleries") },
  handler: (ctx, args) => imagesOf(ctx, args.galleryId),
});

export const getBySlugWithImages = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const gallery = await ctx.db
      .query("galleries")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
    
    if (!gallery) return null;

    const images = await imagesOf(ctx, gallery._id);

    return { ...gallery, images };
  },
});

// Published galleries with their images, for the public photo packs pages.
export const listPublishedWithImages = query({
  args: {},
  handler: async (ctx) => {
    const galleries = await ctx.db
      .query("galleries")
      .withIndex("by_status", (q) => q.eq("status", "published"))
      .order("desc")
      .collect();

    return await Promise.all(
      galleries.map(async (gallery) => ({
        ...gallery,
        images: await imagesOf(ctx, gallery._id),
      })),
    );
  },
});

// ============ MUTATIONS ============
// All of these need ADMIN_API_SECRET (see adminAuth.ts).

async function requireGallery(ctx: MutationCtx, secret: string, id: Id<"galleries">) {
  requireAdmin(secret);
  const gallery = await ctx.db.get(id);
  if (!gallery) throw new ConvexError("Gallery not found");
  return gallery;
}

export const create = mutation({
  args: {
    secret: v.string(),
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    index_image: v.optional(v.string()),
  },
  handler: async (ctx, { secret, ...args }) => {
    requireAdmin(secret);
    // Slugs are public URLs, so enforce uniqueness before creating a draft.
    const existing = await ctx.db
      .query("galleries")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
    if (existing) throw new ConvexError("A gallery with this slug already exists");

    const now = Date.now();
    return await ctx.db.insert("galleries", {
      ...args,
      status: "draft",
      created_at: now,
      updated_at: now,
    });
  },
});

export const update = mutation({
  args: {
    secret: v.string(),
    id: v.id("galleries"),
    name: v.string(),
    description: v.optional(v.union(v.string(), v.null())),
    index_image: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, { secret, id, name, description, index_image }) => {
    await requireGallery(ctx, secret, id);
    await ctx.db.patch(id, {
      name,
      ...(description !== undefined && { description: description ?? undefined }),
      ...(index_image !== undefined && { index_image: index_image ?? undefined }),
      updated_at: Date.now(),
    });
  },
});

export const setStatus = mutation({
  args: {
    secret: v.string(),
    id: v.id("galleries"),
    status: v.union(v.literal("draft"), v.literal("published"), v.literal("archived")),
  },
  handler: async (ctx, args) => {
    await requireGallery(ctx, args.secret, args.id);
    await ctx.db.patch(args.id, { status: args.status, updated_at: Date.now() });
  },
});

export const remove = mutation({
  args: { secret: v.string(), id: v.id("galleries") },
  handler: async (ctx, args) => {
    await requireGallery(ctx, args.secret, args.id);
    // Remove child images first so the gallery delete cannot leave orphaned records.
    for (const image of await imagesOf(ctx, args.id)) {
      await ctx.db.delete(image._id);
    }
    await ctx.db.delete(args.id);
  },
});

// ============ IMAGE MUTATIONS ============

const imageFields = {
  name: v.string(),
  description: v.optional(v.string()),
  image_url: v.string(),
};

async function nextImageOrder(ctx: QueryCtx, galleryId: Id<"galleries">) {
  const last = await ctx.db.query("gallery_images")
    .withIndex("by_gallery_sort", (q) => q.eq("gallery_id", galleryId))
    .order("desc")
    .first();
  return (last?.sort_order ?? -1) + 1;
}

export const addImage = mutation({
  args: { secret: v.string(), gallery_id: v.id("galleries"), ...imageFields },
  handler: async (ctx, { secret, ...args }) => {
    await requireGallery(ctx, secret, args.gallery_id);
    const sort_order = await nextImageOrder(ctx, args.gallery_id);
    return await ctx.db.insert("gallery_images", { ...args, sort_order, created_at: Date.now() });
  },
});

// A single transaction keeps a failed submission from leaving a partial batch.
export const addImages = mutation({
  args: { secret: v.string(), gallery_id: v.id("galleries"), photos: v.array(v.object(imageFields)) },
  handler: async (ctx, { secret, gallery_id, photos }) => {
    await requireGallery(ctx, secret, gallery_id);
    const start = await nextImageOrder(ctx, gallery_id);
    for (const [index, photo] of photos.entries()) {
      await ctx.db.insert("gallery_images", {
        ...photo, gallery_id, sort_order: start + index, created_at: Date.now(),
      });
    }
  },
});

export const removeImage = mutation({
  args: { secret: v.string(), id: v.id("gallery_images") },
  handler: async (ctx, args) => {
    requireAdmin(args.secret);
    await ctx.db.delete(args.id);
  },
});

/** Swaps an image with its neighbour (one transaction, so the order never ends up half-changed). */
export const moveImage = mutation({
  args: {
    secret: v.string(),
    id: v.id("gallery_images"),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  handler: async (ctx, args) => {
    requireAdmin(args.secret);
    const image = await ctx.db.get(args.id);
    if (!image) throw new ConvexError("Image not found");
    const galleryId = ctx.db.normalizeId("galleries", image.gallery_id);
    if (!galleryId) throw new ConvexError("Image belongs to a legacy gallery");

    const images = await imagesOf(ctx, galleryId);
    const index = images.findIndex((other) => other._id === image._id);
    const target = args.direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target], images[index]];

    // Renumber 0..n-1 so gaps or duplicate sort_order values get cleaned up too.
    for (const [position, other] of images.entries()) {
      if (other.sort_order !== position) {
        await ctx.db.patch(other._id, { sort_order: position });
      }
    }
  },
});
