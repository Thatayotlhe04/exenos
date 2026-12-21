# ORBIT Spatial · empirical 3D completion audit

21 December 2026 · Conditional SE(3) curve-completion specialist on a restricted geometric regime

## 1. Task and decision

Fill one hidden interval of 3–6 nodes in a 16–28-node, phase-labelled hand trajectory. Preserve at least four observed anchors on each side. The measured triples are spatial. A valid answer supplies one proper frame and position per missing node. Full phase information is supplied, including the gap.

**Decision.** Use a compact float32 spatial model as the default. Preserve the 10M racetrack experiment separately. The held-out model returned 182/207 completions. Of these, 106 met both the position and frame-angle accuracy thresholds. The experiment supports feasibility-filtered completion in this domain. It does not establish reliable torsion recovery.

## 2. Runtime and engineering boundary

**Proceed.** All experiments ran locally on macOS arm64 with Python 3.12.16, NumPy 2.3.5 and Apple Accelerate. Scripts use only Python’s standard library and NumPy. A clean replay blocked socket events. No synthetic initialization, network inference, teacher, distillation or pretrained encoder was used.

| Component | Reused or generalized | Domain-specific replacement |
|---|---|---|
| Geometry | Column-vector frame interface, fixed anchors | Full SO(3) exponential/logarithm and SE(3) left Jacobian in geometry.py |
| Features | Conditional flow and a discrete transition head | Six-dimensional right increments and five human phase labels |
| Decoding | Ranked beam, endpoint-preserving relaxation and verification callback in engine.py | Signed local turn classes, spatial offsets and rotation projection |
| Verification | Input refusal, first feasible selection and all-or-none mask | Spatial step, frame rotation, dihedral support and clearance. No global plane test |
| Storage | NumPy NPZ and blockwise three-bit loading in codec.py | Shape inference from bias arrays replaces fixed planar widths |
| Audit | Source hashes, class partitions, stress isolation and fixed-seed training | Visible-anchor and gap-only Kabsch, rotation, torsion and wrong-pose controls |

## 3. Frames, scale and model

At each retained instant use ordered points u = spine, v = hand, w = head. Let x = unit(v−u), y = unit((w−v)−x xᵀ(w−v)), z = x × y, R = [x y z], t = v. Reject degenerate lengths at 10⁻¹⁰. These are hand-centered reference frames. They do not directly measure wrist attitude. Proper orientation fixes a right-handed basis. It cannot ensure that the completed trajectory has the true signed torsion.

Before windowing, retain the first row per hand, then the first row at least 0.0681353921 native units from the last retained position. Repeat through the recording. The radius is the 65th percentile of original consecutive training displacements. No point interpolation or time smoothing is used. This changes the sampling clock. Rows index spatial samples, not equal time intervals. Both hands are sampled separately. Retaining nodes before masking makes this completion on already sampled curves.

Training median retained displacement ℓ = 0.1580596690177481. Input and output coordinates stay in source units. Divide displacements by ℓ before computing motion features, then restore ℓ on reconstruction. There is no asserted physical calibration across the source axes. Euclidean angles and distances refer to the recorded coordinate system.

For ΔT = Tᵢ⁻¹Tᵢ₊₁, use ω = log(RᵢᵀRᵢ₊₁) and v = J(ω)⁻¹Rᵢᵀ(tᵢ₊₁−tᵢ)/ℓ. J is the SO(3) left Jacobian. Its exponential counterpart maps v to J(ω)v. Use a small-angle series and a symmetric eigensystem near π. The reference pose at each hidden node is linear position plus shortest-geodesic rotation between observed boundary frames. The network predicts a right-multiplied six-component correction.

Each node receives four adjacent observed twists, the boundary twist, gap position and length, time, six flow state coordinates and six learned four-component phase lookups. The lookups cover immediate neighbors, the current phase, both boundary phases and one additional context position. Other symbols affect the gate. The network has three tanh layers, a flow head and a three-class body-x turn classifier. Signed labels are split at ±0.02032828 rad derived from the 40th percentile of absolute training body-x rotation.

| Logical array | Shape | Count |
|---|---|---|
| E | 5 × 4 | 20 |
| W0 | 63 × 192 | 12096 |
| b0 | 192 | 192 |
| W1 | 192 × 192 | 36864 |
| b1 | 192 | 192 |
| W2 | 192 × 192 | 36864 |
| b2 | 192 | 192 |
| W3 | 192 × 6 | 1152 |
| b3 | 6 | 6 |
| W4 | 192 × 3 | 576 |
| b4 | 3 | 3 |

**88,157 trainable parameters.** Train from seed 20261221 for 18 epochs, 16,068 masked-node examples per epoch and 1,134 Adam updates, batch cap 256. Initial rate 0.001 follows cosine decay with a 10% floor. The six normalized correction targets use angular scale 0.45 rad and translation scale 1.3ℓ, clipped to ±4. Linear flow paths start at Gaussian noise of standard deviation 0.35 and end at the target. The loss adds velocity MSE and 0.08 times hard-label cross-entropy. Four deterministic Euler steps start from zero at inference.

