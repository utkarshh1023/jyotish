#!/bin/bash
# First start on a fresh Ubuntu server, and every update after that:  bash deploy/setup.sh
# Secrets are typed here once, or generated here, and stay in deploy/.env on this server.
set -euo pipefail
cd "$(dirname "$0")"
umask 077

ask() { # name, question, [hidden]
  local value
  if [ "${3:-}" = hidden ]; then read -rsp "$2: " value; echo; else read -rp "$2: " value; fi
  if [ "$1" = OWNER_PASSWORD ]; then case "$value" in *[[:space:]]*) echo "No spaces in the admin password, please."; exit 1;; esac; fi
  value="${value//[[:space:]]/}"
  case "$value" in *\'*) echo "A single quote (') is not allowed here."; exit 1;; esac
  printf -v "$1" %s "$value"
}

if ! command -v docker >/dev/null; then
  echo "Installing Docker..."
  sudo apt-get update -qq
  sudo apt-get install -y -qq docker.io docker-compose-v2 docker-buildx
fi
# Oracle's Ubuntu images close every port but SSH in their own firewall.
for port in 80 443; do
  sudo iptables -C INPUT -p tcp --dport $port -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 1 -p tcp --dport $port -j ACCEPT
done
if command -v netfilter-persistent >/dev/null; then sudo netfilter-persistent save >/dev/null 2>&1; fi

if [ ! -f .env ]; then
  ask SITE_DOMAIN "Website address without https:// (example: consultastro.duckdns.org)"
  [[ "$SITE_DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "That is not a web address."; exit 1; }
  ask OWNER_EMAIL "Admin email"
  ask OWNER_PASSWORD "Admin password, 12 or more characters (nothing shows while you type)" hidden
  [ ${#OWNER_PASSWORD} -ge 12 ] || { echo "The admin password needs at least 12 characters."; exit 1; }
  echo "The next four can be left empty with Enter and added to deploy/.env later."
  ask RAZORPAY_KEY_ID "Razorpay key id"
  ask RAZORPAY_KEY_SECRET "Razorpay key secret" hidden
  ask EMAIL_USERNAME "Gmail address that sends the emails"
  ask EMAIL_APP_PASSWORD "Gmail app password" hidden
  {
    echo "SITE_DOMAIN='$SITE_DOMAIN'"
    echo "DB_PASSWORD='$(openssl rand -hex 24)'"
    echo "JWT_SECRET='$(openssl rand -hex 48)'"
    echo "APP_ENCRYPTION_KEY='$(openssl rand -hex 32)'"
    echo "PROXY_SECRET='$(openssl rand -hex 32)'"
    echo "RAZORPAY_WEBHOOK_SECRET='$(openssl rand -hex 24)'"
    for name in OWNER_EMAIL OWNER_PASSWORD RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET EMAIL_USERNAME EMAIL_APP_PASSWORD; do echo "$name='${!name}'"; done
  } > .env
fi

mkdir -p backups
echo "Building and starting. The first time takes 10 to 20 minutes..."
sudo docker compose up -d --build

echo "Waiting for the API..."
for i in $(seq 1 60); do
  if sudo docker compose exec -T web wget -qO- http://api:8080/api/v1/public/health 2>/dev/null | grep -q ok; then
    # The admin account exists now; its first password is not needed on the server any more.
    if grep -q "^OWNER_PASSWORD='..*'" .env; then sed -i "s/^OWNER_PASSWORD=.*/OWNER_PASSWORD=''/" .env; sudo docker compose up -d api; fi
    . ./.env
    echo; echo "Ready: https://$SITE_DOMAIN"; echo "Admin: https://$SITE_DOMAIN/admin/login"
    exit 0
  fi
  sleep 5
done
echo "The API did not start. Its last messages:"; sudo docker compose logs --tail 40 api; exit 1
