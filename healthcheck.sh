#!/bin/bash
# Is everything running and answering? Exits with 1 if not, so it can also be used by a monitor.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
. scripts/lib.sh
[ -f .env ] || die "There is no .env here. Run ./deploy.sh first."
find_docker
failed=0
for s in db api web caddy; do
  now=$(state $s); case "$now" in healthy) ok "$s";; running) if [ $s = caddy ]; then ok "$s"; else bad "$s has no health state"; failed=1; fi;; *) bad "$s is $now. See: docker compose logs $s"; failed=1;; esac
done
answers() { # path, text the answer must contain, name
  if site_curl "$1" 2>/dev/null | contains "$2"; then ok "$3"; else bad "$3: $(get SITE_URL)$1 does not answer as it should"; failed=1; fi
}
answers / 'id="root"' "website"
answers /services 'id="root"' "website, inner page"
answers /api/v1/public/health '"ok"' "API through the website's address"
answers /api/v1/services '"id"' "API with the database"
last=$(find backups -name '*.sql.gz' -printf '%T@ %f\n' 2>/dev/null | sort -n | tail -n 1 | cut -d' ' -f2)
if [ -n "$last" ]; then ok "newest backup: $last"; else warn "no backup yet: ./backup.sh"; fi
used=$(df -P . | awk 'NR==2{print $5+0}'); [ "$used" -lt 90 ] || warn "the disk is $used% full"
exit $failed
