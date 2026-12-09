---
title: "想蹭台北城市科技大學的 WiFi 但沒有 IP 位置?"
description: "想蹭學校網路但蹭不了? 只能手動改了"
pubDate: 2026-12-09
updatedDate: 2026-12-09
author: "aaa"
status: "published"
---

## 感謝電算的 DHCP 伺服器決定不發 IPv4 我們只能手動打 IP 位置了

## 設定:

IP 位置 (IP Address): `120.102.56.XX` 或 `120.102.57.XX` 只要沒有跳 「已有裝置使用」就是可以用

網路遮罩 (Netmask): `255.255.254.0` 或 `/23`

路由器 (Router): `120.102.57.254`

## 如果你是電算:

你的 DHCP 我每次用都沒有 IPv4 位置， `TPCU`, `eduroam` 與 `TANetRoaming` 全部都一樣，拜託用一下私有的 IPv4 網段好不好 學生用的手機不需要公開的網段 😑
