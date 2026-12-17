# EXENOS · Enterprise expenditure intelligence

Version 9 is an electricity invoice pilot. Use fictional figures or authorised, redacted records. The seven fictional hotel statements are available from **Log in → Open hotel workspace**. Each browser session has an isolated store with an eight-hour expiry. Document import requires a separate private workspace. Choose Create private test workspace on the login page, then set a password in the new workspace to retain it beyond logout or eight hours. The ID is randomly generated. Sharing a URL does not share a session. Anyone who controls the same unlocked browser profile can use its active session.

## Running the checks

Run `npm run parsejudge -- --portfolio` to check 50 degraded images. See VALIDATION.md for scope.

Use Node 26 and npm install for build dependencies. The server has no third-party runtime packages. The build copies PDF.js, Tesseract.js, its LSTM WebAssembly cores and English model to public/readers on the application origin. WebAssembly is limited to the OCR worker. Its CSP restricts network and script sources to the production origin’s /readers/ path. Update that origin explicitly if moving hosts. Build outside the source checkout or ignore generated assets. Never deploy a static copy without the API. Check the dependency audit before promotion.

- `npm test` runs offline tests for the parser, calculator, reference checks, authentication, account isolation, review workflow and ciphertext integrity.
- `python3 tests/site.py` checks page links, forms, layout IDs and obsolete controls.
- `npm run build` additionally runs the workspace API against an explicitly configured Supabase project. Tests use a random namespace and short-lived encrypted fixtures. Builds fail on missing configuration or failed checks. Keep deployment credentials away from untrusted branches and pull requests.
- Vercel serves only `public/` as static content and runs `api/workspace.js` in Dublin. Use separate databases and secrets per environment. Local HTTP does not support the production origin checks and secure session cookie. Use HTTPS for browser integration testing.

## PRISM

PRISM reads a batch locally before confirmation. Limits are 50 files, 32 MiB total, 8 MiB per file, 20 pages per PDF and 50 drafts. CSV and TSV recognise English header aliases. XLSX reads bounded worksheet XML and cached cell values. Formula results can be stale. Only the first 30 rows are searched for column headers. See `public/template.csv`. Each invoice has a unique reference. Amounts in BWP allow two decimal places, quantities three and rates six. A supply label maps to one meter. A period identifies its billing month. For invoices the pair is optional but must be unique together. Pre-tax charges and tax are required. Missing opening, credits, payments or closing block full reconciliation. Quotes require a total and are excluded from historical comparisons and spending. Conflicts or malformed rows reject the whole batch.

PDF.js reads positioned text. When the text layer is missing or unusable, PRISM renders the page for English OCR. JPEG, PNG and WebP use the same local reader. A serial worker stays active for one batch. PRISM checks spatial rows, references and page counters, then retries uncertain printed amounts without substituting calculated values. Evidence crops are rendered on demand. Separate ambiguous bundles. Check for missed or merged pages, especially on scans. This is label-based parsing, with human review required for accuracy. It cannot reconstruct unreadable digits, determine tariff eligibility or establish authenticity.

Raw files, names and OCR transcripts stay in the browser. Saving sends selected, normalised fields and browser-reported source metadata (SHA-256, format, location and OCR flag). User-supplied fingerprints are provenance hints only. The server validates fields and recomputes results independently. No new raw file storage is accepted. Historical attachments remain accessible to their owners until deletion. Use only authorised records and non-sensitive labels.

The dashboard aggregates current pre-tax charges plus tax by billing month in integer thebe. It excludes prior balances, credits, payments and quotes. All-time totals include undated entries, while the graph shows up to the latest twelve months. Missing months have no value. If energy and demand exceed total pre-tax charges, the full amount is unsplit to prevent double counting.

## AXIOM

Balance equals opening plus current pre-tax charges and tax, less credits and payments. Energy uses flat pricing. Demand uses the greater of peak and a supplied minimum, multiplied by price per kVA. Both round once, half up, to thebe. A separate reference routine checks decimal products, demand, balance identities and payment differences. An inconsistent calculation fails closed.

- The optional usage uncertainty in kWh bounds the energy extension. Differences within bounds are queries. Outside the range, the finding quantifies the minimum gap.
- Recorded payments can be compared with an independent ledger amount. An adjacent prior monthly closing is compared with the opening for the same meter. A gap in available history is flagged.
- Consumption at least twice the positive median of the preceding three consecutive months is an anomaly. The alternative rate is an unchanged-volume scenario before fees and tax.
- Findings are separate. Never sum balance gaps, charge discrepancies, anomalies, ledger timing questions and opportunities. Verified means the applied check passes on the supplied evidence. No result establishes a debt or recovery.
- Opening the workspace recomputes the ledger. A review binds to the inputs, relevant prior records and findings. The most recent 20 actions are retained per invoice. This is a single-login review aid, not an immutable audit log.

### BPC reference comparison

Select the contract class explicitly (small, medium, large or mining). Treat TOU 8 as ambiguous. PRISM can suggest the same prior class on a stable meter when there is no conflict. Meter identifiers in recognised meter fields become workspace-specific hashed aliases locally. They are pseudonymous. Check labels, including invoice references, for sensitive data.

