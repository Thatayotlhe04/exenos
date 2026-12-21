# EXENOS DeepScience · SE(3) reconstruction

**Research checkpoint 01** · Synthetic geometry only · 84,567 trained parameters

This directory is independent of the billing service. It requires no customer data, credentials, web build or production deployment. [The audit](AUDIT.md) covers the original checkpoint, matched solver controls, proposal diversity and a separate solver-budget experiment.

| Split | Learned ranking with projection | Solver only |
| --- | ---: | ---: |
| Validation, 24 frames | 144 / 150 | 61 / 150 |
| Frozen stress test, 40 frames | 41 / 100 | 0 / 100 |

A pass establishes feasibility within the supplied tolerances. The first raw flow sample passed on zero chains in both splits. The 119 passing self-training proposals supplied 57 distinct conditioning cases. Just five discrete turn sequences survived. Keep further self-training and a release tag on hold.

## Run locally

Use Python 3.12 in a fresh environment. From this directory run the following commands.


```
python -m pip install -r requirements.txt
python run01.py check
python infer.py example.npz /tmp/se3-predictions.npz
```

The example contains eight masked observations. Only use rows where the output valid mask is true. The selected.npz flow and decoder.npz classifier load automatically. The archive preserves the original source, input schema, synthetic splits, predictions, logs and intermediate weights.

## Repeat the audit


```
python run01.py audit --out /tmp/se3-audit-new
```

Use a new output directory. Individual tasks are failures, benchmark, diversity, generalization and budget. The runner checks the archive digest and extracts a temporary copy. The audit never writes to the checkpoint. The checked-in JSON summaries and CSV rows are the reference results. For future experiments, extract a separate working copy with the command below. Run training scripts in its SE3/model directory only, since they write checkpoints relative to the working directory.


```
python run01.py extract --out /tmp/se3-experiment-new
```

Keep the 40-frame split out of training and model selection. Test new hypotheses on independent development chains. The stored weights support inference and fresh optimization. No optimizer state is included.
