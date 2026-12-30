// GitHub numbers for the home page.

export const GITHUB_USERNAME = "hpware";

/** level is how green GitHub paints the day, 0 to 4. */
type GithubDay = { date: string; count: number; level: number };

async function getJson<T>(url: string): Promise<T | null> {
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
        return response.ok ? ((await response.json()) as T) : null;
    } catch {
        return null;
    }
}

/** Null when the source is down. */
export async function getGithubActivity() {
    // GitHub's own API needs a token for contribution counts; this one reads the public profile.
    const data = await getJson<{
        total: { lastYear: number };
        contributions: GithubDay[];
    }>(`https://github-contributions-api.jogruber.de/v4/${GITHUB_USERNAME}?y=last`);
    return data && { pastYear: data.total.lastYear, days: data.contributions };
}
