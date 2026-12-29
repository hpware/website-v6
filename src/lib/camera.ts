// Camera info (EXIF) saved with each photo in a photo pack.
// It's read from the original file when uploading, since the upload shrinks photos and
// that throws the EXIF away (see src/lib/admin/uploadFiles.ts).
import type { Infer } from "convex/values";
import type { cameraValidator } from "../../convex/schema";

export type Camera = Infer<typeof cameraValidator>;

const text = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : undefined;
const number = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;

/** Keeps only the fields we save, from EXIF tags or from JSON sent by the admin page. */
export function toCamera(value: unknown): Camera | undefined {
    if (typeof value !== "object" || value === null) return undefined;
    const tags = value as Record<string, unknown>;
    const camera: Camera = {
        make: text(tags.make ?? tags.Make),
        model: text(tags.model ?? tags.Model),
        // The 35mm-equivalent when the camera records it: a phone's real 6.8mm means less than "24mm".
        focal_length: number(tags.focal_length) ?? number(tags.FocalLengthIn35mmFormat) ?? number(tags.FocalLength),
        f_number: number(tags.f_number ?? tags.FNumber),
        exposure_time: number(tags.exposure_time ?? tags.ExposureTime),
        iso: number(tags.iso ?? tags.ISO),
    };
    // Convex rejects fields set to undefined, so leave them out.
    const filled = Object.fromEntries(
        Object.entries(camera).filter(([, field]) => field !== undefined),
    ) as Camera;
    return Object.keys(filled).length > 0 ? filled : undefined;
}

function shutterSpeed(seconds: number) {
    const denominator = Math.round(1 / seconds);
    // Allow small rounding errors in EXIF, but don't turn 0.8s into 1/1s.
    if (denominator > 1 && Math.abs(seconds * denominator - 1) < 0.01)
        return `1/${denominator}s`;
    return `${Number(seconds.toPrecision(4))}s`;
}

/** e.g. "Apple iPhone 15 Pro" and "24mm · ƒ/1.8 · 1/120s · ISO 80". */
export function describeCamera(camera: Camera) {
    const { make, model, focal_length, f_number, exposure_time, iso } = camera;
    // Most models already start with the brand ("Canon EOS R6"), iPhones don't ("iPhone 15 Pro").
    const body =
        make && model && !model.toLowerCase().startsWith(make.toLowerCase().split(" ")[0])
            ? `${make} ${model}`
            : (model ?? make);
    const settings = [
        focal_length && `${Math.round(focal_length)}mm`,
        f_number && `ƒ/${Number(f_number.toFixed(1))}`,
        exposure_time && shutterSpeed(exposure_time),
        iso && `ISO ${iso}`,
    ].filter(Boolean);
    return { body, settings: settings.length > 0 ? settings.join(" · ") : undefined };
}
