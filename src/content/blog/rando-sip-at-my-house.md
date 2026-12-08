---
title: "Rando SIP system at my house!"
description: "uhhh I'm too bored"
pubDate: 2026-12-08
updatedDate: 2026-12-08
author: "Howard Wu"
status: "draft"
---

## Why?

So recently, my parents wanted me to build a "basic" phone system with my old phone, welp, I thought this is the perfect opportunity to make a SIP network within my home. Is it overkill? Absolutely. Is it fun securing everything and did my laziness affect the security of ts entire setup? No and Yes.

## The stack

So for this build out I asked _ahm ahm_ ~~ChatGPT~~ on what SIP apps should I use that are free, so I selected "FreeSIP" its a cool modern piece of software that supports CallKit. Next the PBX software, so I'm just browsing community-scripts.org and saw "FreePBX" which is cool, so I choose that. And the phones, I looked between Taobao and Shopee and saw this gem, which is sooo cheap that I bought it 😆 (250 for 2!)![[Building a random SIP system at my house-1794589975889.webp]]

### TLS

I used `acme.sh` + `DNS-01 via CF` to get the CA certificate

## The fancy physical phones

## ~~Let me complain~~

### ADVERTISEMENTS in FreePBX

Look, I love OSS software, and I really don't hate ads within OSS software, but the ads in FreePBX is just a bit too much for me, like really you FORCE ME to watch like 6 pages of advertisement before I can even use the software? like WTH

### FreeSIP

FreeSIP (as of Nov. 15 2026) does not support 5061, which is SIP over TLS. So I'm required to open `5060` to the world wide web, which is not really good.

## Whats the point?

### Sources used while working on this:

TLS: https://techblog.glendaleacademy.org/voip/securing-calls-with-tls-and-srtp
