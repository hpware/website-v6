import type { Locale } from "../i18n";

/** The language a post is mostly written in: Chinese if it has more Chinese characters than English words. */
export function postLocale(markdown = ""): Locale {
    const text = markdown.replace(/```[\s\S]*?```|`[^`]*`|\]\([^)]*\)|https?:\/\/\S+/g, " ");
    const chinese = text.match(/\p{Script=Han}/gu)?.length ?? 0;
    const english = text.match(/[a-z]+/gi)?.length ?? 0;
    return chinese > english ? "zh-TW" : "en";
}
