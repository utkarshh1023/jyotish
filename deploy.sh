#!/bin/bash
# Builds and starts the whole site, or brings a running one up to date with the files here. The same on every provider.
# Safe to run again at any time: data is never removed or overwritten.
#   ./deploy.sh                    asks before installing Docker, if it is missing
#   ./deploy.sh --install-docker   installs it without asking
set -euo pipefail
cd "$(dirname "$0")"
. scripts/lib.sh

step "1. This server"
os=unknown; name="an unknown system"
if [ -r /etc/os-release ]; then os=$(. /etc/os-release; echo "${ID:-} ${ID_LIKE:-}"); name=$(. /etc/os-release; echo "${PRETTY_NAME:-$ID}"); fi
[ "$(uname -s)" = Linux ] || die "This script is for a Linux server; this is $(uname -s)." "On your own computer use docker-compose.dev.yml (see README.md)."
case "$(uname -m)" in x86_64|aarch64|arm64) ;; *) die "$(uname -m) processors are not supported. The site needs a 64-bit Intel, AMD or Arm server.";; esac
ok "$name, $(uname -m)"
install_docker() {
  case " $os " in *" ubuntu "*|*" debian "*) ;; *) die "Docker can only be installed automatically on Ubuntu and Debian." "Follow https://docs.docker.com/engine/install/ and run ./deploy.sh again.";; esac
  echo "  Installing Docker from Docker's own repository..."
  local distro=debian; case " $os " in *" ubuntu "*) distro=ubuntu;; esac
  "${SUDO[@]}" apt-get update -qq && "${SUDO[@]}" apt-get install -y -qq ca-certificates curl >/dev/null
  "${SUDO[@]}" install -m 0755 -d /etc/apt/keyrings
  "${SUDO[@]}" curl -fsSL "https://download.docker.com/linux/$distro/gpg" -o /etc/apt/keyrings/docker.asc
  "${SUDO[@]}" chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$distro $(. /etc/os-release; echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | "${SUDO[@]}" tee /etc/apt/sources.list.d/docker.list >/dev/null
  "${SUDO[@]}" apt-get update -qq && "${SUDO[@]}" apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
}
if ! command -v docker >/dev/null; then
  answer=n; if [ "${1:-}" = --install-docker ]; then answer=y; elif [ -t 0 ]; then read -rp "  Docker is not installed. Install it now? [y/N] " answer; fi
  case "$answer" in [yY]*) install_docker || die "Docker could not be installed. The reason is above.";; *) die "Docker is needed." "Allow it: ./deploy.sh --install-docker    Or by hand: https://docs.docker.com/engine/install/";; esac
fi
docker compose version >/dev/null 2>&1 || die "Docker is here, but without Compose version 2." "Ubuntu's own Docker: sudo apt install docker-compose-v2 docker-buildx    Docker's repository: sudo apt install docker-compose-plugin docker-buildx-plugin"
for tool in curl openssl; do command -v $tool >/dev/null || "${SUDO[@]}" apt-get install -y -qq $tool >/dev/null; done
find_docker
"${DOCKER[@]}" info >/dev/null 2>&1 || "${SUDO[@]}" systemctl start docker || true
"${DOCKER[@]}" info >/dev/null 2>&1 || die "Docker is installed but not running." "Try: sudo systemctl start docker"
ok "Docker $("${DOCKER[@]}" version -f '{{.Server.Version}}'), Compose $(dc version --short)"
free_gb=$(df -Pk . | awk 'NR==2{print int($4/1048576)}'); ram_mb=$(awk '/MemTotal/{m=$2} /SwapTotal/{s=$2} END{print int((m+s)/1024)}' /proc/meminfo)
[ "$free_gb" -ge 4 ] || die "Only $free_gb GB of disk space is free, and building needs about 4 GB." "See what uses it: docker system df    Remove unused images: docker image prune -a"
ok "$free_gb GB disk free, $ram_mb MB memory with swap"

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
put COMPOSE_FILE docker-compose.yml:docker-compose.prod.yml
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

# How much memory each part may use. The rest is for the system and for building.
profile=$(get MEMORY_PROFILE); ram=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
if [ -z "$profile" ] || [ "$profile" = auto ]; then if [ "$ram" -lt 1500 ]; then profile=1gb; elif [ "$ram" -lt 3000 ]; then profile=2gb; elif [ "$ram" -lt 6500 ]; then profile=4gb; else profile=8gb; fi; fi
case "$profile" in
  1gb) limits=(480m 420m 64M);;
  2gb) limits=(700m 600m 128M);;
  4gb) limits=(1100m 900m 256M);;
  8gb) limits=(2g 2g 1G);;
  *) die "MEMORY_PROFILE '$profile' is unknown. Use auto, 1gb, 2gb, 4gb or 8gb.";;
esac
put API_MEMORY "${limits[0]}"; put DB_MEMORY "${limits[1]}"; put DB_BUFFER "${limits[2]}"
ok "memory profile $profile: API ${limits[0]}, database ${limits[1]}"
if [ "$ram_mb" -lt 3000 ]; then warn "Memory and swap together are $ram_mb MB, and building needs about 3000. If it stops with 'Killed', add swap (DEPLOYMENT.md)."; fi
[ "$profile" != 1gb ] || warn "1 GB is the bare minimum: good for a trial or a few visitors, not for a busy site."
ok "settings are complete"
dc config -q || die "The compose files and .env do not fit together. The message is above."

if [ "$(state caddy)" = missing ]; then
  busy=$("${SUDO[@]}" ss -ltnpH '( sport = :80 or sport = :443 )' 2>/dev/null || true)
  [ -z "$busy" ] || die "Another program already uses port 80 or 443:" "$busy" "Stop it first, for example: sudo systemctl disable --now nginx apache2"
fi
if command -v ufw >/dev/null && "${SUDO[@]}" ufw status 2>/dev/null | contains "Status: active"; then "${SUDO[@]}" ufw allow 80/tcp >/dev/null; "${SUDO[@]}" ufw allow 443 >/dev/null; ok "firewall lets 80 and 443 in"; fi

step "3. Building (10 to 20 minutes the first time, less afterwards)"
# One after the other: a small server has no memory for two builds at once.
for service in api web caddy; do
  if ! dc build -q $service; then die "Building '$service' failed. The reason is above." "A running site was not touched. If the build was killed, the server ran out of memory: add swap (DEPLOYMENT.md)." "If a download failed, run ./deploy.sh again."; fi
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
dc ps --format "table {{.Service}}\t{{.Status}}" | sed 's/^/  /'
echo
echo "  Website   $url"
echo "  Admin     $url/admin/login   ($owner)"
echo "  Update    ./update.sh"
