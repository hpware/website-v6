// GitHub and Hackatime numbers for the home page. Each returns null when its source is down.

export const GITHUB_USERNAME = "hpware";
export const HACKATIME_USERNAME = "Howard";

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

/** Hours of coding per day, for the past year. */
export async function getHackatime() {
    const DAY = 86_400_000;
    // Days start at midnight in Taiwan (UTC+8).
    const taiwanDate = (time: number) => new Date(time + 8 * 3_600_000).toISOString().slice(0, 10);
    const dates = Array.from({ length: 365 }, (_, i) => taiwanDate(Date.now() - (364 - i) * DAY));

    const data = await getJson<{ spans: { start_time: number; duration: number }[] }>(
        `https://hackatime.hackclub.com/api/v1/users/${HACKATIME_USERNAME}/heartbeats/spans?start_date=${dates[0]}T00:00:00%2B08:00`,
    );
    if (!data) return null;
    const seconds = new Map<string, number>();
    for (const { start_time, duration } of data.spans) {
        const date = taiwanDate(start_time * 1000);
        seconds.set(date, (seconds.get(date) ?? 0) + duration);
    }
    return dates.map((date) => ({ date, hours: (seconds.get(date) ?? 0) / 3600 }));
}
