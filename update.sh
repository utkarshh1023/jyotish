#!/bin/bash
# Gets the newest code and puts it live:  ./update.sh
# Saves the database first, and goes back to the version that was running if the new one does not start.
set -euo pipefail
main() {
  cd "$(dirname "$0")"
  . scripts/lib.sh
  [ -f .env ] || die "This server has no .env yet. The first time, run ./deploy.sh"
  find_docker
  step "Saving the database"
  if [ "$(state db)" = healthy ]; then ./backup.sh --before-update; else warn "the database is not running, so no copy was made"; fi
  if [ "${1:-}" != --no-pull ]; then
    step "Getting the newest code"
    git pull --ff-only || die "git could not update the files here." "If a file was changed on the server, see which: git status    Put it back: git checkout -- FILE"
    ok "$(git log -1 --format='%h %s')"
  fi
  for s in api web caddy; do "${DOCKER[@]}" image inspect "jyotish-$s:latest" >/dev/null 2>&1 && "${DOCKER[@]}" tag "jyotish-$s:latest" "jyotish-$s:previous"; done
  if ./deploy.sh; then exit 0; fi
  step "The new version did not start. Going back"
  for s in api web caddy; do "${DOCKER[@]}" image inspect "jyotish-$s:previous" >/dev/null 2>&1 && "${DOCKER[@]}" tag "jyotish-$s:previous" "jyotish-$s:latest"; done
  dc up -d --no-build --remove-orphans || true
  if wait_for api 240 && wait_for web 60 && dc up -d --no-build && sleep 3 && ./healthcheck.sh; then warn "The previous version is running again. The reason the new one failed is above."
  else bad "The previous version did not start either. See: docker compose logs"; fi
  exit 1
}
# Read completely before it runs, because git may replace this very file.
main "$@"; exit
