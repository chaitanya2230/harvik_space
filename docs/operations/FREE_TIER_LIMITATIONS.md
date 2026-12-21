# Harvik Space — Strict ₹0 Free-Tier Limitations & Eligibility Notes

This document records verified legal/eligibility rules, capacity bounds, and technical trade-offs for **Option 1** (**Oracle Cloud Always Free Linux VM + GitHub**).

---

## 1. Platform Eligibility & Budget Summary (`₹0`)

| Service | Decision | Eligibility / Free-Tier Limits | Operational Limitations |
|---|---|---|---|
| **Oracle Cloud Always Free (`VM.Standard.A1.Flex`)** | **SELECTED (`₹0`)** | Internal company/commercial ops permitted under Oracle CSA (unlike 30-day evaluation Free Trial); **2 OCPUs + 12 GB RAM** (1,500 OCPU hrs + 9,000 GB hrs/mo free; legacy accounts received 4 OCPUs/24 GB), **200 GB** Block Storage (up to 5 backups), **10 TB/mo** outbound egress | Credit/debit card verification required at signup (never upgrade to PAYG without approval); India regions (`ap-mumbai-1`, `ap-hyderabad-1`) frequently hit `OUT_OF_HOST_CAPACITY`; **always-free idle reclamation rule** stops instances with <20% CPU utilization over 7 consecutive days; single VM = single point of failure without HA standby |
| **Frontend Static Delivery (Caddy + Nginx on same OCI VM)** | **SELECTED (`₹0`)** | Served directly from `frontend:80` behind Caddy 2 Let's Encrypt TLS | Eliminates cross-origin CORS complexity cleanly, though static JS/CSS assets share the VM's 10 TB/mo egress and 2 OCPUs (low impact thanks to zstd/gzip compression + Nginx asset headers) |
| **PostgreSQL + Redis + `/app/storage` (Same OCI VM)** | **SELECTED (`₹0`)** | Docker named volumes inside VM's 200 GB free Block Storage quota | Shares disk IOPS and RAM with LiveKit SFU; requires scheduled backups + off-VM `scp` downloads ([BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md)) |
| **Vercel Hobby** | **REJECTED (Policy Blocker)** | Terms of Service restrict Hobby strictly to **personal / non-commercial use** | Internal workplace apps for Harvik Technologies violate Hobby terms; Vercel Pro starts at `$20/mo/seat` (violates `₹0`) |
| **Cloudflare Pages** | **EXCLUDED (Owner Decision)** | Excluded per deployment instructions ("Do not use Cloudflare Pages as the frontend hosting platform") | N/A |

---

## 2. Meeting Concurrency Expectations (5–20 vs. 50–100 Users)

- **Small Daily Meetings (5–20 participants):** Expected to fit comfortably within `2 OCPUs / 12 GB RAM` + `10 TB/mo` egress on `VM.Standard.A1.Flex` using LiveKit adaptive stream/simulcast.
- **Large Rooms (50–100 participants):**
  - Local laptop Docker benchmark recorded `8.137%–10.936%` packet loss at `50–100` simulated participants due to CPU saturation (`197.54%–208.11%`).
  - A **2-OCPU** OCI A1 VM sharing PostgreSQL, Redis, FastAPI, Caddy, and LiveKit **does not guarantee 50–100 simultaneous active HD video streams** and must remain marked **BLOCKED / UNVERIFIED** until measured on the provisioned VM.
  - **Operational Practice:** Default large meetings (`>20`) to audio/presenter-camera mode or screen share until live VM measurements confirm headroom.
