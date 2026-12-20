# Release notes

## 9.1.0 · Evaluation candidate · 20 December 2026

- Freeze reader assets, dependencies and expected answers. Compare each draft and report to its source identity, expected fields, financial result and review status.
- Reject lost records, incorrect routing, mixed invoices and changes to discrepancy amounts. Report coverage separately for digital documents and scans.
- Run the full portfolio during production builds. Keep storage writes separate and block inconclusive dependency audits.
- No change to customer code, billing, stored data, supported tariffs or automatic approvals. See VALIDATION.md for limits and outstanding checks.

## 9.0.0 · 17 December 2026

- Review the first file while later files continue. Inspect the original printed line and move to the next exception. OCR drafts still require human confirmation.
- Reuse one worker per batch. Detect same-row labels and page boundaries, and retry difficult areas with local contrast adjustment. Arithmetic checks flag differences without supplying replacement digits.
- Trace the historical demand minimum. Owners can correct a measured peak with a reason. Dependent reports recalculate and stale reviews expire.
- Run ParseJudge during builds. No billing, schema or credential changes. Keep the v8 billing migration in place. Older versions cannot enforce correction history.

## 8.0.0 · 17 December 2026

- Workspace billing references, operator-confirmed Supabase terms, import budgets, paid expiry and revocation. Growth storage increases to 360. Enterprise includes prepaid capacity options.
- Member and workspace throttles, session cookie disclosure, and recovery options based on sender availability.
- Reading of separate levies and historic electricity labels. Long numeric bill references become workspace aliases in the import flow. Mixed tariff history no longer qualifies for automatic demand comparisons.
- Added paid access tests, a historical text regression and an energy charge comparison using 50 published load profiles.

Apply 003_billing.sql before deployment. Follow BILLING.md for activations. Earlier environment-based grants are retired. No automatic payments or email sender activation.
