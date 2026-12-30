import { Camera as CameraIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { describeCamera } from "../lib/camera";
import type { Photo } from "../lib/photoPacks";

type Props = {
    photos: Photo[];
    labels: {
        close: string;
        previous: string;
        next: string;
        loadFailed: string;
    };
};

export default function PhotoAlbum({ photos, labels }: Props) {
    // Index of the photo shown in the popup, if any.
    const [viewing, setViewing] = useState<number | null>(null);
    // Which way the last prev/next went, so the photo slides in from that side.
    const [direction, setDirection] = useState<-1 | 0 | 1>(0);
    const dialogRef = useRef<HTMLDivElement>(null);
    // The thumbnail that opened the popup, to give focus back on close.
    const openerRef = useRef<HTMLElement | null>(null);
    const swipeStart = useRef<React.Touch | null>(null);
    const isOpen = viewing !== null;
    // Originals can take a while, so the thumbnail stands in until this matches `viewing`.
    const [loaded, setLoaded] = useState<number | null>(null);
    const [failed, setFailed] = useState<number | null>(null);
    // Originals already fetched, so they're only requested once per visit.
    const preloaded = useRef(new Set<string>());

    // Fetch the photos on either side of the one being viewed, so prev/next is instant.
    useEffect(() => {
        if (viewing === null || photos.length < 2) return;
        for (const delta of [-1, 1]) {
            const { src } = photos[(viewing + delta + photos.length) % photos.length];
            if (preloaded.current.has(src)) continue;
            preloaded.current.add(src);
            new Image().src = src;
        }
    }, [viewing, photos]);

    // Move focus into the popup when it opens and back to the thumbnail when it closes.
    useEffect(() => {
        if (!isOpen) return;
        dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
        return () => openerRef.current?.focus();
    }, [isOpen]);

    useEffect(() => {
        if (viewing === null) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") close();
            if (event.key === "ArrowRight") step(1);
            if (event.key === "ArrowLeft") step(-1);
            if (event.key === "Tab") trapFocus(event);
        };
        document.addEventListener("keydown", onKey);
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = "";
        };
    }, [viewing]);

    // Keep Tab cycling through the popup's buttons while it's open.
    function trapFocus(event: KeyboardEvent) {
        const buttons = dialogRef.current?.querySelectorAll<HTMLElement>("button");
        if (!buttons || buttons.length === 0) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        const inside = dialogRef.current?.contains(document.activeElement);
        if (event.shiftKey && (document.activeElement === first || !inside)) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
            event.preventDefault();
            first.focus();
        }
    }

    function view(index: number, opener: HTMLElement) {
        openerRef.current = opener;
        setFailed(null);
        setDirection(0);
        setViewing(index);
    }

    // Fade the popup out before removing it.
    async function close() {
        const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
        await dialogRef.current?.animate(
            { opacity: 0 },
            { duration: reducedMotion ? 0 : 180, easing: "ease-out", fill: "forwards" },
        ).finished;
        setViewing(null);
    }

    function step(delta: -1 | 1) {
        if (viewing === null) return;
        setFailed(null);
        setDirection(delta);
        setViewing((viewing + delta + photos.length) % photos.length);
    }

    const viewingPhoto = viewing !== null ? photos[viewing] : null;
    const camera = viewingPhoto?.camera ? describeCamera(viewingPhoto.camera) : null;

    return (
        <>
            <div className="mt-6 grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-5">
                {photos.map((photo, index) => (
                    <button
                        type="button"
                        key={`${photo.src}-${index}`}
                        onClick={(event) => view(index, event.currentTarget)}
                        aria-label={photo.alt ?? `${index + 1} / ${photos.length}`}
                        className="photo-pack-thumb aspect-square cursor-pointer overflow-hidden rounded-md bg-gray-500/20 transition-[scale] duration-200 active:scale-95 motion-reduce:transition-none"
                        style={{ "--i": index } as CSSProperties}
                    >
                        <img
                            src={photo.thumb ?? photo.src}
                            alt={photo.alt ?? ""}
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover transition-[filter] duration-200 hover:brightness-75"
                        />
                    </button>
                ))}
            </div>

            {/* Portalled to <body> so it covers the whole window, navbar included. */}
            {viewingPhoto &&
                viewing !== null &&
                createPortal(
                    <div
                        ref={dialogRef}
                        role="dialog"
                        aria-modal="true"
                        aria-label={viewingPhoto.alt ?? `${viewing + 1} / ${photos.length}`}
                        className="photo-pack-backdrop fixed inset-0 z-[100] flex items-center justify-center touch-pan-y touch-pinch-zoom bg-black/90 p-4 pb-28 sm:px-16 sm:pt-16 landscape:py-12"
                        onTouchStart={({ touches }) => {
                            swipeStart.current = touches.length === 1 ? touches[0] : null;
                        }}
                        onTouchEnd={({ changedTouches }) => {
                            const start = swipeStart.current;
                            swipeStart.current = null;
                            if (!start || photos.length < 2 || (window.visualViewport?.scale ?? 1) > 1) return;
                            const dx = changedTouches[0].clientX - start.clientX;
                            const dy = changedTouches[0].clientY - start.clientY;
                            if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                                step(dx < 0 ? 1 : -1);
                            }
                        }}
                        onClick={close}
                    >
                        {failed === viewing ? (
                            <button
                                type="button"
                                onClick={(event) => {
                                    event.stopPropagation();
                                    setFailed(null);
                                }}
                                className="rounded-xl bg-white/10 px-4 py-3 text-white transition-colors hover:bg-white/25"
                            >
                                {labels.loadFailed}
                            </button>
                        ) : (
                            <>
                                {loaded !== viewing && viewingPhoto.thumb && (
                                    <img
                                        src={viewingPhoto.thumb}
                                        alt=""
                                        className="max-h-full max-w-full animate-pulse rounded-xl object-contain"
                                        onClick={(event) => event.stopPropagation()}
                                    />
                                )}
                                <img
                                    key={viewing}
                                    src={viewingPhoto.src}
                                    alt={viewingPhoto.alt ?? ""}
                                    className={`photo-pack-lightbox max-h-full max-w-full rounded-xl object-contain shadow-2xl ${loaded === viewing || !viewingPhoto.thumb ? "" : "hidden"}`}
                                    style={{ "--dir": direction } as CSSProperties}
                                    onClick={(event) => event.stopPropagation()}
                                    onLoad={() => setLoaded(viewing)}
                                    onError={() => setFailed(viewing)}
                                />
                            </>
                        )}
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation();
                                close();
                            }}
                            aria-label={labels.close}
                            className="fixed right-4 top-4 flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25"
                        >
                            <X className="size-5" />
                        </button>
                        {photos.length > 1 && (
                            <>
                                <button
                                    type="button"
                                    aria-label={labels.previous}
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        step(-1);
                                    }}
                                    className="fixed left-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25 sm:left-4"
                                >
                                    <ChevronLeft className="size-6" />
                                </button>
                                <button
                                    type="button"
                                    aria-label={labels.next}
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        step(1);
                                    }}
                                    className="fixed right-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25 sm:right-4"
                                >
                                    <ChevronRight className="size-6" />
                                </button>
                            </>
                        )}
                        {/* Camera info (when the photo has it) and the photo counter, under the photo. */}
                        <div
                            className="fixed inset-x-4 bottom-4 flex flex-col items-center gap-2 text-center text-white"
                            onClick={(event) => event.stopPropagation()}
                        >
                            {camera && (camera.body || camera.settings) && (
                                <p className="flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-sm">
                                    <CameraIcon className="size-4 shrink-0 text-white/60" aria-hidden="true" />
                                    {camera.body && <span className="font-medium">{camera.body}</span>}
                                    {camera.settings && (
                                        <span className="text-white/60 tabular-nums">{camera.settings}</span>
                                    )}
                                </p>
                            )}
                            {photos.length > 1 && (
                                <span className="rounded-full bg-white/10 px-3 py-1 text-sm">
                                    {viewing + 1} / {photos.length}
                                </span>
                            )}
                        </div>
                    </div>,
                    document.body,
                )}
        </>
    );
}
