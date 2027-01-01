// Keeps pages in memory for five minutes, so the client router can open them without
// waiting for the network. Astro's own prefetch relies on the HTTP cache, which
// can't reuse these pages: they vary by Accept, and the CDN's copies arrive expired.
import type { TransitionBeforePreparationEvent } from "astro:transitions/client";

const LIFETIME = 5 * 60_000;
const pages = new Map<string, { time: number; html: Promise<string | null> }>();

function pageUrl(href: string): string {
    const url = new URL(href);
    url.hash = "";
    return url.href;
}

function fresh(url: string) {
    const page = pages.get(url);
    return page && Date.now() - page.time < LIFETIME ? page : undefined;
}

async function fetchHtml(url: string, priority: RequestPriority): Promise<string | null> {
    try {
        const response = await fetch(url, { priority });
        // Leave redirects, errors and other files to the router.
        const usable = response.ok && !response.redirected &&
            response.headers.get("content-type")?.startsWith("text/html");
        return usable ? await response.text() : null;
    } catch {
        return null;
    }
}

// A client-side swap keeps the initial document's CSP. Server islands on
// the home and projects pages need their destination's unique script hashes.
const needsDocument = (path: string) => /^\/(en|zh-TW)(\/projects)?\/?$/.test(path);

function prefetch(link: HTMLAnchorElement, priority: RequestPriority = "auto") {
    if (needsDocument(link.pathname)) return;
    if (link.origin !== location.origin || !/^\/(en|zh-TW)\//.test(link.pathname)) return;
    if (link.dataset.astroPrefetch === "false") return;
    const url = pageUrl(link.href);
    if (url === pageUrl(location.href) || fresh(url)) return;
    for (const old of pages.keys()) if (!fresh(old)) pages.delete(old);
    pages.set(url, { time: Date.now(), html: fetchHtml(url, priority) });
}

/** The same steps as the router's own loader, starting from HTML we already have. */
async function useHtml(event: TransitionBeforePreparationEvent, html: string): Promise<boolean> {
    const page = new DOMParser().parseFromString(html, "text/html");
    if (!page.querySelector("[name=astro-view-transitions-enabled]")) return false;
    page.querySelectorAll("noscript").forEach((element) => element.remove());
    event.newDocument = page;

    // Load any new stylesheets first, so the page never shows up unstyled.
    const loaded = [...page.querySelectorAll("head link[rel=stylesheet]")]
        .map((link) => link.getAttribute("href"))
        .filter((href) => href && !document.querySelector(`link[rel=stylesheet][href="${CSS.escape(href)}"]`))
        .map((href) => new Promise<void>((resolve) => {
            const preload = document.createElement("link");
            preload.rel = "preload";
            preload.as = "style";
            preload.href = href!;
            preload.onload = preload.onerror = () => resolve();
            document.head.append(preload);
        }));
    await Promise.all(loaded);
    return true;
}

export function setUpPagePrefetch() {
    const linkFrom = (event: Event) =>
        event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;

    // Wait a moment on hover, so sweeping the mouse across a list doesn't load all of it.
    let hover: number | undefined;
    document.addEventListener("pointerover", (event) => {
        window.clearTimeout(hover);
        const link = linkFrom(event);
        if (link && event.pointerType === "mouse") hover = window.setTimeout(() => prefetch(link), 60);
    }, { passive: true });
    for (const type of ["pointerdown", "focusin"]) {
        document.addEventListener(type, (event) => {
            const link = linkFrom(event);
            if (link) prefetch(link);
        }, { passive: true });
    }

    // The most likely next pages: the navbar's tabs and the newest post.
    document.addEventListener("astro:page-load", () => {
        const { connection } = navigator as Navigator & {
            connection?: { saveData?: boolean; effectiveType?: string };
        };
        if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;
        window.setTimeout(() => {
            document.querySelectorAll<HTMLAnchorElement>("[data-navbar] a, #recent-posts li:first-child a")
                .forEach((link) => prefetch(link, "low"));
        }, 300);
    });

    document.addEventListener("astro:before-preparation", (event) => {
        if (event.formData) return;
        if (needsDocument(event.to.pathname)) {
            event.preventDefault();
            return;
        }
        const load = event.loader;
        event.loader = async () => {
            const html = await fresh(pageUrl(event.to.href))?.html;
            if (event.signal.aborted) return;
            if (!html || !(await useHtml(event, html))) await load();
        };
    });
}
