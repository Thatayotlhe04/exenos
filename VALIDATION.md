# EXENOS 8 • Evidence and limitations

## Meter comparison

On 17 December 2026, the client parser and AXIOM energy extension were checked against independent spreadsheet formulas. The first 50 profiles with positive consumption in the eight selected intervals were taken from Appendix F of https://phd-dissertations.unizik.edu.ng/repos/81357256400_104137288192.pdf#page=138 . These are historical Portuguese load profiles, not Botswana utility invoices. The original dataset is ElectricityLoadDiagrams20112014, UCI, https://archive.ics.uci.edu/dataset/321/electricityloaddiagrams20112014 . Each interval records kW. For 1 January 2012, 00:15 through 02:00, sum eight readings, divide by four and round to three places. The fixture omits the initial midnight value. Run node tests/benchmark.mjs for the computed per-row amounts in thebe. Zero billed amounts are placeholders and excluded from this comparison.

The Excel workbook independently evaluates ROUND(SUM(C11:J11)/4,3) and ROUND(K11*$C$8,2), copied down. A common test rate of P1.2372/kWh gives 14,113.592 kWh and P17,461.32 in both methods, with 50 exact row matches and no difference. A rate change produced differences as expected. This tests calculation agreement in an Excel-compatible engine. No Microsoft Excel desktop timing, invoice extraction speed, commercial savings or BPC customer outcome is inferred.

## Historic BPC document

A publicly reproduced July 2017 bill in University of Waikato Appendix D2, https://researchcommons.waikato.ac.nz/server/api/core/bitstreams/206a6c51-fc4b-4ab3-8680-486ea23e02e0/content#page=150 , shows P10,596.04 in charges, P1,271.52 VAT and a separate P302 levy. These sum to P12,169.56. The remittance amount is distinct. Tests use selected text with identifying fields removed. This is a development regression on transcribed labels and figures. OCR accuracy on the original scan was not measured.

## Published schedules

https://www.bpc.bw/tariffs-information/ links the 1 July 2025 and 1 August 2026 VAT-inclusive tables. For August 2026, medium, large and mining energy and demand rates are separate. The bulletin specifies the greater of measured demand and 80% of the preceding six months’ maximum in kVA. The implementation requires measured history in matching units and class. No silent kW conversion. The earlier window spans twelve months. Historical units, transition handling, partial cycles, treatment of separate levies and the marginal interpretation of small-business bands need comparison with actual contractual examples before asserting an overcharge. Itemised VAT is only tested with a supplied taxable base and rate. A charge comparison is a query, never automatic recovery.

## Operational checks

Automated checks include two-account isolation, concurrent sessions, role separation, one-use recovery, malformed input, a 650-document history and activation, expiry, revocation and quota cases. The payment migration was exercised inside a rolled-back transaction with a duplicate receipt, privilege checks and a separate Supabase advisor review. These checks do not substitute for a third-party audit. Follow PILOT.md for a matched, timed operator test.
