/**
 * PURPOSE:
 * Generate the Verification Report from the QMS records.
 * Includes tests defined in Verification Test issues and tests embedded
 * in Software Requirement issues.
 */

const fs = require("fs");
const { load } = require("./qms-records");

const OUTPUT_FILE = "docs/Verification-Report.md";

function main() {
  const { tests } = load();

  let md = "# Verification Report\n\n";
  md += "_Generated automatically. Do not edit manually._\n\n";

  for (const t of tests) {
    md += `## ${t.id}\n\n`;
    md += `**Traces to Requirement(s)**\n\n${t.traces.join(", ")}\n\n`;
    md += `**Test Procedure**\n\n${t.procedure}\n\n`;
    md += `**Expected Result**\n\n${t.expected}\n\n`;
    md += `_Source: ${t.source}_\n\n`;
    md += "---\n\n";
  }

  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, md);
  console.log(`Verification Report generated at ${OUTPUT_FILE}`);
}

main();
