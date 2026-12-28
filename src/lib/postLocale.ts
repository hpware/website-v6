import type { Locale } from "../i18n";

function countWords(markdown: string) {
    const text = markdown.replace(/```[\s\S]*?```|`[^`]*`|\]\([^)]*\)|https?:\/\/\S+/g, " ");
    const chinese = text.match(/\p{Script=Han}/gu)?.length ?? 0;
    const english = text.match(/[a-z]+/gi)?.length ?? 0;
    return { chinese, english };
}

/** The language a post is mostly written in: Chinese if it has more Chinese characters than English words. */
export function postLocale(markdown = ""): Locale {
    const { chinese, english } = countWords(markdown);
    return chinese > english ? "zh-TW" : "en";
}

/** Rough reading time, at 400 Chinese characters or 200 English words a minute. */
export function readingMinutes(markdown = "") {
    const { chinese, english } = countWords(markdown);
    return Math.max(1, Math.round(chinese / 400 + english / 200));
}
