---
title: "Moving to my own NS"
description: "Goodbye Cloudflare, hello a bunch of other things I need to maintain"
pubDate: 2026-12-31
updatedDate: 2026-12-31
author: "Howard Wu"
status: "published"
---

I have been a happy Cloudflare user for a while, but its time for a change. 99% Of all my CF usage are all not proxied. Only a few are, but they are all DDNS IP addresses, and does not need WAF protection at all.

## Servers

I mainly used Vultr for 99% of my deployments, however this is a NS server, I would like to NOT put all my eggs in one basket. So I used whatever I have

- Vultr
- UpCloud (only 4$ per month!!)
- GCP TW Spot VM (Thx Google for the 10$ of free credit on my Gemini Student sub)
- Whatever Racknerd
- A random taiwanese IP address
- Oracle FREE servers :D
  Yeah, a wack ton of random servers that I just have laying around waiting to be used for something useful, rn its finally the time.

## Why Technitium?

Technitium is a cool thing that I can have apps, and can cluster up everything via a private ZeroTier network (which I set that up after it got hacked... yeah bad timing), and everything is shipped there instead on the open internet (to prevent the `4` incident).

## IPv6 support

This system uses both IPv4 and IPv6 networking, but some nodes does not support IPv6

### IPv6 support missing

- Racknerd US NYC Node, so all US IPv6 traffic NEEDS to flow to Asia rn, that'll change in the near future.

## Regions missing

Some regions that does not have top tier support for my NS:

- North America users using IPv6
- South America
- The European Union
- Africa

## What I've learned?

DNS is hard. If you ping `2oo.dev` via `1.1.1.1` (Cloudflare's DNS server) it will report back **6** nameservers instead of the two I've set, well, thats querk on using Technitium clusters, each node MUST be there for some reason. but whatever. It works! At least porkbun won't just ban me and just nuke my `yuanhau.com` and `thme.cc` domains right? (pls don't) . This domain `yuanhau.com` and a few of my domains that I have used for a while like `hwtw.cc` and `hwtwco.uk` will be kept on Cloudflare for the time being, and yes, I still like Cloudflare, this is just fun and brings more DNS limits (since yhw.tw has been using like 170 DNS listing already)
![Getting 2oo.dev's dns data via running dig 2oo.dev via Cloudflare.](../../assets/blog/moving-to-my-own-ns-dig-2oo-dev.png)

## What will you get?

Of course, cool graphs! I've vibed up a page here, and its https://yuanhau.com/data/nameservers ! It includes all ASNs (providers) that have pinged my service! Its no longer boring graphs that Cloudflare provides now!

### And happy New Years! Happy 2027!

This is the final article ~~not so much of an article but a short post ig~~ of 2026! Thanks for reading!
