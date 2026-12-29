import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { jsonRoute } from "../../../../lib/admin/utils";
import { registerPasskey } from "../../../../lib/admin/passkeys";
import { setToast } from "../../../../lib/admin/session";

export const POST = jsonRoute(async ({ url, cookies, request }) => {
    // The library validates the shape of the browser's response.
    const body: { name?: string; response: RegistrationResponseJSON } =
        await request.json();
    const name = body.name?.trim() || "Passkey";
    await registerPasskey(url, cookies, name, body.response);
    setToast(cookies, "Passkey added.");
    return { ok: true };
});
