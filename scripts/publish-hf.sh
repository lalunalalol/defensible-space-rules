#!/bin/sh
# Upload the dataset to Hugging Face. Needs: pip install huggingface_hub, and `hf auth login` (a write token).
# Usage: scripts/publish-hf.sh [repo_id]   (default lalunalalol/defensible-space-rules)
set -e
REPO="${1:-lalunalalol/defensible-space-rules}"
npm run -s build
OUT=$(mktemp -d)
cp huggingface/README.md dist/rules.csv dist/rules.json dist/findings.json dist/coverage.json "$OUT/"
hf repo create "$REPO" --repo-type dataset --exist-ok
hf upload "$REPO" "$OUT" . --repo-type dataset --commit-message "defensible-space-rules v$(node -p 'require("./package.json").version')"