Beam width is eight. Rank paths by cumulative negative log class probability. Clip body-x corrections to ±0.12 rad before scaling by 0.55. Close perturbations at the right endpoint, then apply 18 edge relaxations and up to six frame-turn relaxations with anchors fixed. Return the first verified path. Projection does not optimize the signed torsion bins. Search may abstain.

### Precision and reference cost

The original planar model stays [on its own Exenos branch](https://github.com/Thatayotlhe04/exenos/tree/orbit/empirical-10m). Both three-bit loaders use signed levels −3…3, 128 weights per group and one float16 scale. Only W1 and W2 use packing. Counts below separate actual payloads from generic 3P/8 arithmetic. Times are warm medians in milliseconds, with one warm-up and 41 runs per spatial checkpoint or nine for the planar reference. Read means materialized arrays without unpacking. Full load includes any decoding.

| File | Packed bytes | Scale bytes | Float32 bytes | Headers | Total bytes | Read ms | Full ms |
|---|---|---|---|---|---|---|---|
| spatial | 0 | 0 | 352628 | 2616 | 355244 | 0.292 | 0.294 |
| q3 | 27648 | 1152 | 57716 | 3112 | 89628 | 0.311 | 0.477 |
| planar | 3709632 | 154568 | 431104 | 3112 | 4298416 | 0.665 | 22.502 |

Packing all 10M scalars would require 3,750,000 raw bytes. The original’s actual compressed matrices occupy 3,709,632 bytes. Its original full-precision training weights were unavailable, so no planar quantization error is inferred. The spatial comparison uses identical learned coefficients before packing. Over the two compressed matrices, weight RMSE is 0.0171953 and relative L2 error is 22.05%. The spatial packed model saves 74.77% of file bytes. It loads more slowly here and still expands to float32 in RAM. The operational choice was fixed before final evaluation. Timings vary and are excluded from exact numerical replay.

The earlier racetrack RMSDs normalized by its own training median of 4.999635 m are 0.02001, 0.02795 and 0.07357 for validation, held and stress respectively. Those results use a different sampling process, objective scale and source geometry. No cross-domain ranking follows.

## 4. Corpus and frozen split manifest

Madeo, R., Wagner, P. & Peres, S. (2013). [Gesture Phase Segmentation](https://doi.org/10.24432/C5Z32C), UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Seven Kinect recordings contain six tracked landmarks and manually annotated gesture phases. Files came from a [pinned CSV mirror](https://github.com/HungTV-Data/Lab02_Gesture_Phase_Segmentation_Clustering_UIT/tree/9a48c99c869c8f7fcb3070417c5ed39c4ee0074b/data). Changes include sampling, frame construction, the B1 spelling normalization Preparação → Preparation, encoding, windowing and masking. The source files are retained with individual hashes.

The class is the participant–story recording. Neither hand nor any overlapping window crosses a recording boundary. Participant A supplies all training data. Participant B supplies validation and a separate negative source. Participant C was absent from training and validation. Held and stress use different recordings of C, so they are not independent participant replications. This is a participant-family shift, not a proof of generalization to new topologies. No near-duplicate shape clustering is claimed.

| Split | Recordings | Retained nodes by hand | N | Gap | Stride | Windows |
|---|---|---|---|---|---|---|
| train | a1, a2, a3 | a1L 771, a1R 956, a2L 546, a2R 629, a3L 516, a3R 697 | 16 | 3–5 | 1 | 4025 |
| validation | b1 | b1L 503, b1R 479 | 16 | 4 | 5 | 191 |
| held | c1 | c1L 492, c1R 566 | 16 | 4 | 5 | 207 |
| stress | c3 | c3L 561, c3R 749 | 28 | 6 | 7 | 181 |
| off | b3 | b3L 195, b3R 269 | 16 | 4 | 5 | 87 |

Use seed 20261221 plus split index in table order for gap placement. The manifest records source digests, empirical statistics, window hashes and sampling parameters. Each NPZ includes original row numbers, hand, recording, labels, mask and complete target poses. The gap poses are replaced by NaNs before evaluation. The feature code accesses visible frames only. Source geometry used to define labels or fit cutoffs is confined to training. Human phase labels for validation and test are supplied inputs.

### Evidence of spatial variation

| Split | Nonplanar windows | Median best-plane RMS | Median absolute dihedral (rad) | Ground truth passing checker |
|---|---|---|---|---|
| validation | 191/191 | 0.012772 | 0.3206 | 180/191 |
| held | 207/207 | 0.019205 | 1.3769 | 170/207 |
| stress | 181/181 | 0.032268 | 1.8486 | 89/181 |

Best-plane RMS is the smallest singular value of centered positions divided by √N. The nonplanar diagnostic uses 10⁻⁷ native units. This confirms spatial variation in the recorded coordinates. Sensor noise can contribute. No global planarity decision is required at inference.

## 5. Gate and checker

The alphabet is Rest, Preparation, Stroke, Hold and Retraction, indexed 0 through 4. Require the complete declaration even when only one phase occurs. Refuse phase changes on more than 55% of adjacent pairs. Gate geometry is computed on visible nodes and connected visible edge runs only. Cross-gap clearance uses the original indices. The chord cannot exceed the maximum edge length times the gap edge count. Then check every complete candidate including both seams.

| Code | Rule for acceptance |
|---|---|
| E_SCHEMA / E_TYPE / E_SHAPE | Readable required NPZ fields with declared array shapes and types |
| E_LENGTH / E_MASK | 16–28 nodes and one contiguous gap of 3–6 with at least four visible nodes per side |
| E_ALPHABET / E_OOV / E_NOISE | Five declared classes, integer codes 0–4 and the phase-change limit |
| E_NONFINITE / E_RANGE | Finite checked values, absolute coordinates ≤10⁹ and rotation components ≤2 |
| E_ORTHO / E_DET | Frobenius error and absolute determinant error each below 10⁻⁶ |
| E_STEP / E_BRIDGE | Steps in [0.06404893, 2.02931337] native units and reachable gap chord |
| E_TURN | SO(3) angle ≤2.496735 rad |
| E_CLEARANCE | Distance ≥0.01264477 for index separation ≥3 |
| E_PLANES / E_LOCAL_PLANE | Optional boolean N−3 flags. Where true require defined dihedral within 0.03 rad of 0 or ±π |
| E_BEND_TAU | Training count ≥2 in joint bend and torsion bin |
| E_TAU_PAIR | Training count ≥5 for consecutive signed torsion bins |
| E_NO_FEASIBLE | No ranked candidate satisfied all checks. No valid frames returned |

Exact values are in data/policy.json. The minimum step is 94% of the observed minimum. Maximum step and turn are training quantiles at 0.999. Clearance is 0.08ℓ. These bounds were fixed on training data. They are empirical tolerances, not physiological or physical laws.

For successive unit links d, let nᵢ = dᵢ × dᵢ₊₁. Combine the second bend of a quadruplet with atan2((nᵢ × nᵢ₊₁) · dᵢ₊₁, nᵢ · nᵢ₊₁) wrapped to [−π,π). Use 12 equal bend bins over [0,π] and 18 signed torsion bins, plus a 12 × 12 grid for successive torsions. When either normal is ≤10⁻⁷ the torsion is undefined. Such joint checks are skipped except at an explicit plane flag, where undefined torsion fails. The source has no categorical coplanarity guarantee, so no link flags are imposed in the benchmark. A unit test exercises the designated-plane rule.

The declared negative set has 87 B3 windows times ten controlled corruptions. Each corruption was refused in all 87 cases. The high-transition challenge concatenates random permutations of the alphabet. An extra independent uniform-label probe is reported separately to expose the limit of this rule.

| Challenge | Observed refusals |
|---|---|
| alphabet | E_ALPHABET 87 |
| gap | E_MASK 87 |
| jump | E_STEP 87 |
| noise | E_NOISE 87 |
| nonfinite | E_NONFINITE 87 |
| oov | E_OOV 87 |
| reflection | E_DET 87 |
| scale | E_STEP 87 |
| short | E_LENGTH 87 |
| turn | E_TURN 87 |

**870/870 declared negatives refused.** In the extra IID probe, 85/87 were refused and 2/87 admitted. Seed 191 drives both tests. The declared result is not a universal noise detector. False rejection below counts all original evaluation windows as nominal in-domain inputs, including those that violate the empirical bounds.

| Split | Gate admitted | False rejects | First gate failure | Complete observed target failures |
|---|---|---|---|---|
| validation | 182/191 (95.29%) | 9 (4.71%) | E_BEND_TAU 8, E_TAU_PAIR 1 | E_BEND_TAU 10, E_TAU_PAIR 1 |
| held | 192/207 (92.75%) | 15 (7.25%) | E_BEND_TAU 10, E_CLEARANCE 3, E_TAU_PAIR 2 | E_BEND_TAU 22, E_CLEARANCE 8, E_TAU_PAIR 7 |
| stress | 116/181 (64.09%) | 65 (35.91%) | E_BEND_TAU 42, E_CLEARANCE 14, E_TAU_PAIR 9 | E_BEND_TAU 65, E_CLEARANCE 16, E_TAU_PAIR 11 |

## 6. Evaluation

Primary comparison uses the first candidate for every admitted input, before verifier filtering. The filtered table uses the first passing candidate. The verifier always runs, including on all baseline outputs. Only verified proposals can be flagged valid. Raw scores do not discard failed proposals. Refusals have no geometry and count against end-to-end coverage.

For positions, subtract centroids, decompose PᶜᵀQᶜ = UΣVᵀ, use V diag(1,1,sign(det(VUᵀ))) Uᵀ and recover the translation from centroids. The main fit is on common visible anchors, hence identity up to roundoff. Gap fit repeats the proper Kabsch calculation on hidden positions alone, removing translation and rotation errors of the whole gap. RMSD pools squared node errors then takes a square root. ℓ columns divide by the training median.

Frame ° is the mean clipped trace-angle in degrees after anchor alignment. Relative ° compares RᵢᵀRᵢ₊₁ for all links touching the hidden interval, including seams. A diagnostic accuracy success requires per-window anchor RMSD ≤ℓ and mean orientation error ≤20°. This threshold was fixed before evaluation. It is never used by the gate. It requires knowledge of the hidden target.

Linear uses linear positions and geodesic orientation. Cubic adds Hermite positions from visible one-sided velocities. Flow is the continuous head alone. Project adds deterministic relaxation without a discrete beam. Blind zeroes phase embeddings at inference. Q3 compresses the two inner matrices. Beam uses the full float32 model. Wrong pose is a negative control adding a 60° body-x rotation to all predicted gap orientations before checking. No teacher upper bound applies.

### Validation · 182 admitted out of 191

**First proposal, before filtering**

| Method | Pass / admitted | Native | ÷ ℓ | Gap fit | Gap ÷ ℓ | Frame ° | Relative ° |
|---|---|---|---|---|---|---|---|
| linear | 142/182 | 0.13808 | 0.87361 | 0.05309 | 0.33588 | 4.87 | 3.19 |
| cubic | 114/182 | 0.10430 | 0.65989 | 0.05313 | 0.33617 | 4.87 | 3.19 |
| flow | 108/182 | 0.11688 | 0.73948 | 0.05470 | 0.34608 | 4.41 | 3.16 |
| project | 169/182 | 0.11688 | 0.73944 | 0.05400 | 0.34166 | 4.41 | 3.16 |
| blind | 168/182 | 0.14591 | 0.92313 | 0.05080 | 0.32143 | 6.38 | 4.13 |
| q3 | 152/182 | 0.12009 | 0.75975 | 0.05452 | 0.34492 | 4.95 | 3.41 |
| beam | 169/182 | 0.11688 | 0.73944 | 0.05400 | 0.34166 | 4.41 | 3.16 |
| wrong_pose | 169/182 | 0.11688 | 0.73944 | 0.05400 | 0.34166 | 60.82 | 27.62 |

**Verified output after filtering**

| Method | Pass / admitted | Native | ÷ ℓ | Gap fit | Gap ÷ ℓ | Frame ° | Relative ° | Valid nodes / all | Accurate / kept |
|---|---|---|---|---|---|---|---|---|---|
| linear | 142/182 | 0.13167 | 0.83305 | 0.05358 | 0.33896 | 4.86 | 3.22 | 568/764 (74.35%) | 122/142 |
| cubic | 114/182 | 0.11100 | 0.70228 | 0.05775 | 0.36536 | 4.65 | 3.16 | 456/764 (59.69%) | 107/114 |
| flow | 108/182 | 0.11759 | 0.74394 | 0.05419 | 0.34282 | 4.32 | 3.11 | 432/764 (56.54%) | 101/108 |
| project | 169/182 | 0.11720 | 0.74150 | 0.05299 | 0.33523 | 4.34 | 3.14 | 676/764 (88.48%) | 151/169 |
| blind | 179/182 | 0.14481 | 0.91617 | 0.05097 | 0.32248 | 6.31 | 4.10 | 716/764 (93.72%) | 146/179 |
| q3 | 179/182 | 0.12027 | 0.76094 | 0.05472 | 0.34620 | 4.93 | 3.41 | 716/764 (93.72%) | 162/179 |
| beam | 181/182 | 0.11705 | 0.74055 | 0.05419 | 0.34288 | 4.37 | 3.15 | 724/764 (94.76%) | 161/181 |
| wrong_pose | 181/182 | 0.11705 | 0.74055 | 0.05419 | 0.34288 | 60.76 | 27.61 | 724/764 (94.76%) | 0/181 |

### Held · 192 admitted out of 207

**First proposal, before filtering**

| Method | Pass / admitted | Native | ÷ ℓ | Gap fit | Gap ÷ ℓ | Frame ° | Relative ° |
|---|---|---|---|---|---|---|---|
| linear | 133/192 | 0.23080 | 1.46023 | 0.10873 | 0.68793 | 12.63 | 10.47 |
| cubic | 110/192 | 0.26600 | 1.68293 | 0.11351 | 0.71814 | 12.63 | 10.47 |
| flow | 95/192 | 0.21343 | 1.35032 | 0.10733 | 0.67907 | 11.74 | 10.24 |
| project | 147/192 | 0.21400 | 1.35394 | 0.10550 | 0.66747 | 11.74 | 10.24 |
| blind | 162/192 | 0.24054 | 1.52180 | 0.10557 | 0.66791 | 12.90 | 10.89 |
| q3 | 144/192 | 0.21662 | 1.37049 | 0.10555 | 0.66780 | 12.24 | 10.48 |
| beam | 147/192 | 0.21400 | 1.35394 | 0.10550 | 0.66747 | 11.73 | 10.23 |
| wrong_pose | 147/192 | 0.21400 | 1.35394 | 0.10550 | 0.66747 | 60.84 | 31.99 |

**Verified output after filtering**

| Method | Pass / admitted | Native | ÷ ℓ | Gap fit | Gap ÷ ℓ | Frame ° | Relative ° | Valid nodes / all | Accurate / kept |
|---|---|---|---|---|---|---|---|---|---|
| linear | 133/192 | 0.23309 | 1.47470 | 0.09912 | 0.62710 | 13.21 | 10.33 | 532/828 (64.25%) | 57/133 |
| cubic | 110/192 | 0.28720 | 1.81706 | 0.10779 | 0.68195 | 13.38 | 10.43 | 440/828 (53.14%) | 63/110 |
| flow | 95/192 | 0.20639 | 1.30580 | 0.10622 | 0.67202 | 10.87 | 9.09 | 380/828 (45.89%) | 62/95 |
| project | 147/192 | 0.21523 | 1.36168 | 0.10780 | 0.68200 | 11.04 | 9.74 | 588/828 (71.01%) | 91/147 |
| blind | 184/192 | 0.23924 | 1.51362 | 0.10615 | 0.67157 | 12.53 | 10.67 | 736/828 (88.89%) | 85/184 |
| q3 | 184/192 | 0.21866 | 1.38338 | 0.10693 | 0.67651 | 12.15 | 10.44 | 736/828 (88.89%) | 104/184 |
| beam | 182/192 | 0.21220 | 1.34251 | 0.10507 | 0.66473 | 11.19 | 9.87 | 728/828 (87.92%) | 106/182 |
| wrong_pose | 182/192 | 0.21220 | 1.34251 | 0.10507 | 0.66473 | 60.79 | 31.77 | 728/828 (87.92%) | 0/182 |

### Stress · 116 admitted out of 181

**First proposal, before filtering**

| Method | Pass / admitted | Native | ÷ ℓ | Gap fit | Gap ÷ ℓ | Frame ° | Relative ° |
|---|---|---|---|---|---|---|---|
| linear | 71/116 | 0.27756 | 1.75604 | 0.14848 | 0.93940 | 15.84 | 11.32 |
| cubic | 47/116 | 0.36740 | 2.32445 | 0.16334 | 1.03341 | 15.84 | 11.32 |
| flow | 38/116 | 0.26550 | 1.67973 | 0.14697 | 0.92983 | 15.22 | 11.30 |
| project | 81/116 | 0.26637 | 1.68525 | 0.14430 | 0.91296 | 15.22 | 11.30 |
| blind | 76/116 | 0.28744 | 1.81853 | 0.14596 | 0.92345 | 17.34 | 12.12 |
| q3 | 77/116 | 0.27200 | 1.72087 | 0.14495 | 0.91707 | 15.81 | 11.50 |
| beam | 81/116 | 0.26637 | 1.68525 | 0.14430 | 0.91296 | 15.23 | 11.30 |
| wrong_pose | 81/116 | 0.26637 | 1.68525 | 0.14430 | 0.91296 | 61.74 | 26.63 |

**Verified output after filtering**

| Method | Pass / admitted | Native | ÷ ℓ | Gap fit | Gap ÷ ℓ | Frame ° | Relative ° | Valid nodes / all | Accurate / kept |
|---|---|---|---|---|---|---|---|---|---|
| linear | 71/116 | 0.29894 | 1.89131 | 0.15287 | 0.96718 | 18.88 | 12.87 | 426/1086 (39.23%) | 12/71 |
| cubic | 47/116 | 0.42997 | 2.72033 | 0.17039 | 1.07803 | 20.37 | 13.32 | 282/1086 (25.97%) | 6/47 |
| flow | 38/116 | 0.30401 | 1.92339 | 0.16604 | 1.05048 | 19.94 | 14.65 | 228/1086 (20.99%) | 7/38 |
| project | 81/116 | 0.27719 | 1.75370 | 0.15307 | 0.96842 | 14.54 | 10.87 | 486/1086 (44.75%) | 21/81 |
| blind | 102/116 | 0.28927 | 1.83014 | 0.14960 | 0.94650 | 16.87 | 11.91 | 612/1086 (56.35%) | 14/102 |
| q3 | 108/116 | 0.26390 | 1.66959 | 0.14338 | 0.90712 | 15.40 | 11.22 | 648/1086 (59.67%) | 25/108 |
| beam | 105/116 | 0.26617 | 1.68398 | 0.14713 | 0.93086 | 14.73 | 11.20 | 630/1086 (58.01%) | 30/105 |
| wrong_pose | 105/116 | 0.26617 | 1.68398 | 0.14713 | 0.93086 | 61.48 | 26.48 | 630/1086 (58.01%) | 0/105 |

### Paired accuracy and torsion

The following comparison uses only windows where both systems returned a verified completion. The same subset removes the advantage of filtering different examples, although it omits hard cases.

| Partition | Common windows | Linear RMSD | Beam RMSD | Linear frame ° | Beam frame ° |
|---|---|---|---|---|---|
| validation | 142 | 0.13167 | 0.11747 | 4.86446 | 4.48618 |
| held | 126 | 0.23129 | 0.20642 | 12.52697 | 11.25442 |
| stress | 68 | 0.29430 | 0.28252 | 18.41066 | 17.83903 |

The first-proposal held-out RMSD decreased from 0.23080 to 0.21400, about 7.3% against linear interpolation. Cubic gave lower validation first-proposal RMSD than the network. The unprojected flow was marginally better on stress position error, with much lower feasibility. These observations did not change the chosen model.

The signed-dihedral audit covers quadruplets touching the gap among verified outputs. Report absolute wrapped difference in degrees for defined angles, then signs agreeing only when both |sin τ| exceed 0.15. The linear baseline creates many straight links, so it has fewer defined angles. Its dihedral score is not directly comparable.

| Partition | Method | Touched | Undefined | Circular MAE ° | Stable sign matches |
|---|---|---|---|---|---|
| validation | linear | 994 | 710 | 33.04 | 119/143 (83.22%) |
| validation | flow | 756 | 0 | 72.63 | 218/394 (55.33%) |
| validation | blind | 1253 | 0 | 82.42 | 297/593 (50.08%) |
| validation | q3 | 1253 | 0 | 82.72 | 351/671 (52.31%) |
| validation | beam | 1267 | 0 | 78.13 | 355/647 (54.87%) |
| held | linear | 931 | 665 | 45.64 | 138/168 (82.14%) |
| held | flow | 665 | 0 | 72.68 | 230/402 (57.21%) |
| held | blind | 1288 | 0 | 76.85 | 442/758 (58.31%) |
| held | q3 | 1288 | 0 | 76.85 | 448/787 (56.93%) |
| held | beam | 1274 | 0 | 77.47 | 433/776 (55.80%) |
| stress | linear | 639 | 497 | 53.04 | 65/75 (86.67%) |
| stress | flow | 342 | 0 | 89.39 | 100/185 (54.05%) |
| stress | blind | 918 | 0 | 85.35 | 263/496 (53.02%) |
| stress | q3 | 972 | 0 | 87.13 | 280/525 (53.33%) |
| stress | beam | 945 | 0 | 86.75 | 266/515 (51.65%) |

## 7. Acceptance checks

All 22 tests passed. Every saved valid result was reconstructed with its original anchors, checked again and rescored. This covered 3,127 completions and 13,822 valid nodes across methods, including the deliberately wrong accuracy control. All raw statuses were independently recomputed with the checker. A socket-blocked clean rebuild regenerated all 39 expected numerical and data artifacts byte for byte on the reference runtime. The 88,157-parameter model meets the compact target and both checkpoint sizes are below 5 MB.

The split manifest, verifier, budgets, ablations and main metrics were frozen before held and stress evaluation. The separate torsion analysis was added after evaluation as a diagnostic with no model, gate or split changes. There was no model selection on C1 or C3. No optimization run failed. Before evaluation, preprocessing stopped on a Portuguese spelling and a train-only decoder smoke test exposed an array broadcasting error. Both were corrected before freezing the protocol.

## 8. Failure analysis

The first-failure counts below apply only after the input gate. Exhausted lists the first candidate’s cause when the entire beam failed. The saved attempts field lists the checks through the first successful path or exhaustion.

| Partition | Method | Rejected first proposals | Exhausted by first cause |
|---|---|---|---|
| validation | linear | E_BEND_TAU 2, E_STEP 36, E_TAU_PAIR 2 | E_BEND_TAU 2, E_STEP 36, E_TAU_PAIR 2 |
| validation | cubic | E_STEP 68 | E_STEP 68 |
| validation | flow | E_BEND_TAU 2, E_STEP 69, E_TAU_PAIR 3 | E_BEND_TAU 2, E_STEP 69, E_TAU_PAIR 3 |
| validation | project | E_BEND_TAU 7, E_CLEARANCE 1, E_TAU_PAIR 5 | E_BEND_TAU 7, E_CLEARANCE 1, E_TAU_PAIR 5 |
| validation | blind | E_BEND_TAU 6, E_TAU_PAIR 8 | E_BEND_TAU 1, E_TAU_PAIR 2 |
| validation | q3 | E_BEND_TAU 12, E_TAU_PAIR 18 | E_TAU_PAIR 3 |
| validation | beam | E_BEND_TAU 7, E_CLEARANCE 1, E_TAU_PAIR 5 | E_BEND_TAU 1 |
| validation | wrong_pose | E_BEND_TAU 7, E_CLEARANCE 1, E_TAU_PAIR 5 | E_BEND_TAU 1 |
| held | linear | E_BEND_TAU 4, E_CLEARANCE 1, E_STEP 52, E_TAU_PAIR 2 | E_BEND_TAU 4, E_CLEARANCE 1, E_STEP 52, E_TAU_PAIR 2 |
| held | cubic | E_BEND_TAU 1, E_STEP 79, E_TAU_PAIR 2 | E_BEND_TAU 1, E_STEP 79, E_TAU_PAIR 2 |
| held | flow | E_BEND_TAU 10, E_STEP 80, E_TAU_PAIR 7 | E_BEND_TAU 10, E_STEP 80, E_TAU_PAIR 7 |
| held | project | E_BEND_TAU 24, E_CLEARANCE 3, E_STEP 1, E_TAU_PAIR 17 | E_BEND_TAU 24, E_CLEARANCE 3, E_STEP 1, E_TAU_PAIR 17 |
| held | blind | E_BEND_TAU 21, E_CLEARANCE 1, E_TAU_PAIR 8 | E_BEND_TAU 5, E_TAU_PAIR 3 |
| held | q3 | E_BEND_TAU 38, E_CLEARANCE 1, E_TAU_PAIR 9 | E_BEND_TAU 8 |
| held | beam | E_BEND_TAU 24, E_CLEARANCE 3, E_STEP 1, E_TAU_PAIR 17 | E_BEND_TAU 5, E_TAU_PAIR 5 |
| held | wrong_pose | E_BEND_TAU 24, E_CLEARANCE 3, E_STEP 1, E_TAU_PAIR 17 | E_BEND_TAU 5, E_TAU_PAIR 5 |
| stress | linear | E_BEND_TAU 3, E_CLEARANCE 2, E_STEP 39, E_TAU_PAIR 1 | E_BEND_TAU 3, E_CLEARANCE 2, E_STEP 39, E_TAU_PAIR 1 |
| stress | cubic | E_BEND_TAU 2, E_STEP 66, E_TAU_PAIR 1 | E_BEND_TAU 2, E_STEP 66, E_TAU_PAIR 1 |
| stress | flow | E_BEND_TAU 3, E_STEP 67, E_TAU_PAIR 8 | E_BEND_TAU 3, E_STEP 67, E_TAU_PAIR 8 |
| stress | project | E_BEND_TAU 17, E_CLEARANCE 2, E_TAU_PAIR 16 | E_BEND_TAU 17, E_CLEARANCE 2, E_TAU_PAIR 16 |
| stress | blind | E_BEND_TAU 28, E_STEP 7, E_TAU_PAIR 5 | E_BEND_TAU 13, E_TAU_PAIR 1 |
| stress | q3 | E_BEND_TAU 29, E_CLEARANCE 2, E_STEP 1, E_TAU_PAIR 7 | E_BEND_TAU 5, E_TAU_PAIR 3 |
| stress | beam | E_BEND_TAU 17, E_CLEARANCE 2, E_TAU_PAIR 16 | E_BEND_TAU 7, E_TAU_PAIR 4 |
| stress | wrong_pose | E_BEND_TAU 17, E_CLEARANCE 2, E_TAU_PAIR 16 | E_BEND_TAU 7, E_TAU_PAIR 4 |

On C1 the beam recovered 35 extra completions past rank one. But the 60° control passed on the same number of windows as the main model in each partition, and passed the accuracy threshold on none. The angle checker enforces local plausibility only. The verifier also rejects some genuine trajectories, especially with long windows. Only 89/181 original C3 targets passed all checks. Signed torsion is a major remaining weakness. No claim of robust chirality recovery is supported.

A stronger follow-up would obtain additional independently recorded participants and reserve new recordings before fitting a conditional signed-torsion loss or using confidence calibration. Neither the current held-out nor stress scores should be used to select that model.

## 9. Reproduction

Run inside the extracted orbit3d directory. The reference uses Python 3.12.16 and NumPy 2.3.5. If needed, install from a local wheel directory with the first command. Quick verification checks both ledgers, parameter shapes, storage, source groups, the complete saved outputs and the offline example. Rebuild starts from the supplied CSVs in a fresh temporary directory. It reruns preparation, training, packing, inference, metrics and torsion analysis. Replay uses the frozen checkpoints.

```sh
python3 -m pip install --no-index --find-links /path/to/wheels -r requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python3 verify_bundle.py
python3 run_checks.py
python3 verify_bundle.py --rebuild
python3 verify_bundle.py --replay
python3 infer.py example.npz answer.npz
python3 infer.py example.npz answer_q3.npz --q3
python3 compression.py --out compression_local.json
```

Individual stages for a disposable copy. The last command requires the earlier planar checkpoint only for its optional timing comparison.

```sh
python3 prepare.py
python3 train.py
python3 evaluate.py
python3 torsion.py
python3 infer.py example.npz records/2026-12-21/example_out.npz
python3 verify_bundle.py
python3 compression.py --planar ../orbit/large.npz --out timing_local.json
```

## 10. Constraint notes

The raw hand-motion dataset and all learned quantities are separate from the racetrack benchmark. The original’s weights were read only by the optional timing tool after the spatial run. There is no reliance on external downloads during inference. Hash comparisons for recomputed floats can differ on another BLAS or processor. The archive includes frozen timing results, not promises of cross-device speed.

Only one training participant, one validation participant and one jointly held and stressed participant are represented. Overlapping windows reduce effective sample size. The stress comparison changes story, gap length and window length together. Distances are coordinate-space measurements. Pointwise clearance does not prove continuous collision avoidance. This is a geometric specialist, not a sequence generator or general-purpose trajectory solver.

### SHA-256 digests

The source hashes are also recorded in data/manifest.json. SHA256SUMS covers the bundle except itself. The dated protocol digest identifies the evaluation code, policy, partition manifest and checkpoint versions at evaluation time.

```text
9cace842d0ea9ccb22a4eea8f79f679911ddba8acecbe123a85152222349a325  data/distributions.npz
29a14b80f0d638cedcd11818bcdb198e118aaec559dae87f5df24e26d2491f21  data/held.npz
6d0621e6abae0c2e8f312742725cbac67825a14d1cfa7c45be778f6783bafa22  data/manifest.json
b1e3d9c360de51e86557fcfa64b0575cba2ea5b1777a176785d98ed48a9f03fe  data/off.npz
1523d72aa7f55ccff9bc01c477aa2a896536862dd4c04d96fcfe7509a5e93dc0  data/policy.json
9790a1f0d42dd9a2dd70dfe4ea4effbcad865ab183da492ee28018e9bebeff98  data/stress.npz
b15f9bdcf161f4ec50677ed9d730b3876c297f3d090a5f3d053fd2cfe2355f84  data/train.npz
5affa845b408e279d30ce4b9959d79ae5375d6cbcc4d88480da50d3959f52e87  data/validation.npz
129fa31f9eb6ed1baafdf05cf2738b52f80910e3e8d80365a70fbba7be75beca  example.npz
1bfd6401409d17c123fb4d0a5d1251d0db42e4815e83c9a8f3b603e1383d44df  spatial.npz
bb18c8d1db06d4ab3086f4ab7feb11d9e6a909fe031e747f5733f539eb213fe4  spatial_q3.npz
b9dcfe8c1fcba1c170e609e40d8a361d7086a74858bed3d756b09c0baaa84656  records/2026-12-21/compression.json
2a4ea01525eddf3b7a4ebbd6a84180b03264f39152ae18cd26cca26df20ed02d  records/2026-12-21/example_out.npz
bfa928bbf324d0200ece3cb425a49325ed564266240e29a8b4879e26fcfd6ba2  records/2026-12-21/held_beam.npz
70e1511cf98e742a5fb20356381eb42ec27f0605944e964820bc1386cebb27b5  records/2026-12-21/held_blind.npz
f790430b90b271d34e10625e31d4695719964222db672ba4b9abc6e6236c0b2a  records/2026-12-21/held_cubic.npz
d8206d764795a5f42a08985ff9439c0af64a57c02a8b66afdcfe483f57a066ca  records/2026-12-21/held_flow.npz
5596069b945931a609f502aacd7cdc166c7248c89a2697d0747c89cae58de355  records/2026-12-21/held_linear.npz
45631c95899567e4896c9c2ec8c108cbba7c354d03fa7b9587cd25898dc97172  records/2026-12-21/held_project.npz
d99710006e799181405d13b17bc129df4b3744790664ec46880feff9be785fd4  records/2026-12-21/held_q3.npz
5e441381672453561efc4dc4385511d789189f4a76af275ab924437d0714681f  records/2026-12-21/held_wrong_pose.npz
2d29086ec96d803e787ad5ddd4c37cf1705a100319f7c3932b473ff7a12c89b1  records/2026-12-21/metrics.json
fe866a9ad9ca3b72fb3c928645935a8b7829d87a89d1359381c53ad259d2ed2e  records/2026-12-21/protocol.sha256
46970a2c32f44082bdba01ce2600dadfa632e2e6101eb0335bcc09a0f079c46b  records/2026-12-21/refusals.json
6a9aed5bfb451402883d7bbbd6203b819488e268df545af5d4fb280a49e4c6aa  records/2026-12-21/stress_beam.npz
4e76ca297f9325de42a83c2bffd626c270526291bd5ef1422afcde42f2911feb  records/2026-12-21/stress_blind.npz
ae623e630c1523370898c048cb3674a31c2632d9667e55a1a4a762690e356f0f  records/2026-12-21/stress_cubic.npz
0fa891b5330667eb1f0860a7c7702cb1be541c59880bf872ca1201ecd1e93fb6  records/2026-12-21/stress_flow.npz
cdf86109241574030385992d18f2bb5d6abc1322f04a6947417e99504e2b74d3  records/2026-12-21/stress_linear.npz
e4a8ab83cc91dde920a05cc3ad736a502ed4298aa8cf02eec0c64a69d21a309a  records/2026-12-21/stress_project.npz
ac2bf84a505de538064df75be19d7f966c5860fbeac266fca9f7c6addf7c80dd  records/2026-12-21/stress_q3.npz
8f1d4724669e3477b800ea6cdc33411432ca3e557716deb57c6d92606c310bee  records/2026-12-21/stress_wrong_pose.npz
afcc383982e5915ecf85bdffe59c01c300ee039afeda4cb2ef8ce230b9b0dbef  records/2026-12-21/torsion.json
56581ff0f5c1a1b9b3fba44930df7031f995d65b004a7e0d15505f513cfaaa3c  records/2026-12-21/training.json
5fddbc2c52cd2d0f96f2b25778feae372b342093bdfc1b96b687b73a2c7ec6b9  records/2026-12-21/validation_beam.npz
530da9d5c2e8faf941a19ba1a7da36aac3eaa0dbc3ff86d77c9610553b013200  records/2026-12-21/validation_blind.npz
e789c5bb2de73a93ad50359ed7dd67b259787aa3d48294adb83e287e2d6bb5cd  records/2026-12-21/validation_cubic.npz
0bcc43e3f690db38a60fc279dc85ec7a844110473c7eefe406e416f9b91ed41f  records/2026-12-21/validation_flow.npz
b254e57bfc221ed0e6eba3f9f823803fc4e37e9af7ed624df1baa03e15e89a7c  records/2026-12-21/validation_linear.npz
6e6bc2a0dd17dfdf24a1379030bd57cd86b669882fdc78d1fbfaf1576ca4a183  records/2026-12-21/validation_project.npz
7ee92238647a3bf6222389e7ed588f8e5414b637359f6be18c2134eba90c5f9d  records/2026-12-21/validation_q3.npz
abdb3f87bea8802da548d3e5bfa4236d4930767931f8642c79af0053473bdf33  records/2026-12-21/validation_wrong_pose.npz
```
