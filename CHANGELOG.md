# Release notes

## 8.0.0 · 17 December 2026

- Workspace billing references, operator-confirmed Supabase terms, import budgets, paid expiry and revocation. Growth storage increases to 360. Enterprise includes prepaid capacity options.
- Member and workspace throttles, session cookie disclosure, and recovery options based on sender availability.
- Reading of separate levies and historic electricity labels. Long numeric bill references become workspace aliases in the import flow. Mixed tariff history no longer qualifies for automatic demand comparisons.
- Added paid access tests, a historical text regression and an energy charge comparison using 50 published load profiles.

Apply 003_billing.sql before deployment. Follow BILLING.md for activations. Earlier environment-based grants are retired. No automatic payments or email sender activation.
