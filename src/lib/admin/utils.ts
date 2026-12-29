import type { APIContext, APIRoute } from "astro";
import { ConvexError } from "convex/values";
import { ADMIN_API_SECRET } from "astro:env/server";

/** The secret admin-only Convex functions expect (see convex/adminAuth.ts). */
export function adminSecret() {
    if (!ADMIN_API_SECRET) throw new Error("ADMIN_API_SECRET is not set.");
    return ADMIN_API_SECRET;
}

/** A readable message for errors thrown by Convex functions or our own checks. */
export function errorMessage(error: unknown) {
    if (error instanceof ConvexError && typeof error.data === "string") {
        return error.data;
    }
    return error instanceof Error ? error.message : String(error);
}

export function jsonRoute(handler: (context: APIContext) => Promise<unknown>): APIRoute {
    return async (context) => {
        try {
            return Response.json(await handler(context));
        } catch (error) {
            return Response.json({ error: errorMessage(error) }, { status: 400 });
        }
    };
}

// Admin dates are shown in the owner's timezone (Asia/Taipei), not UTC — a
// UTC ISO date would read as "yesterday" for anything before 08:00 local.
// "en-CA" formats as YYYY-MM-DD.
const ADMIN_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" });

/** Formats created_at / updated_at, which are timestamps or legacy date strings. */
export function formatDate(value: number | string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : ADMIN_DATE.format(date);
}

export function rawText(form: FormData, name: string) {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
}

export function text(form: FormData, name: string) {
    return rawText(form, name).trim();
}

/** Like text(), but undefined when empty (for optional Convex fields). */
export function optionalText(form: FormData, name: string) {
    return text(form, name) || undefined;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function requireSlug(slug: string) {
    if (slug === "new") throw new Error("The slug “new” is reserved for the creation form.");
    if (!SLUG.test(slug)) {
        throw new Error("Slugs can only use lowercase letters, numbers and dashes.");
    }
    return slug;
}

export function requireHttpUrl(value: string, label: string) {
    try {
        const { protocol } = new URL(value);
        if (protocol === "http:" || protocol === "https:") return value;
    } catch {
        // fall through to the error below
    }
    throw new Error(`${label} must be an http(s) URL.`);
}

export function readPhotoPackForm(form: FormData) {
    const name = text(form, "name");
    if (!name) throw new Error("Give the pack a name.");
    const index_image = optionalText(form, "index_image");
    if (index_image) requireHttpUrl(index_image, "Cover image");
    return { name, description: optionalText(form, "description"), index_image };
}
