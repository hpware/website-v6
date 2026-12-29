import { getEntry } from "astro:content";
import type { Locale } from "../i18n";
import { prefersMarkdown } from "./markdown";
import { postLocale } from "./postLocale";
import type { TranslatableCollection } from "./translations";

export async function readPost<C extends TranslatableCollection>(
    request: Request,
    collection: C,
    slug: string | undefined,
    locale: Locale,
) {
    if (!slug) return;
    const id = slug.replace(/(?:\/file)?\.md$/, "");
    if (!id) return;
    const post = await getEntry(collection, id);
    if (!post || post.data.status !== "published") return;

    const translate = new URL(request.url).searchParams.has("translate");
    if (slug === id && !translate && !prefersMarkdown(request.headers.get("Accept"))) return post;

    // HTML is already rendered by Astro. Only Markdown responses need the translation pipeline.
    const { resolveLocalImages, savedTranslation } = await import("./translations");
    let title = post.data.title;
    let markdown = resolveLocalImages(post.body ?? "", post.filePath);
    let language = postLocale(post.body);
    let notice = "";
    if (translate && language !== locale) {
        try {
            const saved = await savedTranslation(post, locale);
            if (saved.status === "done") {
                title = saved.title;
                markdown = saved.markdown;
                language = locale;
            } else {
                notice = locale === "en"
                    ? "No English translation is available yet. Here is the original post."
                    : "這篇文章尚無繁體中文翻譯，以下為原文。";
            }
        } catch {
            notice = locale === "en"
                ? "Could not load the translation. Here is the original post."
                : "目前無法讀取翻譯，以下為原文。";
        }
    }

    const body = (notice ? `> ${notice}\n\n` : "") + `# ${title}\n\n${markdown.trim()}\n`;
    const headers = new Headers({
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Language": language,
        Vary: "Accept",
    });
    if (translate) headers.set("Cache-Control", "no-store");
    return new Response(request.method === "HEAD" ? null : body, { headers });
}
