/**
 * PURPOSE:
 * Build the traceability matrix (SRS ↔ Risk ↔ Test) from the QMS records.
 */

const fs = require("fs");
const { load, traceability } = require("./qms-records");

const OUTPUT_FILE = "qms/traceability.csv";

const quote = (v) => `"${String(v).replace(/"/g, '""')}"`;

function main() {
  const { rows, warnings } = traceability(load());

  let csv = "Requirement ID,Risk IDs,Test IDs\n";
  for (const r of rows) {
    csv += [r.id, r.risks.join(" "), r.tests.join(" ")].map(quote).join(",") + "\n";
  }

  fs.writeFileSync(OUTPUT_FILE, csv);
  warnings.forEach((w) => console.log(`::warning title=Traceability::${w}`));
  console.log(`Traceability matrix written to ${OUTPUT_FILE}`);
}

main();
