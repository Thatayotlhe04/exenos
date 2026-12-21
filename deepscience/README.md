# EXENOS DeepScience · ORBIT

**ORBIT 01** reconstructs synthetic chains of rigid frames from partial observations. The name identifies the existing [SE(3) checkpoint](se3/README.md). The archived weights remain unchanged.

| Component | Trained parameters |
| --- | ---: |
| Flow network, selected.npz | 49,812 |
| Turn classifier, decoder.npz | 34,755 |
| **Combined** | **84,567** |

The count comes from all 15 parameter arrays. Both files match their archived copies byte for byte. The [machine-readable record](orbit.json) contains array counts, SHA-256 digests and audit results. There is no one-million-parameter checkpoint or new training run in this revision.

## What the earlier fine-tuning run measured

The original synthetic run logged validation errors every 100 updates. The archive identifies update 400 as the selected checkpoint. At that point generation error had fallen by **9.50%** and bridge error by **3.44%** from the start of this phase. The two errors reached their lowest logged values at different updates.

| Update | Generation error | Bridge error |
| ---: | ---: | ---: |
| 0 | 2.1540 | 1.2665 |
| 400 | 1.9494 | 1.2229 |
| 600 | 1.9595 | 1.2199 |

These figures describe a single historical validation run. They cannot establish the effect of model size or performance on a new test set.

## How many distinct cases passed?

Of 240 synthetic inputs with four draws each, **183 had no passing draw**. The 119 passing draws covered 57 inputs. The remaining 62 successes beyond the first per input added no new input coverage. Multiple successes on an input can still differ geometrically.

| Passing draws per input | 0 | 1 | 2 | 3 | 4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inputs | 183 | 17 | 21 | 16 | 3 |

## Paired comparison

Each row compares the same case IDs under matched solver iteration limits. ORBIT includes learned ranking and projection. A pass means the output satisfied the synthetic verifier. It does not guarantee recovery of the original chain.

| Split | Both passed | ORBIT only | Solver only | Neither |
| --- | ---: | ---: | ---: | ---: |
| 24 frames, validation | 61 | 83 | 0 | 6 |
| 40 frames, stress test | 0 | 41 | 0 | 59 |

The two splits differ in more than length. Neither provides biological validation. The comparison measures the combined system and cannot isolate the contribution of the earlier fine-tuning phase.

## Reproduce the audit

From this directory, run `python audit_orbit.py` with Python 3.12 and NumPy installed. It reads the frozen files, checks both sets of weights, reconstructs these counts and compares the result with orbit.json. It performs no training or inference.

[Original audit](se3/AUDIT.md) · [Research records for 21 December 2026](records/2026-12-21/README.md) · [Source snapshot](https://github.com/Thatayotlhe04/exenos/commit/f75804f68681f0dcc3da5392fe6f4063f8aa6ba1)
