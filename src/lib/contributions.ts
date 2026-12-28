import { api } from "../../convex/_generated/api";
import data from "../data/contributions.json";
import type { Translator } from "../i18n";
import { tryConvex } from "./tryConvex";

// Shape of the Contributions and Projects JSON files.
interface ContributionLink {
    label: string;
    url: string;
}

export interface ContributionItem {
    slug: string;
    title: string;
    description: string;
    isUnmaintained?: boolean;
    categories: string[];
    links: ContributionLink[];
}

export interface ContributionSection {
    id: string;
    title: string;
    description: string | null;
    items: ContributionItem[];
}

/** A section as the contributions page shows it. */
export interface ContributionGroup {
    id: string;
    title: string;
    description?: string | null;
    /** Shown instead of the list when there is nothing in it. */
    emptyMessage?: string;
    items: {
        id: string;
        title: string;
        description: string;
        tags: string[];
        links: ContributionLink[];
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

/** Everything on the contributions page: contributions.json, then the slides from the admin panel. */
export async function contributionGroups(T: Translator): Promise<ContributionGroup[]> {
    const slides = await tryConvex((convex) => convex.query(api.slides.list, {}));

    return [
        ...(data as ContributionSection[]).map((section) => ({
            ...section,
            items: section.items.map((item, index) => ({
                ...item,
                id: `${section.id}-${index + 1}-${item.slug}`,
                tags: [...item.categories, ...(item.isUnmaintained ? [T("已停止維護")] : [])],
            })),
        })),
        {
            id: "slides",
            title: T("簡報"),
            emptyMessage: slides ? T("目前還沒有簡報。") : T("目前無法載入簡報，請稍後再試。"),
            items: (slides ?? []).map((slide) => ({
                ...slide,
                id: `slides-${slide._id}`,
                tags: [slide.date],
                links: slideLinks(T, slide.url),
            })),
        },
    ];
}
