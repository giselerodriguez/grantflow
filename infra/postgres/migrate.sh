#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
file=migrations/001_lab.sql
sha=$(sha256sum "$file" | cut -d' ' -f1)
docker compose -f compose.yaml exec -T postgres psql -X -v ON_ERROR_STOP=1 \
  -U gf_admin -d grantflow_lab -v migration_sha="$sha" < "$file"
printf 'PASS migration 001 SHA256=%s\n' "$sha"
