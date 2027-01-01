import type { APIRoute } from "astro";
import { commentAuth } from "../../../lib/commentAuth";

// Only GitHub may supply the profile fields used for comment ownership.
export const ALL: APIRoute = ({ request, params }) => {
    if (!commentAuth) return new Response(null, { status: 503 });
    const route = request.method + " " + params.path;
    if (!["GET callback/github", "POST sign-in/social", "POST sign-out"].includes(route)) {
        return new Response(null, { status: 404 });
    }
    return commentAuth.handler(request);
};
