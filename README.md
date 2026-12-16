**English** | [简体中文](README.zh-CN.md)

# cf-borrowed-exit-clock-multi

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-orange?logo=cloudflare&logoColor=white)
![Workers](https://img.shields.io/badge/Workers-JavaScript-yellow?logo=javascript&logoColor=black)
![VLESS](https://img.shields.io/badge/Protocol-VLESS-blue)
![Regions](https://img.shields.io/badge/Regions-247-green)

> The multi-region edition of [cf-borrowed-exit-clock](https://github.com/mydsse/cf-borrowed-exit-clock):
> **one Pages project, many regions.** Put several landing hostnames in a
> single `PROXYIPS` variable and the Worker generates one node per region.

## How it differs from the single-region edition

| | Single-region | Multi-region (this repo) |
|---|---|---|
| Projects | one per region | **one project total** |
| Variable | `PROXYIP=jp.xxxx.com` | `PROXYIPS=jp.xxxx.com,us.xxxx.com,tw.xxxx.com` |
| Node path | `/` | `/jp`, `/us`, `/tw` (per region) |
| Subscription | one node | all regions in one subscription |
| Homepage | that region's clock | region buttons, click to switch clock + landmark background |

Adding a region = add one hostname to `PROXYIPS`. No code change,
no new project. Each hostname's prefix must be the country code
(`jp.`, `us.`, `tw.` ...), pointing (DNS-only / grey cloud) at a
landing pool, or use a pool hostname directly.

## Deploy

1. Create a Cloudflare Pages project with a neutral name,
   e.g. `my-clock-all-a1b2c3`, using **Direct Upload**.
2. Before the first deployment, set Production variables:

   | Variable | Value |
   |---|---|
   | `UUID` | generate one with v2rayN / v2ray |
   | `PROXYIPS` | comma-separated landing hostnames, e.g. `jp.xxxx.com,us.xxxx.com,tw.xxxx.com` |
   | `SUB_TOKEN` | your subscription path token, e.g. `Ab12Cd34` |

3. Zip `_worker.js` + `index.html` and upload. Deploy **once**;
   do not keep changing variables and redeploying.
4. Open the homepage: region buttons on top, click to see each
   region's clock, timezone and landmark background.
5. Subscription: `https://<project>.pages.dev/<SUB_TOKEN>`
   returns one `vless://` node per region, alias = flag + Chinese
   region name.

## Client notes

- Path is per region (`/jp` etc.), already set in the subscription.
- Turn UDP off (TCP only).
- Verify the exit region at `https://www.cloudflare.com/cdn-cgi/trace`
  (`loc=` should match the region). Non-Cloudflare sites may exit
  via Cloudflare WARP instead; that is expected.

## Notes

- 247 regions auto-detected (name, flag, timezone); 68 have
  landmark backgrounds, others fall back to scenery.
- Landing exits are third-party pool machines; they may rotate.
  If a pool dies, just change your DNS CNAME target.
- Trade-off vs one project per region: simpler management, but a
  single point of failure and one shared hostname for all nodes.
