import { betterAuth } from "better-auth";

export function configureAuth(getSecret: (key: string) => string | undefined) {
    const baseURL = getSecret("BETTER_AUTH_URL");
    const secret = getSecret("BETTER_AUTH_SECRET");
    const clientId = getSecret("GITHUB_CLIENT_ID");
    const clientSecret = getSecret("GITHUB_CLIENT_SECRET");
    if (!baseURL || !secret || !clientId || !clientSecret) return null;

    // Stateless sessions. GitHub's numeric ID survives sign-outs and handle changes.
    return betterAuth({
        baseURL,
        secret,
        user: { additionalFields: { githubId: { type: "string", required: true } } },
        socialProviders: {
            github: {
                clientId,
                clientSecret,
                mapProfileToUser: profile => ({
                    githubId: String(profile.id),
                    name: profile.login,
                }),
            },
        },
    });
}
