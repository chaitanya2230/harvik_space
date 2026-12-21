#!/usr/bin/env bash
# Idempotent Oracle Cloud Always Free Linux VM bootstrap for harvik_space (₹0).
# Supports Ubuntu 22.04/24.04 (iptables) and Oracle Linux 8/9 (firewalld) on ARM64 or x86_64.

set -euo pipefail

echo "=== 1. Verifying Docker & Compose v2 ==="
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker not found. Install Docker Engine from https://docs.docker.com/engine/install/ first."
  exit 1
fi
docker compose version

echo "=== 2. Opening required OS firewall ports (HTTP/HTTPS, LiveKit TCP/UDP) ==="
if command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld; then
  sudo firewall-cmd --permanent --add-port=80/tcp
  sudo firewall-cmd --permanent --add-port=443/tcp
  sudo firewall-cmd --permanent --add-port=443/udp
  sudo firewall-cmd --permanent --add-port=7881/tcp
  sudo firewall-cmd --permanent --add-port=7882/udp
  sudo firewall-cmd --reload
elif command -v iptables >/dev/null 2>&1; then
  for rule in \
    "tcp 80" "tcp 443" "udp 443" "tcp 7881" "udp 7882"; do
    proto=${rule% *}
    port=${rule#* }
    if ! sudo iptables -C INPUT -p "$proto" --dport "$port" -j ACCEPT 2>/dev/null; then
      sudo iptables -I INPUT 5 -p "$proto" --dport "$port" -j ACCEPT
    fi
  done
  if command -v netfilter-persistent >/dev/null 2>&1; then
    sudo netfilter-persistent save
  fi
fi

echo "=== 3. Validating Compose configuration ==="
if [ ! -f .env ]; then
  echo "ERROR: .env missing. Copy .env.example to .env and populate strong production secrets first."
  exit 1
fi
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env config --quiet

echo "=== 4. Ready to launch ==="
echo "Run: docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build"
