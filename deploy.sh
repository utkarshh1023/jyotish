#!/bin/bash
# Builds and starts the whole site, or brings a running one up to date with the files here. Safe to run again at any time.
set -euo pipefail
cd "$(dirname "$0")"
. scripts/lib.sh

step "1. This server"
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  command -v apt-get >/dev/null || die "Docker with Compose is not installed." "Install it from https://docs.docker.com/engine/install/ and run ./deploy.sh again."
  echo "  Installing Docker..."
  "${SUDO[@]}" apt-get update -qq
  if command -v docker >/dev/null && dpkg -s docker-ce >/dev/null 2>&1; then "${SUDO[@]}" apt-get install -y -qq docker-compose-plugin docker-buildx-plugin
  else "${SUDO[@]}" apt-get install -y -qq docker.io docker-compose-v2 docker-buildx; fi >/dev/null || die "Docker could not be installed." "Follow https://docs.docker.com/engine/install/ubuntu/ and run ./deploy.sh again."
fi
for tool in curl openssl; do command -v $tool >/dev/null || "${SUDO[@]}" apt-get install -y -qq $tool >/dev/null; done
find_docker
"${DOCKER[@]}" info >/dev/null 2>&1 || "${SUDO[@]}" systemctl start docker || true
"${DOCKER[@]}" info >/dev/null 2>&1 || die "Docker is installed but not running." "Try: sudo systemctl start docker"
ok "Docker $("${DOCKER[@]}" version -f '{{.Server.Version}}'), Compose $(dc version --short)"
free_gb=$(df -Pk . | awk 'NR==2{print int($4/1048576)}'); ram_mb=$(awk '/MemTotal/{m=$2} /SwapTotal/{s=$2} END{print int((m+s)/1024)}' /proc/meminfo)
[ "$free_gb" -ge 4 ] || die "Only $free_gb GB of disk space is free, and building needs about 4 GB." "See what uses it: docker system df    Remove unused images: docker image prune -a"
if [ "$ram_mb" -lt 3500 ]; then warn "$ram_mb MB of memory and swap. Building may run out below 4 GB; README-DEPLOYMENT.md shows how to add swap."; else ok "$free_gb GB disk free, $ram_mb MB memory"; fi

step "2. Settings"
# The setup before this one kept its settings in deploy/.env.
if [ ! -f .env ] && [ -f deploy/.env ]; then mv deploy/.env .env; ok "moved deploy/.env to .env"; fi
fresh=1; "${DOCKER[@]}" volume inspect jyotish_db >/dev/null 2>&1 && fresh=0
if [ ! -f .env ]; then
  [ -t 0 ] || die "There is no .env file." "Run: cp .env.example .env    then fill it in: nano .env"
  cp .env.example .env
  echo "  No .env yet. Three questions; everything else can be added to .env later."
  read -rp "  Domain without https:// (Enter to test by IP address first): " v; put SITE_DOMAIN "${v//[\'[:space:]]/}"
  read -rp "  Admin email: " v; put OWNER_EMAIL "${v//[\'[:space:]]/}"
  read -rsp "  Admin password, 12 or more characters (nothing shows while you type): " v; echo
  case "$v" in *\'*) die "Please choose a password without the ' character.";; esac
  put OWNER_PASSWORD "$v"
fi
chmod 600 .env; sed -i 's/\r$//' .env

