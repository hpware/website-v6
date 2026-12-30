import type { APIRoute } from "astro";
import { createHash, timingSafeEqual } from "node:crypto";
import { NAMESERVER_SYNC_TOKEN } from "astro:env/server";
import { api } from "../../../../convex/_generated/api";
import { adminSecret } from "../../../lib/admin/utils";
import { convex } from "../../../lib/convex";
import { parseSync } from "../../../lib/technitium";

export const prerender = false;

// POST /api/nameservers/sync   Authorization: Bearer <NAMESERVER_SYNC_TOKEN>
// { name, info: { version, upSince, stats: {...}, hours: [{ time, total, blocked }] } }
// Adds or replaces one DNS server on /data/nameservers/. See NameserverInfo in
// src/lib/technitium.ts for the fields, and scripts/sync-nameservers.mjs for a client.

const digest = (value: string) => createHash("sha256").update(value).digest();

function authorized(request: Request) {
    const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!NAMESERVER_SYNC_TOKEN || !token) return false;
    return timingSafeEqual(digest(token), digest(NAMESERVER_SYNC_TOKEN));
}

const reply = (body: object, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const POST: APIRoute = async ({ request }) => {
    if (!authorized(request)) return reply({ error: "Unauthorized" }, 401);

    const server = parseSync(await request.json().catch(() => null));
    if (!server) return reply({ error: "Invalid nameserver data." }, 400);

    try {
        await convex.mutation(api.nameservers.sync, { secret: adminSecret(), ...server });
        return reply({ ok: true });
    } catch (error) {
        console.error("Saving nameserver data failed:", error);
        return reply({ error: "Saving failed." }, 500);
    }
};
