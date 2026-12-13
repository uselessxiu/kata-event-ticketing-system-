#!/usr/bin/env bash
# Builds both apps and migrates the database. Run on the server with the production environment set
# (see backend/.env.example), then (re)start the API with: npm --prefix backend start
set -euo pipefail
cd "$(dirname "$0")"

# --include=dev: the build tools are needed even when NODE_ENV=production.
(
  cd backend
  npm ci --include=dev
  npm run build
  npm run db:migrate
  npm prune --omit=dev
)
(
  cd frontend
  npm ci --include=dev
  npm run build
)

echo "Done. Serve frontend/dist as static files and forward /api to the backend."
