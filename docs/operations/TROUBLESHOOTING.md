# Harvik Space — Operations & Deployment Troubleshooting (Option 1)

---

## 1. Oracle Cloud Free VM Provisioning (`OUT_OF_HOST_CAPACITY`)

- **Symptom:** OCI returns `Out of host capacity` when launching `VM.Standard.A1.Flex` in `ap-mumbai-1` or `ap-hyderabad-1`.
- **Resolution (Strictly ₹0):**
  1. Test every Availability Domain in your home region.
  2. Temporarily launch a smaller slice (`1 OCPU / 6 GB RAM`) first and benchmark 5–20 participant capacity honestly; **do not upgrade to Pay-As-You-Go without owner approval**.

---

## 2. LiveKit Audio/Video Connects to WSS (`/livekit/*`) but Media Fails / Freezes

- **Check 1 — Single-Port UDP & TCP Firewall:** Ensure **both** OCI VCN Security List ingress AND Linux firewall (`./deploy/setup_oracle_vm.sh`) allow `7881/tcp` and `7882/udp`.
- **Check 2 — External IP Advertisement:** Verify `docker-compose.prod.yml` overrides `livekit` volumes to `./livekit/livekit.prod.yaml` where `rtc.use_external_ip: true` is set for OCI 1:1 IGW NAT.
- **Check 3 — `LIVEKIT_PUBLIC_URL` in `.env`:** Ensure VM `.env` sets `LIVEKIT_PUBLIC_URL=wss://<HARVIK_DOMAIN>/livekit` (and does **not** leave `ws://localhost:7880` from `.env.example`).
- **Check 4 — `LIVEKIT_KEYS` Format:** `LIVEKIT_KEYS` requires `<KEY>: <SECRET>` (exact colon + space).
- **Check 5 — Restrictive Symmetric NAT:** Copy `deploy/coturn.conf.example` to `deploy/coturn.conf`, set random `static-auth-secret` and realm, open `3478/udp`, `3478/tcp`, `5349/tcp`, and run:
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env --profile turn up -d
  ```

---

## 3. Caddy TLS Certificate Fails to Issue

- **Cause:** DNS `A` record for `HARVIK_DOMAIN` has not propagated to `<ORACLE_VM_PUBLIC_IP>`, or port `80/tcp` is closed in OCI VCN Security List or VM `iptables`/`firewalld`.
- **Check Logs:**
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env logs --tail=100 caddy
  ```

---

## 4. Backend Fails Startup Validation (`ENVIRONMENT=production`)

- **Cause:** `Settings.validate_production_secrets()` ([backend/app/config.py](file:///c:/Users/kisho/OneDrive/Desktop/harvik_space/backend/app/config.py)) intentionally refuses to start in `production` with default/short secrets (`SECRET_KEY < 32` chars, `LIVEKIT_API_SECRET < 32` chars, or placeholder `POSTGRES_PASSWORD`).
- **Fix:** Generate cryptographically random strings with `openssl rand -hex 32` in `.env` on the VM and re-run `up -d`.

---

## 5. OCI Always Free Idle Instance Reclamation Warning

- **Policy:** Oracle may stop/reclaim Always Free compute instances averaging `<20%` CPU utilization over 7 consecutive days. Monitor instance health notifications in OCI Console and keep healthy periodic cron/health checks documented cleanly without synthetic crypto/abuse workloads.
