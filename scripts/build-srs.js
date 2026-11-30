/**
 * PURPOSE:
 * Generate the Software Requirements Specification (SRS) from the QMS records.
 */

const fs = require("fs");
const { load, traceability } = require("./qms-records");

const OUTPUT_FILE = "docs/SRS.md";

function main() {
  const db = load();
  const links = new Map(traceability(db).rows.map((r) => [r.id, r]));

  let md = `# Software Requirements Specification (SRS)\n\n`;
  md += `_Generated automatically. Do not edit manually._\n\n`;

  for (const r of db.requirements) {
    const l = links.get(r.id);
    md += `## ${r.id}\n\n`;
    md += `**Requirement text**\n\n${r.text}\n\n`;
    md += `**IEC 62304 Safety Class**\n\n${r.safetyClass || "Not specified"}\n\n`;
    md += `**Acceptance criteria**\n\n${r.acceptance}\n\n`;
    md += `**Related risks:** ${l.risks.join(", ") || "None"}  \n`;
    md += `**Verified by:** ${l.tests.join(", ") || "None"}\n\n`;
    md += `---\n\n`;
  }

  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, md);
  console.log(`SRS generated at ${OUTPUT_FILE}`);
}

main();
