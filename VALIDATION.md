# EXENOS · Internal evaluation record

## B1 · Workspace settings · 20 December 2026

**Scope.** Parent `4438ce6`. The owner can rename the organisation, invite and remove members, access invoice requests and export shared report data. Members can change their own labels and credentials, revoke other sessions and leave while preserving shared work. The sole owner must retain access until a separate transfer or closure process exists.

**Reproduction.** Run `node --test tests/*.test.mjs`, `python3 tests/site.py` and `python3 tests/worksheet.py | cmp - tests/worksheet.json`. All 11 test files passed locally, ten pages passed the static checks and the independent worksheet matched. The build includes `tests/settings.test.mjs`. It exercises the real request handler with independent sessions, in-memory compare-and-swap storage and a simulated email service. It checks stale writes, stable IDs, owner permissions, failure before cookie rotation, credential invalidation, verification in the initiating session, failed delivery, address replacement, single-use reset, member departure and the content of the JSON export.

**Browser.** A local disposable owner opened all five sections, saved a name, triggered the password mismatch error, changed passwords, saw the replacement code prompt and reloaded successfully with the saved name. The billing dialog opened from Settings. Team & security was also checked at 375 × 750. The local harness simulated the secure cookie exchange. It did not exercise production cookies, remote delivery, live storage or payments.

**Build.** Isolated preview `dpl_M3meT1c2YTyKrUB1z7HDC8DQ1S7C` passed on Node 26.15.1. All 750 fields matched on 50 generated scans and all eight planted discrepancies were caught. All scans required review. The dependency audit reported zero findings. This checks regressions only. It cannot establish real invoice accuracy or production security.

**Rollout.** Leave production on the existing deployment pending independent review and a disposable HTTPS workspace test with isolated ledger credentials. No database schema migration. Serve the API and browser files together. Drop pending email challenges before reverting to a version without session binding. Preserve current credential hashes, revoked identities and decisions during rollback. Never restore an older credential snapshot over a more recent password reset. Previously displayed or downloaded records cannot be recalled by signing out other devices.

## Billing month and dated invoice comparisons · 20 December 2026

**Observation.** A January issue date could displace the December service month even with perfect input text. The browser also accepted impossible dates. The new parser distinguishes these fields. It keeps an issue date alone as a suggestion requiring review. A range crossing months needs review. Ambiguous day and month order requires confirmation. Previously saved records are unchanged.

| Targeted cases | Parent 45b22af | Revised reader |
|---|---:|---:|
| Correct month and endpoints including deliberate blanks | 9/24 | 24/24 |
| Ready without warning | 17 | 12 |
| Ready despite wrong dates or required review | 11 | 0 |
| Required review missed, included above | 9 | 0 |

These 24 generated cases target known date failures. They are development controls. They cannot estimate field accuracy, exposure or staff time on customer invoices. Readiness means the import checks show no warning or blocker. It does not approve payment. The date change trades five fewer ready drafts for six more correctly ready drafts on this set.

**Reproduction.** Run `node tests/reader.test.mjs` and `node tests/eval.test.mjs`. For a paired replay, use the same current `measureMonths` from `tests/billing-month.mjs` with each trusted checkout’s `extract` from `public/extract.mjs` and the namespace from `public/batch.mjs`. The result includes an ordered chain over fixture decisions. Verify it against the separately retained checkpoint with `verifyMonths`. The chain covers only this generated test. Anyone who can replace both code and checkpoint could rewrite it. Production audit history requires separate controls.

- Parent `45b22af24b7c64fb0035eaa1eb91660154d3c2b2` produced `b824f4c66a6e4aa0ee74cdcecb26088a45c6729fa6c9317ebca9a85df01ced18`.
- Reader `88c35b7` produced `74dedea8fe8b7a462eeb00370632d53376857b3976d4921c6dfa62c0b70fe42f`.

**Build.** Isolated preview `dpl_Cq3KZAQTs9itXoAhuojGLBJU7LvN` passed the full Node 26.15.1 suite. All four new native PDF date controls passed without OCR. Fifty generated scans matched 750 fields and retained all eight planted discrepancies in 53.788 seconds. All scans still require review. The two paired layouts matched 210 fields each. All 72 historical tariff comparisons and 96 worksheet amount checks passed. The dependency audit reported zero findings. Ten local test files, static checks for ten pages and the separate worksheet comparison passed. No customer bills or model training were involved.

**Rollout.** Keep the current production deployment pending independent review and isolated storage tests. This patch changes no schema, stored reports or tariff authority. If rolled back, require manual checks of imported months and recheck affected records against the originals. Preserve earlier decisions.

