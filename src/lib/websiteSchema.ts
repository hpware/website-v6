import { z } from "zod";

export const blogFields = z.object({
    title: z.string().min(1),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string().optional(),
    status: z.enum(["draft", "published", "archived"]).default("published"),
    uuid: z.string().optional(),
});

const link = z.string().transform((line, ctx) => {
    const [label, ...parts] = line.split("|");
    const url = parts.join("|").trim();
    if (!label.trim() || !/^https?:\/\//i.test(url) || !URL.canParse(url)) {
        ctx.addIssue({ code: "custom", message: "Use Label | https://example.com" });
        return z.NEVER;
    }
    return { label: label.trim(), url };
});

export const contributionFields = z.object({
    title: z.string().min(1),
    order: z.number().default(0),
    anchor: z.string().regex(/^[a-z0-9_-]+$/).optional(),
    categories: z.array(z.string()).default([]),
    links: z.array(link).default([]),
    isUnmaintained: z.boolean().default(false),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
});
