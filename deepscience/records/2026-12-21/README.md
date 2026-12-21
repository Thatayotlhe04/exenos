# DeepScience research record · 21 December 2026

**Checkpoint 01 remains frozen.** This record preserves the continuation experiment, summarizes the three research proposals and distinguishes measured results from estimates. No protein data, biological training run or new model weights are part of this record.

## Recovered evidence

[Interactive report](Continuation-Test.html) · [Standalone evidence package](Continuation-Evidence.zip) · [Measurements](trajectories.csv) · [Summary](evidence.json) · [Original audit](../../se3/AUDIT.md)

Download the HTML and open it locally. The ZIP includes the report, the scalar test, all seven reference files and reproduction instructions. The source snapshot is [306a552](https://github.com/Thatayotlhe04/exenos/commit/306a552bbb377acc88612f48f68cd8215e8f9f69). A fresh replay matched the archived JSON and CSV byte for byte.

## Findings

- The scalar study covered 12 deterministic traces and 532 evaluations. On a two-minimum objective the optimizer remained at a locally stable solution after the global optimum changed sides. Decreasing the step size from 0.10 to 0.01 did not eliminate the gap. This counterexample cannot establish how a neural model will behave.
- The archived synthetic benchmark passed 144 of 150 validation cases and 41 of 100 longer cases. The matched solver-only control passed 61 and zero respectively.
- Of 960 proposals, 119 passed verification. Those passes covered 57 of 240 input conditions. After one record per condition, the retained set had five distinct turn sequences.
- The most common local turn accounted for 1,305 of 1,311 retained links (99.54%). This is a link-level statistic. It cannot be interpreted as the proportion of protein domains in a fold class. The archived model did not measure the proposed embedding diversity statistic.
- Pooled turn-type entropy fell from 0.538 nats in the length-matched original sample to 0.032 nats in retained examples. This describes selection bias in the sample. It does not prove collapse of the entire learned distribution.

## Research proposals received

| Proposal | Research question | Evidence status |
| --- | --- | --- |
| A · Fragment inpainting | How accurately can hidden segments be recovered compared with known references? | Proposed. No empirical result. |
| B · Class-balanced backbone self-training | Does structural variety persist across successive rounds of selection? | Preferred research question in the submitted notes. No implementation or biological benchmark. |
| C · Online inverse folding | How reliable are proxy scores when the same proxy influences selection? | Deferred concept. No compute allocation. |

The proposal assumes a zero-dollar compute budget. Its database counts, software versions, published benchmark figures, GPU availability and throughput estimates remain unverified here. The examples for expected survivors and cosine diversity are illustrative. Stored-array sizes alone cannot establish peak training memory, throughput or cost.

## Preservation

Keep dated research records under deepscience/records. Keep the original files intact and record later corrections in a new revision. Include the source commit, measured results, assumptions, checksums and any missing evidence. Exclude credentials and personal records. The original synthetic baseline remains under deepscience/se3.
