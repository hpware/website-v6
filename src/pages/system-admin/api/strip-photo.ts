// Saves the camera info of one photo in a photo pack to the database, then removes all
// metadata (GPS included) from its file in the bucket. The admin page calls this per photo.
import type { APIRoute } from "astro";
import exifr from "exifr";
import sharp from "sharp";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { keyOfPublicUrl, readObject, replaceObject } from "../../../lib/admin/s3";
import { adminSecret, errorMessage } from "../../../lib/admin/utils";
import { EXIF_OPTIONS, toCamera } from "../../../lib/camera";
import { convex } from "../../../lib/convex";
import { stripJpeg } from "../../../lib/stripJpeg";

export type StripResult = {
    /** "elsewhere": the file isn't in our bucket, so only its camera info could be saved. */
    file: "stripped" | "already-clean" | "elsewhere" | "not-jpeg";
};

export const POST: APIRoute = async ({ request }) => {
    try {
        const { id } = (await request.json()) as { id?: unknown };
        if (typeof id !== "string") throw new Error("Expected { id }.");
        const imageId = id as Id<"gallery_images">; // Convex checks it's a real one.
        const secret = adminSecret();
        const image = await convex.query(api.galleries.getImage, { id: imageId });
        if (!image) throw new Error("Image not found");

        const key = keyOfPublicUrl(image.image_url);
        const object = key ? await readObject(key) : undefined;
        const bytes = object?.bytes ?? (await download(image.image_url));

        // Has to be saved before the file is changed, since this is the last copy of it.
        const tags: unknown = await exifr.parse(bytes, EXIF_OPTIONS).catch(() => undefined);
        const camera = toCamera(tags);
        if (camera) await convex.mutation(api.galleries.setCamera, { secret, id: imageId, camera });

        let file: StripResult["file"];
        if (!key || !object) file = "elsewhere";
        else if (bytes[0] !== 0xff || bytes[1] !== 0xd8) file = "not-jpeg";
        else {
            const stripped = stripJpeg(bytes);
            if (stripped.length === bytes.length) file = "already-clean";
            else {
                await checkSamePicture(bytes, stripped);
                await replaceObject(key, stripped, object);
                file = "stripped";
            }
        }
        return Response.json({ file } satisfies StripResult);
    } catch (error) {
        return Response.json({ error: errorMessage(error) }, { status: 400 });
    }
};

async function download(url: string) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`Couldn't download the photo (${response.status}).`);
    return new Uint8Array(await response.arrayBuffer());
}

/** The original gets overwritten, so make sure the picture itself is untouched. */
async function checkSamePicture(before: Uint8Array, after: Uint8Array) {
    const [a, b] = await Promise.all(
        [before, after].map(async (bytes) => ({
            orientation: (await sharp(bytes).metadata()).orientation ?? 1,
            pixels: await sharp(bytes).raw().toBuffer(),
        })),
    );
    if (a.orientation !== b.orientation || !a.pixels.equals(b.pixels)) {
        throw new Error("Removing the metadata would change the picture, so it was left alone.");
    }
}
