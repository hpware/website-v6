// Full-screen photo viewer, used by the photo packs (PhotoAlbum.tsx) and by images in
// articles (ArticleImages.astro). It handles its own touch gestures, because the browser's
// pinch zoom would also zoom the page behind it and push the buttons off the screen:
// swipe for the next photo, swipe up or down to close, pinch, scroll or double-tap to zoom.
import { Camera as CameraIcon, ChevronLeft, ChevronRight, LoaderCircle, X, ZoomIn, ZoomOut } from "lucide-react";
import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
    type Ref,
} from "react";
import { describeCamera, type Camera } from "../lib/camera";
import { loadCamera } from "../lib/loadCamera";
import type { Photo } from "../lib/photoPacks";
import type { ViewerLabels } from "../lib/viewerLabels";

type Props = {
    photos: Photo[];
    /** Index of the photo to open with. */
    start: number;
    labels: ViewerLabels;
    /** Called once the viewer has faded out, with the index of the last photo shown. */
    onClose: (index: number) => void;
};

type Point = { x: number; y: number };
type Zoom = Point & { scale: number };

type Gesture = {
    kind: "undecided" | "swipe" | "dismiss" | "pan" | "pinch";
    start: Point;
    startedAt: number;
    /** The zoom when the gesture began. */
    zoom: Zoom;
    /** Distance between the two fingers when a pinch began. */
    spread: number;
};

const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };
const TAP_ZOOM = 2.5;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const BUTTON =
    "pointer-events-auto flex size-11 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-white/25 focus-visible:outline-white";

