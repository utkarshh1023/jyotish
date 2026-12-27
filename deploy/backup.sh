#!/bin/bash
# Runs inside the backup container: one compressed copy of the database a day, the last 14 kept in deploy/backups.
set -uo pipefail
umask 077
while true; do
  file=/backups/consultastro-$(date -u +%F-%H%M).sql.gz
  if mysqldump -h db -u consultastro --single-transaction --no-tablespaces consultastro | gzip > "$file.part"; then
    mv "$file.part" "$file"; echo "saved $file"
    ls -1t /backups/*.sql.gz | tail -n +15 | xargs -r rm --
  else
    rm -f "$file.part"; echo "BACKUP FAILED" >&2
  fi
  sleep 86400
done
