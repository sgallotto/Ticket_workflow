# Ticket_workflow

A lightweight design-controls system for medical device software, run entirely on GitHub.

Requirements, risks and verification tests are entered as GitHub Issues through structured forms. A GitHub Actions workflow turns each issue into a QMS record and regenerates the Design History File (DHF) documents: SRS, Risk Management Log, Verification Report, traceability matrix, and PDF/Word exports.

It targets the documentation expected by **IEC 62304** (software lifecycle), **ISO 14971** (risk management), the **FDA QMSR** (21 CFR 820, which since February 2026 incorporates ISO 13485 §7.3 design controls) and the **EU MDR** technical documentation.

## How it works

```text
GitHub Issue (form)  ──►  qms-export workflow  ──►  qms/records/issue-<n>.json
                                                       │
                                                       ▼
                         docs/SRS.md, docs/Risk-Management-Log.md,
                         docs/Verification-Report.md, docs/DHF-Index.md,
                         qms/traceability.csv, docs/DHF.pdf, docs/DHF.docx
                                                       │
                                                       ▼
                                   committed back to the repo by qms-bot
```

1. A user opens an issue with one of the three issue forms. Each form adds a label (`artifact:requirement`, `artifact:risk` or `artifact:test`).
2. When an issue with one of those labels is opened, edited, closed or reopened, the [QMS Export](.github/workflows/qms-export.yml) workflow runs.
3. [`extract-qms-record.js`](scripts/extract-qms-record.js) parses the issue form fields and saves them as a JSON record. Closing an issue removes its record, so it disappears from the DHF; reopening it adds it back.
4. [`qms-records.js`](scripts/qms-records.js) validates all records (required fields, unique IDs). If anything is invalid, the run fails and nothing is committed.
5. The build scripts regenerate every document from all records, so the outputs are always rebuilt from scratch.
6. The workflow commits the records and documents back to the repository as `QMS export issue #<n>`. If another run pushed in the meantime, it rebuilds on top of the latest commit and retries.

> [!IMPORTANT]
> The generated documents must not be edited by hand. To change a document, edit the issue it comes from.

## Issue forms

In most cases **one issue per requirement is enough**: the Software Requirement form also holds the requirement's verification test and the IDs of the risks it relates to.

- **Risks** stay separate issues because one hazard can relate to several requirements (ISO 14971 analyses hazards first). Create one when a new hazard is identified, then reference its ID from the requirements.
- **Verification Test** issues are only needed for a test that covers several requirements (for example a system or integration test).

| Form | Label | Title format | Fields (\* = required) |
|---|---|---|---|
| Software Requirement (SRS) | `artifact:requirement` | `SRS: <short title>` | Requirement ID\*, Requirement text\*, IEC 62304 safety class\* (A/B/C), Acceptance criteria\*, Related risk IDs, Verification test ID, Test procedure, Expected result |
| Risk Item (ISO 14971) | `artifact:risk` | `Risk: <short description>` | Risk ID\*, Hazard / hazardous situation\*, Potential harm\*, Related requirement IDs, Risk controls, Risk status (open / mitigated / closed) |
| Verification Test | `artifact:test` | `TEST: <SRS-ID> - <short description>` | Test ID\*, Traces to SRS ID(s)\*, Test procedure\*, Expected result\* |

If a requirement issue fills in any of the three test fields, all three are required. IDs must be unique across all open issues.

### ID conventions

- Requirements: `SRS-001`, `SRS-002`, …
- Risks: `R-001`, `R-002`, …
- Tests: `T-001`, `T-002`, …

### How traceability links are made

- **Test → requirement:** a test defined in a requirement issue is linked to that requirement. A separate Verification Test issue is linked through its *Traces to SRS ID(s)* field (`SRS-001, SRS-004`).
- **Risk ↔ requirement:** the requirement's *Related risk IDs* field, or the risk's *Related requirement IDs* field. Either side is enough.
- Links to IDs that don't exist are reported as warnings in the workflow run.
- Risk issues created before the *Related requirement IDs* field existed are still linked the old way: by any requirement ID that appears in the risk's text.

## Generated outputs

