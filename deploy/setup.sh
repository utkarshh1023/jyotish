#!/bin/bash
# First start on a fresh Ubuntu server, and every update after that:  bash deploy/setup.sh
# Secrets are typed here once, or generated here, and stay in deploy/.env on this server.
set -euo pipefail
cd "$(dirname "$0")"
umask 077

has() { grep -q "^$1=" .env; }                       # the line exists, filled or not
filled() { grep -qE "^$1='?[^']" .env; }
put() { sed -i "/^$1=/d" .env; printf "%s='%s'\n" "$1" "$2" >> .env; }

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
  sudo apt-get install -y -qq docker.io docker-compose-v2 docker-buildx openssl curl
fi
# Oracle's Ubuntu images close every port but SSH in their own firewall.
for port in 80 443; do
  sudo iptables -C INPUT -p tcp --dport $port -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 1 -p tcp --dport $port -j ACCEPT
done
if command -v netfilter-persistent >/dev/null; then sudo netfilter-persistent save >/dev/null 2>&1; fi

# A ready .env is used as it is; whatever is missing from it is asked for or generated.
touch .env
sed -i 's/\r$//' .env
if ! filled SITE_DOMAIN; then
  ask SITE_DOMAIN "Website address without https:// (example: consultastro.duckdns.org)"
  [[ "$SITE_DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "That is not a web address."; exit 1; }
  put SITE_DOMAIN "$SITE_DOMAIN"
fi
if ! filled OWNER_EMAIL; then ask OWNER_EMAIL "Admin email"; put OWNER_EMAIL "$OWNER_EMAIL"; fi
if ! has OWNER_PASSWORD; then
  ask OWNER_PASSWORD "Admin password, 12 or more characters (nothing shows while you type)" hidden
  [ ${#OWNER_PASSWORD} -ge 12 ] || { echo "The admin password needs at least 12 characters."; exit 1; }
  put OWNER_PASSWORD "$OWNER_PASSWORD"
fi
has RAZORPAY_KEY_ID || { echo "Optional keys: press Enter to skip, and add them to deploy/.env later."; ask RAZORPAY_KEY_ID "Razorpay key id"; put RAZORPAY_KEY_ID "$RAZORPAY_KEY_ID"; }
has RAZORPAY_KEY_SECRET || { ask RAZORPAY_KEY_SECRET "Razorpay key secret" hidden; put RAZORPAY_KEY_SECRET "$RAZORPAY_KEY_SECRET"; }
has EMAIL_USERNAME || { ask EMAIL_USERNAME "Gmail address that sends the emails"; put EMAIL_USERNAME "$EMAIL_USERNAME"; }
has EMAIL_APP_PASSWORD || { ask EMAIL_APP_PASSWORD "Gmail app password" hidden; put EMAIL_APP_PASSWORD "$EMAIL_APP_PASSWORD"; }
for name in DB_PASSWORD JWT_SECRET APP_ENCRYPTION_KEY PROXY_SECRET RAZORPAY_WEBHOOK_SECRET; do filled $name || put $name "$(openssl rand -hex 32)"; done
chmod 600 .env

# Asks each provider whether it accepts the key. Keys go through standard input, never onto a command line.
check_keys() {
  . ./.env
  if [ -z "${RAZORPAY_KEY_ID:-}" ] || [ -z "${RAZORPAY_KEY_SECRET:-}" ]; then echo "Razorpay: not set, customers cannot pay yet"
  else
    local code; code=$(printf 'user = "%s:%s"\n' "$RAZORPAY_KEY_ID" "$RAZORPAY_KEY_SECRET" | curl -s -m 20 -o /dev/null -w '%{http_code}' -K - "https://api.razorpay.com/v1/payments?count=1" || true)
    case "$code" in
      200) case "$RAZORPAY_KEY_ID" in rzp_live_*) echo "Razorpay: working, LIVE keys, real money";; *) echo "Razorpay: working, TEST keys, no real money moves";; esac;;
      401) echo "Razorpay: REFUSED, the key id and secret do not match";;
      *) echo "Razorpay: could not be checked (answer $code)";;
    esac
  fi
  if [ -n "${RESEND_API_KEY:-}" ]; then echo "Email: Resend is set. Send a test from Admin > Notifications"
  elif [ -z "${EMAIL_USERNAME:-}" ] || [ -z "${EMAIL_APP_PASSWORD:-}" ]; then echo "Email: not set, no confirmations are sent yet"
  else
    local r=0; printf 'user = "%s:%s"\n' "$EMAIL_USERNAME" "${EMAIL_APP_PASSWORD// /}" | curl -s -m 25 -o /dev/null --ssl-reqd -K - smtp://smtp.gmail.com:587 || r=$?
    case $r in
      0) echo "Email: working, Gmail accepted the app password";;
      67) echo "Email: REFUSED, Gmail needs the 16-letter app password, not the normal one";;
      *) echo "Email: could not be checked (curl $r). If this server blocks mail, use Resend";;
    esac
  fi
}

mkdir -p backups
echo "Building and starting. The first time takes 10 to 20 minutes..."
sudo docker compose up -d --build

# The API answers a moment before it has created the admin account, so both are waited for.
owner_ready() { sudo docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -N -u"$MYSQL_USER" consultastro -e "SELECT COUNT(*) FROM users WHERE role = \"SUPER_ADMIN\""' 2>/dev/null | grep -q '^1'; }
echo "Waiting for the API..."
for i in $(seq 1 60); do
  if sudo docker compose exec -T web wget -qO- http://api:8080/api/v1/public/health 2>/dev/null | grep -q ok && owner_ready; then
    # The admin account exists now; its first password is not needed on the server any more.
    if filled OWNER_PASSWORD; then put OWNER_PASSWORD ""; sudo docker compose up -d api; fi
    . ./.env
    echo; check_keys; echo "Ready: https://$SITE_DOMAIN"; echo "Admin: https://$SITE_DOMAIN/admin/login"
    exit 0
  fi
  sleep 5
done
echo "The API did not start. Its last messages:"; sudo docker compose logs --tail 40 api; exit 1
