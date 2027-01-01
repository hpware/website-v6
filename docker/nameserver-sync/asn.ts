// Finds which network (ASN) IP addresses belong to, using the free database from
// https://iptoasn.com, so client IPs never have to be sent to a lookup service.

export interface Network {
    asn: number;
    name: string;
}

// A key that sorts in the same order as the address, or null if it's not an IP address.
function ipKey(ip: string): string | null {
    if (!ip.includes(":")) {
        const parts = ip.split(".").map(Number);
        if (parts.length !== 4 || !parts.every((part) => part >= 0 && part <= 255)) return null;
        return "4" + String.fromCharCode(...parts);
    }
    const [head, tail] = ip.split("::");
    const groups = (part: string | undefined) => (part ? part.split(":").map((group) => parseInt(group, 16)) : []);
    const start = groups(head);
    const end = groups(tail);
    const zeros = tail === undefined ? 0 : 8 - start.length - end.length;
    if (zeros < 0) return null;
    const all = [...start, ...Array<number>(zeros).fill(0), ...end];
    return all.length === 8 && all.every((group) => group >= 0 && group <= 0xffff)
        ? "6" + String.fromCharCode(...all)
        : null;
}

// `nextLine` reads the database: "start\tend\tASN\tcountry\tname", with IPv4 first and then IPv6,
// both in order. Going through both sorted lists together avoids keeping the database in memory.
export function findNetworks(ips: string[], nextLine: () => string | null): Map<string, Network> {
    const found = new Map<string, Network>();
    const wanted = ips
        .map((ip) => ({ ip, key: ipKey(ip) }))
        .filter((entry): entry is { ip: string; key: string } => entry.key !== null)
        .sort((a, b) => (a.key < b.key ? -1 : 1));

    let index = 0;
    for (let line = nextLine(); line !== null && index < wanted.length; line = nextLine()) {
        const [start, end, asn, , name] = line.split("\t");
        const endKey = ipKey(end ?? "");
        if (endKey === null || endKey < wanted[index].key) continue;
        const startKey = ipKey(start) ?? "";
        for (; index < wanted.length && wanted[index].key <= endKey; index++) {
            if (wanted[index].key >= startKey && asn !== "0") {
                found.set(wanted[index].ip, { asn: Number(asn), name });
            }
        }
    }
    return found;
}