domain=$(get SITE_DOMAIN | tr '[:upper:]' '[:lower:]'); domain=${domain#http://}; domain=${domain#https://}; domain=${domain%%/*}
owner=$(get OWNER_EMAIL); password=$(get OWNER_PASSWORD)
problems=()
if [ -n "$domain" ] && ! [[ "$domain" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$|^localhost$|^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$ ]]; then problems+=("SITE_DOMAIN '$domain' is not a domain. Example: example.com"); fi
[[ "$owner" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || problems+=("OWNER_EMAIL needs the admin's email address")
if [ $fresh = 1 ]; then
  [ ${#password} -ge 12 ] || problems+=("OWNER_PASSWORD needs at least 12 characters")
else
  [ -n "$(get DB_PASSWORD)" ] || problems+=("DB_PASSWORD is empty, but this server already has a database. Put back the value from the first .env; a new one cannot open it")
  [ -n "$(get APP_ENCRYPTION_KEY)" ] || problems+=("APP_ENCRYPTION_KEY is empty, but this server already has data. Put back the value from the first .env")
fi
both() { local a b; a=$(get "$1"); b=$(get "$2"); { [ -n "$a" ] && [ -n "$b" ]; } || { [ -z "$a" ] && [ -z "$b" ]; } || problems+=("$1 and $2 belong together: fill in both or neither"); }
both RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET; both EMAIL_USERNAME EMAIL_APP_PASSWORD; both RESEND_API_KEY EMAIL_FROM; both STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET
key=$(get RAZORPAY_KEY_ID); case "$key" in ""|rzp_test_*|rzp_live_*) ;; *) problems+=("RAZORPAY_KEY_ID should start with rzp_test_ or rzp_live_");; esac
for name in JWT_SECRET APP_ENCRYPTION_KEY PROXY_SECRET DB_PASSWORD; do v=$(get $name); [ -z "$v" ] || [ ${#v} -ge 32 ] || problems+=("$name is shorter than 32 characters. Leave it empty to have a strong one generated"); done
if [ ${#problems[@]} -gt 0 ]; then
  for p in "${problems[@]}"; do bad "$p"; done
  echo; echo "  Correct these in .env (nano .env) and run ./deploy.sh again."; exit 1
fi
for name in DB_PASSWORD JWT_SECRET APP_ENCRYPTION_KEY PROXY_SECRET RAZORPAY_WEBHOOK_SECRET; do [ -n "$(get $name)" ] || put $name "$(openssl rand -hex 32)"; done
# Written back in one safe form, so that no character in a value means anything to Docker.
while IFS= read -r name; do v=$(get "$name"); case "$v" in *\'*) die "$name contains the ' character, which cannot be used.";; esac; put "$name" "$v"; done < <(grep -oE '^[[:space:]]*[A-Z][A-Z0-9_]*[[:space:]]*=' .env | tr -d ' \t=' | sort -u)

public_ip=$(curl -4 -s -m 8 https://api.ipify.org || true); [[ "$public_ip" =~ ^[0-9.]+$ ]] || public_ip=$(hostname -I 2>/dev/null | awk '{print $1}')
www=http://www.invalid
if [ -z "$domain" ] || [[ "$domain" =~ ^[0-9.]+$ ]]; then
  put SITE_ADDRESS ":80"; put SITE_URL "http://${domain:-$public_ip}"; put COOKIE_SECURE false
  warn "No domain yet: testing at http://${domain:-$public_ip} without encryption. Do not take real customers or payments this way."
else
  put SITE_ADDRESS "$domain"; put SITE_URL "https://$domain"; put COOKIE_SECURE true
  if [ "$domain" != localhost ]; then
    there=$(getent ahostsv4 "$domain" | awk 'NR==1{print $1}' || true)
    [ -n "$there" ] || die "$domain does not point anywhere yet." "At your domain provider add an A record: name @, value $public_ip" "It can take from minutes to a few hours. To test meanwhile, leave SITE_DOMAIN empty."
    if [ "$there" = "$public_ip" ]; then ok "$domain points to this server"
      [ "$(getent ahostsv4 "www.$domain" | awk 'NR==1{print $1}' || true)" = "$public_ip" ] && www="www.$domain"
    else warn "$domain points to $there, this server is $public_ip. Without a matching A record there is no certificate (a proxy such as Cloudflare is an exception)."; fi
  fi
fi
put WWW_ADDRESS "$www"
ok "settings are complete"
dc config -q || die "docker-compose.yml and .env do not fit together. The message is above."

if [ "$(state caddy)" = missing ]; then
  busy=$("${SUDO[@]}" ss -ltnpH '( sport = :80 or sport = :443 )' 2>/dev/null || true)
  [ -z "$busy" ] || die "Another program already uses port 80 or 443:" "$busy" "Stop it first, for example: sudo systemctl disable --now nginx apache2"
fi
if command -v ufw >/dev/null && "${SUDO[@]}" ufw status 2>/dev/null | contains "Status: active"; then "${SUDO[@]}" ufw allow 80/tcp >/dev/null; "${SUDO[@]}" ufw allow 443 >/dev/null; ok "firewall lets 80 and 443 in"; fi

step "3. Building (10 to 20 minutes the first time, less afterwards)"
# One after the other: a small server has no memory for two builds at once.
for service in api web caddy; do
  if ! dc build -q $service; then die "Building '$service' failed. The reason is above." "A running site was not touched. If the build was killed, the server ran out of memory: add swap (README-DEPLOYMENT.md)." "If a download failed, run ./deploy.sh again."; fi
  ok "$service"
done

step "4. Starting"
logs() { echo; echo "  Last messages of '$1':"; dc logs --no-color --tail 40 "$1" 2>&1 | sed 's/^/    /'; }
dc up -d --remove-orphans db || true
wait_for db 180 || { logs db; die "The database did not start." "If the messages mention disk space, free some. If they mention a wrong password, DB_PASSWORD in .env was changed; put the old one back."; }
ok "database is ready"
# A failing health check makes compose stop with an error; the real reason is in the logs, shown below.
dc up -d api web caddy || true
wait_for api 240 || { logs api; die "The API did not start." "The first line with ERROR above names the reason. After fixing .env run ./deploy.sh again."; }
# It answers a moment before it has created the admin account.
for _ in $(seq 1 30); do admins=$(sql consultastro -e "SELECT COUNT(*) FROM users WHERE role = 'SUPER_ADMIN'" 2>/dev/null || echo 0); [ "$admins" = 1 ] && break; sleep 2; done
[ "$admins" = 1 ] || { logs api; die "The admin account was not created." "The API's messages above say why."; }
if [ -n "$(get OWNER_PASSWORD)" ]; then
  put OWNER_PASSWORD ""
  dc up -d api; wait_for api 240 || { logs api; die "The API did not come back."; }
  ok "admin account exists; its password was removed from .env"
fi
ok "API is healthy"
wait_for web 60 || { logs web; die "The website container did not start."; }
dc up -d caddy

step "5. Checking"
url=$(get SITE_URL)
for _ in $(seq 1 40); do site_curl /api/v1/public/health 2>/dev/null | contains '"ok"' && break; sleep 3; done
if ! ./healthcheck.sh; then
  logs caddy
  die "The containers run, but the site does not answer correctly at $url." "With a new domain the certificate can need a few minutes: wait, then run ./healthcheck.sh" "If the messages mention a timeout, ports 80 and 443 are closed in the provider's firewall."
fi
. scripts/keys.sh

# One copy of the database every night.
if command -v crontab >/dev/null; then
  line="17 3 * * * $PWD/backup.sh --auto >> $PWD/backups/backup.log 2>&1"
  if ! crontab -l 2>/dev/null | contains "$PWD/backup.sh"; then mkdir -p backups; { crontab -l 2>/dev/null || true; echo "$line"; } | crontab -; fi
  ok "nightly backup at 03:17 (server time) into backups/"
else warn "cron is not installed, so there is no nightly backup. Run ./backup.sh yourself, or: sudo apt install cron"; fi
"${DOCKER[@]}" image prune -f --filter label=app=jyotish >/dev/null 2>&1 || true

step "Ready"
echo "  Website   $url"
echo "  Admin     $url/admin/login   ($owner)"
echo "  Update    ./update.sh"
