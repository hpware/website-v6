import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// A photo's camera info, read from its EXIF when uploading (see src/lib/camera.ts).
export const cameraValidator = v.object({
  make: v.optional(v.string()),
  model: v.optional(v.string()),
  focal_length: v.optional(v.number()), // mm, 35mm-equivalent when the camera records it
  f_number: v.optional(v.number()),
  exposure_time: v.optional(v.number()), // seconds
  iso: v.optional(v.number()),
  lens: v.optional(v.string()),
  taken_at: v.optional(v.string()), // YYYY-MM-DD HH:MM, in the camera's time zone
});

export const pcbFields = {
  title: v.string(),
  description: v.string(),
  host: v.union(v.literal("FTP"), v.literal("R2/S3"), v.literal("GitHub"), v.literal("Copyparty")),
  url: v.string(),
};

export const slideFields = {
  title: v.string(),
  description: v.string(),
  date: v.string(), // YYYY-MM-DD
  url: v.string(),
};

// Matches NameserverInfo in src/lib/technitium.ts.
export const nameserverInfo = v.object({
  version: v.string(),
  upSince: v.string(),
  stats: v.object({
    totalQueries: v.number(),
    totalRefused: v.number(),
    totalServerFailure: v.number(),
    totalClients: v.number(),
    zones: v.number(),
    cachedEntries: v.number(),
  }),
  hours: v.array(v.object({ time: v.string(), total: v.number(), blocked: v.number() })),
  asns: v.optional(v.array(v.object({ asn: v.number(), name: v.string(), queries: v.number() }))),
});

export default defineSchema({
  pcbs: defineTable(pcbFields),
  slides: defineTable(slideFields),
  blog: defineTable({
    title: v.string(),
    slug: v.string(),
    markdown_content: v.string(),
    writer: v.union(
      v.object({
        name: v.string(),
        id: v.optional(v.string()),
      }),
      v.array(v.string()) // Legacy format from PostgreSQL
    ),
    status: v.union(v.literal("draft"), v.literal("published"), v.literal("archived")),
    created_at: v.union(v.number(), v.string()), // Can be number (new) or string (legacy from PostgreSQL)
    updated_at: v.union(v.number(), v.string()), // Can be number (new) or string (legacy from PostgreSQL)
    uuid: v.optional(v.string()), // Legacy field from PostgreSQL migration
  })
    .index("by_slug", ["slug"])
    .index("by_status", ["status"]),

  pages: defineTable({
    slug: v.string(),
    title: v.string(),
    writer: v.union(v.string(), v.array(v.string())), // Can be string (new) or array (legacy from PostgreSQL)
    page_type: v.union(v.literal("landing"), v.literal("simple"), v.literal("info")),
    status: v.union(v.literal("draft"), v.literal("published"), v.literal("archived")),
    markdown_content: v.string(),
    landing_image: v.optional(v.string()),
    created_at: v.union(v.number(), v.string()), // Can be number (new) or string (legacy from PostgreSQL)
    updated_at: v.union(v.number(), v.string()), // Can be number (new) or string (legacy from PostgreSQL)
    uuid: v.optional(v.string()), // Legacy field from PostgreSQL migration
  })
    .index("by_slug", ["slug"])
    .index("by_status", ["status"]),

  galleries: defineTable({
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    index_image: v.optional(v.string()),
    meta_description: v.optional(v.object({ zh: v.string(), en: v.string() })), // AI generated
    // The background job writing it (see photoMeta.ts). Removed once it succeeds.
    meta_job: v.optional(
      v.object({
        status: v.union(v.literal("running"), v.literal("failed")),
        done: v.number(),
        total: v.number(),
        started_at: v.number(),
        error: v.optional(v.string()),
      }),
    ),
    status: v.union(v.literal("draft"), v.literal("published"), v.literal("archived")),
    created_at: v.union(v.number(), v.string()), // Can be number (new) or string (legacy from PostgreSQL)
    updated_at: v.union(v.number(), v.string()), // Can be number (new) or string (legacy from PostgreSQL)
  })
    .index("by_slug", ["slug"])
    .index("by_status", ["status"]),

  gallery_images: defineTable({
    gallery_id: v.union(v.id("galleries"), v.string()), // Can be Convex ID or legacy string ID
    name: v.string(),
    description: v.optional(v.string()),
    image_url: v.string(),
    camera: v.optional(cameraValidator),
    sort_order: v.number(),
    created_at: v.union(v.number(), v.string()), // Can be number (new) or string (legacy from PostgreSQL)
  })
    .index("by_gallery_sort", ["gallery_id", "sort_order"]),

  mdcontent: defineTable({
    slug: v.string(),
    content: v.string(),
    uuid: v.optional(v.string()), // Legacy field from PostgreSQL migration
  }).index("by_slug", ["slug"]),

  comments: defineTable({
    article_id: v.string(),
    clerk_user: v.string(),
    author: v.optional(v.string()),
    comment: v.string(),
    parent_id: v.optional(v.id("comments")),
    created_at: v.number(),
  })
    .index("by_article", ["article_id"])
    .index("by_author", ["clerk_user"])
    .index("by_parent", ["parent_id"]),

  // Passkeys that can sign in to the website's /admin (see convex/adminPasskeys.ts).
  admin_passkeys: defineTable({
    name: v.string(),
    credential_id: v.string(), // base64url
    public_key: v.string(), // base64url
    counter: v.number(),
    transports: v.optional(v.array(v.string())),
    created_at: v.number(),
    last_used_at: v.optional(v.number()),
  }).index("by_credential_id", ["credential_id"]),

  // AI translations of the blog posts / food reviews (src/content), made when a reader asks
  // for one (see convex/translations.ts). One per post and language.
  translations: defineTable({
    collection: v.union(v.literal("blog"), v.literal("food")),
    slug: v.string(),
    locale: v.union(v.literal("en"), v.literal("zh-TW")), // The language it's translated to
    source_hash: v.string(), // Of the post it was translated from, so edits make it stale
    status: v.union(v.literal("running"), v.literal("done"), v.literal("failed")),
    started_at: v.number(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    markdown: v.optional(v.string()),
    error: v.optional(v.string()),
  }).index("by_post", ["collection", "slug", "locale"]),

  // Slop account reports from the public form at /slopblock/submit (see
  // convex/slopReports.ts). "listed" reports are the live list, served at
  // /slopblock/ and /slopblock/ig.txt (with src/data/slopblock/ig.txt's
  // hand-written lines). Admins can also list an account directly.
  slop_reports: defineTable({
    platform: v.string(), // "ig" — more platforms when the list grows
    handle: v.string(),
    reason: v.string(),
    status: v.union(v.literal("pending"), v.literal("listed"), v.literal("dismissed")),
    // When it was marked "listed" — the date shown on /slopblock/.
    listed_at: v.optional(v.number()),
    created_at: v.number(),
  })
    .index("by_platform_handle_status", ["platform", "handle", "status"])
    .index("by_platform_status", ["platform", "status"]),

  // DNS servers shown at /data/nameservers/ (see convex/nameservers.ts). One row per server.
  nameservers: defineTable({
    name: v.string(),
    info: nameserverInfo,
    synced_at: v.number(),
  }).index("by_name", ["name"]),

  todos: defineTable({
    title: v.string(),
    content: v.string(),
    created_at: v.number(),
  }),
});
