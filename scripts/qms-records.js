/**
 * PURPOSE:
 * Load all QMS records, normalise them into requirements, risks and tests,
 * validate them, and compute the traceability links.
 *
 * Every build script uses this module, so field names and validation rules
 * live in one place.
 *
 * A Software Requirement issue can carry its own verification test
 * (fields "Verification test ID", "Test procedure", "Expected result").
 * That test is returned as a separate test item traced to the requirement.
 */

const fs = require("fs");
const path = require("path");

const RECORDS_DIR = "qms/records";

// GitHub issue forms write "_No response_" for empty optional fields.
function clean(value) {
  if (value === undefined || value === null) return "";
  const v = String(value).trim();
  return /^(_no response_|none|n\/a|-)?$/i.test(v) ? "" : v;
}

// Extract IDs such as SRS-001, R-12, T-003 from free text.
function ids(value) {
  return (clean(value).match(/\b[A-Za-z]+-\d+\b/g) || []).map((s) =>
    s.toUpperCase()
  );
}

function byId(a, b) {
  return a.id.localeCompare(b.id, "en", { numeric: true });
}

function readRecords(dir = RECORDS_DIR) {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8")));
}

function load(dir = RECORDS_DIR) {
  const requirements = [];
  const risks = [];
  const tests = [];
  const errors = [];

  const need = (item, field, label) => {
    if (!item[field]) {
      errors.push(`Missing required field '${label}' in ${item.source}`);
    }
  };

  for (const r of readRecords(dir)) {
    const labels = (r.meta && r.meta.labels) || [];
    const d = r.data || {};
    const source = `issue #${r.meta.issue_number}`;

    if (labels.includes("artifact:requirement")) {
      const req = {
        id: clean(d.requirement_id).toUpperCase(),
        text: clean(d.requirement_text),
        safetyClass: clean(d.iec_62304_safety_class),
        acceptance: clean(d.acceptance_criteria),
        relatedRisks: ids(d.related_risk_ids),
        source,
      };
      need(req, "id", "Requirement ID");
      need(req, "text", "Requirement text");
      need(req, "acceptance", "Acceptance criteria");
      requirements.push(req);

      // Verification test embedded in the requirement issue
      const test = {
        id: clean(d.verification_test_id).toUpperCase(),
        traces: req.id ? [req.id] : [],
        procedure: clean(d.test_procedure),
        expected: clean(d.expected_result),
        embedded: true,
        source,
      };
      if (test.id || test.procedure || test.expected) {
        need(test, "id", "Verification test ID");
        need(test, "procedure", "Test procedure");
        need(test, "expected", "Expected result");
        tests.push(test);
      }
    }

    if (labels.includes("artifact:risk")) {
      const risk = {
        id: clean(d.risk_id).toUpperCase(),
        hazard: clean(d.hazard_hazardous_situation || d.hazard),
        harm: clean(d.potential_harm || d.harm),
        controls: clean(d.risk_controls || d.controls),
        status: clean(d.risk_status || d.status),
        relatedRequirements: ids(d.related_requirement_ids),
        // Records created before the "Related requirement IDs" field existed
        // are linked by searching their text for requirement IDs.
        legacyText: "related_requirement_ids" in d ? null : JSON.stringify(d),
        source,
      };
      need(risk, "id", "Risk ID");
      need(risk, "hazard", "Hazard / hazardous situation");
      need(risk, "harm", "Potential harm");
      risks.push(risk);
    }

    if (labels.includes("artifact:test")) {
      const test = {
        id: clean(d.test_id).toUpperCase(),
        traces: ids(d.traces_to_srs_id_s || d.traces),
        procedure: clean(d.test_procedure || d.procedure),
        expected: clean(d.expected_result || d.expected),
        embedded: false,
        source,
      };
      need(test, "id", "Test ID");
      need(test, "procedure", "Test procedure");
      need(test, "expected", "Expected result");
      if (!test.traces.length) {
        errors.push(`Missing required field 'Traces to SRS ID(s)' in ${source}`);
      }
      tests.push(test);
    }
  }

  // Every ID must be unique across all open issues.
  const seen = new Map();
  for (const item of [...requirements, ...risks, ...tests]) {
    if (!item.id) continue;
    if (seen.has(item.id)) {
      errors.push(
        `Duplicate ID ${item.id} in ${seen.get(item.id)} and ${item.source}`
      );
    } else {
      seen.set(item.id, item.source);
    }
  }

  if (errors.length) {
    const err = new Error(
      "QMS records are invalid:\n - " + errors.join("\n - ")
    );
    err.qmsErrors = errors;
    throw err;
  }

  requirements.sort(byId);
  risks.sort(byId);
  tests.sort(byId);
  return { requirements, risks, tests };
}

/**
 * Returns one row per requirement with its linked risk and test IDs,
 * plus warnings for links that point to IDs that don't exist.
 */
function traceability({ requirements, risks, tests }) {
  const rows = new Map(
    requirements.map((r) => [r.id, { id: r.id, risks: new Set(), tests: new Set() }])
  );
  const riskIds = new Set(risks.map((r) => r.id));
  const warnings = [];

  for (const req of requirements) {
    for (const riskId of req.relatedRisks) {
      if (riskIds.has(riskId)) rows.get(req.id).risks.add(riskId);
      else warnings.push(`${req.id} (${req.source}) refers to unknown risk ${riskId}`);
    }
  }

  for (const risk of risks) {
    for (const reqId of risk.relatedRequirements) {
      if (rows.has(reqId)) rows.get(reqId).risks.add(risk.id);
      else warnings.push(`${risk.id} (${risk.source}) refers to unknown requirement ${reqId}`);
    }
    if (risk.legacyText) {
      const text = risk.legacyText.toUpperCase();
      for (const reqId of rows.keys()) {
        if (new RegExp(`\\b${reqId}\\b`).test(text)) rows.get(reqId).risks.add(risk.id);
      }
    }
  }

  for (const test of tests) {
    for (const reqId of test.traces) {
      if (rows.has(reqId)) rows.get(reqId).tests.add(test.id);
      else warnings.push(`${test.id} (${test.source}) traces to unknown requirement ${reqId}`);
    }
  }

  const sortIds = (s) =>
    [...s].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

  return {
    rows: [...rows.values()].map((r) => ({
      id: r.id,
      risks: sortIds(r.risks),
      tests: sortIds(r.tests),
    })),
    warnings,
  };
}

module.exports = { load, traceability, clean, ids, RECORDS_DIR };
