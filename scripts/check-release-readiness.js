/**
 * PURPOSE:
 * Block releases if traceability is incomplete: every requirement needs
 * at least one linked risk and one linked test, and every link must point
 * to an existing item.
 *
 * Exits with code 1 when there are gaps, so a release workflow fails.
 */

const { load, traceability } = require("./qms-records");

function main() {
  const { rows, warnings } = traceability(load());
  const errors = [...warnings];

  for (const r of rows) {
    if (!r.risks.length) errors.push(`Requirement ${r.id} has no linked risk`);
    if (!r.tests.length) errors.push(`Requirement ${r.id} has no linked test`);
  }

  if (errors.length) {
    console.error("❌ Release blocked due to traceability gaps:");
    errors.forEach((e) => console.error(" - " + e));
    process.exit(1);
  }

  console.log("✅ Release readiness check passed");
}

main();
