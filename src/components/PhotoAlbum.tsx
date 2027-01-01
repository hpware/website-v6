import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Photo } from "../lib/photoPacks";
import type { ViewerLabels } from "../lib/viewerLabels";
import PhotoViewer from "./PhotoViewer";

type Props = {
    photos: Photo[];
    labels: ViewerLabels;
};

export default function PhotoAlbum({ photos, labels }: Props) {
    // Index of the photo the viewer was opened with, if it's open.
    const [viewing, setViewing] = useState<number | null>(null);
    const gridRef = useRef<HTMLDivElement>(null);
    const lastViewed = useRef<number | null>(null);

    // After closing, carry on from the photo that was last on screen.
    useEffect(() => {
        if (viewing !== null || lastViewed.current === null) return;
        const thumb = gridRef.current?.children[lastViewed.current] as HTMLElement | undefined;
        thumb?.scrollIntoView({ block: "nearest", behavior: "instant" });
        thumb?.focus({ preventScroll: true });
        lastViewed.current = null;
    }, [viewing]);

    return (
        <>
            <div ref={gridRef} className="mt-6 grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-5">
                {photos.map((photo, index) => (
                    <button
                        type="button"
                        key={`${photo.src}-${index}`}
                        onClick={() => setViewing(index)}
                        aria-label={photo.alt ?? `${index + 1} / ${photos.length}`}
                        className="photo-pack-thumb aspect-square scroll-my-24 cursor-pointer overflow-hidden rounded-md bg-gray-500/20 transition-[scale] duration-200 active:scale-95 motion-reduce:transition-none"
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

            {viewing !== null && (
                <PhotoViewer
                    photos={photos}
                    start={viewing}
                    labels={labels}
                    onClose={(index) => {
                        lastViewed.current = index;
                        setViewing(null);
                    }}
                />
            )}
        </>
    );
}
