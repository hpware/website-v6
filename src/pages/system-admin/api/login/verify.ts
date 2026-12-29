import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { jsonRoute } from "../../../../lib/admin/utils";
import { signInWithPasskey } from "../../../../lib/admin/passkeys";

export const POST = jsonRoute(async ({ url, cookies, request }) => {
    // The library validates the shape of the browser's response.
    const response: AuthenticationResponseJSON = await request.json();
    await signInWithPasskey(url, cookies, response);
    return { ok: true };
});
