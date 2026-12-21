# Harvik Space — DNS & Temporary Address Setup

> **Domain Decision:** Company domain configuration is deferred by owner decision. Do **not** create or modify DNS records for this initial deployment. Use a temporary Oracle VM address now and follow [DOMAIN_MIGRATION_GUIDE.md](./DOMAIN_MIGRATION_GUIDE.md) when migrating to a company domain later.

---

## 1. Initial Deployment Without Company DNS Changes

| Mode | `HARVIK_DOMAIN` Setting in `.env` | Browser Behavior | DNS Change Needed |
|---|---|---|---|
| **Temporary HTTPS (`sslip.io` — Recommended)** | `<VM-IP-WITH-HYPHENS>.sslip.io` | Automatic Let's Encrypt HTTPS via Caddy -> **camera, mic, screen share, and `wss://` work normally** | **None** |
| **Temporary HTTP Raw IP (Non-Media Testing)** | `:80` | Plain `http://<ORACLE_VM_PUBLIC_IP>` -> **browsers block camera/microphone (`navigator.mediaDevices`)** | **None** |

---

## 2. Future Company-Domain DNS Records (Deferred — Requires Owner Approval Later)

When migrating later (zero application code changes required — see [DOMAIN_MIGRATION_GUIDE.md](./DOMAIN_MIGRATION_GUIDE.md)), add DNS `A` (and optional `AAAA`) records with **direct DNS-only** resolution pointing to `<ORACLE_VM_PUBLIC_IP>`:

- **Single-Origin Option (Recommended):**
  - `app.company.com` or `meet.company.com` (`A` -> `<ORACLE_VM_PUBLIC_IP>`)
- **Split-Subdomain Option (Only If Required):**
  - `app.company.com` (`A` -> `<ORACLE_VM_PUBLIC_IP>` — React/Nginx UI)
  - `api.company.com` (`A` -> `<ORACLE_VM_PUBLIC_IP>` — FastAPI REST + `/ws/*`)
  - `meet.company.com` (`A` -> `<ORACLE_VM_PUBLIC_IP>` — LiveKit `/livekit` WSS + UDP `7882` / TCP `7881`)

*(Confirm `80/tcp` and `443/tcp+udp` are open on OCI VCN and VM firewall before enabling Let's Encrypt TLS on any domain.)*
