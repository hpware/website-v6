// Reads server info and query totals from Technitium DNS servers (https://technitium.com/dns/)
// for the public nameservers page. The data is stored in Convex, which either pulls it from the
// servers itself (convex/nameservers.ts) or gets it from a service that posts to
// /api/nameservers/sync (such as docker/nameserver-sync). API docs:
// https://github.com/TechnitiumSoftware/DnsServer/blob/master/APIDOCS.md

export interface ServerConfig {
    name: string; // Shown publicly
    url: string; // Web console base URL, never shown
    token: string;
}

// Only the fields used here.
interface SessionResponse {
    status: string;
    info: { version: string; uptimestamp: string };
}

interface Stats {
    totalQueries: number;
    totalRefused: number;
    totalServerFailure: number;
    totalClients: number;
    zones: number;
    cachedEntries: number;
}

interface StatsResponse {
    status: string;
    response: {
        stats: Stats;
        mainChartData: {
            labels: string[];
            datasets: { label: string; data: number[] }[];
        };
    };
}

export interface HourQueries {
    time: string;
    total: number;
    blocked: number;
}

// Queries from one network (ASN, usually an internet or hosting provider).
export interface AsnQueries {
    asn: number;
    name: string;
    queries: number;
}

export interface NameserverInfo {
    version: string;
    upSince: string;
    // Totals for the past 24 hours, except zones and cachedEntries, which are current.
    stats: Stats;
    hours: HourQueries[];
    // Only docker/nameserver-sync sends these. Covers the 1,000 busiest clients, which is as many
    // as Technitium lists.
    asns?: AsnQueries[];
}

export interface Nameserver {
    name: string;
    info: NameserverInfo | null; // null when the server can't be read
}

function pickStats(stats: Stats): Stats {
    return {
        totalQueries: stats.totalQueries,
        totalRefused: stats.totalRefused,
        totalServerFailure: stats.totalServerFailure,
        totalClients: stats.totalClients,
        zones: stats.zones,
        cachedEntries: stats.cachedEntries,
    };
}

export function parseConfig(config: string | undefined): ServerConfig[] {
    if (!config) return [];
    try {
        const servers: unknown = JSON.parse(config);
        if (
            Array.isArray(servers) &&
            servers.every((server) =>
                ["name", "url", "token"].every((key) => typeof server?.[key] === "string"),
            )
        ) {
            return servers;
        }
    } catch {
        // Reported below, without the contents: they include tokens.
    }
    console.error('TECHNITIUM_SERVERS must be JSON like [{"name":"ns1","url":"https://...","token":"..."}]');
    return [];
}

// docker/nameserver-sync passes its own, because it runs without fetch.
export type GetJson = (url: string, token: string) => Promise<unknown>;

const fetchJson: GetJson = async (url, token) => {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};

async function callApi<T extends { status: string }>(server: ServerConfig, path: string, getJson: GetJson): Promise<T> {
    const body = (await getJson(`${server.url.replace(/\/$/, "")}/${path}`, server.token)) as T;
    // Errors such as an invalid token also come back as HTTP 200.
    if (body.status !== "ok") throw new Error(`API status "${body.status}"`);
    return body;
}

async function getInfo(server: ServerConfig, getJson: GetJson): Promise<NameserverInfo> {
    const [session, { response }] = await Promise.all([
        callApi<SessionResponse>(server, "api/user/session/get", getJson),
        callApi<StatsResponse>(server, "api/dashboard/stats/get?type=LastDay&utc=true", getJson),
    ]);
    const { stats, mainChartData } = response;
    const series = (label: string) =>
        mainChartData.datasets.find((dataset) => dataset.label === label)?.data ?? [];
    const total = series("Total");
    const blocked = series("Blocked");

    // Pick fields one by one. The responses also hold the API token, client IPs and the
    // domains people looked up, none of which may reach the page.
    return {
        version: session.info.version,
        upSince: session.info.uptimestamp,
        stats: pickStats(stats),
        hours: mainChartData.labels.map((time, index) => ({
            time,
            total: total[index] ?? 0,
            blocked: blocked[index] ?? 0,
        })),
    };
}

// The busiest clients of the past 24 hours. These are IP addresses, so they mustn't be published.
export async function getTopClients(server: ServerConfig, getJson: GetJson): Promise<{ name: string; hits: number }[]> {
    const { response } = await callApi<{ status: string; response: { topClients: { name: string; hits: number }[] } }>(
        server,
        "api/dashboard/stats/getTop?type=LastDay&statsType=TopClients&limit=1000&utc=true",
        getJson,
    );
    return response.topClients;
}

// `config` is the TECHNITIUM_SERVERS environment variable.
export async function getNameservers(
    config: string | undefined,
    getJson: GetJson = fetchJson,
): Promise<Nameserver[]> {
    return Promise.all(
        parseConfig(config).map(async (server) => {
            try {
                return { name: server.name, info: await getInfo(server, getJson) };
            } catch (error) {
                console.error(
                    `Technitium server ${server.name}:`,
                    error instanceof Error ? error.message : "request failed",
                );
                return { name: server.name, info: null };
            }
        }),
    );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;
const isCount = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value) && value >= 0;
const isDate = (value: unknown): value is string =>
    typeof value === "string" && !Number.isNaN(Date.parse(value));

const isAsn = (value: unknown) =>
    isRecord(value) &&
    isCount(value.asn) &&
    isCount(value.queries) &&
    typeof value.name === "string" &&
    value.name.length <= 100;

// Checks a body posted to /api/nameservers/sync. Unknown fields are dropped, so a service
// that sends too much can't put it on the page. Returns null if it's not valid.
export function parseSync(body: unknown): { name: string; info: NameserverInfo } | null {
    if (!isRecord(body) || !isRecord(body.info)) return null;
    const { name } = body;
    const { version, upSince, stats, hours, asns } = body.info;
    if (typeof name !== "string" || name === "" || name.length > 100) return null;
    if (typeof version !== "string" || version.length > 50 || !isDate(upSince)) return null;
    if (!isRecord(stats) || !Array.isArray(hours) || hours.length > 48) return null;

    const picked = pickStats(stats as unknown as Stats);
    if (!Object.values(picked).every(isCount)) return null;
    if (!hours.every((hour) => isRecord(hour) && isDate(hour.time) && isCount(hour.total) && isCount(hour.blocked))) {
        return null;
    }
    if (asns !== undefined && !(Array.isArray(asns) && asns.length <= 1000 && asns.every(isAsn))) return null;
    return {
        name,
        info: {
            version,
            upSince,
            stats: picked,
            hours: hours.map(({ time, total, blocked }: HourQueries) => ({ time, total, blocked })),
            ...(asns && { asns: asns.map(({ asn, name, queries }: AsnQueries) => ({ asn, name, queries })) }),
        },
    };
}
