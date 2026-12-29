import type { Locale } from "../i18n";

type Milestone = Record<Locale, { title: string; summary: string }>;

// Key each milestone by the blog post that documents it.
export const milestones: Record<string, Milestone> = {
    "learning-bgp": {
        "zh-TW": {
            title: "用三台虛擬機學 BGP",
            summary: "用 FRR 讓三台 Debian 虛擬機互相交換路由，再從筆電確認三個網段都連得到。",
        },
        en: {
            title: "Learning BGP with three virtual machines",
            summary: "Three Debian VMs exchanged routes through FRR, and my laptop could reach all three networks.",
        },
    },
    "incident-report-2026-06-26": {
        "zh-TW": {
            title: "三條網路斷了一條，為什麼 DNS 也掛了？",
            summary: "另外兩條線路都正常，防火牆卻把所有 DNS 查詢都送往斷掉的那條。",
        },
        en: {
            title: "Why did DNS go down with one of three connections?",
            summary: "The other two still worked, but the firewall sent every DNS query through the dead one.",
        },
    },
    "v5-wesbite-is-online": {
        "zh-TW": {
            title: "用 Next.js 重寫第五版網站",
            summary: "用過 Vue 和 Nuxt 後，我又回到 React。部落格用 Next.js 做，登入交給 Clerk。",
        },
        en: {
            title: "Rebuilding my site with Next.js",
            summary: "After Vue and Nuxt, I came back to React. I built the blog with Next.js and left sign-in to Clerk.",
        },
    },
    "how-i-used-git-submodules-to-incorporate-nuxt-content": {
        "zh-TW": {
            title: "把 Obsidian 裡的文章接到 Nuxt Content",
            summary: "我用 Git 子模組把文章和程式碼分開。部署時，Vercel 只檢查主儲存庫的提交者。",
        },
        en: {
            title: "Connecting Obsidian to Nuxt Content",
            summary: "I kept my posts in a Git submodule. When I deployed the site, Vercel only checked who committed to the main repo.",
        },
    },
    "2024-recap-and-future": {
        "zh-TW": {
            title: "從一個 App.vue 到多個頁面",
            summary: "原本整個網站都塞在一個檔案裡。後來用 Vue Router 分頁，再讓 Nuxt 依檔案產生網址。",
        },
        en: {
            title: "Growing beyond a single App.vue",
            summary: "My first Vue site was one file. Vue Router split it into pages, then Nuxt built the routes from my files.",
        },
    },
    "liva-z-pfsense-firewall-1": {
        "zh-TW": {
            title: "把 LIVA Z 變成防火牆",
            summary: "在迷你電腦上裝 pfSense，擋在網頁伺服器前面，對外 IP 也移到了防火牆上。",
        },
        en: {
            title: "Turning a LIVA Z into a firewall",
            summary: "I put pfSense on a mini PC in front of my web server, and the public IP address moved to the firewall.",
        },
    },
};
