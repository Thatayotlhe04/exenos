# DeepScience • SE(3) run 01 audit

**Decision on 21 December 2026 — keep for research. Hold the next self-training round and the v1.0 tag.** The learned system delivers more feasible chains under a matched budget. The accepted examples have lost most of the original variation in local turns. More solver time alone recovered only three additional cases in a separate 48-chain experiment.

## What failed on long chains

All 100 held-out cases used the original N = 40 constraints, 16 candidate sequences, 65 iterations each, clearance 0.90 and maximum radius of gyration 6.2. The audit regenerated the saved neural probabilities and first samples, reproduced all solver decisions, residuals and ranks, and independently rechecked the final geometries. The first unprojected flow sample passed on zero chains in both splits. The projected system passed 41 of 100 longer cases and 144 of 150 validation cases.

| Constraint failed | N = 24, 6 failures | N = 40, 59 failures |
| --- | ---: | ---: |
| Observed distance intervals | 5 | 59 |
| Cycle closure | 5 | 56 |
| Anchor position | 6 | 56 |
| Anchor rotation | 3 | 56 |
| Allowed turn region | 4 | 56 |
| Any excluded-volume collision | 0 | 37 |
| Index gap 3–4 | 0 | 0 |
| Index gap 5–6 | 0 | 37 |
| Index gap over 6 | 0 | 8 |
| Index gap over 10 | 0 | 2 |
| Radius of gyration | No bound | 1 |
| Step, bend, local frame alignment, orthogonality, determinant or reflection | 0 | 0 |

Rows overlap. Gap over 10 is part of gap over 6. The verifier skips gaps one and two. The middle range of five to six accounts for every chain with a collision. The 40-frame output had 160 colliding pairs, down from 209 in the first raw sample. On validation the corresponding counts were zero and 85. The worst long-chain orthogonality error was 4.28 × 10⁻¹⁵. Frame alignment here means local step direction. Continuous reconstruction error appears separately in the per-case CSV.

All 59 failed long-chain winners hit the iteration cap. No numerical failure occurred. This is an observed stopping condition, not proof that more time solves the problem. On 37 of the 59 failures the reference sequence of turns was absent from the top 16. On 22 it was present. One passing chain used an alternative sequence. A feasible solution need not reproduce the exact target. The test also changes motif distribution, observation sparsity and compactness, so length alone cannot explain the comparison. The independent-step extrapolation from N = 24 predicts about 93% at N = 40 under a constant per-link success rate.

## Matched solver budget

The solver starts at turn-region centers. The learned method ranks 16 paths from the decoder, which uses four flow trajectories and measured observations. The control starts with a constant helix, then tries 15 random persistent paths seeded by 104729, length and case index. Both use the exact archived projection and stopping logic. The cap is 1,040 iterations per case. The solver-only control is one explicit baseline. The experiment measures the combined neural ranking system, and does not isolate the flow network from its decoder.

| Split and start | Pass | Initial residual mean / median | Iterations mean / median, all attempts per case | Iterations mean / median on success | Initial collision pairs |
| --- | ---: | ---: | ---: | ---: | ---: |
| N = 24 solver only | 61/150 | 172.65 / 126.42 | 651.77 / 1040 | 85.34 / 25 | 0 |
| N = 24 learned | 144/150 | 29.84 / 13.09 | 101.16 / 24 | 62.11 / 23.5 | 197 |
| N = 40 solver only | 0/100 | 1060.05 / 960.26 | 1040 / 1040 | No successes | 0 |
| N = 40 learned | 41/100 | 211.44 / 111.68 | 664 / 1040 | 122.93 / 65 | 392 |

Initial residual is the sum of squared solver residuals on the first path before its first update. Initial collisions refer to that center-based path. A constant helix can avoid collisions while missing anchors and measured distances. On the 61 jointly successful validation cases, learned starts averaged 32.07 iterations versus 85.34. Timings exclude neural compute. The replay adds counters to an in-memory copy of the solver. Its original cost-based short circuit could skip a valid higher-cost candidate. None was observed here.

## Self-training diversity

The original teacher, generator and seeds reproduced all 960 logged costs exactly and all pass flags. The replay matched the saved 57 examples including their coordinates. Those examples bring the available pool to 1,157 unique training records, a 5.18% increase. The last fine-tuning step sampled from the 400 original N = 24 chains and 57 pseudo-labels at a 3 to 1 ratio. It did not sample uniformly across the whole pool.

| Group | Chains | Helical / planar / minor links | Mixed chains | Distinct turn sequences | Entropy in nats | Median pair distance |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original N = 12 | 400 | 2133 / 1657 / 610 | 400 | 395 | .993 | 1.250 |
| Original N = 24 | 400 | 7666 / 1202 / 332 | 283 | 178 | .538 | .799 |
| Original N = 32 | 300 | 6537 / 1480 / 1283 | 300 | 274 | .814 | 1.037 |
| Proposed N = 24 | 960 | 19806 / 1506 / 768 | 733 | 538 | .397 | .707 |
| Passed N = 24 | 119 | 2724 / 11 / 2 | 12 | 5 | .032 | .123 |
| Retained N = 24 | 57 | 1305 / 4 / 2 | 5 | 5 | .032 | .125 |

All 960 proposals were helix-dominant. Each raw link was assigned to its nearest allowed rotation, without assuming that it was valid. The 119 accepted proposals represent 57 of 240 conditioning cases. Among the retained links, 99.54% are helical. Only two retained chains include a minor turn. Discrete sequences ignore within-region variation. Pair distance measures continuous root-mean-square chord distance on wrapped angle pairs. The median distance to the nearest original N = 24 chain fell from .451 to .088 after filtering. Comparing the first 11 links against all 1,100 originals gives .300 to .067. This signals severe selection bias in the replay pool. It does not establish that all future model samples have collapsed.

## Independent controls and next decision

- On 48 fresh N = 32 compact cases, seed 602913, a change from 65 to 130 iterations increased passes from 32 to 35. No passes were lost. Iterations rose from 20,961 to 34,519. The 40-frame set was excluded from this experiment. This single development batch does not establish a general improvement.
- The N = 24 training and validation denoising FAPE scores were 1.228 and 1.223. Matched-objective losses were 1.984 and 1.843. Decoder negative log likelihood rose from .039 to .059. Training and validation turn accuracies were 98.70% and 97.91%. There is no clear reason here to increase capacity.
- The flow uses relative offsets, dense geometric attention, right-multiplied exponential rotation updates, frame-aligned and angular losses, and a soft clearance hinge. It has no learned absolute position table or dynamic nearest-neighbor graph. No change to those components was tested. The original 160 fault labels all matched. Expanded fault categories, a second self-training round and three independent training seeds remain outstanding.
- Next test a change to turn-sequence ranking on independent development chains only. Compare the same budget and measure raw collisions, coverage, per-region representation and continuous diversity across at least three training seeds. Keep rejected proposals out of positive replay. Do not promote the archived checkpoint to a release or claim the proposed 75–85% long-chain target. Reserve new independent cases for final confirmation after using these diagnostics.

All inputs are synthetic. No empirical domain conclusion follows from these checks. See the attached CSV and JSON records for case-level results and the audit scripts for the exact procedures.
