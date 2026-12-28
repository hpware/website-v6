/** The blog's tags and their labels, in the order the filter shows them. */
export const tagLabels = {
    homelab: "Homelab",
    security: "資安",
    dev: "程式",
    life: "生活",
    food: "美食",
} as const;

export type Tag = keyof typeof tagLabels;

/** The tag of each blog post, by its file name (without .md). Food reviews are always "food". */
export const postTags: Record<string, Tag> = {
    "2024-recap-and-future": "dev",
    "2024-zed-editor": "dev",
    "2025-jan-phishing-attempt": "security",
    "2025-shlink-oopsy": "homelab",
    "claude-changed-how-i-look-at-vibe-coding": "dev",
    "coding-story-1": "dev",
    "copyparty-instance-dosed": "security",
    "firewall-died-2026-07-11": "homelab",
    "how-i-used-git-submodules-to-incorporate-nuxt-content": "dev",
    "incident-report-2026-04-30": "homelab",
    "incident-report-2026-06-26": "homelab",
    "ipv6-security-incident-2026-08-30": "security",
    "japan-trip-2024-wp-243": "life",
    "ku-kung-north-2024-visit-wp-303": "life",
    "learning-bgp": "homelab",
    "liva-z-pfsense-firewall-1": "homelab",
    "migration-20260119": "homelab",
    "orchid-island-trip-2022-wp-30": "life",
    "patching-copydotfail": "security",
    "rando-sip-at-my-house": "homelab",
    "same-dev-experience": "dev",
    "tpcu-wifi-no-ipv4": "life",
    "trmnl-thoughts": "homelab",
    "v5-wesbite-is-online": "dev",
};
