import { jsonRoute } from "../../../../lib/admin/utils";
import { registrationOptions } from "../../../../lib/admin/passkeys";

export const POST = jsonRoute(({ url, cookies }) => registrationOptions(url, cookies));
