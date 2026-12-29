import { jsonRoute } from "../../../../lib/admin/utils";
import { authenticationOptions } from "../../../../lib/admin/passkeys";

export const POST = jsonRoute(({ url, cookies }) => authenticationOptions(url, cookies));
