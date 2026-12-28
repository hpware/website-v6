// GitHub and Hackatime numbers for the home page. Each returns null when its source is down.

export const GITHUB_USERNAME = "hpware";
/** Hackatime username or Slack ID. The Hackatime card stays hidden while this is empty. */
export const HACKATIME_USERNAME = "";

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

export async function getGithubActivity() {
    // GitHub's own API needs a token for contribution counts; this one reads the public profile.
    const data = await getJson<{
        total: { lastYear: number };
        contributions: GithubDay[];
    }>(`https://github-contributions-api.jogruber.de/v4/${GITHUB_USERNAME}?y=last`);
    return data && { pastYear: data.total.lastYear, days: data.contributions };
}

export async function getHackatime() {
    if (!HACKATIME_USERNAME) return null;
    const start = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const stats = await getJson<{ total_seconds: number }>(
        `https://hackatime.hackclub.com/api/v1/users/${encodeURIComponent(HACKATIME_USERNAME)}/stats?total_seconds=true&start_date=${start}`,
    );
    return stats && { hours: Math.round(stats.total_seconds / 3600) };
}
