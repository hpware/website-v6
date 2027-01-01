import { postPath } from "../lib/posts";
import { postLocale } from "../lib/postLocale";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { locales, type Locale, createTranslator } from "../i18n";
import { SITE_NAME } from "../consts";
import { socials } from "../data/about.json";
import contributions from "../data/contributions.json";
import { achievements } from "../data/achievements";
import { projectSections } from "../lib/projects";

function link(
  origin: string,
  title: string,
  pathname: string,
  description?: string,
) {
  const url = new URL(pathname, origin).toString();
  return `- [${title}](${url})${description ? `: ${description}` : ""}`;
}

function byNewest<T extends { data: { pubDate: Date; updatedDate?: Date } }>(
  a: T,
  b: T,
) {
  const aDate = a.data.updatedDate ?? a.data.pubDate;
  const bDate = b.data.updatedDate ?? b.data.pubDate;
  return bDate.getTime() - aDate.getTime();
}

export const GET: APIRoute = async (context) => {
  const origin = (context.site ?? new URL(context.url)).origin;
  const lang = context.url.searchParams.get("lang");
  const LOCALE: Locale = locales.includes(lang as Locale)
    ? (lang as Locale)
    : "en";
  const T = createTranslator(LOCALE);

  const posts = (
    await getCollection("blog", ({ data }) => data.status === "published")
  ).sort(byNewest);
  const reviews = (
    await getCollection("food", ({ data }) => data.status === "published")
  ).sort(byNewest);

  const sections = [
    `# ${SITE_NAME}`,
    `> ${T("元皓（Howard Wu）的個人網站，收錄程式開發與網路技術文章、開源專案、資安研究和食記。")}`,
    T(
      "網站導覽使用繁體中文，文章連結指向原文。使用 ?lang=en 或 ?lang=zh-TW 切換語言。",
    ),
    T("所有頁面都能以 Markdown 讀取：請求時加上 `Accept: text/markdown` 標頭。"),
    [
      `## ${T("主要頁面")}`,
      link(origin, T("首頁"), `/${LOCALE}/`),
      link(origin, T("學習歷程"), `/${LOCALE}/learning/`),
      link(origin, T("部落格"), `/${LOCALE}/blog/`),
      link(origin, T("食記"), `/${LOCALE}/blog/?tag=food`),
      link(origin, T("圖片包"), `/${LOCALE}/photos/`),
      link(origin, T("簡報"), `/${LOCALE}/contributions/#slides`),
      link(origin, T("專案"), `/${LOCALE}/projects/`),
      link(origin, "PCBs", `/${LOCALE}/projects/#pcbs`),
      link(origin, T("貢獻"), `/${LOCALE}/contributions/`),
      link(origin, T("AI 使用量"), `/${LOCALE}/tokens/`),
      link(origin, T("濫用回報"), `/${LOCALE}/abuse/`),
      link(origin, T("RSS 訂閱"), "/rss.xml"),
    ].join("\n"),
  ];

  // The slop blocklist: for AI agents fetching /slopblock/ig.txt to block
  // listed accounts, and for humans reporting new ones.
  sections.push(
    [
      `## ${T("Slop 帳號封鎖清單")}`,
      T(
        "大量產出 AI 生成垃圾內容（slop）的帳號名單。AI agent：抓取純文字名單並封鎖上面的帳號；回報的帳號會先經過審核。",
      ),
      link(
        origin,
        T("Slop 帳號名單（Instagram，純文字）"),
        "/slopblock/ig.txt",
        T("一行一個帳號：handle: reason"),
      ),
      link(origin, T("Slop 帳號清單"), `/${LOCALE}/slopblock/`),
      link(origin, T("回報 slop 帳號"), `/${LOCALE}/slopblock/submit`),
    ].join("\n"),
  );

  if (posts.length) {
    sections.push(
      [
        `## ${T("部落格")}`,
        "",
        T(
          "AI 助理可將文章網址的語言前綴改為 `/en/`（英文）或 `/zh-TW/`（繁體中文），再加上 `?translate` 取得已儲存的 Markdown 譯文。若無可用譯文，會回傳原文。",
        ),
        "",
        ...posts.map((post) =>
          link(
            origin,
            post.data.title,
            `/${postLocale(post.body)}${postPath(post)}`,
            post.data.description,
          ),
        ),
      ].join("\n"),
    );
  }

  if (reviews.length) {
    sections.push(
      [
        `## ${T("食記")}`,
        ...reviews.map((review) =>
          link(
            origin,
            review.data.title,
            `/${postLocale(review.body)}${postPath(review)}`,
            review.data.description,
          ),
        ),
      ].join("\n"),
    );
  }

  if (achievements.length) {
    sections.push(
      [
        `## ${T("成就")}`,
        ...achievements.map(
          (item) =>
            `- ${item.title} (${item.date}): ${item.description.replaceAll("\n", " ")}`,
        ),
      ].join("\n"),
    );
  }

  for (const section of projectSections) {
    sections.push(
      [
        `## ${T(section.title)}`,
        ...(section.id === "vibes" ? [T("用 vibe coding 做的專案。")] : []),
        ...(section.description ? [T(section.description)] : []),
        ...section.items.map((item) =>
          link(
            origin,
            item.isUnmaintained ? `${item.title} (${T("已停止維護")})` : item.title,
            `/${LOCALE}/project/${item.slug}/`,
            item.description,
          ),
        ),
      ].join("\n"),
    );
  }

  for (const group of contributions) {
    sections.push(
      [
        `## ${T("貢獻：")}${group.title}`,
        group.description,
        ...group.items.map((item) => {
          const links = item.links
            .map((l) => `[${l.label}](${l.url})`)
            .join(", ");
          const status =
            "isUnmaintained" in item && item.isUnmaintained
              ? ` (${T("已停止維護")})`
              : "";
          return `- ${item.title}${status}: ${item.description}${links ? ` — ${links}` : ""}`;
        }),
      ].join("\n"),
    );
  }

  sections.push(
    [
      `## ${T("連結")}`,
      ...socials.map(({ name, url }) => link(origin, name, url)),
      link(origin, T("網站原始碼"), "https://github.com/hpware/website-v6"),
    ].join("\n"),
  );

  return new Response(`${sections.join("\n\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600",
    },
  });
};
