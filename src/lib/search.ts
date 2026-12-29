import { api } from "../../convex/_generated/api";
import { createTranslator, type Locale } from "../i18n";
import { contributionGroups } from "./contributions";
import { postPath, publishedPosts } from "./posts";
import { allProjects } from "./projects";
import { tryConvex } from "./tryConvex";

export interface SearchEntry {
    title: string;
    group: string;
    href: string;
    text: string;
}

// Shared by the full results page and the on-demand navbar search.
export async function searchGroups(locale: Locale) {
    const T = createTranslator(locale);
    const [posts, packs, pages, boards, contributions] = await Promise.all([
        publishedPosts(),
        tryConvex((convex) => convex.query(api.galleries.listPublishedWithImages, {})),
        tryConvex((convex) => convex.query(api.pages.listPublished, {})),
        tryConvex((convex) => convex.query(api.pcbs.list, {})),
        contributionGroups(T),
    ]);

    return [
        {
            id: "posts",
            title: T("貼文"),
            items: posts.map((post) => ({
                title: post.data.title,
                href: postPath(post),
                text: `${post.data.description} ${post.body}`,
            })),
        },
        {
            id: "photos",
            title: T("圖片包"),
            items: (packs ?? [])
                .filter((pack) => pack.images.length > 0)
                .map((pack) => ({
                    title: pack.name,
                    href: `/photos/${encodeURIComponent(pack.slug)}/`,
                    text: pack.description ?? "",
                })),
        },
        {
            id: "pages",
            title: T("網頁"),
            items: (pages ?? []).map((page) => ({
                title: page.title,
                href: `/pages/${page.slug}/`,
                text: page.markdown_content,
            })),
        },
        {
            id: "projects",
            title: T("專案"),
            items: allProjects.map((project) => ({
                title: project.title,
                href: `/project/${project.slug}/`,
                text: [
                    project.description,
                    ...project.categories,
                    ...(project.isUnmaintained ? [T("已停止維護")] : []),
                ].join(" "),
            })),
        },
        {
            id: "pcbs",
            title: "PCBs",
            items: (boards ?? []).map((board) => ({
                title: board.title,
                href: "/projects/#pcbs",
                text: `${board.description ?? ""} ${board.host}`,
            })),
        },
        ...contributions.map((group) => ({
            id: group.id,
            title: group.title,
            items: group.items.map((item) => ({
                title: item.title,
                href: `/contributions/#${item.id}`,
                text: [item.description, ...item.tags].join(" "),
            })),
        })),
    ].filter((group) => group.items.length > 0);
}
