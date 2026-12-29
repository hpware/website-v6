import { api } from "../../convex/_generated/api";
import { getCollection, type CollectionEntry } from "astro:content";
import type { Translator } from "../i18n";
import { tryConvex } from "./tryConvex";

interface Group {
    entry?: CollectionEntry<"contributions">;
    id: string;
    title: string;
    description?: string;
    /** Shown instead of the list when there is nothing in it. */
    emptyMessage?: string;
    items: {
        entry?: CollectionEntry<"contributions">;
        id: string;
        title: string;
        description: string;
        note: string;
        links: { label: string; url: string }[];
    }[];
}

// Browsers can't show PowerPoint files, so Microsoft's free web viewer does. PDFs and links open as they are.
function slideLinks(T: Translator, url: string) {
    if (!/\.pptx?$/i.test(new URL(url).pathname)) return [{ label: T("查看簡報"), url }];
    return [
        {
            label: T("查看簡報"),
            url: `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(url)}`,
        },
        { label: T("下載"), url },
    ];
}

export async function getContributions() {
    const entries = (await getCollection("contributions", ({ data }) => data.status === "published"))
        .sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));

    return entries.filter(entry => entry.id.endsWith("/section")).map(section => {
        const id = section.id.split("/")[0];
        const items = entries
            .filter(entry => entry.id.startsWith(id + "/") && entry !== section)
            .map(entry => ({
                ...entry.data,
                entry,
                slug: entry.data.anchor ?? entry.id.split("/")[1],
                description: entry.body?.trim() ?? "",
            }));
        return { id, title: section.data.title, description: section.body?.trim() ?? "", items, entry: section };
    });
}

export async function contributionGroups(T: Translator): Promise<Group[]> {
    const [sections, boards, slides] = await Promise.all([
        getContributions(),
        tryConvex((convex) => convex.query(api.pcbs.list, {})),
        tryConvex((convex) => convex.query(api.slides.list, {})),
    ]);

    return [
        ...sections.map((section) => ({
            ...section,
            items: section.items.map((item, index) => ({
                ...item,
                id: `${section.id}-${index + 1}-${item.slug}`,
                note: [
                    ...item.categories,
                    ...(item.isUnmaintained ? [T("已停止維護")] : []),
                ].join(" · "),
            })),
        })),
        {
            id: "pcbs",
            title: "PCBs",
            emptyMessage: boards ? T("目前還沒有公開的印刷電路板設計。") : T("暫時無法載入電路板設計。"),
            items: (boards ?? []).map((board) => ({
                ...board,
                id: `pcbs-${board._id}`,
                note: board.host,
                links: [{ label: T("查看檔案"), url: board.url }],
            })),
        },
        {
            id: "slides",
            title: T("簡報"),
            emptyMessage: slides ? T("目前還沒有簡報。") : T("目前無法載入簡報，請稍後再試。"),
            items: (slides ?? []).map((slide) => ({
                ...slide,
                id: `slides-${slide._id}`,
                note: slide.date,
                links: slideLinks(T, slide.url),
            })),
        },
    ];
}
