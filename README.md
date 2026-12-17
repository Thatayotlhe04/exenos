# EXENOS · Enterprise expenditure intelligence

Version 5 is an electricity invoice pilot. Use fictional figures or authorised, redacted records. The seven fictional hotel statements are available from **Log in → Open hotel workspace**. Each browser session has an isolated store with an eight-hour expiry. Source file upload is disabled in that mode.

## Running the checks

Use Node 26. No third-party runtime packages are required.

- `npm test` runs offline tests for the parser, calculator, reference checks, authentication, account isolation, review workflow and ciphertext integrity.
- `python3 tests/site.py` checks page links, forms, layout IDs and obsolete controls.
- `npm run build` additionally runs the workspace API against an explicitly configured Supabase project. Tests use a random namespace and short-lived encrypted fixtures. Builds fail on missing configuration or failed checks. Keep deployment credentials away from untrusted branches and pull requests.
- Vercel serves only `public/` as static content and runs `api/workspace.js` in Dublin. Use separate databases and secrets per environment. Local HTTP does not support the production origin checks and secure session cookie. Use HTTPS for browser integration testing.

## PRISM

CSV imports accept 1–50 data rows up to 32 KiB with recognised headers, optional double quotes and no embedded commas, quotes or multiline values. See `public/template.csv`. Each invoice has a unique reference. Amounts in BWP allow two decimal places, quantities three and rates six. A supply label maps to one meter. A period identifies its billing month. The pair is optional but must be unique together. Conflicts or malformed rows reject the whole batch.

A source fingerprint identifies the submitted bytes, or the normalised figures on manual entries. CSV rows retain their line number. A redacted PNG, JPEG or PDF up to 1 MiB can accompany manual entry. The signature check does not establish file safety. There is no OCR, antivirus or automatic access to ERP systems. Download only trusted files. Each CSV row retains the whole file. Total attachments per workspace are capped at 3 MiB. Deleting a record removes its copy and review history. Delete all records from a batch to remove every copy.

## AXIOM

Balance equals opening plus current pre-tax charges and tax, less credits and payments. Energy uses flat pricing. Demand uses the greater of peak and a supplied minimum, multiplied by price per kVA. Both round once, half up, to thebe. A separate reference routine checks decimal products, demand, balance identities and payment differences. An inconsistent calculation fails closed.

- The optional usage uncertainty in kWh bounds the energy extension. Differences within bounds are queries. Outside the range, the finding quantifies the minimum gap.
- Recorded payments can be compared with an independent ledger amount. An adjacent prior monthly closing is compared with the opening for the same meter. A gap in available history is flagged.
- Consumption at least twice the positive median of the preceding three consecutive months is an anomaly. The alternative rate is an unchanged-volume scenario before fees and tax.
- Findings are separate. Never sum balance gaps, charge discrepancies, anomalies, ledger timing questions and opportunities. Verified means the applied check passes on the supplied evidence. No result establishes a debt or recovery.
- Opening the workspace recomputes the ledger. A review binds to the inputs, relevant prior records and findings. The most recent 20 actions are retained per invoice. This is a single-login review aid, not an immutable audit log.

No authoritative BPC or WUC rate schedules, tiered or time-of-use calculations, tariff eligibility, regulatory opinions, live feeds, independent meter validation, or causal inference are enabled. The separate offline research engine is outside this web deployment.

## Provisioning and security

1. In a **fresh** Supabase project, apply the SQL files in `supabase/migrations` in order using an administrative migration role. Check that the scheduled expiry job runs. Keep ledger_private outside the exposed schemas.
2. Generate two independent 32-byte random values, each encoded as 64 lowercase hex characters. Use one for access and one for encryption. Compute the SHA-256 fingerprint of the UTF-8 access string locally, without a newline. Insert **only the hex digest** into ledger_private.gate.fingerprint. Never commit or log the raw credentials.
3. Set the server-only sensitive variable `LEDGER_STORE` to a JSON object with url (Supabase HTTPS project origin), apikey (publishable), access and key (the two hex strings). Keep an encrypted recovery copy under separate administrative control. Losing key also loses access to the slot identifiers. A key change requires an authenticated data migration. Access rotation requires an overlapping fingerprint during rollout. Neither secret goes into browser code.
4. Workspace passwords use salted scrypt. An eight-hour Secure, HttpOnly, SameSite=Strict cookie holds a random token. A new login replaces the old session. Users must keep their ID and password. No password recovery, email verification, MFA, SSO or team seats are provided.
5. Storage uses scoped row policies, HMAC-derived slots and AES-256-GCM encryption with per-slot keys, random nonces and bound slot identity. Only the application can decrypt through normal operation. This does not protect against compromised application infrastructure. Updates require an unchanged revision. Do not disable row policies. Monitor failed saves, database capacity, scheduler health and abuse. Rate limits use hashed network identifiers. Files and passwords must stay out of logs.

## Access and billing

Standard allows 3 saved invoices. Growth allows 15 and Enterprise 50. Additional access is negotiated. Only after verifying an existing workspace owner and the signed scope, set the server-only `EXENOS_PLANS` map from lowercase workspace IDs to Growth or Enterprise and redeploy. Never preassign an unregistered ID.

PayPal is not a website checkout. Before commercial use confirm hosting rights, merchant eligibility, settlement currency and accepted pricing. For an approved engagement, prepare one invoice per agreed billing milestone with a unique non-sensitive reference. Keep utility files, meter identifiers and account data out of payment descriptions. Check amount, currency, recipient and authorisation before sending. Verify settlement directly with the merchant provider and record the invoice ID before granting access. Never trust a browser redirect, forwarded receipt or request parameter as payment confirmation. Reconcile refunds and reversals manually.

Before processing client records, arrange independent security review, tested recovery, account lifecycle controls, legal and transfer review, document isolation and scanning, operational monitoring and tariff validation against approved rules and customer evidence.
