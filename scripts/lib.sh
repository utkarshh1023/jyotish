#!/bin/bash
# Shared by deploy.sh, update.sh, backup.sh, restore.sh and healthcheck.sh.
umask 077
if [ -t 1 ]; then G=$'\e[32m'; R=$'\e[31m'; Y=$'\e[33m'; B=$'\e[1m'; N=$'\e[0m'; else G=; R=; Y=; B=; N=; fi
step() { echo; echo "${B}$*${N}"; }
ok() { echo "  ${G}ok${N}    $*"; }
warn() { echo "  ${Y}note${N}  $*"; }
bad() { echo "  ${R}FAIL${N}  $*"; }
die() { bad "$1"; shift; for line in "$@"; do echo "        $line"; done; exit 1; }

# Reads everything it is given, so the program before it in the pipe never fails for being cut off.
contains() { local all; all=$(cat); [[ "$all" == *"$1"* ]]; }

SUDO=(); [ "$(id -u)" = 0 ] || SUDO=(sudo)
DOCKER=(docker)
find_docker() { docker info >/dev/null 2>&1 || DOCKER=("${SUDO[@]}" docker); }
dc() { "${DOCKER[@]}" compose "$@"; }

# .env is read as plain text and never executed, whatever somebody types into it.
get() { sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" .env | tail -n 1 | sed "s/[[:space:]]*\$//; /^'/{s/^'\\([^']*\\)'.*/\\1/;b}; /^\"/{s/^\"\\([^\"]*\\)\".*/\\1/;b}; s/[[:space:]]#.*//"; }
put() {
  local rest; rest=$(grep -v "^[[:space:]]*$1[[:space:]]*=" .env || true)
  if grep -q "^[[:space:]]*$1[[:space:]]*=" .env; then
    # Changed in place, so the comments above a setting stay above it.
    NAME="$1" VALUE="$2" awk 'BEGIN{n=ENVIRON["NAME"]; v=ENVIRON["VALUE"]} $0 ~ "^[ \t]*" n "[ \t]*=" { if (!done) print n "=\047" v "\047"; done=1; next } {print}' .env > .env.new
  else printf "%s\n%s='%s'\n" "$rest" "$1" "$2" > .env.new; fi
  chmod 600 .env.new; mv .env.new .env
}

# State of one service: healthy, starting, unhealthy, running (no check of its own), exited, missing
state() {
  local id; id=$(dc ps -aq "$1" 2>/dev/null | head -n 1)
  [ -n "$id" ] || { echo missing; return; }
  "${DOCKER[@]}" inspect -f '{{if and .State.Running .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id"
}
wait_for() { # service, seconds
  local until=$((SECONDS + $2)) now
  while [ $SECONDS -lt $until ]; do
    now=$(state "$1")
    case "$now" in healthy) return 0;; exited|dead) sleep 3; [ "$(state "$1")" = "$now" ] && return 1;; esac
    sleep 2
  done
  return 1
}
sql() { dc exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql -N -u"$MYSQL_USER" "$@"' sql "$@"; }

# Asks this server for the site's public address, so it also works where a server cannot reach its own public IP.
site_curl() { # path, then curl options
  local path="$1" url host port=443 more=(); shift
  url=$(get SITE_URL); host=${url#*://}; case "$url" in http://*) port=80;; esac
  [ "$host" = localhost ] && more=(-k)
  curl -s -m 15 "${more[@]}" --connect-to "$host:$port:127.0.0.1:$port" "$@" "$url$path"
}
