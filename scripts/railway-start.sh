#!/bin/sh
set -eu
: "${DATABASE_URL:?Set the PostgreSQL connection}"
: "${BETTER_AUTH_SECRET:?Set the private authentication secret}"
: "${STUDIO_RENDER_SECRET:?Set the private processing secret}"
: "${SEED_USER_EMAIL:?Set the test account email}"
: "${SEED_USER_PASSWORD:?Set the test account password}"
: "${GOOGLE_DRIVE_CLIENT_ID:?Set the Google Drive client ID}"
: "${GOOGLE_DRIVE_CLIENT_SECRET:?Set the Google Drive client secret}"
: "${GOOGLE_DRIVE_REFRESH_TOKEN:?Authorize Google Drive first}"
: "${RAILWAY_PUBLIC_DOMAIN:?Generate a Railway public domain}"
export BETTER_AUTH_URL="https://${RAILWAY_PUBLIC_DOMAIN}"
export CLIP_STUDIO_HOSTED_TEST=1 CLIP_STUDIO_STORAGE=google-drive
pnpm db:migrate
pnpm auth:seed
exec pnpm exec next start --hostname 0.0.0.0 --port "${PORT:-3000}"
