#!/bin/sh
# Every 5 minutes, reads Technitium DNS servers and sends their stats to the website, for servers
# that Convex can't reach itself. Settings are in .env.example; SITE_URL is optional.
set -o pipefail
site=${SITE_URL:-https://yuanhau.com}

# Certificates in /certs.pem are trusted for the DNS servers only, not for the website.
ca=/tmp/ca.pem
cat /etc/ssl/certs/ca-certificates.crt > $ca
[ -f /certs.pem ] && cat /certs.pem >> $ca

# Tokens go to curl through the environment, since other users can see a command's arguments.
read_api() {
    curl -sSf -m 20 --cacert $ca --variable %token --expand-header 'Authorization: Bearer {{token}}' "$url/api/$1"
}

# Picks fields one by one. The responses also hold the API token, client IPs and the domains
# people looked up, none of which may leave this network. Errors also come back as HTTP 200.
pick='
if length != 2 or any(.[]; .status != "ok") then error("API status \(map(.status))") else . end
| .[0].info as $server | .[1].response as $r | $r.mainChartData as $chart
| def series($label): first($chart.datasets[] | select(.label == $label) | .data) // [];
{ name: $name, info: {
    version: $server.version,
    upSince: $server.uptimestamp,
    stats: ($r.stats | {totalQueries, totalCached, totalBlocked, totalServerFailure, totalClients, zones, cachedEntries}),
    hours: [range($chart.labels | length) as $i
        | {time: $chart.labels[$i], total: (series("Total")[$i] // 0), blocked: (series("Blocked")[$i] // 0)}]
} }'

sync_server() {
    body=$({ read_api user/session/get && read_api 'dashboard/stats/get?type=LastDay&utc=true'; } |
        jq -cs --arg name "$name" "$pick") || return 1
    reply=$(printf %s "$body" | curl -sS -m 20 -w ' %{http_code}' --variable %NAMESERVER_SYNC_TOKEN \
        --expand-header 'Authorization: Bearer {{NAMESERVER_SYNC_TOKEN}}' \
        -H 'Content-Type: application/json' --data-binary @- "$site/api/nameservers/sync") || return 1
    case $reply in
        *' 200') ;;
        *) echo "Website: $reply" >&2; return 1 ;;
    esac
}

while true; do
    servers=$(printf %s "$TECHNITIUM_SERVERS" | jq -ce '.[] | {name, url, token} | select(all(.[]; type == "string"))' 2>/dev/null) ||
        echo 'No servers to sync. Is TECHNITIUM_SERVERS set, as in .env.example?' >&2
    [ -n "$servers" ] && printf '%s\n' "$servers" | while read -r server; do
        name=$(printf %s "$server" | jq -r .name)
        url=$(printf %s "$server" | jq -r '.url | rtrimstr("/")')
        token=$(printf %s "$server" | jq -r .token)
        export token
        if sync_server; then echo "$name: synced"; else echo "$name: failed, trying again in 5 minutes" >&2; fi
    done
    sleep 300
done
