// Removes the metadata from a JPEG (EXIF with its GPS coordinates, XMP, IPTC, comments)
// without re-encoding the picture. Used in the browser when uploading and on the server
// for photos that are already online.

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0;
const APP1 = 0xe1;
const APP2 = 0xe2;
const APP14 = 0xee;
const APP15 = 0xef;
const COMMENT = 0xfe;

const startsWith = (bytes: Uint8Array, text: string) =>
    [...text].every((letter, index) => bytes[index] === letter.charCodeAt(0));

/** Throws if the file isn't a complete JPEG, so a half-read one never gets saved. */
export function stripJpeg(file: Uint8Array): Uint8Array<ArrayBuffer> {
    if (file[0] !== 0xff || file[1] !== SOI) throw new Error("Not a JPEG file.");
    const kept: Uint8Array[] = [];
    let orientation = 1;
    let at = 2;

    while (true) {
        if (at + 1 >= file.length || file[at] !== 0xff) throw new Error("The JPEG file is damaged.");
        const marker = file[at + 1];
        if (marker === 0xff) {
            at++; // Padding.
            continue;
        }
        // Phones add more pictures after the end, with their own EXIF. Those go too.
        if (marker === EOI) break;

        const length = (file[at + 2] << 8) | file[at + 3];
        let end = at + 2 + length;
        if (!(length >= 2) || end > file.length) throw new Error("The JPEG file is damaged.");
        const content = file.subarray(at + 4, end);
        // The picture data after SOS runs until the next real marker.
        if (marker === SOS) {
            while (end < file.length && !(file[end] === 0xff && isMarker(file[end + 1]))) end++;
        }
        if (marker === APP1) orientation = readOrientation(content) ?? orientation;
        if (shouldKeep(marker, content)) kept.push(file.subarray(at, end));
        at = end;
    }

    const parts = [
        Uint8Array.of(0xff, SOI),
        // The only part of the EXIF the picture needs: without it phone photos end up sideways.
        ...(orientation === 1 ? [] : [orientationSegment(orientation)]),
        ...kept,
        Uint8Array.of(0xff, EOI),
    ];
    const result = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
    }
    return result;
}

/** Inside picture data, FF 00 is an escaped FF and FF D0-D7 are restart points. */
function isMarker(byte: number) {
    return byte !== 0 && byte !== 0xff && !(byte >= 0xd0 && byte <= 0xd7);
}

function shouldKeep(marker: number, content: Uint8Array) {
    if (marker === COMMENT) return false;
    if (marker < APP0 || marker > APP15) return true;
    // Needed for the right colors: JFIF, the color profile and Adobe's color transform.
    return (
        (marker === APP0 && startsWith(content, "JFIF\0")) ||
        (marker === APP2 && startsWith(content, "ICC_PROFILE\0")) ||
        (marker === APP14 && startsWith(content, "Adobe"))
    );
}

function readOrientation(content: Uint8Array) {
    if (!startsWith(content, "Exif\0\0") || content.length < 16) return undefined;
    const tiff = new DataView(content.buffer, content.byteOffset + 6, content.length - 6);
    const little = tiff.getUint16(0) === 0x4949;
    const directory = tiff.getUint32(4, little);
    if (directory + 2 > tiff.byteLength) return undefined;
    const count = tiff.getUint16(directory, little);
    for (let index = 0; index < count; index++) {
        const entry = directory + 2 + index * 12;
        if (entry + 12 > tiff.byteLength) return undefined;
        if (tiff.getUint16(entry, little) !== 0x0112) continue;
        const value = tiff.getUint16(entry + 8, little);
        return value >= 1 && value <= 8 ? value : undefined;
    }
    return undefined;
}

/** An EXIF block with nothing in it but the orientation. */
function orientationSegment(orientation: number) {
    return Uint8Array.of(
        0xff, APP1, 0, 34, // Marker and length
        0x45, 0x78, 0x69, 0x66, 0, 0, // "Exif"
        0x4d, 0x4d, 0, 42, 0, 0, 0, 8, // Big-endian TIFF, directory at 8
        0, 1, // One entry: tag 0x0112, SHORT, 1 value
        0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0,
        0, 0, 0, 0, // No more directories
    );
}
