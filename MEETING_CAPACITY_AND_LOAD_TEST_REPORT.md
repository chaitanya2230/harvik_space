# MEETING_CAPACITY_AND_LOAD_TEST_REPORT.md

**Test Date:** 2026-12-20  
**Target Capacity Requirement:** Minimum 50 participants, Maximum 100 participants  
**Test Environment:** Single Windows host (`7.378 GiB` Docker memory allocation), `uvicorn` (`127.0.0.1:8002`), PostgreSQL 15 (`harvik_test-postgres_test-1`), Redis 7 (`harvik_test-redis_test-1`), LiveKit Server Open Source `v1.14.1` (`harvik_test-livekit_test-1`), `livekit/livekit-cli:latest` `perf load-test` container (`harvik_test_harvik_test_net`), and 5-browser Playwright Chromium verification (`e2e_verify.py`).  
**Media Profile:** LiveKit single-port UDP mux (`rtc.udp_port: 7882`, `rtc.tcp_port: 7881`), `medium` video resolution, `3x3` subscriber layout simulation, `--simulate-speakers`, `--num-per-second 10`, `15s` steady-state media window per tier.

---

## 1. Progressive Capacity Ladder Results (2 -> 100 Participants)

Executed freshly in this session via `capacity_verify.py` (`capacity_results.json`):

| Tier | Profile (`vpub / apub / subs`) | API Join Burst (`ok/total`) | API Wall Time | API Latency (`avg / p95`) | LiveKit Sub Tracks (`recv/exp`) | LiveKit CPU | LiveKit RAM | Measured Throughput | Subscriber Pkt Loss | Subscriber Errors | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **2** | `1 / 0 / 1` | `2 / 2` | `0.157s` | `124.6ms / 93.2ms` | `1 / 1` | `3.56%` | `119.4 MiB` | `237.9 kbps` | `0 (0%)` | `0` | **PASS** |
| **5** | `2 / 1 / 2` | `5 / 5` | `0.140s` | `109.0ms / 116.1ms` | `6 / 6` | `11.98%` | `118.9 MiB` | `1.3 mbps` (`642.6 kbps` avg) | `0 (0%)` | `0` | **PASS** |
| **10** | `3 / 2 / 5` | `10 / 10` | `0.307s` | `289.4ms / 293.5ms` | `25 / 25` | `32.57%` | `93.71 MiB` | `6.0 mbps` (`1.2 mbps` avg) | `0 (0%)` | `0` | **PASS** |
| **25** | `5 / 5 / 15` | `25 / 25` | `0.655s` | `613.8ms / 646.1ms` | `150 / 150` | `136.01%` | `129.6 MiB` | `36.7 mbps` (`2.4 mbps` avg) | `0 (0%)` | `0` | **PASS** |
| **50** | `9 / 11 / 30` | `50 / 50` | `1.091s` | `969.6ms / 1072.0ms` | `508 / 600` | `197.54%` | `227.0 MiB` | `27.7 mbps` (`924.0 kbps` avg) | `16089 (8.294%)` | `0` | **PARTIAL (Host-CPU Bound)** |
| **75** | `9 / 16 / 50` | `75 / 75` | `1.677s` | `1404.4ms / 1651.9ms` | `743 / 1250` | `208.11%` | `329.9 MiB` | `21.1 mbps` (`422.9 kbps` avg) | `23477 (10.936%)` | `0` | **PARTIAL (Host-CPU Bound)** |
| **100** | `9 / 21 / 70` | `100 / 100` | `2.365s` | `1895.7ms / 2324.8ms` | `926 / 2100` | `199.63%` | `371.7 MiB` | `21.7 mbps` (`310.0 kbps` avg) | `19311 (8.137%)` | `0` | **PARTIAL (Host-CPU Bound)** |

> **Supporting Service Telemetry Across Tiers `2..100`:**  
> `harvik_test-postgres_test-1` remained `0.00%–7.14%` CPU (`63.15–98.41 MiB` RAM) and `harvik_test-redis_test-1` remained `0.48%–0.64%` CPU (`4.64–6.27 MiB` RAM).

---

## 2. Signaling, Real Browser & Failure-Recovery Verification

| Test Case | Scope | Expected | Actual Observed | Status |
|---|---|---|---|---|
| **WS-50** | 50 authenticated `/ws/chat` clients + REST broadcast (`capacity_verify.py`) | `50/50` receive message | `50/50` connected in `0.946s`, `50/50` delivered in `1444.4ms` | **PASS** |
| **E2E-05..08** | 5 real Chromium browsers (`e2e_verify.py`): Lobby, LiveKit room, mic mute, DataChannel chat, refresh reconnect, Host End All, remote disconnect UI | Connected (`Participants (5)`), `0` HTTP 5xx | Passed (`E2E_5_BROWSER_ALL_PASS`), remote disconnect banner verified | **PASS** |
| **FAIL-01..05** | Nonexistent meeting (`404`), unauthorized token (`403`), expired JWT (`401`), idempotent rejoin (`200/200`), cancel blocks token (`200/400`) | Exact expected HTTP status codes | `404`, `403`, `401`, `200/200`, `200/400` | **PASS** |
| **FAIL-07** | Redis pause (`docker pause harvik_test-redis_test-1`) & unpause recovery | `/health/redis` `503` while `/health/` & profile stay `200`; recovers `200` | `health=200/redis_down=503/prof=200/redis_rec=200` | **PASS** |
| **FAIL-06/08** | LiveKit paused (`docker pause`) during host `POST /api/meetings/{id}/end` -> subsequent token request | End succeeds cleanly without worker hang; new tokens blocked (`400`) | `end=200(3.08s)/after=400` | **PASS** |
| **NET-01** | Symmetric NAT / restrictive firewall via `coturn` TURN/TLS relay | Connect via TURN relay | No public IP, DNS domain, or TLS certs in `₹0` local environment | **BLOCKED** |

---

## 3. Honest Capacity & Bottleneck Assessment (`₹0` Constraint)

1. **Demonstrated Clean Capacity (0% Packet Loss):** **25 concurrent media participants** (`5` video publishers, `5` audio publishers, `15` subscribers, `150/150` subscribed tracks, `36.7 mbps`, `0%` packet loss).
2. **Demonstrated Control Plane & Signaling Ceiling:** **100/100** concurrent `/api/meetings/token` + `/join` bursts (`2.365s`, `0` errors) and **0 LiveKit subscriber connection errors (`Error: 0`)** at 50, 75, and 100 participants.
3. **Bottleneck at 50–100 Participants:** Running both `livekit-server` and `livekit-cli perf load-test` (9 simulated video encoders + up to 70 subscribers) on the **same Windows laptop inside Docker Desktop** saturates virtualized host CPU at **~197–208%** and container loopback forwarding, causing `8.294%` packet loss at 50 participants, `10.936%` at 75, and `8.137%` at 100.
4. **What Is Required for `< 1%` Packet Loss at 50–100 Participants:** Deploy LiveKit Server on a dedicated Linux host (`4–8` dedicated vCPUs, `>= 100–250 Mbps` symmetric bandwidth) separate from load clients, configure `coturn` TURN/TLS (`3478/udp`, `443/tcp`), and re-run `capacity_verify.py` remotely before claiming 50–100 production media capacity.
