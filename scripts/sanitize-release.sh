#!/usr/bin/env bash
set -euo pipefail

# Sanitizes and exports the J.A.R.V.I.S Starter / Commercial Clean Package on macOS/Linux.
# Pass --reset-local-desktop-state to also clear ~/.gg/auth.json and ~/Jarvis/Data runtime files.

if [[ "${1:-}" == "--reset-local-desktop-state" ]]; then
  echo "Resetting local desktop state (optional release machine cleanup)..."
  rm -rf \
    "$HOME/.gg/auth.json" \
    "$HOME/Jarvis/Data/sessions" \
    "$HOME/Jarvis/Data/logs" \
    "$HOME/Jarvis/Data/usage.jsonl" \
    "$HOME/Jarvis/Data/jobs.json" \
    "$HOME/Jarvis/Data/mcp.json"
fi

echo "Running Node clean release sanitizer & anti-secret check..."
node scripts/sanitize-release.mjs

echo "Clean release ready in ./dist-release/"
