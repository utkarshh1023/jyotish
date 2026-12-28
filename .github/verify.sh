#!/bin/bash
# Runs in GitHub Actions after deploy.sh: uses the live containers the way visitors, customers and attackers do.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
. scripts/lib.sh
find_docker
failed=0; S=$(get SITE_URL); O=owner@example.com; P="$1"; mode="$2"
check() { if [ "$2" = "$3" ]; then ok "$1"; else bad "$1: expected '$3', got '$2'"; failed=1; fi; }
has() { if printf %s "$2" | contains "$3"; then ok "$1"; else bad "$1: '$3' is missing in: ${2:0:300}"; failed=1; fi; }
hasnt() { if printf %s "$2" | contains "$3"; then bad "$1: '$3' should not be there"; failed=1; else ok "$1"; fi; }
status() { local path=$1; shift; site_curl "$path" -o /dev/null -w '%{http_code}' "$@"; }
json=(-H 'Content-Type: application/json')
login() { site_curl "/api/v1/auth/login$3" "${json[@]}" -d "{\"email\":\"$1\",\"password\":\"$2\"}" | jq -r '.accessToken // empty'; }

step "Containers"
for s in api web caddy; do u=$(dc exec -T $s id -u | tr -d '\r'); if [ "$u" != 0 ] && [ -n "$u" ]; then ok "$s runs as user $u, not root"; else bad "$s runs as root"; failed=1; fi; done
check "MySQL itself does not run as root" "$(dc exec -T db sh -c 'awk "/^Uid/{print (\$2==0)?\"root\":\"mysql\"}" /proc/1/status' | tr -d '\r')" mysql
check "the database publishes no port" "$("${DOCKER[@]}" port "$(dc ps -q db)")" ""
check "only 80 and 443 are published" "$("${DOCKER[@]}" ps --filter label=com.docker.compose.project=jyotish --format '{{.Ports}}' | grep -oE '0\.0\.0\.0:[0-9]+' | sort -u | cut -d: -f2 | xargs)" "443 80"
if dc exec -T web wget -T 3 -qO- http://db:3306 >/dev/null 2>&1 || dc exec -T web getent hosts db >/dev/null 2>&1; then bad "the website container can see the database"; failed=1; else ok "the website container cannot see the database"; fi
if dc exec -T db bash -c 'exec 3<>/dev/tcp/1.1.1.1/443' 2>/dev/null; then bad "the database can reach the internet"; failed=1; else ok "the database cannot reach the internet"; fi
hasnt "no secret in the API's log" "$(dc logs api 2>&1)" "$(get JWT_SECRET)"
check "the API uses the production profile" "$(dc logs api 2>&1 | grep -c 'profile is active: "prod"' | sed 's/[1-9][0-9]*/yes/')" yes

step "Website through the proxy"
page=$(site_curl /); has "home page" "$page" 'id="root"'
has "an inner address opens the app" "$(site_curl /booking/1)" 'id="root"'
js=$(printf %s "$page" | grep -oE '/assets/[^"]+\.js' | head -n 1)
h=$(site_curl "$js" -o /dev/null -D - -H 'Accept-Encoding: gzip' | tr -d '\r')
has "files are compressed" "$h" "gzip"; has "files are cached for a year" "$h" "immutable"
check "a missing file is a 404" "$(status /assets/none.js)" 404
h=$(site_curl / -o /dev/null -D - | tr -d '\r' | tr '[:upper:]' '[:lower:]')
for x in "x-content-type-options: nosniff" "x-frame-options: deny" "referrer-policy:" "content-security-policy:" "cache-control: no-cache"; do has "header $x" "$h" "$x"; done
if [ "$mode" = https ]; then
  has "HTTPS is remembered" "$h" "strict-transport-security"
  check "http goes to https" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' http://localhost/services)" "308 https://localhost/services"
fi
has "robots.txt comes from the API" "$(site_curl /robots.txt)" "Disallow: /admin"; has "sitemap" "$(site_curl /sitemap.xml)" "<urlset"

step "Sign-in and permissions"
A=$(login $O "$P" '?area=admin'); [ -n "$A" ] && ok "the owner can sign in" || { bad "the owner cannot sign in"; failed=1; }
check "owner opens the dashboard" "$(status /api/v1/admin/services -H "Authorization: Bearer $A")" 200
who="c$RANDOM$RANDOM@example.com"
site_curl /api/v1/auth/register "${json[@]}" -d "{\"email\":\"$who\",\"password\":\"Customer-Pass-77\",\"fullName\":\"Test Customer\"}" >/dev/null
C=$(login "$who" Customer-Pass-77 ''); [ -n "$C" ] && ok "a customer can register and sign in" || { bad "a customer cannot sign in"; failed=1; }
check "a customer is kept out of the dashboard" "$(status /api/v1/admin/services -H "Authorization: Bearer $C")" 403
check "a visitor is kept out of the dashboard" "$(status /api/v1/admin/services)" 401
check "a forged token is refused" "$(status /api/v1/admin/services -H "Authorization: Bearer ${A%????}AAAA")" 401
cookie=$(site_curl "/api/v1/auth/login" "${json[@]}" -d "{\"email\":\"$who\",\"password\":\"Customer-Pass-77\"}" -o /dev/null -D - | grep -i '^set-cookie')
has "the session cookie is hidden from scripts" "$cookie" HttpOnly; [ "$mode" = https ] && has "the session cookie needs HTTPS" "$cookie" Secure

step "CORS and errors"
hasnt "another website is not allowed" "$(site_curl /api/v1/services -o /dev/null -D - -H 'Origin: https://evil.example' | tr '[:upper:]' '[:lower:]')" access-control-allow-origin
check "its request is refused" "$(status /api/v1/services -H 'Origin: https://evil.example')" 403
check "the site's own address is allowed" "$(status /api/v1/services -H "Origin: $S")" 200
e=$(site_curl /api/v1/bookings "${json[@]}" -d '{broken'); has "a broken request gets a plain answer" "$e" '"code"'; hasnt "without internals" "$e" "Exception"
check "an unknown API address is refused" "$(status /api/v1/nothing -H "Authorization: Bearer $A")" 404

step "Pictures"
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > /tmp/p.png
up=$(site_curl /api/v1/admin/media -H "Authorization: Bearer $A" -F file=@/tmp/p.png); has "the owner can upload a picture" "$up" '"id"'
check "and visitors can see it" "$(status "/api/v1/media/$(printf %s "$up" | jq -r .id)")" 200

step "Too many attempts"
last=; for i in $(seq 1 14); do last=$(status /api/v1/auth/forgot-password "${json[@]}" -H "X-Client-Ip: 9.9.9.$i" -H "X-Forwarded-For: 9.9.9.$i" -d '{"email":"nobody@example.com"}'); done
check "are stopped, even with a forged address" "$last" 429
exit $failed
