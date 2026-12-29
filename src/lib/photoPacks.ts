// Photo packs are the published galleries in Convex (`galleries` +
// `gallery_images`), managed from the admin panel.
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { tryConvex } from "./tryConvex";

export type Photo = {
    src: string;
    /** Small version for the grid; src is used if there isn't one. */
    thumb?: string;
    alt?: string;
};

export type PhotoPack = {
    id: string;
    title: string;
    description?: string;
    metaDescription?: { zh: string; en: string };
    date?: string;
    cover?: string;
    photos: Photo[];
};

type GalleryWithImages = Doc<"galleries"> & {
    images: Doc<"gallery_images">[];
};

// created_at is a timestamp (new) or a date string (legacy PostgreSQL rows).
function formatDate(value: number | string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? undefined
        : date.toISOString().slice(0, 10);
}

// Galleries without images are skipped so they don't show up as empty albums.
function toPhotoPack(gallery: GalleryWithImages): PhotoPack | null {
    if (gallery.images.length === 0) return null;

    return {
        id: gallery.slug,
        title: gallery.name,
        description: gallery.description || undefined,
        metaDescription: gallery.meta_description,
        date: formatDate(gallery.created_at),
        cover: gallery.index_image || undefined,
        photos: gallery.images.map((image) => ({
            src: image.image_url,
            alt: image.name || undefined,
        })),
    };
}

// The same public photos appear on the homepage and album pages in local builds.
const sample = [
    "my6wg9ur-img-0874", "mx2om8xj-img-0622", "mx46qrjh-img-0671", "my6wg9ur-img-0914",
    "my6wg9ur-img-0942", "my6wg9ur-img-0957", "my6wg9ur-img-0802",
].map((file) => `https://images-v6.yuanhau.com/photos/korea-2026/${file}.jpg`);
const previewPack: PhotoPack = {
    id: "korea-2026",
    title: "2026 韓國",
    photos: sample.map((src) => ({ src })),
};

export async function getPhotoPacks(): Promise<PhotoPack[]> {
    if (!import.meta.env.PUBLIC_CONVEX_URL) return [previewPack];
    const galleries = await tryConvex((convex) => convex.query(api.galleries.listPublishedWithImages, {}));
    return (galleries ?? [])
        .map(toPhotoPack)
        .filter((pack): pack is PhotoPack => pack !== null);
}

export async function getPhotoPack(slug: string): Promise<PhotoPack | null> {
    if (!import.meta.env.PUBLIC_CONVEX_URL) return slug === previewPack.id ? previewPack : null;
    const { convex } = await import("./convex");
    const gallery = await convex.query(api.galleries.getBySlugWithImages, {
        slug,
    });
    if (!gallery || gallery.status !== "published") return null;
    return toPhotoPack(gallery);
}