## A1–A3 review · 20 December 2026

**Disposition.** Engineering checks passed. Keep v9 live pending the storage and human release checks below. No new tariff coverage, training or customer-data reuse is authorised. See [invoice model decision](INVOICE-MODELS.md).

**A1.** Isolated build `dpl_2tMTEneYwXNEntpJe7o9LCDZmxzi` ran `node tests/build.mjs --portfolio` on Node 26.15.1. The original and reordered layouts each paired an ordinary bill and a disputed bill under seven conditions. Each layout matched 210 of 210 fields across 14 scans and caught all seven planted discrepancies. Both layouts use the same underlying figures. The two new native statements matched 30 fields, with one ready and one dispute. The original 50 native PDFs and 12 bundled bills matched 750 and 180 fields respectively.

The separate 50-scan regression took 44.536 seconds, matched 750 fields, verified 42 calculations and caught eight differences. No scan was automatically ready. The error rate among ready scans is undefined. All these documents are generated. These results measure software behaviour only. The offline manifest tests use fictional permissions. No independent real-invoice evaluation or timed human comparison took place.

**A2.** All 72 historical results matched and all 18 invalid registers failed as expected. The server now checks the review against the selected rule, its fingerprint, source, status, cutoff and supporting evidence. At rollout earlier BPC decisions remain in history but require fresh review. Bills without a selected tariff keep their earlier review format. Before rollback, pause approval writes and preserve the decision history. Require fresh reviews or retain the new checks so legacy decisions cannot silently regain effect.

**A3.** Explicit estimates and special terms now travel with imported evidence. Check conflicting readings and ambiguous service dates against the original. Missing information still needs confirmation. All 32 worksheet rows and 96 amount comparisons passed. The January and February 2027 checks keep unsupported rates out of totals. Ten local test files, ten static pages and the worksheet comparison passed. The dependency audit reported zero findings. Storage replay used memory only. No disposable ledger was supplied.

## A3 · BPC January boundary · 20 December 2026

