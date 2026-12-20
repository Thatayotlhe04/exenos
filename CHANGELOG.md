# Release notes

## 9.1.0 · Evaluation and tariff register candidate · 20 December 2026

- Consolidate account, organisation, team security, billing and data controls under Settings. Keep IDs stable and preserve attribution when members leave.
- Require current passwords for sensitive changes and report exports. Rotate sessions and recovery on password change. Save email challenges before sending and require the initiating session to confirm.
- Prefer service evidence over issue dates. Route ambiguous months to review and keep issue dates out of tariff suggestions.
- Add billing-month regression checks and require statement families and verified dates for offline invoice splits.
- Cross both invoice outcomes with seven scan conditions on two generated layouts. Keep the old benchmark intact. Add an offline check of invoice permissions and split integrity.
- Bind BPC reviews to the rate edition, source and prior evidence. Earlier BPC approvals require fresh review on rollout. Existing decision history is retained.
- Recognise explicit demand estimates and special terms in text and sheets. Flag conflicting evidence across reader passes and ambiguous service ranges.
- Freeze reader assets, dependencies and expected answers. Compare each draft and report to its source identity, expected fields, financial result and review status.
- Reject lost records, incorrect routing, mixed invoices and changes to discrepancy amounts. Report coverage separately for digital documents and scans.
- Run the full portfolio during production builds. Keep storage writes separate and block inconclusive dependency audits.
- Use one date and class selection for both the BPC charge and supporting history. Show the reference version, review cutoff and service-period assumption in reports. Keep unsupported months and special contracts out of reference totals.
- Show the January and February 2027 evidence gaps by month, including July 2026 kW readings. Do not extend tariff coverage. Separate checks against supplied figures from the BPC comparison. A changed July peak can reopen a January review.
- Read explicitly labelled ISO service dates, show their source lines where available and allow dates, special terms and estimates in the workspace.
- Support optional service dates and flags for special terms and estimated demand in structured BPC inputs. Unsupported comparisons can change prior findings and reopen affected reviews. No change to prices, subscription terms, database schema or automatic approval policy. See VALIDATION.md before promotion.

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
