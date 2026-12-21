# ORBIT Rods · empirical cable occlusion audit

**21 December 2026** · Frozen evaluation · ORBIT Spatial mechanics variant

## 1. Task and geometric regime

Recover one contiguous gap in the current 3D centerline of a moving grip-mounted cable or rope, using two complete preceding snapshots. Remove the current target positions before feature construction. Preserve every visible marker exactly. Report pass or refusal for the whole interval, with the same validity bit on each repaired node.

The median training free-span pitch ℓ is 0.098073169 m. The primary score counts a window only if it passes every check, its masked camera-coordinate RMSD is below 0.10ℓ (9.8073 mm), and mean geometric frame error across the affected links is below 10°. All windows count in the denominator. The common coordinate system matters because moving a predicted segment away from its clamps is a real error.

## 2. Runtime and evidence

Local CPU execution completed on macOS 26.5.1 ARM64 with Python 3.12.16 and NumPy 2.3.5. The training and inference paths use only NumPy and the standard library. Inference needs neither network access nor the upstream data. Both runs start from seeded random arrays. No ORBIT, gesture, planar or DEFORM model weights were imported.

## 3. Architecture

The sparse spherical markers supply one point at each station. Their positions cannot determine material twist. The model learns a centerline correction. It computes a geometric frame on each free span separately by parallel transport from the first tangent, seeded with the least-aligned world axis. The first frame fixes a convention shared by prediction and reference. Comparing these frames measures errors in the reconstructed path. These observations do not support a supervised six-component material pose head.

The prior minimizes the sum of squared second differences with two visible markers fixed on each side. A chord-aligned basis uses a fixed world axis with a near-vertical fallback. Training targets are the residuals divided by ℓ and expanded onto up to four sine modes with three components each. Longer gaps retain only those four modes. The 79 inputs describe grip proximity, gap layout, chord, adjacent spans, grip offsets, motion, historical shape and pitch. Marker roles come from order. The observations supply no independent per-marker category sequence. No embeddings, teacher or auxiliary classifier are fitted.

| Model | Hidden layers | Parameters | Checkpoint bytes | Final scaled training MSE |
|---|---|---:|---:|---:|
| compact | 3 × 192 | 91,788 | 370,472 | 0.01202156 |
| wide | 3 × 640 | 879,372 | 3,520,808 | 0.00771669 |

For width d the matrices are (79,d), (d,d), (d,d), (d,12), with biases (d), (d), (d), (12). Each file includes 170 untrained float32 scalars for feature center, spread and output scale. Inputs are standardized with a spread floor of 0.02 and clipped to ±6. Three tanh layers lead to a linear readout. Mean squared coefficient loss uses scales 0.18, 0.09, 0.05 and 0.035 for successive modes. Adam runs for 24 epochs, 67 updates each, seed 20261221. The cosine schedule begins at 0.001 for compact and 0.00055 for wide. Both complete loss traces and tensor inventories are retained. No failed training runs. The change in learning rate limits causal attribution to width alone.

## 4. Corpus and split manifest

