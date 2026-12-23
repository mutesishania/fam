#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGDATA="${ROOT_DIR}/.pgdata"

if [ -d "/usr/lib/postgresql/18/bin" ]; then
  PGBIN="/usr/lib/postgresql/18/bin"
elif [ -d "/usr/lib/postgresql/17/bin" ]; then
  PGBIN="/usr/lib/postgresql/17/bin"
else
  PGBIN="$(dirname "$(command -v pg_ctl)")"
fi

if [ -d "${PGDATA}/base" ]; then
  "${PGBIN}/pg_ctl" -D "${PGDATA}" stop -m fast || true
fi
