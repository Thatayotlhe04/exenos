# EXENOS · Enterprise expenditure intelligence

Version 6 is an electricity invoice pilot. Use fictional figures or authorised, redacted records. The seven fictional hotel statements are available from **Log in → Open hotel workspace**. Each browser session has an isolated store with an eight-hour expiry. Document import requires a separate private workspace. Choose Create private test workspace on the login page, then set a password in the new workspace to retain it beyond logout or eight hours. The ID is randomly generated. Sharing a URL does not share a session. Anyone who controls the same unlocked browser profile can use its active session.

## Running the checks

Use Node 26 and npm install for build dependencies. The server has no third-party runtime packages. The build copies PDF.js, Tesseract.js, its LSTM WebAssembly cores and English model to public/readers on the application origin. WebAssembly is limited to the OCR worker. Its CSP restricts network and script sources to the production origin’s /readers/ path. Update that origin explicitly if moving hosts. Build outside the source checkout or ignore generated assets. Never deploy a static copy without the API. Check the dependency audit before promotion.

- `npm test` runs offline tests for the parser, calculator, reference checks, authentication, account isolation, review workflow and ciphertext integrity.
- `python3 tests/site.py` checks page links, forms, layout IDs and obsolete controls.
- `npm run build` additionally runs the workspace API against an explicitly configured Supabase project. Tests use a random namespace and short-lived encrypted fixtures. Builds fail on missing configuration or failed checks. Keep deployment credentials away from untrusted branches and pull requests.
- Vercel serves only `public/` as static content and runs `api/workspace.js` in Dublin. Use separate databases and secrets per environment. Local HTTP does not support the production origin checks and secure session cookie. Use HTTPS for browser integration testing.

## PRISM

PRISM reads a batch locally before confirmation. Limits are 20 files, 32 MiB total, 8 MiB per file, 20 pages per PDF and 50 drafts. CSV and TSV recognise English header aliases. XLSX reads bounded worksheet XML and cached cell values. Formula results can be stale. Only the first 30 rows are searched for column headers. See `public/template.csv`. Each invoice has a unique reference. Amounts in BWP allow two decimal places, quantities three and rates six. A supply label maps to one meter. A period identifies its billing month. For invoices the pair is optional but must be unique together. Pre-tax charges and tax are required. Missing opening, credits, payments or closing block full reconciliation. Quotes require a total and are excluded from historical comparisons and spending. Conflicts or malformed rows reject the whole batch.

PDF.js reads positioned text. When the text layer is missing or unusable, PRISM renders the page for English OCR. JPEG, PNG and WebP use the same local reader. A second pass adjusts contrast on less confident reads. Keep one bill per PDF. Check for missed or merged pages, especially on scans. This is label-based parsing, with human review required for accuracy. It cannot reconstruct unreadable digits, determine tariff eligibility or establish authenticity.

Raw files, names and OCR transcripts stay in the browser. Saving sends selected, normalised fields and browser-reported source metadata (SHA-256, format, location and OCR flag). User-supplied fingerprints are provenance hints only. The server validates fields and recomputes results independently. No new raw file storage is accepted. Historical attachments remain accessible to their owners until deletion. Use only authorised records and non-sensitive labels.

The dashboard aggregates current pre-tax charges plus tax by billing month in integer thebe. It excludes prior balances, credits, payments and quotes. All-time totals include undated entries, while the graph shows up to the latest twelve months. Missing months have no value. If energy and demand exceed total pre-tax charges, the full amount is unsplit to prevent double counting.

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
5. Storage uses scoped row policies, HMAC-derived slots and AES-256-GCM encryption with per-slot keys, random nonces and bound slot identity. Only the application can decrypt through normal operation. This does not protect against compromised application infrastructure. Updates require an unchanged revision. Do not disable row policies. Monitor failed saves, database capacity, scheduler health and abuse. Rate limits use hashed network and login identifiers. Session-bound request checks reject stale tab mutations. Signing in or logging out triggers a same-origin tab lock through BroadcastChannel where available. Files and passwords must stay out of logs.

## Access and billing

Standard allows 3 saved invoices. Growth allows 15 and Enterprise 50. Additional access is negotiated. Only after verifying an existing workspace owner and the signed scope, set the server-only `EXENOS_PLANS` map from lowercase workspace IDs to Growth or Enterprise and redeploy. Never preassign an unregistered ID.

PayPal is not a website checkout. Before commercial use confirm hosting rights, merchant eligibility, settlement currency and accepted pricing. For an approved engagement, prepare one invoice per agreed billing milestone with a unique non-sensitive reference. Keep utility files, meter identifiers and account data out of payment descriptions. Check amount, currency, recipient and authorisation before sending. Verify settlement directly with the merchant provider and record the invoice ID before granting access. Never trust a browser redirect, forwarded receipt or request parameter as payment confirmation. Reconcile refunds and reversals manually.

Before processing client records, arrange independent security review, tested recovery, account lifecycle controls, legal and transfer review, document isolation and scanning, operational monitoring and tariff validation against approved rules and customer evidence.
