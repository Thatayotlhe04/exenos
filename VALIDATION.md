# EXENOS · Internal evaluation record

## A1 · 9.1.0 candidate · 20 December 2026

**Scope.** The customer reader, financial logic, API, pages and database migrations are unchanged. Keep confirming scans. These tests measure a single generated English layout. They do not establish accuracy on BPC records, correctness of a tariff schedule, customer savings or time saved.

### Reference and reproduction

- Production reference `7eddf798baca256ed21af1a9c872e349472985bb`. See `tests/baseline.json` for its deployment ID, source and archive hashes, observed times, candidate dependency lock, answer digest and eight asset digests. The original version did not include a lock. The reconstruction identifies the rerun only. The exact production transitive graph remains unknown.
- The first unchanged run used the v9 dependency ranges. A second replay checked the unchanged v9 ParseJudge source digest and ran that code with the candidate lock and Node network permissions withheld in preview `dpl_DKsXSo9FJHGVydjMD67KYVsXFaKC`. It returned 750 matched fields, 42 clean results and eight differences over 50 scans in 59.483 s. All scans went to review.
- The candidate used Node 26.15.1, npm 11.21.3 and Linux x64. From a clean checkout run `npm ci --ignore-scripts --no-audit`, `npm test`, `python3 tests/site.py` and `npm run test:release`. Installation and the registry audit require network access. The build invokes each test with a restricted environment and no Node network grant. Only ParseJudge receives worker and native addon permissions. Run on a trusted host with no secrets. The direct `npm run parsejudge -- --portfolio` shortcut omits the build protections.
- Preserve the old answers. Changes to dependencies, assets, fields or eligibility need a separately reviewed version and comparison against the parent. Recompute the old result before changing the expected output. Never regenerate answers from a candidate’s predictions.

### Observations

Candidate preview `dpl_E5fZz5Aeth6iYZpwsq9cNfmDhDhA` completed the full check. Each row is a separate control. The repeated layout makes pooling the rows misleading.

| Input | Matched fields | Clean | Discrepancies | Ready | Needs review |
|---|---:|---:|---:|---:|---:|
| 50 native PDFs | 750/750 | 50 | 0 | 50 | 0 |
| 12 invoices in one PDF | 180/180 | 12 | 0 | 12 | 0 |
| One disputed digital invoice | 15/15 | 0 | 1 | 0 | 1 |
| Eight image conditions | 120/120 | 7 | 1 | 0 | 8 |
| 50-image portfolio | 750/750 | 42 | 8 | 0 | 50 |

The 50 native PDFs used no OCR and took 265 ms. The 50-image portfolio used one worker and 87 recognition calls. Its first result took 1.005 s, the 95th percentile took 1.366 s and total time was 46.948 s. Single-run timing variation cannot establish a speed improvement. Every planted energy difference was positive P60,000.00, or exactly 6,000,000 thebe. The balance and VAT checks still passed.

The reader kept missing tax, an incomplete sequence, a duplicate reference and a repeated meter/month in review. The judge rejected 29 intentional regressions and six further changes to actual reader outputs, including a swapped report and a one-thebe error. Ten invalid or high-risk audit outcomes also blocked as intended. The registry returned zero reported findings for this lock in this run. Eight local test files and ten page checks passed.

**Interpretation.** Exact match requires all 15 normalised fields, including document type, identity, month, monetary inputs, usage and rate. Eligibility means the draft has no blockers or review alerts. It never authorises a payment. A wrong-ready rate divides erroneous ready drafts by all ready drafts. A zero denominator yields null. The scan group therefore supplies no estimate of that rate. Report the number requiring review separately. Processing times exclude fixture generation, uploading, operator review and storage.

The 50 images cycle through seven distortions including an undistorted version. All eight planted differences in this legacy set coincide with that undistorted version. The test can detect regressions on these documents but cannot separate the effect of layout or distortion on dispute detection. Keep this set frozen. Evaluate crossed conditions and unseen layouts separately before relaxing any review rule.

### Release decision

- Keep the live release unchanged until review. The isolated preview runs the build with the full suite and a placeholder output. It does not serve the workspace or exercise a deployed API. The local page checks validate static structure only.
- No disposable `TEST_LEDGER_STORE` was configured. The storage check refused to start as designed. Integration status is unknown. Require a separate successful disposable-store check and human release approval before promotion. Production builds check configuration presence only. They no longer write test records to the production database.
- If the candidate fails, close the change and retain the existing deployment. After promotion restore the previous known-good deployment without rebuilding the old production canary. No schema reversal is needed. Preserve the separate storage job in any follow-up fix.

## Historical v9 evidence

## Development runs on 17 December 2026

These are synthetic regression tests in Node on Vercel. All test images use one generated English invoice layout. The checks use the actual PDF.js, Tesseract.js and business logic with a Node canvas adapter. No company statements appear in the image corpus.

