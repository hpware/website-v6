import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./adminAuth";
import { pcbFields } from "./schema";

export const list = query({
  args: {},
  handler: (ctx) => ctx.db.query("pcbs").order("desc").collect(),
});

export const save = mutation({
  args: { secret: v.string(), id: v.optional(v.id("pcbs")), ...pcbFields },
  handler: async (ctx, { secret, id, title, description, host, url }) => {
    requireAdmin(secret);
    if (!title.trim()) throw new ConvexError("Enter a board name.");
    let link: URL;
    try {
      link = new URL(url);
    } catch {
      throw new ConvexError("Enter a valid public URL.");
    }
    const web = link.protocol === "https:" || link.protocol === "http:";
    const ftp = host === "FTP" && link.protocol === "ftp:";
    if (link.username || link.password || (!web && !ftp)) {
      throw new ConvexError("Enter a public web link without credentials. FTP also accepts ftp:// links.");
    }
    const board = { title: title.trim(), description: description.trim(), host, url: link.href };
    if (id) await ctx.db.replace(id, board);
    else await ctx.db.insert("pcbs", board);
  },
});

export const remove = mutation({
  args: { secret: v.string(), id: v.id("pcbs") },
  handler: async (ctx, { secret, id }) => {
    requireAdmin(secret);
    await ctx.db.delete(id);
  },
});
