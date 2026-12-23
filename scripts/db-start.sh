#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGDATA="${ROOT_DIR}/.pgdata"
PGLOG="${PGDATA}/postgres.log"
PORT="${PGPORT:-5433}"

if [ -d "/usr/lib/postgresql/18/bin" ]; then
  PGBIN="/usr/lib/postgresql/18/bin"
elif [ -d "/usr/lib/postgresql/17/bin" ]; then
  PGBIN="/usr/lib/postgresql/17/bin"
else
  PGBIN="$(dirname "$(command -v pg_ctl)")"
fi

if [ ! -d "${PGDATA}/base" ]; then
  echo "Initializing local PostgreSQL cluster in ${PGDATA}..."
  "${PGBIN}/initdb" -D "${PGDATA}" -U lineage --auth=trust --encoding=UTF8 --locale=C.UTF-8 >/dev/null
  cat >> "${PGDATA}/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = ${PORT}
unix_socket_directories = '${PGDATA}'
EOF
  cat > "${PGDATA}/pg_hba.conf" <<EOF
local   all   all                 trust
host    all   all   127.0.0.1/32  trust
host    all   all   ::1/128       trust
EOF
fi

if "${PGBIN}/pg_isready" -h 127.0.0.1 -p "${PORT}" >/dev/null 2>&1; then
  echo "PostgreSQL already running on 127.0.0.1:${PORT}"
  exit 0
fi

echo "Starting PostgreSQL on 127.0.0.1:${PORT}..."
"${PGBIN}/pg_ctl" -D "${PGDATA}" -l "${PGLOG}" -w start

# Ensure role password and database exist
"${PGBIN}/psql" -h 127.0.0.1 -p "${PORT}" -U lineage -d postgres -v ON_ERROR_STOP=1 <<SQL >/dev/null
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lineage') THEN
    CREATE ROLE lineage WITH LOGIN SUPERUSER PASSWORD 'lineage_local';
  ELSE
    ALTER ROLE lineage WITH PASSWORD 'lineage_local';
  END IF;
END \$\$;
SQL

if ! "${PGBIN}/psql" -h 127.0.0.1 -p "${PORT}" -U lineage -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'lineage'" | grep -q 1; then
  "${PGBIN}/createdb" -h 127.0.0.1 -p "${PORT}" -U lineage lineage
fi

echo "PostgreSQL is ready at postgresql://lineage:lineage_local@127.0.0.1:${PORT}/lineage"
