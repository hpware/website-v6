// Run with: node --test scripts/technitium.test.ts
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, mock, test } from "node:test";
import { getNameservers, parseSync } from "../src/lib/technitium.ts";

const errors = mock.method(console, "error", () => {});
beforeEach(() => errors.mock.resetCalls());

const session = {
    status: "ok", username: "secret-user", token: "tok-secret",
    info: { version: "15.0", uptimestamp: "2026-12-01T00:00:00Z", dnsServerDomain: "secret.internal" },
};
const dashboard = {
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
};

const technitium = createServer((request, response) => {
    const replies: Record<string, object> = {
        "/dns/api/user/session/get": session,
        "/dns/api/dashboard/stats/get?type=LastDay&utc=true": dashboard,
    };
    const reply = replies[request.url ?? ""];
    if (!reply) response.statusCode = 404;
    const authorized = request.headers.authorization === "Bearer tok-secret";
    response.end(JSON.stringify(authorized ? reply ?? {} : { status: "invalid-token" }));
});
let url = "";
before(async () => {
    await new Promise<void>((resolve) => technitium.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(technitium.address() as AddressInfo).port}/dns`;
});
after(() => {
    technitium.close();
    technitium.closeAllConnections();
});

const read = (...tokens: string[]) =>
    getNameservers(JSON.stringify(tokens.map((token, index) => ({ name: `ns${index + 1}`, url, token }))));

async function readInfo() {
    const [{ info }] = await read("tok-secret");
    assert.ok(info);
    return info;
}

test("returns totals and hours without private response data", async () => {
    const info = await readInfo();
    assert.equal(info.version, "15.0");
    assert.equal(info.stats.totalQueries, 30);
    assert.deepEqual(info.hours[1], { time: "2026-12-30T01:00:00Z", total: 20, blocked: 2 });
    assert.doesNotMatch(JSON.stringify(info), /secret|10\.0\.0\.5|127\.0\.0\.1/);
});

test("a trailing slash in the URL is fine", async () => {
    const [server] = await getNameservers(JSON.stringify([{ name: "ns1", url: `${url}/`, token: "tok-secret" }]));
    assert.ok(server.info);
});

test("one failing server doesn't affect the others", async () => {
    const [bad, good] = await read("bad", "tok-secret");
    assert.deepEqual(bad, { name: "ns1", info: null });
    assert.ok(good.info);
});

test("missing or malformed config gives no servers and never logs its contents", async () => {
    assert.deepEqual(await getNameservers(undefined), []);
    assert.deepEqual(await getNameservers('[{"token":"hush"'), []);
    assert.deepEqual(await getNameservers('[{"token":"hush"}]'), []);
    const logged = errors.mock.calls.map((call) => call.arguments);
    assert.equal(logged.length, 2);
    assert.doesNotMatch(JSON.stringify(logged), /hush/);
});

test("sync bodies are checked and stripped of unknown fields", async () => {
    const info = await readInfo();
    const valid = { name: "ns1", info };
    assert.deepEqual(parseSync(valid), valid);
    assert.deepEqual(parseSync({
        ...valid, token: "x",
        info: {
            ...info, topClients: ["10.0.0.5"], stats: { ...info.stats, extra: 1 },
            hours: info.hours.map((hour) => ({ ...hour, extra: 1 })),
        },
    }), valid);
    for (const bad of [
        null, [], {}, { ...valid, name: "" }, { ...valid, info: null },
        { ...valid, info: { ...info, upSince: "yesterday-ish" } },
        { ...valid, info: { ...info, stats: { ...info.stats, zones: "4" } } },
        { ...valid, info: { ...info, stats: { totalQueries: 1 } } },
        { ...valid, info: { ...info, hours: [null] } },
        { ...valid, info: { ...info, hours: Array(49).fill(info.hours[0]) } },
    ]) assert.equal(parseSync(bad), null);
});
