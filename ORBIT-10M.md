# ORBIT 10M · empirical reconstruction audit

21 December 2026 · Conditional SE(3) curve-completion specialist on a restricted geometric regime

## 1. Contract and geometric regime

Recover a contiguous interior gap of 4–10 frames, including both endpoints of the masked interval, from 24–40 frames and a full sequence of width bands. Preserve the visible poses exactly. Each accepted result contains one proper rotation and position in metres per hidden node. A failed curve yields no accepted nodes.

The domain is locally smooth, planar motor-racing centerlines in arbitrary rigid coordinates. Require 4.30–5.50 m steps, zero torsion within plane tolerances, at most 0.60 rad of rotation per adjacent pair, mean absolute frame curvature at most 0.033 rad/m and radius of gyration between 0.85N and 1.78N metres. Section 5 specifies the remaining tests.

## 2. Runtime and scope

**Proceed.** Local execution and inspection used macOS arm64, Python 3.12.16, NumPy 2.3.5 and Apple Accelerate on CPU. The empirical implementation was built from the specification, then checked against the supplied archive. The original synthetic solver runs only in an isolated optional replay. Neither training pass reads its parameters or synthetic examples. No external compute, teacher, chat wrapper or network access is required by inference.

## 3. Architecture

The revised 10,000,000-parameter goal replaces the original 150,000 ceiling. The deployment size limit is 5,000,000 bytes per checkpoint. The independent smaller comparison retains the original parameter count. Both models train from scratch with the same feature and output definitions.

| Logical tensor | Main | Small |
|---|---|---|
| E | 5 × 4 | 5 × 4 |
| W0, b0 | 40 × 2191, 2191 | 40 × 194, 194 |
| W1, b1 | 2191 × 2232, 2232 | 194 × 196, 196 |
| W2, b2 | 2232 × 2241, 2241 | 196 × 189, 189 |
| W3, b3 | 2241 × 3, 3 | 189 × 3, 3 |
| W4, b4 | 2241 × 3, 3 | 189 × 3, 3 |
| Trainable scalars | 10,000,000 | 84,567 |
| Deployment bytes | 4,298,416 | 340,884 |

The two large inner matrices use 3-bit symmetric codes in groups of 128, with one float16 scale per group. W1 and W2 occupy 1,833,888 and 1,875,744 uint8 entries. Their scale shapes are (38206,1) and (39078,1). Other arrays are float32. Counts refer to learned coefficients before packing. Decompression uses float32 and requires more RAM than the file. No optimizer state ships.

The original ORBIT separates a 49,812-parameter flow and 34,755-parameter classifier in 15 arrays. This rewrite shares a three-layer tanh backbone. The chart uses the left anchor as origin and its axes as basis. A cubic Hermite bridge with derivatives scaled by the training median spacing supplies the prior. Each node sees 12 geometric features, time, three residual state values and six learned 4-vector width embeddings (current, immediate neighbors, both boundaries and a further context node). Symbols beyond these lookups only enter the global gate.

The flow learns velocity on straight paths from zero residual to clipped normalized truth in local x, y and yaw. Scales are 0.35 m, 0.60 m and 0.075 rad. Four explicit Euler steps generate corrections. A second head classifies signed frame turns using cuts at ±0.012 rad. Width-eight beam search scores paths by negative log probability plus a squared heading penalty. Tangent changes induce position offsets with endpoint closure. Twelve relaxation steps pull extreme lengths toward 4.86–5.12 m. The first feasible ranked path wins. No candidate bypasses verification.

Adam uses seed 20261221, cosine decay with a 10% floor, velocity MSE plus 0.08 times cross-entropy and 22,496 supervised nodes. Main training used 9 epochs, maximum batch 768, 270 updates and initial rate 0.00013. The small model used 24 epochs, maximum batch 256, 2,112 updates and initial rate 0.0013. Main-only ridge calibration refits the velocity readout after packing on training paths at times 0, 0.25, 0.5 and 0.75 with penalty 0.3 on coefficient changes. Both deployment checkpoints and the equally sized pre-calibration checkpoint are included. No failed optimization runs occurred. Per-epoch losses are in the dated JSON logs.

