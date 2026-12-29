import type { APIRoute } from "astro";
import { localizedPath } from "../../i18n";
import { searchGroups, type SearchEntry } from "../../lib/search";

export const GET: APIRoute = async ({ url }) => {
    const locale = url.searchParams.get("lang") === "zh-TW" ? "zh-TW" : "en";
    const groups = await searchGroups(locale);
    const entries: SearchEntry[] = groups.flatMap((group) =>
        group.items.map((item) => ({
            title: item.title,
            group: group.title,
            href: localizedPath(locale, item.href),
            text: item.text,
        })),
    );
    return Response.json(entries);
};