**Decision.** Keep the register and its review cutoff unchanged. No approved replacement for January was identified in the public material checked. The August 2026 [BPC sheet](https://www.bpc.bw/wp-content/uploads/2026/07/BPC-TARIFF-2026-scaled.jpg) was reopened and compared visually with the A2 values. The signed BERA notice linked below changes the measurement unit and window. The published prices already reflect the increase. The [BERA listings](https://www.bera.co.bw/electricity.php) include an application for April 2027. Do not treat an application as an award. No customer agreement or written exception for the transition was available. Check again at the service date. The review cutoff is internal.

**Evidence before pricing.** The earlier sheet describes the greater of the current measured kVA and 80% of the prior six months’ maximum. For January 2027 those months run from July to December 2026. July predates the change. Obtain a separately measured kVA peak or written transition guidance when only kW is available. February first has a window starting in August. In either case the previous rule is only a checklist. The resolver returns no price. Require the actual inclusive dates, matching supply and class, a measured peak for every month, confirmation of terms, and signed adjustments. Confirm small-business band treatment separately. An exception or partial current month goes directly to manual review.

**Results and review.** A balanced statement can still lack demand evidence. The new findings identify dates, estimates, units, gaps and class changes. The supporting records include the full six-month scope even when tariff calculation is disabled. Changes can reopen dependent reviews. Source aliases and supply labels still require confirmation. A missing date flag on older supported records retains the previous calendar assumption. The 72 historical cases test complete histories. Wording changes on incomplete histories and on separately supplied demand arithmetic are intentional.

**Reproduce.** Run `python3 tests/worksheet.py | cmp - tests/worksheet.json`, `node tests/january.test.mjs`, `node tests/portfolio.test.mjs` and the A1 checks below. The Python worksheet uses separately transcribed prices and decimal arithmetic in pula. Each frozen row gives period, class, kWh, current peak, prior maximum, adjustment in pula, then energy, demand, levy, fixed charge and total in thebe. Preserve the prior answers for review. The worksheet shares assumptions with the engine and has no independent human sign-off.

The 32 rows include four hypothetical January continuations checked through the December engine with identical quantities. The January checks separately require that no rate is applied. Each row compares three printed amounts at the expected total and one thebe either side. Coverage includes the July and August switch, band and rounding boundaries, signed adjustments and peaks 0.001 kVA either side of the floor. The workspace handler test uses an in-memory store and checks July correction and January review invalidation. Ten local test files, ten static page checks, and the worksheet comparison passed. The storage and human promotion requirements below still apply.

**Build evidence.** Isolated preview `dpl_ANPUdAd3b2C8P188rinJMkkQ37Eo` ran the full suite on Node 26.15.1. The 50 generated scans took 57.130 seconds and matched 750 of 750 fields. All eight planted differences were caught. All scans stayed in review. The 50 native PDFs and 12 bundled invoices matched their expected fields. All 72 historical comparisons matched and all 18 invalid registers were rejected. The dependency audit reported zero findings. The preview served only a build result. See A1 for limitations of the generated layout.

## A2 · Dated BPC reference register · 20 December 2026

**Decision.** Preserve the comparisons already present in v9. Grant no new tariff coverage or human approval. The register contains eight immutable entries. Large business and mining retain different prices even though both use TOU 8. An explicit class is required. WUC, government, pumping and other unsupported schedules remain outside this register.

| First supported month | Replacement boundary, exclusive | Reviewed through, inclusive | Prior measured peaks for demand classes |
|---|---|---|---|
| July 2025 | 1 August 2026 | 31 July 2026 | 12 months in kW |
| August 2026 | Unknown | 31 December 2026 | 6 months in kVA |

The review cutoff limits the months EXENOS can compare. It does not declare a legal expiry. No January 2027 rate is enabled. The [signed BERA statement of 13 July 2026](https://www.bera.co.bw/downloads/Electricity/BPC%202026-27%20Tariff%20Application%20-%20Public%20Notice/Press%20Release%20-%20Electricity%20Tariff%20Adjustments%20For%202026_27%20-%20signed.pdf) confirms the effective date and change in demand measurement. Use the new published prices directly. Do not apply another increase. [Consultation requests](https://www.bera.co.bw/electricity.php) do not provide approved prices.

**Evidence.** The two previously saved BPC sheets are under `tests/` with their SHA-256 digests and source addresses in the register. Each hash identifies the retained copy. A digest cannot authenticate the publisher. The 2026 image could not be downloaded again during this review. Both local sheets were checked visually against the existing references. The earlier unit relies on the later BERA description. Human approval and independent contract interpretation remain pending. The code pins the entire register and accepts only named published reference rows. Remote downloads and customer input cannot grant approval.

**Scope and assumptions.** Only complete calendar months are compared. Dates supplied to the structured API must cover the named month. A crossed or incomplete period and declared special terms leave the balance calculation available. Estimated peaks cannot fill a required demand month. Missing actual dates leave a visible assumption. The P0.10/kWh levy, one monthly fixed fee, separate line rounding to the nearest thebe with ties rounded up and marginal small-business bands preserve prior modelling choices. Confirm these assumptions before using results in a dispute.

**Reproduction.** Use the A1 commands below. The new offline test verifies both source copies, all price rows, class and date boundaries, unsupported inputs and 18 deliberately broken registers. It compares 72 results to frozen SHA-256 digests from the unmodified v9 engine. For each month from July 2025 to December 2026 in order, replay small, medium, large and mining using the history generator in `tests/tariffs.test.mjs`. Hash the last v9 report as JSON. The candidate omits only the five new provenance fields from this comparison. The old report includes breakdowns, notes, outcome, findings and prior sources. This is a compatibility test. Independent tariff validation remains A3.

**Results.** Full isolated preview `dpl_65uzfvNU2BQ2JBehGJ3BRdbM9jKG` completed on Node 26.15.1. All 72 historical comparisons matched and 18 invalid registers were rejected. The 50 scans retained 750 matched fields, 42 clean calculations, eight planted discrepancies and zero automatically eligible scans. The registry returned no dependency findings. Nine local test files and ten static page checks passed. Five additional report markup checks used a simulated document. No live account or storage test was run.

A separate A1 experiment in preview `dpl_4yWg2vXm3u3ReVjAPWwRTpPYtdKS` paired both the ordinary and disputed invoice with each of the seven image conditions. All 14 matched the field and discrepancy expectations and stayed in review. This one-off control used a single layout. It does not alter the frozen benchmark.

**Change control.** Keep new proposals separate. Review the source copy, service dates, class, tax, history, transition, exception handling, rate scale and independent worked examples before changing an entry. Preserve historical versions. Review changes to the digest and tests separately from the candidate calculation. A changed comparison or changed evidence can reopen a review. An unsupported month now uses the three-month general history and a reason for withholding the BPC calculation. The 72 hashes cover supported months only.

**Rollback.** Before promotion retain the current deployment. No schema migration is needed. If new rows contain service dates, estimated peaks or special terms, an older calculator would ignore those restrictions. In that case pause new imports and comparisons and retain the eligibility checks while restoring the prior calculation. Recheck affected decisions before re-enabling access. Never drop the stored evidence.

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
