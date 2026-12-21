"""Read-only audit of the EXENOS ORBIT 01 archive. No training or inference."""
import csv
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np


def require(test, message):
    if not test:
        raise ValueError(message)


def read_cases(path, count):
    cases = {}
    with path.open(newline="") as f:
        for row in csv.DictReader(f):
            i = int(row["index"])
            require(i not in cases and row["valid"] in ("0", "1"), f"Invalid row in {path}")
            cases[i] = int(row["valid"])
    require(set(cases) == set(range(count)), f"Incomplete split in {path}")
    return cases


def audit(root):
    weights = {}
    archive = root / "SE3-Manifold-Trained.zip"
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    require(digest == "791164e99c23f9084608ed7cbad3003df414e2268a4d5606d01aa67c84a3235f",
            "Unexpected checkpoint archive")
    with ZipFile(archive) as z:
        for name in ("selected.npz", "decoder.npz"):
            raw = (root / name).read_bytes()
            require(raw == z.read("SE3/model/" + name), f"Archive mismatch for {name}")
            with np.load(root / name, allow_pickle=False) as tensors:
                counts = {}
                for key in tensors.files:
                    data = tensors[key]
                    require(np.isfinite(data).all(), f"Nonfinite weights in {key}")
                    counts[key] = data.size
            weights[name] = dict(sha256=hashlib.sha256(raw).hexdigest(),
                                 arrays=counts, parameters=sum(counts.values()))
        history = json.loads(z.read("SE3/model/phase2_history.json"))
        require([h["step"] for h in history] == list(range(0, 601, 100)), "Missing log entry")
        selected = min(history, key=lambda row: row["generated"])
        gate = json.loads(z.read("SE3/model/gate.json"))

    draws = {}
    with (root / "proposals.csv").open(newline="") as f:
        for row in csv.DictReader(f):
            key = int(row["condition"]), int(row["draw"])
            require(key not in draws and row["passed"] in ("0", "1"), f"Invalid draw {key}")
            draws[key] = int(row["passed"])
    require(set(draws) == {(i, j) for i in range(240) for j in range(4)}, "Incomplete grid")
    totals = [sum(draws[i, j] for j in range(4)) for i in range(240)]
    frequency = [totals.count(k) for k in range(5)]
    covered = sum(x > 0 for x in totals)
    require([gate[key] for key in ("conditions", "candidates", "passed", "retained")] ==
            [len(totals), len(draws), sum(totals), covered], "Counts disagree with logged gate")
    splits = {}
    for length, n in [(24, 150), (40, 100)]:
        learned, control = [read_cases(root / f"benchmark_{length}_{arm}.csv", n)
                            for arm in ("learned", "fixed")]
        splits[str(length)] = {
            label: sum((learned[i], control[i]) == pair for i in range(n))
            for label, pair in [("both", (1, 1)), ("learned_only", (1, 0)),
                                ("control_only", (0, 1)), ("neither", (0, 0))]
        }
    return dict(model="EXENOS ORBIT", checkpoint="01", scope="synthetic SE(3) reconstruction",
                archive_sha256=digest, weights=weights,
                parameters=sum(w["parameters"] for w in weights.values()),
                historical_phase2=dict(start=history[0], lowest_generated=selected, end=history[-1]),
                conditions_by_pass_count_0_to_4=frequency, covered_conditions=covered,
                passes=sum(totals), extra_passes_on_covered_conditions=sum(totals)-covered,
                paired_cases=splits)


if __name__ == "__main__":
    base = Path(__file__).resolve().parent
    actual = audit(base / "se3")
    require(actual == json.loads((base / "orbit.json").read_text()), "ORBIT record mismatch")
    print("Verified ORBIT 01 weights, history, 960 archived proposals and 250 paired cases.")
