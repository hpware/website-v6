import { prefersMarkdown } from "./src/lib/prefersMarkdown";

// Vercel runs this before serving static files. Astro's src/middleware.ts
// handles negotiation for server-rendered routes.
export const config = {
    matcher: [
        "/:locale(en|zh-TW)",
        "/:locale(en|zh-TW)/:page(blog|projects|abuse)",
        "/:locale(en|zh-TW)/project/:slug",
    ],
};

export default function middleware(request: Request) {
    if (request.method !== "GET" && request.method !== "HEAD") return;
    if (!prefersMarkdown(request.headers.get("Accept"))) return;

    const url = new URL(request.url);
    url.pathname = url.pathname.replace(/\/?$/, "/index.md");
    return new Response(null, { status: 307, headers: { Location: url.href, Vary: "Accept" } });
}
