import { z } from "zod";

export const blogFields = z.object({
    title: z.string().trim().min(1),
    description: z.string(),
    tag: z.enum(["homelab", "security", "dev", "life", "food"]).optional(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string().optional(),
    status: z.enum(["draft", "published", "archived"]).default("published"),
    uuid: z.string().optional(),
});

export const foodFields = blogFields.omit({ tag: true }).extend({
    rating: z.number().min(0).max(5).optional(),
    priceRange: z.string().optional(),
    location: z.string().optional(),
});

const link = z.string().transform((line, ctx) => {
    const [label, ...parts] = line.split("|");
    const url = parts.join("|").trim();
    const relative = /^\/(?![\/\\])/.test(url) && !/[\s\\]/.test(url);
    if (!label.trim() || (!relative && (!/^https?:\/\//i.test(url) || !URL.canParse(url)))) {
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
