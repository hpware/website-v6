import type { Locale } from "../i18n";

type Milestone = Record<Locale, { title: string; summary: string }>;

// Key each milestone by the blog post that documents it.
export const milestones: Record<string, Milestone> = {
    "learning-bgp": {
        "zh-TW": {
            title: "用三台虛擬機學 BGP",
            summary: "我在 Proxmox 上開了三台 Debian 虛擬機，用 FRR 讓它們交換路由，再從筆電測試三個網段能不能互通。",
        },
        en: {
            title: "Learning BGP with three virtual machines",
            summary: "I set up FRR on three Debian VMs in Proxmox, had them exchange routes, then checked that my laptop could reach all three networks.",
        },
    },
    "incident-report-2026-06-26": {
        "zh-TW": {
            title: "三條網路斷了一條，為什麼 DNS 也掛了？",
            summary: "家裡還有兩條對外線路能用，內網卻查不到網域名稱。我一路查到防火牆，才發現所有 DNS 查詢都走同一個閘道。",
        },
        en: {
            title: "Why did DNS go down with one of three connections?",
            summary: "Two internet connections still worked, but devices at home couldn’t resolve domain names. I traced the problem to the firewall, which sent every DNS query through a single gateway.",
        },
    },
    "v5-wesbite-is-online": {
        "zh-TW": {
            title: "用 Next.js 重寫第五版網站",
            summary: "用了一陣子 Vue 和 Nuxt 後，我回頭試了 React。這次用 Next.js 做部落格，登入功能則交給 Clerk。",
        },
        en: {
            title: "Rebuilding my site with Next.js",
            summary: "After spending time with Vue and Nuxt, I came back to React for version five of my site. I built the blog with Next.js and used Clerk for sign-in.",
        },
    },
    "how-i-used-git-submodules-to-incorporate-nuxt-content": {
        "zh-TW": {
            title: "把 Obsidian 裡的文章接到 Nuxt Content",
            summary: "我想在 Obsidian 寫文章，又想讓網站程式碼留在外面。用 Git 子模組把兩邊接起來後，我才弄懂 Vercel 會根據哪個儲存庫的提交來部署。",
        },
        en: {
            title: "Connecting Obsidian to Nuxt Content",
            summary: "I wanted to write in Obsidian while keeping the site code outside my vault. Using a Git submodule taught me which repository’s commits trigger a Vercel deployment.",
        },
    },
    "2024-recap-and-future": {
        "zh-TW": {
            title: "從一個 App.vue 到多個頁面",
            summary: "剛開始寫 Vue 時，我把整個網站都塞進 App.vue。後來我用 Vue Router 把頁面分開，再試著用 Nuxt 的檔案結構來決定網址。",
        },
        en: {
            title: "Growing beyond a single App.vue",
            summary: "I put my whole first Vue site in App.vue. Later I split it into pages with Vue Router, then tried letting Nuxt build the routes from my files.",
        },
    },
    "liva-z-pfsense-firewall-1": {
        "zh-TW": {
            title: "把 LIVA Z 變成防火牆",
            summary: "我在一台迷你電腦上裝了 pfSense，把網頁伺服器放在它後面。這下，對外的 IP 位址就落在防火牆上了。",
        },
        en: {
            title: "Turning a LIVA Z into a firewall",
            summary: "I installed pfSense on a mini PC and put my web server behind it. That moved the public IP address from the server to the firewall.",
        },
    },
};