| File | Built by | Contents |
|---|---|---|
| `qms/records/issue-<n>.json` | `extract-qms-record.js` | Issue metadata (number, title, labels, URL, extraction time) plus the form fields |
| `qms/traceability.csv` | `build-traceability.js` | One row per requirement, with its linked risk IDs and test IDs |
| `docs/SRS.md` | `build-srs.js` | Software Requirements Specification |
| `docs/Risk-Management-Log.md` | `build-risk-log.js` | Risk Management Log (ISO 14971) |
| `docs/Verification-Report.md` | `build-verification-report.js` | Verification test cases and the requirements they trace to |
| `docs/DHF-Index.md` | `build-dhf-index.js` | Index linking the DHF documents |
| `docs/Design-Review-Minutes.md` | `build-design-reviews.js` | Placeholder minutes pointing to pull-request reviews |
| `docs/DHF.pdf` | pandoc | DHF index, SRS, risk log, verification report and traceability matrix in one PDF |
| `docs/DHF.docx` | pandoc | The same content as the PDF, in Word format |

If a required field is missing or an ID is used twice, the run stops with an error naming the field and the issue, and nothing is committed. If the PDF or Word export fails, the run shows a warning but still commits the records and Markdown documents.

## Design reviews

Pull requests use the [design review template](.github/pull_request_template.md) (ISO 13485 §7.3.5, as required by the FDA QMSR and the MDR): purpose of change, affected requirement and risk IDs, verification impact and the review decision. The PR discussion and approvals are the review record.

## Release readiness

[`check-release-readiness.js`](scripts/check-release-readiness.js) fails if any requirement has no linked risk or no linked test, or if a link points to an ID that doesn't exist.

- Pushing a tag runs it as the **release-readiness** job, which fails the release when there are gaps.
- Every issue run also runs it and shows the gaps as a warning, without blocking the run.

## Repository layout

```text
.github/
  ISSUE_TEMPLATE/        issue forms for requirements, risks and tests
  pull_request_template.md
  workflows/qms-export.yml
scripts/                 record extraction, validation and document builders (Node.js, no dependencies)
  qms-records.js         shared loader: field mapping, validation, traceability links
  build-all.sh           rebuilds every document (used by the workflow)
  publish-records.sh     commits and pushes a record with the rebuilt documents
qms/
  records/               one JSON record per issue
  traceability.csv
docs/                    generated DHF documents; docs/docs/SOP-GitHub-QMS.md is the SOP draft
```

## Setup in a new repository

1. Copy `.github/`, `scripts/` and an empty `qms/records/` folder into the repository.
2. Create the labels `artifact:requirement`, `artifact:risk` and `artifact:test`.
3. In **Settings → Actions → General → Workflow permissions**, choose **Read and write permissions** so the workflow can push its commit.
4. Open a requirement issue to check that a record and the documents are generated.

## Running the scripts locally

Requires Node.js 18 or later. pandoc and LaTeX are needed only for the PDF/Word export.

```bash
# Extract one issue (normally done by the workflow)
ISSUE_NUMBER=2 ISSUE_TITLE="SRS: example" ISSUE_LABELS="artifact:requirement" \
ISSUE_URL="https://github.com/<owner>/<repo>/issues/2" \
ISSUE_BODY=$'### Requirement ID\n\nSRS-002\n\n### Requirement text\n\nThe system shall log user authentication failures\n\n### IEC 62304 Safety Class\n\nB\n\n### Acceptance criteria\n\nFailures appear in the audit log within 1 s' \
node scripts/extract-qms-record.js

# Rebuild all documents from the records (PDF/Word only if pandoc is installed)
bash scripts/build-all.sh

# Check traceability before a release
node scripts/check-release-readiness.js
```

## Known limitations

- **Labels added after an issue is created trigger nothing** until the issue is edited again.
- **Issues are not controlled records.** Anyone with write access can edit an issue without review, and the change goes straight into the DHF. Moving requirements into version-controlled files that change only through approved pull requests would close this gap.
- **Design Review Minutes are a placeholder.** The script doesn't yet collect pull-request reviews.
- **The SOP** ([`docs/docs/SOP-GitHub-QMS.md`](docs/docs/SOP-GitHub-QMS.md)) is only an outline (Purpose, Scope, Procedure, Records, Version) and still needs to be written and approved.
