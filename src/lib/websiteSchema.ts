import * as z from "zod";

const postDate = z.union([z.date(), z.iso.date(), z.iso.datetime({ offset: true })]).pipe(z.coerce.date());

export const blogFields = z.object({
    title: z.string().trim().min(1),
    description: z.string(),
    tag: z.enum(["homelab", "security", "dev", "life", "food"]).optional(),
    pubDate: postDate,
    updatedDate: postDate.optional(),
    author: z.string().optional(),
    status: z.enum(["draft", "published", "archived"]).default("published"),
    uuid: z.string().optional(),
});

export const foodFields = blogFields.omit({ tag: true }).extend({
    rating: z.number().min(0).max(5).optional(),
    priceRange: z.string().optional(),
    location: z.string().optional(),
});

function validWebUrl(url: string) {
    if (!/^https?:\/\//i.test(url)) return false;
    try { new URL(url); return true; } catch { return false; }
}

const link = z.string().transform((line, ctx) => {
    const [label, ...parts] = line.split("|");
    const url = parts.join("|").trim();
    const relative = /^\/(?![\/\\])/.test(url) && !/[\s\\]/.test(url);
    if (!label.trim() || (!relative && !validWebUrl(url))) {
        ctx.addIssue({ code: "custom", message: "Use Label | https://example.com" });
        return z.NEVER;
    }
    return { label: label.trim(), url };
});

export const contributionFields = z.object({
    title: z.string().trim().min(1),
    order: z.number().default(0),
    anchor: z.string().regex(/^[a-z0-9_-]+$/).optional(),
    categories: z.array(z.string()).default([]),
    links: z.array(link).default([]),
    isUnmaintained: z.boolean().default(false),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
});

export const achievementFields = z.object({
    title: z.string().trim().min(1),
    year: z.coerce.number().int().min(1000).max(9999),
    icon: z.enum(["scroll", "award", "flag", "building", "trophy", "code", "graduation"]).default("award"),
    order: z.number().default(0),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
});

export const websiteSchemas = {
    Blog: blogFields, Food: foodFields, Contributions: contributionFields, Achievements: achievementFields,
};
