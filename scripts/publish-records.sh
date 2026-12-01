#!/usr/bin/env bash
# Commit an updated (or removed) QMS record together with the regenerated
# documents, and push. If another run pushed in the meantime, start again
# from the latest commit and rebuild, so concurrent runs don't conflict.
#
# Usage: publish-records.sh <issue-number> <update|remove>
set -euo pipefail
cd "$(dirname "$0")/.."

ISSUE="$1"
ACTION="$2"
RECORD="qms/records/issue-${ISSUE}.json"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
SAVED="$(mktemp)"

if [ "$ACTION" = "update" ]; then cp "$RECORD" "$SAVED"; fi

for attempt in 1 2 3 4 5; do
  git fetch -q origin "$BRANCH"
  git reset -q --hard "origin/$BRANCH"

  if [ "$ACTION" = "update" ]; then cp "$SAVED" "$RECORD"; else rm -f "$RECORD"; fi

  bash scripts/build-all.sh

  git add -A qms docs
  if git diff --cached --quiet; then
    echo "No changes to commit."
    exit 0
  fi
  git commit -q -m "QMS export issue #${ISSUE}"
  if git push -q origin "HEAD:$BRANCH"; then
    echo "Pushed on attempt ${attempt}."
    exit 0
  fi
  echo "Push rejected, retrying from the latest commit..."
  sleep $((RANDOM % 10 + 5))
done

echo "::error::Could not push after 5 attempts."
exit 1
