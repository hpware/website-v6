import { readFile, writeFile } from "node:fs/promises";
import type { AstroIntegration } from "astro";
import { htmlToMarkdown } from "./markdown";

/**
 * Prerendered pages are plain files on the CDN, so the middleware can't turn them
 * into Markdown on request. This writes an index.md next to each index.html instead;
 * the root Vercel middleware redirects clients that prefer Markdown there.
 */
export function prerenderedMarkdown(): AstroIntegration {
    return {
        name: "prerendered-markdown",
        hooks: {
            "astro:build:done": async ({ dir, pages }) => {
                await Promise.all(
                    pages
                        .filter(({ pathname }) => /^(en|zh-TW)\//.test(pathname))
                        .map(async ({ pathname }) => {
                            const html = await readFile(new URL(`${pathname}index.html`, dir), "utf8");
                            await writeFile(new URL(`${pathname}index.md`, dir), htmlToMarkdown(html));
                        }),
                );
            },
        },
    };
}
