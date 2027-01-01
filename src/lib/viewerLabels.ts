import type { Translator } from "../i18n";

/** The photo viewer's button labels, translated on the server so the browser doesn't need the dictionary. */
export function viewerLabels(T: Translator) {
    return {
        close: T("關閉"),
        previous: T("上一張"),
        next: T("下一張"),
        zoomIn: T("放大"),
        zoomOut: T("縮小"),
        loadFailed: T("圖片載入失敗，點此重試"),
    };
}

export type ViewerLabels = ReturnType<typeof viewerLabels>;
