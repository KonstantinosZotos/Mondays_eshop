#!/bin/sh
# Daily database backup: a compressed dump in ~/backups, the last 14 kept.
# Uploaded photos and videos are covered by Hetzner's daily server backups.
# Restore: see deploy/README.md.
set -eu
umask 077 # the dumps hold customer data: readable by this user only
cd "$(dirname "$0")"
mkdir -p "$HOME/backups"
file="$HOME/backups/db-$(date +%Y-%m-%d).dump"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$file.part"
mv "$file.part" "$file"
find "$HOME/backups" -name 'db-*.dump' -mtime +14 -delete
echo "$(date '+%F %T') backup written: $file ($(du -h "$file" | cut -f1))"
