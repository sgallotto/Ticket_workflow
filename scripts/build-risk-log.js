/**
 * PURPOSE:
 * Generate the Risk Management Log (ISO 14971) from the QMS records.
 */

const fs = require("fs");
const { load, traceability } = require("./qms-records");

const OUTPUT_FILE = "docs/Risk-Management-Log.md";

function main() {
  const db = load();
  const { rows } = traceability(db);

  let md = "# Risk Management Log (ISO 14971)\n\n";
  md += "_Generated automatically. Do not edit manually._\n\n";

  for (const r of db.risks) {
    const reqs = rows.filter((row) => row.risks.includes(r.id)).map((row) => row.id);

    md += `## ${r.id}\n\n`;
    md += `**Hazard / Hazardous Situation**\n\n${r.hazard}\n\n`;
    md += `**Potential Harm**\n\n${r.harm}\n\n`;
    md += `**Risk Controls**\n\n${r.controls || "Not yet defined"}\n\n`;
    md += `**Risk Status**\n\n${r.status || "unspecified"}\n\n`;
    md += `**Related requirements:** ${reqs.join(", ") || "None"}\n\n`;
    md += "---\n\n";
  }

  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, md);
  console.log(`Risk Management Log generated at ${OUTPUT_FILE}`);
}

main();
