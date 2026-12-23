#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${ROOT_DIR}/data/backups"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "${BACKUP_DIR}"

if [ -d "/usr/lib/postgresql/18/bin" ]; then
  PGBIN="/usr/lib/postgresql/18/bin"
elif [ -d "/usr/lib/postgresql/17/bin" ]; then
  PGBIN="/usr/lib/postgresql/17/bin"
else
  PGBIN="$(dirname "$(command -v pg_dump)")"
fi

echo "Backing up PostgreSQL database..."
"${PGBIN}/pg_dump" -h 127.0.0.1 -p "${PGPORT:-5433}" -U lineage -d lineage -F c -f "${BACKUP_DIR}/lineage-${STAMP}.dump"

if [ -d "${ROOT_DIR}/data/storage" ]; then
  echo "Backing up private media storage..."
  tar -czf "${BACKUP_DIR}/storage-${STAMP}.tar.gz" -C "${ROOT_DIR}/data" storage
fi

echo "Backup complete in ${BACKUP_DIR} (${STAMP})"