Source [Chen et al., CoRL 2024, PMLR 270](https://proceedings.mlr.press/v270/chen25d.html), experimental setup and Table 4. [DEFORM files at pinned revision](https://github.com/roahmlab/DEFORM/tree/b73b8b8ecc033caefa693fab7898741d4e6dbeff/data_set). The authors report 100 Hz optical capture of three cables and two ropes, with system position error below 0.3 mm. No per-marker uncertainty or alternate state is provided. This audit cannot enforce a per-reading uncertainty cutoff.

The parser permits only scalar float and list construction records and checks all 350 Git blob IDs before decoding. No downloaded code or pickle instructions execute. Each block holds 500 ordered snapshots, giving 175,000 in total. Original train and eval folders are regrouped by physical object. Every block belongs to exactly one specimen and all decoded block hashes are distinct. Grouping excludes repeat observations of the same object across partitions. It cannot rule out similar robot trajectories on different objects. There are five independent specimen identities at most. Neither window counts nor 70 blocks per specimen should be interpreted as independent subjects.

| Partition | Specimen | Length in m | Markers | Blocks | Stride at 100 Hz | Gaps | Windows |
|---|---|---|---:|---:|---:|---|---:|
| Train | DLO2 and DLO4 | 0.996 and 0.973 | 12 | 140 | 2 | 1–4 | 34,300 |
| Validation | DLO5 | 0.988 | 12 | 70 | 20 | 1–4 | 1,750 |
| Held | DLO3 | 0.998 | 12 | 70 | 20 | 1–4 | 1,750 |
| Stress | DLO1 | 1.152 | 13 | 70 | 20 | 1–6 | 1,750 |

Each sample is drawn from a single block at offsets −10, −5 and 0 ticks. Reject an 11-tick interval with any nonfinite point, link shorter than 4 mm or marker displacement above 125 mm per tick. No sampled windows were removed. Lengths are permuted from a repeated list per block. Starts are random with at least three fixed markers on each side. Split seeds are 20261221 through 20261224 in table order. The training distribution alone determines feature normalization and empirical thresholds. The wide model was selected on validation joint count. The protocol and model hashes were saved before the first held or stress scoring run.

## 5. Domain checks and reconstruction

The gate requires 12 or 13 stations, two complete past observations, a current interval with legal clamps, finite visible coordinates, outer grip links of 4–60 mm and visible free-span pitch of 65.706–131.415 mm. Link bend is limited to 2.17945 rad. The clearance between any two markers separated by at least three indices must exceed 39.229 mm. Motion cannot exceed 300 mm over 50 ms. The two bordering anchors must be at least 5 mm apart and reachable under the pitch ceiling.

The pitch bounds multiply the training 0.1 and 99.9 percentiles by 0.8 and 1.2. The bend bound is 1.5 times the training 99.9 percentile capped at 2.65 rad. The final check limits relative free-link length change over 100 ms to 25.295%, twice the training 99.9 percentile. These broad empirical bounds accommodate marker movement. They are not strain ratings. Every returned frame must match rederived transport and satisfy orthonormality and determinant tolerances of 1e−7.

The solver runs ten simultaneous edge updates with factor 0.44, targeting a ±2% band about each link's mean historical length. Endpoints stay fixed. It tries projected prediction, raw prediction, projected bending prior and projected previous positions in order. No later proposal was needed for an accepted result. This deterministic fallback list does not constitute a learned transition beam.

## 6. Results

The tables show averages of per-window errors including rejected diagnostic proposals. The production interface withholds rejected geometry. Kabsch fits the hidden points only, which gives zero error for every one-point gap. The primary score therefore uses native camera coordinates. The rotation columns compare tangents and transported frames on all gap-adjacent links. The no-history ablation zeros the standardized history channels at inference, without projection. The gate still checks the required history. All other models use the same evaluation windows.

### Validation

| Method | RMSD mm | RMSD ÷ ℓ | Kabsch mm | Tangent ° | Frame ° | Valid of 1750 | Joint count | Joint % |
|---|---|---|---|---|---|---|---|---|
| bend | 25.09 | 0.2559 | 6.13 | 9.14 | 9.70 | 1390 | 276 | 15.77 |
| compact | 10.12 | 0.1032 | 2.37 | 4.63 | 4.92 | 1747 | 921 | 52.63 |
| compact_raw | 11.51 | 0.1174 | 2.92 | 4.95 | 5.25 | 1735 | 788 | 45.03 |
| linear | 55.97 | 0.5707 | 10.82 | 21.77 | 22.41 | 1456 | 109 | 6.23 |
| no_history | 20.89 | 0.2130 | 4.78 | 8.62 | 9.25 | 1642 | 247 | 14.11 |
| velocity | 17.52 | 0.1787 | 2.64 | 6.92 | 7.40 | 1651 | 260 | 14.86 |
| velocity_projected | 12.84 | 0.1309 | 2.09 | 5.88 | 6.29 | 1747 | 583 | 33.31 |
| wide | 10.21 | 0.1041 | 2.44 | 4.74 | 5.04 | 1747 | 956 | 54.63 |
| wide_raw | 11.54 | 0.1176 | 2.99 | 5.08 | 5.39 | 1736 | 835 | 47.71 |

### Held

| Method | RMSD mm | RMSD ÷ ℓ | Kabsch mm | Tangent ° | Frame ° | Valid of 1750 | Joint count | Joint % |
|---|---|---|---|---|---|---|---|---|
| bend | 15.78 | 0.1609 | 3.44 | 6.59 | 6.72 | 1729 | 410 | 23.43 |
| compact | 7.65 | 0.0780 | 1.82 | 3.62 | 3.71 | 1750 | 1359 | 77.66 |
| compact_raw | 8.61 | 0.0878 | 1.94 | 3.54 | 3.63 | 1750 | 1166 | 66.63 |
| linear | 51.36 | 0.5237 | 8.72 | 19.38 | 19.54 | 1657 | 13 | 0.74 |
| no_history | 15.58 | 0.1589 | 3.61 | 6.61 | 6.78 | 1749 | 349 | 19.94 |
| velocity | 14.21 | 0.1449 | 0.68 | 4.97 | 5.37 | 1723 | 637 | 36.40 |
| velocity_projected | 11.29 | 0.1151 | 1.25 | 4.74 | 5.09 | 1750 | 910 | 52.00 |
| wide | 7.64 | 0.0779 | 1.90 | 3.76 | 3.86 | 1750 | 1391 | 79.49 |
| wide_raw | 8.57 | 0.0874 | 2.04 | 3.75 | 3.85 | 1750 | 1213 | 69.31 |

### Stress

| Method | RMSD mm | RMSD ÷ ℓ | Kabsch mm | Tangent ° | Frame ° | Valid of 1750 | Joint count | Joint % |
|---|---|---|---|---|---|---|---|---|
| bend | 33.90 | 0.3456 | 11.22 | 9.92 | 10.83 | 1282 | 332 | 18.97 |
| compact | 13.35 | 0.1361 | 4.36 | 5.38 | 5.78 | 1727 | 692 | 39.54 |
| compact_raw | 14.86 | 0.1515 | 5.02 | 5.34 | 5.83 | 1695 | 625 | 35.71 |
| linear | 79.48 | 0.8104 | 21.75 | 25.82 | 27.01 | 1263 | 89 | 5.09 |
| no_history | 30.48 | 0.3108 | 9.35 | 9.57 | 10.57 | 1468 | 254 | 14.51 |
| velocity | 16.81 | 0.1714 | 2.56 | 5.73 | 6.31 | 1560 | 870 | 49.71 |
| velocity_projected | 12.43 | 0.1267 | 2.30 | 4.75 | 5.23 | 1726 | 952 | 54.40 |
| wide | 13.46 | 0.1373 | 4.40 | 5.47 | 5.86 | 1727 | 729 | 41.66 |
| wide_raw | 14.95 | 0.1524 | 5.03 | 5.41 | 5.89 | 1695 | 659 | 37.66 |

### Wide model by gap length

![Error and success by gap length](gaps.svg)

| Split | Gap | Windows | RMSD mm | RMSD ÷ ℓ | Frame ° | Valid | Joint | Joint % |
|---|---|---|---|---|---|---|---|---|
| validation | 1 | 490 | 7.89 | 0.0804 | 4.31 | 489 | 364 | 74.29 |
| validation | 2 | 420 | 8.21 | 0.0838 | 4.25 | 420 | 299 | 71.19 |
| validation | 3 | 420 | 10.28 | 0.1048 | 4.98 | 420 | 218 | 51.90 |
| validation | 4 | 420 | 14.84 | 0.1513 | 6.73 | 418 | 75 | 17.86 |
| held | 1 | 490 | 4.80 | 0.0490 | 2.62 | 490 | 479 | 97.76 |
| held | 2 | 420 | 6.85 | 0.0699 | 3.59 | 420 | 394 | 93.81 |
| held | 3 | 420 | 9.11 | 0.0929 | 4.55 | 420 | 275 | 65.48 |
| held | 4 | 420 | 10.27 | 0.1047 | 4.89 | 420 | 243 | 57.86 |
| stress | 1 | 350 | 6.50 | 0.0663 | 3.60 | 345 | 297 | 84.86 |
| stress | 2 | 280 | 8.22 | 0.0838 | 4.31 | 275 | 208 | 74.29 |
| stress | 3 | 280 | 11.87 | 0.1210 | 5.60 | 278 | 96 | 34.29 |
| stress | 4 | 280 | 13.85 | 0.1412 | 6.01 | 278 | 74 | 26.43 |
| stress | 5 | 280 | 17.85 | 0.1820 | 7.34 | 278 | 51 | 18.21 |
| stress | 6 | 280 | 24.24 | 0.2472 | 8.90 | 273 | 3 | 1.07 |

### Gate and verifier diagnostics for wide

| Split | Gate accepted | Gate % | Valid nodes | Accepted mm | Rejected mm | Accurate among valid % | Refusals |
|---|---|---|---|---|---|---|---|
| validation | 1748 | 99.89 | 4261 of 4270 | 10.20 | 12.31 | 54.72 | PITCH 2, STRAIN 1 |
| held | 1750 | 100.00 | 4270 of 4270 | 7.64 | — | 79.49 | None |
| stress | 1728 | 98.74 | 5869 of 5950 | 13.23 | 31.13 | 42.21 | PITCH 22, STRAIN 1 |

## 7. Acceptance checks

- T1 uses the revised one-million-parameter ceiling. Both float32 checkpoints fit under 5 MB each. The wider checkpoint exceeds the early 150,000-parameter limit.
- T2 passed in the reference environment. A clean reconstruction matched all 19 compared outputs, including all four split files. An audit hook blocks Python sockets during the offline test suite.
- T3 passed all 14 tests. Every accepted proposal was rechecked against visible anchors, reconstructed geometry and transported frames in evaluation.
- T4 passed 512 of 512 constructed refusals across 64 analytic variations of each of eight corruptions. These include scale, collapsed grip, lost history, motion jumps, breaks, truncation, missing snapshot and clamp occlusion. This does not estimate the refusal rate on arbitrary real inputs.
- T5 is inapplicable without distillation. T6 and T7 are reported by physical object and length above. T8 is documented here and in the referenced machine-readable records.

## 8. Failure modes

The wide model achieved 32 more joint successes than compact on DLO3. Their average RMSDs differ by less than 0.02 mm, below the reported motion-capture error scale. The wider model also had a higher mean frame error. On stress, projected constant velocity achieved 952 joint successes compared with 729 for wide. Only 3 of 280 six-marker windows achieved joint success despite 273 passing the geometry checks. Use the five- and six-marker results as extrapolation diagnostics. No threshold, solver or model was changed after seeing them.

The data cover very few specimens and temporal history is essential. No independent measurement establishes axial rotation. The frame consistency test detects a corrupted supplied frame, including a 60° roll or a reflection. It cannot detect every incorrect centerline. Sparse sample clearance cannot exclude between-marker contact. There is no trained force law, torque estimate, material director, or complete Kirchhoff boundary-value solver. The paper's original forward simulation benchmark and these imposed occlusions have different targets.

## 9. Reproduction

Run from the extracted bundle root. Use the pinned Python and NumPy versions for bitwise comparisons. Other BLAS libraries and CPUs can change floating-point hashes. The only network operation below is optional acquisition. The archive used here had SHA-256 `f983ae57683082ac6e05bfa26c9a436dbecbc3ca68b33538537502967708379a`. The extractor validates each recorded source blob even if GitHub changes the compression.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
python3 verify_bundle.py
python3 infer.py example.npz result.npz
curl -fL https://codeload.github.com/roahmlab/DEFORM/tar.gz/b73b8b8ecc033caefa693fab7898741d4e6dbeff -o ../deform.tar.gz
python3 verify_bundle.py --rebuild ../deform.tar.gz
```

To keep the reconstructed files, use a separate working copy of the bundle. The following commands overwrite weights and records in that copy.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
python3 extract.py ../deform.tar.gz ../rod-raw
python3 prepare.py ../rod-raw
cp ../rod-raw/index.json data/index.json
python3 train.py
python3 evaluate.py validation
python3 evaluate.py held stress
python3 run_checks.py --record
python3 report.py
python3 verify_bundle.py
```

### SHA-256 commitments

The complete inventory is in `SHA256SUMS`. Source records are individually identified in `source.json` and `data/index.json`. The split manifest lists gap counts, specimen sets, exclusion counts and hashes of derived datasets. Machine-readable scores and masked predictions for the wide model accompany the full loss traces in `records/2026-12-21/`.

```text
b03acdd11f3de5b5771b621aac216d130ba70f761f0e75a5e9b2d524dc98ae01  source.json
277921e5befe06d8edfd71e045365a484dbde25a2ed36960b8144412a2f39ac7  data/index.json
c323a8a821716d8a877f0716764b64d7f94b6d88c80b528ad05a0ccf704ef7d5  data/manifest.json
254b8af27105af03f23f070e603ca2b1b7cab61652581fb05c61444e68b71b91  data/policy.json
d46f7cdfe1a5bc3bfaad3d0077744135f71d2abc71fdaabb3aada660230559ca  compact.npz
eddf2ddadbbcf826423535b099241181a4421951b89f14784e23dfe4e69d5d13  wide.npz
7720ebacb60b9da717cf6108cae9f46c8b0d5def09bb2f2a4548d0924fa83e0e  records/2026-12-21/frozen.sha256
74cb87155ef3849b0bef252ece9e6a8bae2fd8b6f34eeebaef67d9395e4d2f87  records/2026-12-21/validation.npz
2f1115deec9c8f1a357f0ba4d248a6d614df51d6e76390352d97c3f4673b2c43  records/2026-12-21/held.npz
d2523c9c7f308e513776139c4d84bafd37efd15022319e551fa25d2c9e826de0  records/2026-12-21/stress.npz
8a9e0fa5dfb92df3fe1d0f83b2347847009e27f56856d6eec93e284ae6fcc7b3  data/held.npz (rebuild)
a3440b2d8dd1d0ea24c1e0fb925ecc4f8d7662811a910ed4e0e172dcee077767  data/stress.npz (rebuild)
2527659ef3a3dd6c250bad8e8c82d34064065c5fceef790b5410873bc3726444  data/train.npz (rebuild)
3996d0e0830833ae7bd233bcf24b2c87a9060d7fcafd6829404edd474b3260d8  data/validation.npz (rebuild)
```

## 10. Constraint notes

DEFORM is an empirical mechanical substitute for the earlier spatial task. The corpus has no independent local point triples or material orientation labels. The architecture uses a centerline modal residual and includes no synthetic orientation labels, learned sequence embeddings, per-node uncertainty estimates, signed material torsion scores, 3-bit path or teacher. Source files are retrieved from the original authors on demand. Analytic geometry appears only in the smoke test and refusal controls. All trained targets and all scored reference positions came from the recorded trajectories.
