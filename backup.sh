#!/bin/bash
# Copies the database, uploaded pictures included, into backups/. Nothing that exists is ever overwritten.
#   ./backup.sh         a copy that stays until you delete it
#   ./backup.sh --auto  the nightly one; the newest 14 of these are kept
set -euo pipefail
cd "$(dirname "$0")"
. scripts/lib.sh
[ -f .env ] || die "There is no .env here. Run ./deploy.sh first."
find_docker
kind=manual; case "${1:-}" in --auto) kind=auto;; --before-update) kind=before-update;; --before-restore) kind=before-restore;; esac
[ "$(state db)" = healthy ] || die "The database is not running, so there is nothing to copy." "See: docker compose ps"
mkdir -p backups; chmod 700 backups
file="backups/consultastro-$kind-$(date +%Y-%m-%d-%H%M%S).sql.gz"
[ ! -e "$file" ] || die "$file already exists. Try again in a second."
trap 'rm -f "$file.part"' EXIT
dc exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysqldump -u"$MYSQL_USER" --single-transaction --no-tablespaces --hex-blob consultastro' | gzip > "$file.part"
# mysqldump ends a complete copy with this line; anything cut short lacks it.
gunzip -c "$file.part" | tail -n 1 | contains "Dump completed" || die "The copy is incomplete and was thrown away." "Is the disk full? df -h"
mv -n "$file.part" "$file"
ok "$file ($(du -h "$file" | cut -f1))"
if [ $kind = auto ]; then find backups -name 'consultastro-auto-*.sql.gz' | sort -r | tail -n +15 | xargs -r rm --; fi