| Check | v8 baseline | v9 candidate |
|---|---:|---:|
| Correct fields across eight images | 102/120 | 120/120 |
| OCR workers started | 8 | 1 |
| OCR calls including retries | 10 | 13 |
| Time inside scan calls | 12.317 s | 9.765 s |
| Deliberate energy discrepancy retained | 1/1 | 1/1 |

The baseline used v8 recognition and its second-pass conflict handling. The candidate used a shared worker. Single-run timings vary with infrastructure. Images cover clean, skew, uneven shadow, JPEG compression, blur, faint print, combined degradation and an incorrect charge. The 15 fields include document type, identifiers and period. Exact match uses the expected normalised string for each field.

An extended candidate run processed 50 native PDFs in 314 ms without OCR. It separated a 12-page bundle with explicit invoice numbers. A second batch of 50 rendered images with varied identifiers and seven image conditions matched 750/750 fields. The first result took 1.177 seconds. The batch took 52.207 seconds including decoding, checks and replay. Of the 50, 42 reconciled and eight preserved a deliberate P60,000 difference each. Rendering fixtures, staff time, browser UI, storage and reporting time are excluded. These figures do not estimate customer throughput.

All OCR drafts still require source confirmation. Zero incorrect automatic acceptances with zero accepted scans yields no estimate of the false acceptance probability. Arithmetic consistency, scan confidence and scan accuracy are different quantities. No automatic digit repairs. Run npm run parsejudge with -- --portfolio for the extended test. In v9.0.0 normal builds ran the smaller suite.

## Independent validation still required

Hold out authorised samples from unseen sites, periods and layouts. Include credits, actual and estimated readings, partial bills, demand ratchets, poor phone photos, discontinuous bundles and genuine disputed bills. Two reviewers should independently transcribe the evidence and resolve disagreements before scoring. Split by customer and layout before tuning. Count absent fields, false extras, wrong invoice joins, silent passes, missed errors and value at risk separately. Measure each format on the customer's usual laptop. Time the same 30–50 meter close with Excel and EXENOS in counterbalanced order, including corrections, approvals and rejected files. Do not publish a time-saving or unattended accuracy claim from generated fixtures.

## Prior v8 evidence


## Meter comparison

On 17 December 2026, the client parser and AXIOM energy extension were checked against independent spreadsheet formulas. The first 50 profiles with positive consumption in the eight selected intervals were taken from Appendix F of https://phd-dissertations.unizik.edu.ng/repos/81357256400_104137288192.pdf#page=138 . These are historical Portuguese load profiles, not Botswana utility invoices. The original dataset is ElectricityLoadDiagrams20112014, UCI, https://archive.ics.uci.edu/dataset/321/electricityloaddiagrams20112014 . Each interval records kW. For 1 January 2012, 00:15 through 02:00, sum eight readings, divide by four and round to three places. The fixture omits the initial midnight value. Run node tests/benchmark.mjs for the computed per-row amounts in thebe. Zero billed amounts are placeholders and excluded from this comparison.

The Excel workbook independently evaluates ROUND(SUM(C11:J11)/4,3) and ROUND(K11*$C$8,2), copied down. A common test rate of P1.2372/kWh gives 14,113.592 kWh and P17,461.32 in both methods, with 50 exact row matches and no difference. A rate change produced differences as expected. This tests calculation agreement in an Excel-compatible engine. No Microsoft Excel desktop timing, invoice extraction speed, commercial savings or BPC customer outcome is inferred.

## Historic BPC document

A publicly reproduced July 2017 bill in University of Waikato Appendix D2, https://researchcommons.waikato.ac.nz/server/api/core/bitstreams/206a6c51-fc4b-4ab3-8680-486ea23e02e0/content#page=150 , shows P10,596.04 in charges, P1,271.52 VAT and a separate P302 levy. These sum to P12,169.56. The remittance amount is distinct. Tests use selected text with identifying fields removed. This is a development regression on transcribed labels and figures. OCR accuracy on the original scan was not measured.

## Published schedules

https://www.bpc.bw/tariffs-information/ links the 1 July 2025 and 1 August 2026 VAT-inclusive tables. For August 2026, medium, large and mining energy and demand rates are separate. The bulletin specifies the greater of measured demand and 80% of the preceding six months’ maximum in kVA. The implementation requires measured history in matching units and class. No silent kW conversion. The earlier window spans twelve months. Historical units, transition handling, partial cycles, treatment of separate levies and the marginal interpretation of small-business bands need comparison with actual contractual examples before asserting an overcharge. Itemised VAT is only tested with a supplied taxable base and rate. A charge comparison is a query, never automatic recovery.

## Operational checks

Automated checks include two-account isolation, concurrent sessions, role separation, one-use recovery, malformed input, a 650-document history and activation, expiry, revocation and quota cases. The payment migration was exercised inside a rolled-back transaction with a duplicate receipt, privilege checks and a separate Supabase advisor review. These checks do not substitute for a third-party audit.
