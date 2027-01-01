// Reads the camera info (EXIF) out of a photo's file, for photos that don't have it saved.
// The browser can't do it by itself, since most of the photo hosts don't allow CORS.
// Only the fields in toCamera() are returned: files can also contain GPS coordinates.
import type { APIRoute } from "astro";
import exifr from "exifr";
import { EXIF_OPTIONS, toCamera } from "../../lib/camera";
import { EXIF_HOSTS } from "../../lib/photoHosts";

// EXIF sits at the start of the file, so there's no need to download the whole photo.
const MAX_BYTES = 256 * 1024;

export const GET: APIRoute = async ({ url }) => {
    const src = URL.parse(url.searchParams.get("src") ?? "");
    if (!src || !/^https?:$/.test(src.protocol) || src.port || !EXIF_HOSTS.includes(src.hostname)) {
        return Response.json({ error: "Unsupported photo." }, { status: 400 });
    }
    src.protocol = "https:";

    let start: Uint8Array;
    try {
        start = await downloadStart(src);
    } catch {
        return Response.json(
            { error: "Couldn't download the photo." },
            { status: 502, headers: { "Cache-Control": "no-store" } },
        );
    }

    const tags: unknown = await exifr.parse(start, EXIF_OPTIONS).catch(() => undefined); // No EXIF.
    return Response.json(
        { camera: toCamera(tags) ?? null },
        // Uploaded photos never change, so the CDN can keep the answer.
        { headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000" } },
    );
};

async function downloadStart(src: URL) {
    const response = await fetch(src, {
        headers: { Range: `bytes=0-${MAX_BYTES - 1}` },
        redirect: "error", // It could lead to a host that isn't on the list.
        signal: AbortSignal.timeout(8000),
    });
    if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}).`);

    // Not every host supports Range, so stop reading by ourselves too.
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = response.body.getReader();
    while (size < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.length;
    }
    await reader.cancel();
    return new Uint8Array(Buffer.concat(chunks));
}
