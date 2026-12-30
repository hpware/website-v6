import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { requireAdmin } from "./adminAuth";
import { nameserverInfo } from "./schema";
import { getNameservers, type NameserverInfo } from "../src/lib/technitium";

// Technitium DNS servers for the public page at /data/nameservers/. Data gets here two ways:
// - pull: the cron in crons.ts reads the servers in TECHNITIUM_SERVERS (Convex env), as JSON:
//   [{"name":"ns1","url":"https://dns.example.com","token":"..."}]
//   Names are public. The URLs have to be reachable from Convex, over HTTPS. Create each token
//   for a separate user whose only permission is Dashboard: View. Needs Technitium v15+.
// - push: a service posts to the site's /api/nameservers/sync, which calls sync. For servers
//   that aren't reachable from the internet.

async function saveServer(ctx: MutationCtx, name: string, info: NameserverInfo) {
  const row = { name, info, synced_at: Date.now() };
  const existing = await ctx.db
    .query("nameservers")
    .withIndex("by_name", (q) => q.eq("name", name))
    .unique();
  if (existing) await ctx.db.replace(existing._id, row);
  else await ctx.db.insert("nameservers", row);
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const servers = await ctx.db.query("nameservers").withIndex("by_name").take(50);
    return servers.map(({ name, info, synced_at }) => ({ name, info, synced_at }));
  },
});

export const sync = mutation({
  args: { secret: v.string(), name: v.string(), info: nameserverInfo },
  handler: async (ctx, { secret, name, info }) => {
    requireAdmin(secret);
    await saveServer(ctx, name, info);
  },
});

export const save = internalMutation({
  args: { name: v.string(), info: nameserverInfo },
  handler: async (ctx, { name, info }) => {
    await saveServer(ctx, name, info);
  },
});

export const pull = internalAction({
  args: {},
  handler: async (ctx) => {
    // A server that can't be read keeps its last data, and the page marks it as out of date.
    for (const { name, info } of await getNameservers(process.env.TECHNITIUM_SERVERS)) {
      if (info) await ctx.runMutation(internal.nameservers.save, { name, info });
    }
  },
});
