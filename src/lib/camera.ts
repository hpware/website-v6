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

// EXIF writes "2024:07:19 08:34:38", in the camera's own time zone, so it's kept as text.
const dateTime = (value: unknown) => {
    const match = typeof value === "string" && /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d:\d\d)/.exec(value);
    // Cameras without a clock write zeros.
    return match && match[1] !== "0000" ? `${match[1]}-${match[2]}-${match[3]} ${match[4]}` : undefined;
};

/** What to ask exifr for. GPS is left out on purpose. */
export const EXIF_OPTIONS = {
    pick: [
        "Make",
        "Model",
        "LensModel",
        "FocalLength",
        "FocalLengthIn35mmFormat",
        "FNumber",
        "ExposureTime",
        "ISO",
        "DateTimeOriginal",
    ],
    reviveValues: false, // Dates as text, see dateTime().
};

/** Keeps only the fields we save, from EXIF tags or from JSON sent by the admin page. */
export function toCamera(value: unknown): Camera | undefined {
    if (typeof value !== "object" || value === null) return undefined;
    const tags = value as Record<string, unknown>;
    const camera: Camera = {
        make: text(tags.make ?? tags.Make),
        model: text(tags.model ?? tags.Model),
        // The 35mm-equivalent when the camera records it: a phone's real 6.8mm means less than "24mm".
        focal_length: number(tags.focal_length ?? tags.FocalLengthIn35mmFormat ?? tags.FocalLength),
        f_number: number(tags.f_number ?? tags.FNumber),
        exposure_time: number(tags.exposure_time ?? tags.ExposureTime),
        iso: number(tags.iso ?? tags.ISO),
        lens: text(tags.lens ?? tags.LensModel),
        taken_at: dateTime(tags.taken_at ?? tags.DateTimeOriginal),
    };
    // Convex rejects fields set to undefined, so leave them out.
    const filled = Object.fromEntries(
        Object.entries(camera).filter(([, field]) => field !== undefined),
    ) as Camera;
    return Object.keys(filled).length > 0 ? filled : undefined;
}

/** e.g. "Apple iPhone 15 Pro", "24mm · ƒ/1.8 · 1/120s · ISO 80", "VR 24-120mm f/4G" and "2024-07-19 08:34". */
export function describeCamera(camera: Camera) {
    const { make, model, focal_length, f_number, exposure_time, iso, lens, taken_at } = camera;
    // Most models already start with the brand ("Canon EOS R6"), iPhones don't ("iPhone 15 Pro").
    const body =
        make && model && !model.toLowerCase().startsWith(make.toLowerCase().split(" ")[0])
            ? `${make} ${model}`
            : (model ?? make);
    const settings = [
        focal_length && `${Math.round(focal_length)}mm`,
        f_number && `ƒ/${Number(f_number.toFixed(1))}`,
        exposure_time &&
            (exposure_time < 1 ? `1/${Math.round(1 / exposure_time)}s` : `${Number(exposure_time.toFixed(1))}s`),
        iso && `ISO ${iso}`,
    ].filter(Boolean);
    return {
        body,
        settings: settings.length > 0 ? settings.join(" · ") : undefined,
        // Phones name the lens after themselves ("iPhone 15 Pro back camera ..."), which adds nothing.
        lens: lens && !(model && lens.startsWith(model)) ? lens : undefined,
        taken: taken_at,
    };
}