## 4. Corpus and equivalence classes

[TUMFTM racetrack database](https://github.com/TUMFTM/racetrack-database/tree/e59595d1f3573b30d1ded6a08984935b957688e0) supplies 25 smoothed OpenStreetMap centerlines with satellite-derived track widths. Original data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). See raw/README.md, raw/LICENSE and the raw CSV hashes in data/manifest.json. No optimized racelines were used.

For each track, v is the planar center lifted to z=0, u is v plus its finite-difference tangent, and w is v plus the left unit normal scaled by measured left width. Normalize u−v, orthogonalize w−v against that axis, normalize again and take the right-handed cross product. Frames are constructed before masking. Observed boundary orientations carry local tangent information. Each symbol encodes total width in a training quintile, A–E mapped to integers 0–4. The cuts are 9.431, 11.042, 12.563 and 13.8 m rounded for display. Exact edges and empirical distributions are in data/empirical.npz.

Training-only step lengths range from 4.40652 to 5.38989 m with median 4.999635 m. Absolute polyline bends have median 0.003202, 99th percentile 0.264339 and maximum 0.755683 rad. The frame-turn gate uses adjacent tangent frames, a different statistic from raw polyline bend.

The class key is the complete source circuit. Permute sorted filenames with NumPy seed 421 before windowing. Assign 15/3/3/3/1 circuits in training, validation, held-out, stress and refusal order. The RNG then chooses gap starts with four or more boundary observations per side. Training gaps span 4–8 nodes, evaluation gaps six and stress gaps ten. Each NPZ records track name and zero-based start. Windows overlap within classes.

| Partition | N | Stride | Windows | Circuit and window count |
|---|---:|---:|---:|---|
| train | 24 | 4 | 3765 | Austin 270, Budapest 214, Catalunya 227, IMS 196, MexicoCity 210, Monza 284, Nuerburgring 252, Oschersleben 179, Sakhir 265, SaoPaulo 210, Shanghai 267, Silverstone 289, Spa 345, Suzuka 285, YasMarina 272 |
| validation | 24 | 12 | 233 | Hockenheim 75, Melbourne 87, Spielberg 71 |
| held | 24 | 12 | 172 | BrandsHatch 64, Montreal 71, Norisring 37 |
| stress | 40 | 20 | 135 | MoscowRaceway 39, Sepang 54, Zandvoort 42 |
| refusal | 24 | 12 | 96 | Sochi 96 |

## 5. Verifier and input gate

Reject shape, dtype, missing field, length, noncontiguous gap, incomplete alphabet declaration or out-of-range token errors with E_SHAPE, E_TYPE, E_SCHEMA, E_LENGTH, E_MASK, E_ALPHABET or E_OOV. Require at least three context nodes on each side. E_NOISE means mean absolute adjacent width-code change above 0.65. This proxy permits constant widths under a full ABCDE declaration. E_BRIDGE means the chord divided by the number of gap edges lies outside 2.5–5.5 m.

Geometry tests run first on observed nodes and actual visible edges, then on the whole proposal. The gate cannot establish unseen geometry. E_NONFINITE and E_RANGE reject nonfinite or excessive coordinate and rotation components. E_ORTHO and E_DET require Frobenius orthogonality error and absolute determinant error below 10⁻⁶. E_PLANE limits normal-vector drift to 10⁻⁶ and plane departure to 10⁻⁵ m. E_STEP and E_TURN enforce the intervals in Section 1. E_HEADING limits both tangent-to-step angles to 0.40 rad. E_CLEARANCE requires at least 8 m for index gaps of three or more. E_CURVATURE uses sum of unsigned relative rotations divided by total checked edge length. E_RADIUS uses RMS distance to the checked centroid with full N in the thresholds. E_NO_FEASIBLE means every available candidate failed.

The 96 reserved Sochi windows each produce eight negative cases. Short length, reduced alphabet, OOV tokens, random symbols (seed 991), out-of-plane position, reflection, doubled scale and a disconnected gap yielded 96 refusals each, respectively E_LENGTH, E_ALPHABET, E_OOV, E_NOISE, E_PLANE, E_DET, E_STEP and E_MASK. Total refusal was **768/768**. These are controlled corruptions, not a guarantee against arbitrary inputs.

## 6. Results

Primary metric is pooled RMSD over masked nodes of first proposals on gate-admitted curves. Alignment uses only unchanged anchors, so the identity transform is optimal. Rotation error is mean SO(3) trace-angle in degrees. Raw means the first ranked proposal before verifier filtering, after projection where enabled. Kept means the first verified completion. Both pass columns use all admitted inputs as denominator. All returned completions passed rechecking. Node coverage includes gate refusals and abstentions. No teacher was used and there is no teacher gap.

Linear uses position interpolation and shortest planar SO(3) interpolation. Cubic uses the prior alone. Student is the small undistilled model. Uncalibrated uses the packed main weights before readout calibration. No symbols zeroes embeddings at inference. Flow only omits beam and projection together. Large is the declared primary model.

### Validation · gate accepted 233/233 (100.00%)

| Method | Raw m | Raw ° | Raw pass | Kept m | Kept ° | Kept pass | Valid nodes |
|---|---:|---:|---:|---:|---:|---:|---:|
| linear | 1.07721 | 1.42837 | 217/233 | 0.64643 | 0.79943 | 217/233 | 1302/1398 (93.13%) |
| cubic | 0.17387 | 0.30076 | 232/233 | 0.15764 | 0.27987 | 232/233 | 1392/1398 (99.57%) |
| student | 0.10637 | 0.26535 | 233/233 | 0.10637 | 0.26535 | 233/233 | 1398/1398 (100.00%) |
| uncalibrated | 0.13904 | 0.51157 | 233/233 | 0.13904 | 0.51157 | 233/233 | 1398/1398 (100.00%) |
| no_symbols | 0.13337 | 0.64724 | 233/233 | 0.13337 | 0.64724 | 233/233 | 1398/1398 (100.00%) |
| flow_only | 0.09946 | 0.22200 | 233/233 | 0.09946 | 0.22200 | 233/233 | 1398/1398 (100.00%) |
| large | 0.10004 | 0.24021 | 233/233 | 0.10004 | 0.24021 | 233/233 | 1398/1398 (100.00%) |

### Held · gate accepted 171/172 (99.42%)

| Method | Raw m | Raw ° | Raw pass | Kept m | Kept ° | Kept pass | Valid nodes |
|---|---:|---:|---:|---:|---:|---:|---:|
| linear | 1.48253 | 1.49858 | 154/171 | 0.62043 | 0.76283 | 154/171 | 924/1032 (89.53%) |
| cubic | 0.28678 | 0.42800 | 169/171 | 0.24438 | 0.36221 | 169/171 | 1014/1032 (98.26%) |
| student | 0.17207 | 0.34721 | 171/171 | 0.17207 | 0.34721 | 171/171 | 1026/1032 (99.42%) |
| uncalibrated | 0.20218 | 0.62710 | 170/171 | 0.18883 | 0.59819 | 170/171 | 1020/1032 (98.84%) |
| no_symbols | 0.16384 | 0.66680 | 171/171 | 0.16384 | 0.66680 | 171/171 | 1026/1032 (99.42%) |
| flow_only | 0.14942 | 0.25729 | 169/171 | 0.11043 | 0.20810 | 169/171 | 1014/1032 (98.26%) |
| large | 0.13974 | 0.27137 | 171/171 | 0.13974 | 0.27137 | 171/171 | 1026/1032 (99.42%) |

### Stress · gate accepted 135/135 (100.00%)

| Method | Raw m | Raw ° | Raw pass | Kept m | Kept ° | Kept pass | Valid nodes |
|---|---:|---:|---:|---:|---:|---:|---:|
| linear | 3.05833 | 2.89588 | 108/135 | 1.06767 | 1.25372 | 108/135 | 1080/1350 (80.00%) |
| cubic | 0.63417 | 1.07067 | 133/135 | 0.57725 | 0.98833 | 133/135 | 1330/1350 (98.52%) |
| student | 0.46203 | 0.94269 | 135/135 | 0.46203 | 0.94269 | 135/135 | 1350/1350 (100.00%) |
| uncalibrated | 0.50250 | 1.11076 | 135/135 | 0.50250 | 1.11076 | 135/135 | 1350/1350 (100.00%) |
| no_symbols | 0.39628 | 1.05492 | 135/135 | 0.39628 | 1.05492 | 135/135 | 1350/1350 (100.00%) |
| flow_only | 0.38724 | 0.84917 | 134/135 | 0.36580 | 0.79918 | 134/135 | 1340/1350 (99.26%) |
| large | 0.36784 | 0.84876 | 135/135 | 0.36784 | 0.84876 | 135/135 | 1350/1350 (100.00%) |

The 10M model reduced held-out RMSD by 18.8% relative to the smaller comparison. The small model has a different training budget and no post-training calibration, so this comparison cannot isolate parameter count. Flow alone was slightly more accurate on validation and lost two held-out and one stress completion. Zeroing width features raised held-out position and rotation error. Neither ablation was used for model selection.

### Original synthetic stress replay

The hash-pinned original solver ran separately with seed 9182, width 16, exclusion 0.9 and radius cap 6.2. It reproduced **41/100** feasible results, zero raw passes and all 100 archived decisions. The new specialist rejected 100/100 as E_PLANE under a diagnostic central ten-frame gap and neutral width codes. The source lacks empirical width labels. No empirical RMSD is defined for these refusals. The 135-window empirical stress result cannot be compared directly with the original score.

## 7. Acceptance

| Test | Result |
|---|---|
| T1 | Pass under the revised target. Exactly 10M and 4,298,416 bytes. The original 150k cap applies only to the small comparison. |
| T2 | Pass on the reference runtime. All 35 independent rebuild hashes matched. An additional socket-blocked evaluation reproduced all evaluation files. |
| T3 | Pass. 13 unit tests and 3,704 verified completions covering 25,884 flagged nodes across methods. |
| T4 | Pass. 768/768 negative refusals, 233/233 validation admissions. |
| T5 | Inapplicable. No distillation. |
| T6 | Pass. Three independent held-out circuits reported separately. |
| T7 | Pass. Both empirical length shift and the archived synthetic task are separate. |
| T8 | Commands, figures and SHA-256 records below and in the tables above. |

## 8. Failures and limits

One held-out window exceeded visible curvature for every method. All other gates admitted the empirical evaluation inputs. For admitted cases, failures below refer to the top candidate. No later candidate rescued a failed top proposal in this run.

| Split | Method | First failure counts |
|---|---|---|
| validation | cubic | E_STEP 1 |
| validation | linear | E_HEADING 15, E_STEP 1 |
| held | cubic | E_STEP 2 |
| held | flow_only | E_STEP 2 |
| held | linear | E_HEADING 13, E_STEP 4 |
| held | uncalibrated | E_HEADING 1 |
| stress | cubic | E_STEP 2 |
| stress | flow_only | E_STEP 1 |
| stress | linear | E_HEADING 25, E_STEP 2 |

The specialist returned 539/540 empirical completions. Long windows also increase the gap size and change circuits, so the stress effect combines these changes. Only three circuits support each evaluation split. Repeated straights and overlapping windows reduce effective sample size. The gate checks sampled-node clearance only. Passing it does not establish a unique answer, safe vehicle operation, or interpolation accuracy between samples.

## 9. Reproduction commands

Run from the extracted orbit directory. Use a fresh copy for retraining because the training and evaluation commands replace their own artifacts. NumPy is the sole third-party dependency. Install from a local wheel directory when working offline. Exact floating-point hashes are specific to the reference environment and may differ with another BLAS, processor or NumPy build.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
python3 -m pip install --no-index --find-links /path/to/wheels -r requirements.txt
python3 verify_bundle.py
python3 run_checks.py
python3 infer.py example.npz result.npz
python3 verify_bundle.py --replay
```

Rebuild the empirical experiment from the bundled raw CSVs. Run calibration exactly once after each fresh training run.

```sh
python3 prepare.py
python3 train.py large student
python3 calibrate.py
python3 evaluate.py
shasum -a 256 -c records/2026-12-21/repeated.sha256
python3 verify_bundle.py
```

Optional original solver replay requires the exact separate archive. The script verifies the archive digest before loading its solver into an isolated temporary directory.

```sh
python3 legacy.py "/path/to/ORBIT-01 (8).zip"
shasum -a 256 -c records/2026-12-21/SHA256SUMS
```

## 10. Constraint notes

The 5 MB budget covers each deployed checkpoint. The experiment archive also includes raw data, splits, comparison weights and all frozen outputs. No synthetic warm start, teacher, external encoder, held-out or stress tuning was used. The learned outputs have two positional and one angular degrees of freedom in the track plane. They do not model arbitrary torsion. The recorded diagnostic arrays may include rejected proposals. Use only the verified interface for deployment.

### SHA-256 ledger

The root SHA256SUMS covers all files except itself. The dated ledger verifies recorded outputs. The split manifest also lists every source hash. The protocol ledger was written before evaluation. The original solver replay JSON records each output tensor digest separately. These digests identify the supplied run.

```text
4a1b9b1a379bc7e069d46b86bfcc619e221ddad37c254a8aa7fb751cc7c45b44  data/manifest.json
813eb4ee5d86472a63c19d8cfe4eab8ac7800260dfc84337bf0c701a9ca805e1  data/empirical.npz
8e94e20024dedd2ac7d4559098a4b99c766d360164c6b15d9a0ab07fc194919e  data/held.npz
b66e4f4d6037eeb11f58eace165188eba3b13f22b307c720a98b699a69521e87  data/refusal.npz
3727e3677dacebef3d8a6222019274bc6c0685ee37cf532e267c05e5d20684ca  data/stress.npz
daf10f801671597ee07670ad91af41f61be475c47067c66a7bdf38b21cca6d06  data/train.npz
0416b2649c6a3805b5c7dfed887cf275235506a3127b152166749344f6489453  data/validation.npz
4adf380879a3310a6a4039d01c693bffa0f226aefa7e89291f6c3b852aa59e54  before_calibration.npz
9b4dcb8158f36e640bdd1d7932232adf43ad118d9d20498387e6fea9680fba92  example.npz
47d3e6e65029a84d08ac433322d18b28baa2bfa7a24f4e978821634c0febd82e  large.npz
2ba7abb89ac2f4304c1a1709b9681e8f76c960003cfbfa829bf6af0d4648e4b7  student.npz
f4806aabf3096d3d0bba76616ada9b59876831ff56216f61044dae31bbf98437  records/2026-12-21/SHA256SUMS
42d3668664b36d0293dce3e57a0e1e5d37429fbaa353c908ffcc37ba380bcea9  records/2026-12-21/example_out.npz
57d9538af57451421e268ca6ba3c81fc39bd5b4e5d9a2427ed1c49ead98209fa  records/2026-12-21/held_cubic.npz
5b63a29d436ee42f43eb2a7357f73dc789a285841f1348be9309a3847932699d  records/2026-12-21/held_flow_only.npz
3a6864a07f7f7288d338475ff75cd1d38dcbdf641359d7f4a2c6508d7ff6410c  records/2026-12-21/held_large.npz
3ec45176debacd942159aaeb3a7dcfba1aa8d466399dce269c2a507f728096aa  records/2026-12-21/held_linear.npz
d0aaa01a1b64071c8c1d34a34632e8c325e382b7bcff98c31045b2a5b631c6a7  records/2026-12-21/held_no_symbols.npz
314f8b9503899040df370ac3e2ab7dbf24d0d3185bd2a2fac2ec947d5bca5e3c  records/2026-12-21/held_student.npz
539ea9fce5927fa192d8bcf137ba3a724588b2e99972dd29d39a3b8b65b2dfd6  records/2026-12-21/held_uncalibrated.npz
31bac7cd7c166676eb5a671f00ed204f4058fbe12c787a3cb4ff63d70eb314b4  records/2026-12-21/large.json
1dd21c38ee8ff3824ea1f98933f299e4eadeaaf1a9e7aab20e73d578bed41412  records/2026-12-21/legacy.json
905a1ad2ee4ff2209f990e98b7d661a93960792c0427663e979da43dc431e4df  records/2026-12-21/metrics.json
ceb65756957d89168b4a2331f34cab38eff3ae284cc969d0c1ca12e8f02541b9  records/2026-12-21/protocol.sha256
5782b98d701c1f6cdf29c4f5eb20e7e0e6a4b91248b8e0b665d9a08061a42027  records/2026-12-21/refusals.json
d36428aec2a53a254645b3b38f83393f98decbe61eff9e46443008deffe5c94e  records/2026-12-21/repeated.sha256
48107ad1dca6ffd1156fd56d88017ae51d9272326ffb685b772d719201b96061  records/2026-12-21/stress_cubic.npz
95f980daad4e756e2769094d88c36b065477c985c71d43c58709cb8d85ce1197  records/2026-12-21/stress_flow_only.npz
b2a819ca4f863d7111b3735eab1a2f4c3d96078bb35216516c9d24a51b7ad9b8  records/2026-12-21/stress_large.npz
4090a1d35247361f336042718c7258218133b3fda2a48f7934bcbcbe5f748af2  records/2026-12-21/stress_linear.npz
50a5b2f0baa43fae91bcf00bd3d1daf05f7865a43d197e47885ef868012bb46e  records/2026-12-21/stress_no_symbols.npz
106034148a3db8fa24973800d732d863f45efb816195eabc677b3523b6fbe942  records/2026-12-21/stress_student.npz
6f041baa797bf0d9d7cd7708d1c6e505f4d987ff486058c0d962e2e7136e189c  records/2026-12-21/stress_uncalibrated.npz
fa07827cb1a0663e2c8ea999b36aebe74ab02dd885723a9c68b33700fc096fb4  records/2026-12-21/student.json
2799fe89b92e8c85ddf73836556d74cf5cd1a079dd4f39f0ed369b096361d839  records/2026-12-21/validation_cubic.npz
01138455dce6b9517275924931a458711cae04482e788d215a10a182fda23535  records/2026-12-21/validation_flow_only.npz
180b6d0a6673ce880af7699afa8409f0fbcb7c1cd1488245824456ed5bea6c5e  records/2026-12-21/validation_large.npz
eeb9394774c15ff49b1329a6fefe84f9628eea6c6998c1eb5f997a91d4fd76cd  records/2026-12-21/validation_linear.npz
0072439db79dfc786a627f95b51fc2cbc3bbfcc69d4ec6791061f924fd437c65  records/2026-12-21/validation_no_symbols.npz
9858a55441a0fd2c2d0db13a81f1d256a1d07a3312bf9d304cee831593ba670e  records/2026-12-21/validation_student.npz
6740026a8403e2dcef986da3f028c3c5d1cfffb7a98c118702542fdfe4720905  records/2026-12-21/validation_uncalibrated.npz
907c051ee69c55a42de9a848cbba1b1ab3d4291034d6a3c019be8899b9721d91  external original archive
8d9bd1711416c78c2cd7bfba43c286ef111d2fef6442586fe98be80212f62005  external test_ood_long_n40.npz
```
