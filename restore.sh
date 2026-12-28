#!/bin/bash
# Puts a backup back:  ./restore.sh backups/FILE.sql.gz
# Everything in the database now is replaced, so the present state is copied first.
set -euo pipefail
cd "$(dirname "$0")"
. scripts/lib.sh
[ -f .env ] || die "There is no .env here. Run ./deploy.sh first."
file="${1:-}"
if [ -z "$file" ]; then echo "Usage: ./restore.sh FILE"; echo; ls -1t backups/*.sql.gz 2>/dev/null || echo "There are no backups yet."; exit 1; fi
[ -f "$file" ] || die "$file does not exist." "Run ./restore.sh without a name to see the list."
gunzip -c "$file" 2>/dev/null | tail -n 1 | contains "Dump completed" || die "$file is damaged or incomplete. Nothing was changed."
find_docker
[ "$(state db)" = healthy ] || die "The database is not running." "Start it: ./deploy.sh"
if [ "${2:-}" != --yes ]; then
  echo "This replaces all present bookings, customers and content with those in $file."
  read -rp "Type restore to go on: " answer; [ "$answer" = restore ] || { echo "Nothing was changed."; exit 1; }
fi
./backup.sh --before-restore
dc stop api
sql -e "DROP DATABASE consultastro; CREATE DATABASE consultastro CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
if ! gunzip -c "$file" | sql consultastro; then die "The backup could not be read in, and the site is stopped." "Go back to the state before: ./restore.sh $(ls -1t backups/consultastro-before-restore-*.sql.gz | head -n 1)"; fi
dc up -d api
wait_for api 240 || die "The data is back, but the API did not start." "See: docker compose logs api"
./healthcheck.sh
