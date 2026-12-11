#!/bin/sh
# Upload the dataset to Hugging Face. Needs: pip install huggingface_hub, and `hf auth login` (a write token).
# Usage: scripts/publish-hf.sh [repo_id]   (default IngaNak/defensible-space-rules)
set -e
REPO="${1:-IngaNak/defensible-space-rules}"
npm run -s build
OUT=$(mktemp -d)
cp huggingface/README.md dist/rules.csv dist/rules.json dist/findings.json dist/coverage.json "$OUT/"
hf repos create "$REPO" --repo-type dataset --public --exist-ok
hf upload "$REPO" "$OUT" . --repo-type dataset --commit-message "defensible-space-rules v$(node -p 'require("./package.json").version')"
