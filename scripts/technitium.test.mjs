import { afterEach, expect, spyOn, test } from "bun:test";
import { getNameservers, parseSync } from "../src/lib/technitium.ts";

const servers = [];
const errors = spyOn(console, "error").mockImplementation(() => {});
afterEach(() => {
    servers.splice(0).forEach((server) => server.stop(true));
    errors.mockClear();
});

function technitium(token) {
    const server = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(request) {
            const { pathname, searchParams } = new URL(request.url);
            if (request.headers.get("authorization") !== `Bearer ${token}`) {
                return Response.json({ status: "invalid-token" });
            }
            if (pathname === "/dns/api/user/session/get") {
                return Response.json({
                    status: "ok", username: "secret-user", token,
                    info: { version: "15.0", uptimestamp: "2026-12-01T00:00:00Z", dnsServerDomain: "secret.internal" },
                });
            }
            expect(pathname).toBe("/dns/api/dashboard/stats/get");
            expect(searchParams.get("type")).toBe("LastDay");
            return Response.json({
                status: "ok",
                response: {
                    stats: {
                        totalQueries: 30, totalCached: 15, totalBlocked: 3, totalServerFailure: 1,
                        totalClients: 2, zones: 4, cachedEntries: 50, secretExtra: 1,
                    },
                    mainChartData: {
                        labels: ["2026-12-30T00:00:00Z", "2026-12-30T01:00:00Z"],
                        datasets: [{ label: "Total", data: [10, 20] }, { label: "Blocked", data: [1, 2] }],
                    },
                    topClients: [{ name: "10.0.0.5", domain: "secret-laptop.home" }],
                    topDomains: [{ name: "secret-lookup.example" }],
                },
            });
        },
    });
    servers.push(server);
    return `http://127.0.0.1:${server.port}/dns`;
}

test("returns totals and hours without private response data", async () => {
    const [server] = await getNameservers(JSON.stringify([{ name: "ns1", url: technitium("tok-secret"), token: "tok-secret" }]));
    expect(server.info.version).toBe("15.0");
    expect(server.info.stats.totalQueries).toBe(30);
    expect(server.info.hours[1]).toEqual({ time: "2026-12-30T01:00:00Z", total: 20, blocked: 2 });
    expect(JSON.stringify(server)).not.toMatch(/secret|10\.0\.0\.5|127\.0\.0\.1/);
});

test("one failing server doesn't affect the others", async () => {
    const url = technitium("good");
    const result = await getNameservers(JSON.stringify([
        { name: "ns1", url, token: "bad" },
        { name: "ns2", url, token: "good" },
    ]));
    expect(result[0]).toEqual({ name: "ns1", info: null });
    expect(result[1].info).not.toBeNull();
});

test("missing or malformed config gives no servers and never logs its contents", async () => {
    expect(await getNameservers(undefined)).toEqual([]);
    expect(await getNameservers('[{"token":"hush"')).toEqual([]);
    expect(await getNameservers('[{"token":"hush"}]')).toEqual([]);
    expect(errors).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(errors.mock.calls)).not.toContain("hush");
});

test("sync bodies are checked and stripped of unknown fields", async () => {
    const [{ info }] = await getNameservers(JSON.stringify([{ name: "ns1", url: technitium("t"), token: "t" }]));
    const valid = { name: "ns1", info };
    expect(parseSync(valid)).toEqual(valid);
    expect(parseSync({
        ...valid, token: "x",
        info: { ...info, topClients: ["10.0.0.5"], stats: { ...info.stats, extra: 1 }, hours: info.hours.map((hour) => ({ ...hour, extra: 1 })) },
    })).toEqual(valid);
    for (const bad of [
        null, [], {}, { ...valid, name: "" }, { ...valid, info: null },
        { ...valid, info: { ...info, upSince: "yesterday-ish" } },
        { ...valid, info: { ...info, stats: { ...info.stats, zones: "4" } } },
        { ...valid, info: { ...info, stats: { totalQueries: 1 } } },
        { ...valid, info: { ...info, hours: [null] } },
        { ...valid, info: { ...info, hours: Array(49).fill(info.hours[0]) } },
    ]) expect(parseSync(bad)).toBeNull();
});