export default function PhotoViewer({ photos, start, labels, onClose }: Props) {
    // Keeps counting past the ends instead of wrapping, so going from the last photo to
    // the first still slides forwards.
    const [position, setPosition] = useState(start);
    const [zoomed, setZoomed] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const backdropRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const imageRef = useRef<HTMLImageElement>(null);

    const zoom = useRef<Zoom>(NO_ZOOM);
    const pointers = useRef(new Map<number, Point>());
    const gesture = useRef<Gesture | null>(null);
    const pointerType = useRef("mouse");
    // Set while dragging, so the click that ends a drag isn't taken for a tap.
    const dragged = useRef(false);
    const lastTap = useRef<(Point & { at: number }) | null>(null);
    const closing = useRef(false);

    const index = ((position % photos.length) + photos.length) % photos.length;
    const photo = photos[index];
    const many = photos.length > 1;
    const slides = many ? [position - 1, position, position + 1] : [position];

    // ============ MOVING THINGS ============
    // Styles are set directly instead of through state, so dragging doesn't re-render.

    function moveTrack(offset: Point, animate: boolean) {
        const track = trackRef.current;
        if (!track) return;
        track.style.transition = animate && !reducedMotion() ? `transform 320ms ${EASE}` : "none";
        track.style.transform = `translate3d(calc(${-position} * (100% + 1.5rem) + ${offset.x}px), ${offset.y}px, 0)`;
        if (backdropRef.current) {
            backdropRef.current.style.opacity = String(1 - Math.min(0.7, Math.abs(offset.y) / 400));
        }
    }

    function applyZoom(next: Zoom, animate: boolean) {
        const image = imageRef.current;
        const frame = image?.parentElement;
        if (!image || !frame) return;
        // Stop at the photo's edges.
        const maxX = Math.max(0, (image.offsetWidth * next.scale - frame.clientWidth) / 2);
        const maxY = Math.max(0, (image.offsetHeight * next.scale - frame.clientHeight) / 2);
        zoom.current = {
            scale: next.scale,
            x: clamp(next.x, -maxX, maxX),
            y: clamp(next.y, -maxY, maxY),
        };
        const { scale, x, y } = zoom.current;
        image.style.transition = animate && !reducedMotion() ? `transform 250ms ${EASE}, opacity 200ms` : "opacity 200ms";
        image.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
        setZoomed(scale > 1);
    }

    /** Zooms so that what was under `from` ends up under `to` (both in screen coordinates). */
    function zoomTo(scale: number, from: Point, animate: boolean, base = zoom.current, to = from) {
        const image = imageRef.current;
        const frame = image?.parentElement?.getBoundingClientRect();
        if (!image || !frame || !image.naturalWidth) return;
        // Far enough to see the original's own pixels.
        const max = clamp(image.naturalWidth / image.offsetWidth, 4, 10);
        const next = clamp(scale, 1, max);
        const center = { x: frame.left + frame.width / 2, y: frame.top + frame.height / 2 };
        const ratio = next / base.scale;
        applyZoom(
            {
                scale: next,
                x: to.x - center.x - (from.x - center.x - base.x) * ratio,
                y: to.y - center.y - (from.y - center.y - base.y) * ratio,
            },
            animate,
        );
    }

    function toggleZoom(point?: Point) {
        if (zoom.current.scale > 1) return applyZoom(NO_ZOOM, true);
        zoomTo(TAP_ZOOM, point ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }, true);
    }

    function step(delta: -1 | 1) {
        if (!many || closing.current) return;
        applyZoom(NO_ZOOM, false);
        setPosition(position + delta);
    }

    async function close() {
        if (closing.current) return;
        closing.current = true;
        await dialogRef.current
            ?.animate({ opacity: 0 }, { duration: reducedMotion() ? 0 : 180, easing: "ease-out", fill: "forwards" })
            .finished.catch(() => {});
        onClose(index);
    }

    // ============ OPENING AND CHANGING PHOTO ============

    // A modal <dialog> keeps focus inside and makes the page behind it inert.
    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        dialog.showModal();
        const { overflow } = document.body.style;
        document.body.style.overflow = "hidden";

        // If the page was already pinch-zoomed, cover the part that's on the screen.
        const viewport = window.visualViewport;
        const fit = () => {
            if (!viewport) return;
            dialog.style.left = `${viewport.offsetLeft}px`;
            dialog.style.top = `${viewport.offsetTop}px`;
            dialog.style.width = `${viewport.width}px`;
            dialog.style.height = `${viewport.height}px`;
        };
        fit();
        viewport?.addEventListener("resize", fit);
        viewport?.addEventListener("scroll", fit);
        return () => {
            viewport?.removeEventListener("resize", fit);
            viewport?.removeEventListener("scroll", fit);
            document.body.style.overflow = overflow;
            dialog.close();
        };
    }, []);

    const placed = useRef(false);
    useLayoutEffect(() => {
        zoom.current = NO_ZOOM;
        moveTrack({ x: 0, y: 0 }, placed.current);
        placed.current = true;
    }, [position]);

    // The photo changes size with the window, so a zoomed one would end up out of place.
    useEffect(() => {
        const reset = () => applyZoom(NO_ZOOM, false);
        window.addEventListener("resize", reset);
        return () => window.removeEventListener("resize", reset);
    }, []);

    // React's own wheel listener is passive, so it can't stop the browser from zooming the page.
    useEffect(() => {
        const stage = stageRef.current;
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            // Trackpad pinches arrive as ctrl + wheel, with much smaller steps.
            const speed = event.ctrlKey ? 0.01 : 0.002;
            const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
            const factor = Math.exp(-clamp(event.deltaY * lines, -150, 150) * speed);
            zoomTo(zoom.current.scale * factor, { x: event.clientX, y: event.clientY }, false);
        };
        stage?.addEventListener("wheel", onWheel, { passive: false });
        return () => stage?.removeEventListener("wheel", onWheel);
    }, []);

    // ============ GESTURES ============

    function beginGesture() {
        const [first, second] = [...pointers.current.values()];
        if (!first) {
            gesture.current = null;
            return;
        }
        gesture.current = {
            kind: second ? "pinch" : "undecided",
            start: second ? middle(first, second) : first,
            startedAt: performance.now(),
            zoom: zoom.current,
            spread: second ? distance(first, second) : 0,
        };
    }

    function onPointerDown(event: ReactPointerEvent) {
        if (event.button !== 0 || (event.target as Element).closest("button")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointerType.current = event.pointerType;
        if (pointers.current.size === 0) dragged.current = false;
        if (pointers.current.size >= 2) return;
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2) {
            // A second finger turns a half-done swipe into a pinch.
            dragged.current = true;
            moveTrack({ x: 0, y: 0 }, true);
        }
        beginGesture();
    }

    function onPointerMove(event: ReactPointerEvent) {
        const current = gesture.current;
        if (!current || !pointers.current.has(event.pointerId)) return;
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

        const [first, second] = [...pointers.current.values()];
        if (current.kind === "pinch") {
            const scale = current.zoom.scale * (distance(first, second) / Math.max(1, current.spread));
            zoomTo(scale, current.start, false, current.zoom, middle(first, second));
            return;
        }

        const dx = first.x - current.start.x;
        const dy = first.y - current.start.y;
        if (current.kind === "undecided") {
            if (Math.hypot(dx, dy) < 8) return;
            dragged.current = true;
            if (current.zoom.scale > 1) current.kind = "pan";
            else current.kind = Math.abs(dx) > Math.abs(dy) ? "swipe" : "dismiss";
        }
        if (current.kind === "pan") {
            applyZoom({ ...current.zoom, x: current.zoom.x + dx, y: current.zoom.y + dy }, false);
        } else if (current.kind === "swipe") {
            // With only one photo it gives a little, but there's nowhere to go.
            moveTrack({ x: many ? dx : dx / 4, y: 0 }, false);
        } else {
            moveTrack({ x: 0, y: dy }, false);
        }
    }

    function onPointerUp(event: ReactPointerEvent) {
        const current = gesture.current;
        const end = pointers.current.get(event.pointerId);
        if (!current || !end) return;
        pointers.current.delete(event.pointerId);

        if (current.kind === "swipe" || current.kind === "dismiss") {
            const cancelled = event.type === "pointercancel";
            const moved = current.kind === "swipe" ? end.x - current.start.x : end.y - current.start.y;
            const speed = Math.abs(moved) / Math.max(1, performance.now() - current.startedAt);
            const enough = !cancelled && (Math.abs(moved) > 90 || (Math.abs(moved) > 30 && speed > 0.4));
            if (enough && current.kind === "dismiss") close();
            else if (enough && many) step(moved < 0 ? 1 : -1);
            else moveTrack({ x: 0, y: 0 }, true);
        }
        // Lifting one finger of a pinch carries on as a pan with the other.
        beginGesture();
    }

    function onClick(event: ReactMouseEvent) {
        if ((event.target as Element).closest("button") || dragged.current) return;
        const point = { x: event.clientX, y: event.clientY };
        // The pointer is captured, so event.target is always the stage.
        const box = imageRef.current?.getBoundingClientRect();
        const onPhoto =
            box && point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
        if (!onPhoto) {
            close();
        } else if (pointerType.current === "mouse") {
            toggleZoom(point);
        } else {
            const last = lastTap.current;
            const double = last && event.timeStamp - last.at < 350 && distance(last, point) < 40;
            lastTap.current = double ? null : { ...point, at: event.timeStamp };
            if (double) toggleZoom(point);
        }
    }

    function onKeyDown(event: React.KeyboardEvent) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        if (event.key === "ArrowRight") step(1);
        else if (event.key === "ArrowLeft") step(-1);
        else if (event.key === "+" || event.key === "=") zoomTo(zoom.current.scale * 1.5, center, true);
        else if (event.key === "-") zoomTo(zoom.current.scale / 1.5, center, true);
        else if (event.key === "0") applyZoom(NO_ZOOM, true);
        else return;
        event.preventDefault();
    }

    return (
        <dialog
            ref={dialogRef}
            aria-label={photo.alt || `${index + 1} / ${photos.length}`}
            className="photo-viewer fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none touch-none overflow-hidden overscroll-contain border-0 bg-transparent p-0 text-white select-none backdrop:bg-transparent"
            onCancel={(event) => {
                event.preventDefault();
                close();
            }}
            onClose={() => onClose(index)}
            onKeyDown={onKeyDown}
        >
            <div ref={backdropRef} className="absolute inset-0 bg-black/95" />

            <div
                ref={stageRef}
                className={`absolute inset-0 overflow-hidden ${zoomed ? "cursor-grab active:cursor-grabbing" : ""}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onClick={onClick}
            >
                <div ref={trackRef} className="absolute inset-0">
                    {slides.map((slide) => (
                        <div
                            key={slide}
                            className="absolute inset-y-0 w-full"
                            style={{ left: `calc(${slide} * (100% + 1.5rem))` }}
                            aria-hidden={slide !== position}
                            inert={slide !== position}
                        >
                            <Slide
                                photo={photos[((slide % photos.length) + photos.length) % photos.length]}
                                imageRef={slide === position ? imageRef : undefined}
                                loadFailed={labels.loadFailed}
                            />
                        </div>
                    ))}
                </div>
            </div>

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
                {many && (
                    <span className="rounded-full bg-black/50 px-3 py-1 text-sm tabular-nums" aria-live="polite">
                        {index + 1} / {photos.length}
                    </span>
                )}
                <button
                    type="button"
                    aria-label={zoomed ? labels.zoomOut : labels.zoomIn}
                    onClick={() => toggleZoom()}
                    className={`${BUTTON} ml-auto`}
                >
                    {zoomed ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}
                </button>
                <button type="button" aria-label={labels.close} onClick={close} className={BUTTON}>
                    <X className="size-5" />
                </button>
            </div>

            {/* On phones the arrows sit under the photo, so they don't cover it. */}
            {many && (
                <>
                    <button
                        type="button"
                        aria-label={labels.previous}
                        onClick={() => step(-1)}
                        className={`${BUTTON} absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-3 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2`}
                    >
                        <ChevronLeft className="size-6" />
                    </button>
                    <button
                        type="button"
                        aria-label={labels.next}
                        onClick={() => step(1)}
                        className={`${BUTTON} absolute right-3 bottom-[max(1.25rem,env(safe-area-inset-bottom))] sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2`}
                    >
                        <ChevronRight className="size-6" />
                    </button>
                </>
            )}

            <div
                className={`pointer-events-none absolute inset-x-16 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex min-h-15 items-center justify-center transition-opacity ${zoomed ? "opacity-0" : ""}`}
            >
                <CameraInfo key={index} photo={photo} />
            </div>
        </dialog>
    );
}

function middle(a: Point, b: Point): Point {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distance(a: Point, b: Point) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** One photo, with its thumbnail blurred behind a spinner until it has loaded. */
function Slide({ photo, imageRef, loadFailed }: { photo: Photo; imageRef?: Ref<HTMLImageElement>; loadFailed: string }) {
    const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");

    return (
        <div className="absolute inset-x-0 top-17 bottom-22 flex items-center justify-center sm:inset-x-18">
            {state === "loading" && (
                <div className="absolute inset-0 flex items-center justify-center">
                    {photo.thumb && (
                        <img
                            src={photo.thumb}
                            alt=""
                            draggable={false}
                            className="absolute max-h-full w-full max-w-md object-contain opacity-40 blur-2xl"
                        />
                    )}
                    <LoaderCircle className="relative size-8 animate-spin text-white/80" aria-hidden="true" />
                </div>
            )}
            {state === "failed" ? (
                <button
                    type="button"
                    onClick={() => setState("loading")}
                    className="cursor-pointer rounded-xl bg-white/10 px-4 py-3 transition-colors hover:bg-white/25"
                >
                    {loadFailed}
                </button>
            ) : (
                <img
                    ref={imageRef}
                    src={photo.src}
                    alt={photo.alt ?? ""}
                    draggable={false}
                    className={`max-h-full max-w-full object-contain transition-opacity duration-200 ${state === "loaded" ? "" : "opacity-0"}`}
                    onLoad={() => setState("loaded")}
                    onError={() => setState("failed")}
                />
            )}
        </div>
    );
}

/** The photo's EXIF: camera, settings, lens and when it was taken. Nothing if it has none. */
function CameraInfo({ photo }: { photo: Photo }) {
    const [camera, setCamera] = useState<Camera | undefined>(photo.camera);

    // Photos added before the camera info was saved may still have it in the file.
    useEffect(() => {
        if (photo.camera) return;
        let current = true;
        loadCamera(photo.src).then((loaded) => current && setCamera(loaded));
        return () => {
            current = false;
        };
    }, [photo]);

    if (!camera) return null;
    const { body, settings, lens, taken } = describeCamera(camera);
    const details = [lens, taken].filter(Boolean).join(" · ");
    return (
        <div className="photo-viewer-info text-center text-xs text-white/70 sm:text-sm">
            <p className="flex flex-wrap items-center justify-center gap-x-2">
                {body && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-white">
                        <CameraIcon className="size-4 shrink-0 text-white/60" aria-hidden="true" />
                        {body}
                    </span>
                )}
                {settings && <span className="tabular-nums">{settings}</span>}
            </p>
            {details && <p className="mt-0.5 tabular-nums">{details}</p>}
        </div>
    );
}
