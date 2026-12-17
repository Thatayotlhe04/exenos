# EXENOS 9 · ParseJudge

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

All OCR drafts still require source confirmation. Zero incorrect automatic acceptances with zero accepted scans yields no estimate of the false acceptance probability. Arithmetic consistency, scan confidence and scan accuracy are different quantities. No automatic digit repairs. Run npm run parsejudge with -- --portfolio for the extended test. Normal builds run the smaller suite.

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

Automated checks include two-account isolation, concurrent sessions, role separation, one-use recovery, malformed input, a 650-document history and activation, expiry, revocation and quota cases. The payment migration was exercised inside a rolled-back transaction with a duplicate receipt, privilege checks and a separate Supabase advisor review. These checks do not substitute for a third-party audit. Follow PILOT.md for a matched, timed operator test.