[2025 notice](https://www.bpc.bw/wp-content/uploads/2025/07/2025-BPC-TARIFF.jpg) and [2026 notice](https://www.bpc.bw/wp-content/uploads/2026/07/BPC-TARIFF-2026-scaled.jpg) at [BPC](https://www.bpc.bw/tariffs-information/). Both rate sets already include VAT. The comparison uses one fixed charge per calendar month plus P0.10/kWh levy and a supplied signed gross adjustment already included in the printed current total. Small business uses a marginal first 500 kWh band. From August 2026 the maximum of measured kVA and 80% of the previous six months’ highest measured kVA determines estimated billed demand. Earlier periods from July 2025 assume kW and twelve prior months, subject to confirmation. Missing or mixed units suppress the total. The December 2026 end month is a research cutoff. Validate each tariff change against the full source, contracts, rounding, levy and VAT treatment and real examples before relying on it. Run public/portfolio.csv as an illustrative seven-month import. The sample uses earlier kVA readings for historical comparison and cannot establish the older kW charge.

No authoritative signed BPC or WUC schedules, proration, special agreements, time-of-use pricing, tariff eligibility or independent meter validation. The optional VAT calculation uses a supplied taxable base and percentage. Generic component checks are separate from gross reference differences. Do not add overlapping flags.


## Provisioning and security

1. In a **fresh** Supabase project, apply the SQL files in `supabase/migrations` in order using an administrative migration role. Check that the scheduled expiry job runs. Keep ledger_private outside the exposed schemas.
2. Generate two independent 32-byte random values, each encoded as 64 lowercase hex characters. Use one for access and one for encryption. Compute the SHA-256 fingerprint of the UTF-8 access string locally, without a newline. Insert **only the hex digest** into ledger_private.gate.fingerprint. Never commit or log the raw credentials.
3. Set the server-only sensitive variable `LEDGER_STORE` to a JSON object with url (Supabase HTTPS project origin), apikey (publishable), access and key (the two hex strings). Keep an encrypted recovery copy under separate administrative control. Losing key also loses access to the slot identifiers. A key change requires an authenticated data migration. Access rotation requires an overlapping fingerprint during rollout. Neither secret goes into browser code.
4. Workspace passwords use salted scrypt. An eight-hour Secure, HttpOnly, SameSite=Strict cookie holds a random token. The workspace ID plus member ID identifies a login. Legacy credentials belong to owner. The server upgrades the encrypted record on the next write, without changing its slot or encryption key. Each member has separate credentials and up to five sessions. Owners can invite clerks, reviewers or managers with single-use 24-hour codes and revoke their access. IDs cannot be reused. A new recovery code invalidates the previous one. Existing owners should generate one in Team & security before signing out. Reset rotates credentials and revokes that member’s previous sessions. Removing access cannot retract data already viewed. No MFA or SSO. The access model is workspace-wide.
   
   Optional email requires RESEND_API_KEY and RECOVERY_FROM set as sensitive environment values with an authorised sender. Verify ownership through Team & security first. Auth codes expire after 15 minutes. Email reset requires the previously verified mailbox. Never send invitations or recovery keys via the URL. Without a verified mailbox or saved code, there is no owner override. Before enabling external email, confirm processor and data terms, sender approval and quotas. Do not place any credentials in the source tree.
5. Storage uses scoped row policies, HMAC-derived slots and AES-256-GCM encryption with per-slot keys, random nonces and bound slot identity. Only the application can decrypt through normal operation. This does not protect against compromised application infrastructure. Updates require an unchanged revision. Do not disable row policies. Monitor failed saves, database capacity, scheduler health and abuse. Rate limits use hashed network and login identifiers. Session-bound request checks reject stale tab mutations. Signing in or logging out triggers a same-origin tab lock through BroadcastChannel where available. Files and passwords must stay out of logs.

## Access and billing

Standard is a 14-day trial from first save with up to 50 cumulative imports. Existing records count on first write. Deletion never restores trial imports. The cap is per workspace, not proof of one trial per legal entity. Growth stores 360 records and includes 60 imports per monthly term. Enterprise stores 650 with 150 imports plus up to five prepaid packs of 50. Quotes count too. Supabase terms supersede EXENOS_PLANS. See BILLING.md. The response ceiling remains 3.95 MB. Large workspaces with long decision histories can hit that before the document cap. Paginate and separate the event log before scaling.

PayPal is not a website checkout. Before commercial use confirm hosting rights, merchant eligibility, settlement currency and accepted pricing. For an approved engagement, prepare one invoice per agreed billing milestone with a unique non-sensitive reference. Keep utility files, meter identifiers and account data out of payment descriptions. Check amount, currency, recipient and authorisation before sending. Verify settlement directly with the merchant provider and record the invoice ID before granting access. Never trust a browser redirect, forwarded receipt or request parameter as payment confirmation. Reconcile refunds and reversals manually.

Before processing client records, arrange independent security review, tested recovery, account lifecycle controls, legal and transfer review, document isolation and scanning, operational monitoring and tariff validation against approved rules and customer evidence.

## Pilot evaluation

Use the same authorised files and operators for a matched Excel comparison, including the time to correct exceptions, obtain sign-off and assemble an enquiry. Randomise tool order across two comparable batches to reduce practice effects. Record meter count, total time, missing fields, transcription errors, false alarms and missed charges against an independently agreed answer. The in-app clock measures import through save only. Keep the service one-off unless repeat cycles show a meaningful reduction in total work without lowering accuracy. Never assume credits or promise engineering savings.

Assign a named case owner outside the application. A clerk imports, a reviewer checks and a third person approves a specific version. Reload to see other users' changes. A recorded approval releases no payment. Record follow-up actions after performing them. Only owners and managers can record credits, which remain self-reported. Keep external evidence and an independent activity archive. The pilot retains only the last 20 decisions and 10 case steps per retained invoice.
