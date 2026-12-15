#!/usr/bin/env bash
# Perfil local, proveedor OIDC previamente configurado. No aplica migraciones ni crea permisos.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
: "${GF_OIDC_ISSUER:?Configurar issuer OIDC de laboratorio}"
: "${GF_OIDC_CLIENT_SECRET_FILE:?Ruta privada 0600 del secreto OIDC}"
: "${GF_POSTGRES_READER_PASSWORD_FILE:?Ruta privada de lector}"
: "${GF_POSTGRES_WRITER_PASSWORD_FILE:?Ruta privada de escritor}"
export GF_INSTITUTIONAL_UI=1
export GF_POSTGRES_POOL_MAX=8
# No pull, no install, no migraciones implícitas.
(cd off-chain/frontend-vue && pnpm exec vite build --mode institutional)
exec node off-chain/institutional-http/start.mjs
