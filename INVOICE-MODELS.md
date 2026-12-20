# EXENOS invoice model decision

20 December 2026 · Enterprise electricity invoices · Revisit when independently checked examples and reuse permissions exist

## First measured change · Billing month

A statement issued in January can cover electricity supplied in December. The previous reader treated the issue date as a billing period and could assign the wrong month despite a printed service range. This failure occurred in plain text with perfect transcription. A larger OCR model would still have sent the same text to the faulty date logic.

PRISM now distinguishes the two dates, validates calendar days and keeps the source location of the service period. An issue date alone requires confirmation and cannot suggest a tariff from previous bills. Ambiguous dates such as 01/02/2026 require review. The reader accepts named dates or ISO dates and retains recognised service endpoints even when a range crosses months. No new tariff becomes available. See [validation](VALIDATION.md) for the paired regression and its limits.

## Decision

Keep the browser reader as the default. Keep money, tariff selection, units, history, access control and approval in deterministic code. Keep the judge separate from the proposer. Defer training, distillation and automated search. The most valuable experiment is to measure which fields take a clerk the longest to resolve, then compare one targeted change against the existing reader.

This applies the Master Charter v1.1 sections 2, 3 and 4 and the execution plan v1.0. The charter assigns SELF and RRS to research. The enterprise product can use the same principles of fixed objectives, independent evaluation and human release authority without deploying the research loop. The two domains have separate data, labels, storage and permissions. This decision does not amend the charter or authorise data collection.

## Decisions on the proposed tools

| Proposal | Decision for EXENOS | What would change the decision |
|---|---|---|
| Start with a 0.9B LoRA model | Defer. A small adapter still needs its base model at inference. At two bytes per parameter, 0.9 billion parameters alone take roughly 1.8 GB before runtime memory. | A reproducible error class remains after fixing parsing, alignment and local retry. A smaller browser recogniser or ranker fails a fair comparison. |
| Two large teachers | Test **one** offline first on authorised material. Compare its proposed field and evidence location against independently checked originals. A teacher answer is unverified. | The second model must resolve a measured, different class of errors at acceptable cost. Check each exact weight revision, code and dependency terms before use. |
| Corrected bills as labels | Current peak corrections are operational records. There is no general field annotation or permission to train. | A separately authorised source, original page or field locator, observed value, normalised value, reason, verified label and independent adjudication exist. |
| Generate 5,000 to 10,000 invoices | Keep a small, crossed regression suite. Choose new templates from actual failure categories. Hold whole template families out. | More renders improve a prespecified metric on independent, permitted real development invoices. Never count variations of one bill as independent customer observations. |
| Optuna, archive and a language model proposer | Start with the existing reader and one fixed alternative. Version the configurations, failed attempts, costs and seed. No automated promotion. | If there are enough variants, compare sequential seeded Optuna against equal-budget random search. Add an archive or proposer only if each earns its own measurable gain. |
| Free hosted GPU | Treat quota as opportunistic. Keep all private records and crops off hosted notebooks. | Measure runtime and memory on the assigned hardware with permitted inputs. Never make a customer deadline depend on a free notebook. |

## What counts as evidence

1. **Engineering regressions.** ParseJudge retains the original generated suite and adds reordered statements and paired image conditions. Known answers catch software errors. Report each group separately. Never use these results in customer accuracy claims.
2. **Development.** A custodian records separate, revocable permissions for each use. Split by organisation, original invoice and supply before making derivatives. Keep related reprints, crops and alternate scans together. Report familiar and unseen layouts separately. Include unreadable documents, duplicates and incomplete month histories. A second reviewer checks the original before seeing model proposals. Resolve disagreements or mark unknown.
3. **Release.** Freeze the parent, candidate, threshold, compute and evaluation budgets before independent review. An independent custodian controls unseen, real bills with verified answers. No generated or teacher-labelled records count. Do not tune against that set, including its pass/fail history. Retire a compromised set. Human release approval and a tested fallback are required.

The offline helper in [tests/invoice-manifest.mjs](tests/invoice-manifest.mjs) accepts only opaque document metadata and a separate rights map. It rejects source duplicates, cross-partition invoice, meter and organisation overlap, unchecked labels, missing permissions and attempts to attach sealed records. It reports how many development documents have unseen layouts. It cannot authenticate permissions, establish label quality or detect unlinked near-duplicates. No workspace export or training connection exists. The example grants in the unit tests are fictional. Never commit a real manifest, labels, permissions, account identifiers or bills.

### Eligibility for a dated invoice comparison

Call `inspectInvoices(rows, permissions, cutoff)` offline. Use an inclusive ISO date for the training cutoff. Each permission entry now requires an opaque `statementFamily` shared by copies and derivatives, confirmed `serviceStart` and `serviceEnd`, and `availableOn` for the last date the source, derivative and verified label became available. Keep dates in YYYY-MM-DD form. Never infer these dates from the candidate being evaluated.

Training records must be available by the cutoff. Development service must start strictly later. Reject overlaps, straddling periods, late corrections presented as early labels and incomplete records. Record excluded items and reasons separately before splitting. This deliberately measures future invoices from other organisations. It cannot establish accuracy for repeat customers. A custodian must check family links and rights separately. No actual customer records are included.

## Decision rule for a future reader

Use the same permitted bills and target devices for both versions. Counterbalance which version a reviewer sees first. Measure total active minutes from import through review and correction, including timeouts, repeated scans and wrongly grouped documents. Separate this from compute latency. Record the 95th percentile time, peak memory, download size and incremental processing cost. Track performance by format, class, layout family and organisation.

- Count incorrect ready drafts over all ready drafts, including wrong supply, period, unit, amount, tariff and missing evidence. Report an undefined rate when nothing is ready. Also measure ready coverage, exact fields, missed disputes, false alarms, unresolved fields and correction time per bill.
- Reject any silent high-impact error observed on the locked checks, missing document, unsupported tariff result, privacy breach or evidence loss. Keep manual scan confirmation. Zero observed errors cannot establish zero risk. Report uncertainty by independent organisation and source group. With insufficient evidence, keep the current reader.
- Proposed business hurdle for approval before an experiment: at least 20% less median active review time with a positive lower confidence bound for time saved, no loss of discrepancy detection or ready coverage, and positive net value after compute, review and support. This is a target. No customer savings have been measured.
- For 50 meters, one minute saved per bill saves 50 minutes per billing cycle. Multiply hours saved by the customer's fully loaded hourly cost. Add only realised, attributable credits. Subtract subscription and additional operating costs. Compare against the current spreadsheet workflow as well as the current reader.

## Primary references

- [PaddleOCR-VL-1.6 model card](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.6) · Apache-2.0 on the card
- [GLM-OCR model card](https://huggingface.co/zai-org/GLM-OCR) · MIT on the card
- [Optuna FAQ on reproducibility](https://optuna.readthedocs.io/en/stable/faq.html#how-can-i-obtain-reproducible-optimization-results)
- [Kaggle GPU usage and quota](https://www.kaggle.com/docs/efficient-gpu-usage)
