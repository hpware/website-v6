// Browser helper: asks the server for the camera info in a photo's file (src/pages/api/photo-info.ts).
import type { Camera } from "./camera";
import { EXIF_HOSTS } from "./photoHosts";

const requests = new Map<string, Promise<Camera | undefined>>();

export function loadCamera(src: string): Promise<Camera | undefined> {
    const url = new URL(src, location.href);
    // Images built into the site have had their EXIF removed.
    if (!EXIF_HOSTS.includes(url.hostname)) return Promise.resolve(undefined);

    let request = requests.get(url.href);
    if (!request) {
        request = fetch(`/api/photo-info?${new URLSearchParams({ src: url.href })}`)
            .then(async (response) => {
                if (!response.ok) throw new Error(`Photo info failed (${response.status}).`);
                const { camera } = (await response.json()) as { camera: Camera | null };
                return camera ?? undefined;
            })
            .catch(() => {
                requests.delete(url.href); // Try again next time.
                return undefined;
            });
        requests.set(url.href, request);
    }
    return request;
}
