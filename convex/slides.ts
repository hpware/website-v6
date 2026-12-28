import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./adminAuth";
import { slideFields } from "./schema";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const slides = await ctx.db.query("slides").collect();
    return slides.sort((a, b) => b.date.localeCompare(a.date));
  },
});

export const save = mutation({
  args: { secret: v.string(), id: v.optional(v.id("slides")), ...slideFields },
  handler: async (ctx, { secret, id, title, description, date, url }) => {
    requireAdmin(secret);
    if (!title.trim()) throw new ConvexError("Enter a title.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
      throw new ConvexError("Enter a valid date.");
    }
    if (!/^https?:\/\//.test(url) || !URL.canParse(url)) {
      throw new ConvexError("Enter a valid public URL.");
    }
    const slide = { title: title.trim(), description: description.trim(), date, url };
    if (id) await ctx.db.replace(id, slide);
    else await ctx.db.insert("slides", slide);
  },
});

export const remove = mutation({
  args: { secret: v.string(), id: v.id("slides") },
  handler: async (ctx, { secret, id }) => {
    requireAdmin(secret);
    await ctx.db.delete(id);
  },
});
