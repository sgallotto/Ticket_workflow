#!/usr/bin/env bash
# Rebuild every generated QMS document from qms/records.
# Used by the QMS Export workflow; can also be run locally.
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/build-traceability.js
node scripts/build-srs.js
node scripts/build-risk-log.js
node scripts/build-verification-report.js
node scripts/build-dhf-index.js
node scripts/build-design-reviews.js

if command -v pandoc >/dev/null; then
  DHF=(docs/DHF-Index.md docs/SRS.md docs/Risk-Management-Log.md docs/Verification-Report.md qms/traceability.csv)
  pandoc "${DHF[@]}" -o docs/DHF.pdf || echo "::warning title=PDF export::pandoc could not build docs/DHF.pdf; the Markdown documents were still updated."
  pandoc "${DHF[@]}" -o docs/DHF.docx || echo "::warning title=Word export::pandoc could not build docs/DHF.docx."
else
  echo "pandoc not installed: skipping PDF/Word export"
fi
