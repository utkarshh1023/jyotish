#!/bin/bash
# Quick check of a running site:  bash deploy/smoke.sh https://your-address [admin-email admin-password]
set -uo pipefail
site="${1%/}"; bad=0
insecure=(); [ "$site" = https://localhost ] && insecure=(-k)
get() { # path, text that must be in the answer
  for try in 1 2 3 4 5 6 7 8; do
    if curl -s "${insecure[@]}" -m 20 "$site$1" | grep -q "$2"; then echo "ok    $1"; return; fi
    sleep 5
  done
  echo "FAIL  $1"; bad=1
}
get / '<div id="root"'
get /services '<div id="root"'
get /api/v1/public/health '"ok"'
get /api/v1/services 'Career'
get /sitemap.xml '<urlset'
get /robots.txt 'Disallow: /admin'
if [ $# -ge 3 ]; then
  body=$(printf '{"email":"%s","password":"%s"}' "$2" "$3")
  if printf %s "$body" | curl -s "${insecure[@]}" -m 20 -H 'Content-Type: application/json' -H "Origin: $site" -d @- "$site/api/v1/auth/login?area=admin" | grep -q accessToken; then echo "ok    admin login"; else echo "FAIL  admin login"; bad=1; fi
fi
[ $bad = 0 ] && echo "Everything answered." ; exit $bad
