"""Verify the reference bundle before use. All replays run on disposable copies."""
from pathlib import Path
import argparse, hashlib, os, subprocess, sys, tempfile, zipfile
HERE = Path(__file__).resolve().parent
BUNDLE = HERE / "SE3-Manifold-Trained.zip"
DIGEST = "791164e99c23f9084608ed7cbad3003df414e2268a4d5606d01aa67c84a3235f"
TASKS = ("failures", "benchmark", "diversity", "budget", "generalization")

def extract(where):
    if hashlib.sha256(BUNDLE.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Reference archive differs from run 01")
    with zipfile.ZipFile(BUNDLE) as archive:
        archive.extractall(where)
    root = where / "SE3"
    for entry in (root / "SHA256SUMS").read_text().splitlines():
        sha, name = entry.split("  ", 1)
        if hashlib.sha256((root / name).read_bytes()).hexdigest() != sha:
            raise ValueError(name)
    return root

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task", choices=("check", "extract", "audit", *TASKS))
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.task == "extract":
        if not args.out:
            parser.error("Pass --out with a new directory")
        args.out.mkdir(parents=True, exist_ok=False)
        print(extract(args.out.resolve()))
        return
    if args.task != "check":
        if not args.out:
            parser.error("Pass --out with a new results directory")
        args.out.mkdir(parents=True, exist_ok=False)
    with tempfile.TemporaryDirectory() as tmp:
        root = extract(Path(tmp))
        env = dict(os.environ, SE3_ROOT=str(root), PYTHONDONTWRITEBYTECODE="1",
                   VECLIB_MAXIMUM_THREADS="1", OPENBLAS_NUM_THREADS="1", MKL_NUM_THREADS="1")
        env.pop("PYTHONOPTIMIZE", None)
        if args.task == "check":
            work = root / "model"
            for name in ("selected.npz", "decoder.npz", "example.npz", "geo.py", "infer.py",
                         "decoder.py", "phase2.py", "project.py", "verifier.py", "generator.py",
                         "train.py", "refine.py", "checks.py", "evaluate.py", "requirements.txt"):
                if (HERE / name).read_bytes() != (work / name).read_bytes():
                    raise ValueError("Working file differs from reference: " + name)
            for cmd in (["checks.py"], ["train.py", "check"]):
                subprocess.run([sys.executable, *cmd], cwd=work, env=env, check=True)
            return
        env["AUDIT_OUT"] = str(args.out.resolve())
        for task in (TASKS if args.task == "audit" else [args.task]):
            subprocess.run([sys.executable, str(HERE / (task + ".py"))],
                           cwd=tmp, env=env, check=True)
if __name__ == "__main__":
    main()
