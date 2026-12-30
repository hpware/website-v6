import { createElement } from "react";
import { createRoot } from "react-dom/client";
import PhotoViewer from "../components/PhotoViewer";
import type { Photo } from "./photoPacks";
import type { ViewerLabels } from "./viewerLabels";

let isOpen = false;

/** Shows the photo viewer from a page that isn't made with React. */
export function openPhotoViewer(photos: Photo[], start: number, labels: ViewerLabels) {
    if (isOpen) return;
    isOpen = true;
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    const close = () => {
        document.removeEventListener("astro:before-swap", close);
        root.unmount();
        container.remove();
        isOpen = false;
    };
    // Going back or forward while it's open.
    document.addEventListener("astro:before-swap", close);
    root.render(createElement(PhotoViewer, { photos, start, labels, onClose: close }));
}
