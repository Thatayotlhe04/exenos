"""
Infinite programmatic sampler mu_0 emitting verified configurations T in F subset SE(3)^N,
paired with partial observation operators y = O(T, eps).

Usage:
    python src/generator.py --n_samples 5000 --length 48 --stage 3 --seed 2026 --out custom.npz
"""

from __future__ import annotations
import argparse
import numpy as np
from verifier import (
    DEFAULT_STEP_LENGTH,
    DEFAULT_BEND_ANGLE,
    DEFAULT_ADJ_SKIP,
    OMEGA_BASINS,
    delta_rotation_xzx,
    pairwise_distance_matrix,
    radius_of_gyration,
    se3_relative,
    wrap_angle,
    verify_configuration,
)


def random_so3(rng: np.random.Generator) -> np.ndarray:
    """Draw uniformly from Haar measure on SO(3) via Shoemake quaternion sampling."""
    u1, u2, u3 = rng.random(3)
    q = np.array([
        np.sqrt(1.0 - u1) * np.sin(2.0 * np.pi * u2),
        np.sqrt(1.0 - u1) * np.cos(2.0 * np.pi * u2),
        np.sqrt(u1) * np.sin(2.0 * np.pi * u3),
        np.sqrt(u1) * np.cos(2.0 * np.pi * u3),
    ], dtype=np.float64)
    x, y, z, w = q
    return np.array([
        [1 - 2*(y*y + z*z),     2*(x*y - z*w),     2*(x*z + y*w)],
        [    2*(x*y + z*w), 1 - 2*(x*x + z*z),     2*(y*z - x*w)],
        [    2*(x*z - y*w),     2*(y*z + x*w), 1 - 2*(x*x + y*y)],
    ], dtype=np.float64)


def project_so3(M: np.ndarray) -> np.ndarray:
    """Nearest proper rotation in SO(3) under Frobenius norm."""
    U, _, Vt = np.linalg.svd(M)
    R = U @ Vt
    if np.linalg.det(R) < 0.0:
        U[:, -1] *= -1.0
        R = U @ Vt
    return R


def sample_point_in_basin(rng: np.random.Generator, basin_idx: int, shrink: float = 0.85) -> tuple[float, float]:
    c_phi, c_psi, h_phi, h_psi, _, _ = OMEGA_BASINS[basin_idx]
    # Uniformly sample interior of disk then scale to ellipse
    r = shrink * np.sqrt(rng.random())
    ang = rng.uniform(0.0, 2.0 * np.pi)
    phi = float(wrap_angle(c_phi + r * h_phi * np.cos(ang)))
    psi = float(wrap_angle(c_psi + r * h_psi * np.sin(ang)))
    return phi, psi


def sample_regime_sequence(
    rng: np.random.Generator,
    n_links: int,
    stage: int,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Generate Markov-switching quasi-periodic toroidal angle increments (phi, psi)
    strictly inside Omega.
    """
    phis = np.zeros(n_links, dtype=np.float64)
    psis = np.zeros(n_links, dtype=np.float64)
    regimes = np.zeros(n_links, dtype=np.int64)

    if stage == 1:
        # High-entropy stage: independent uniform draws across basins (heavy minor-turn representation)
        probs = np.array([0.45, 0.40, 0.15])
        for i in range(n_links):
            b = int(rng.choice(3, p=probs))
            phis[i], psis[i] = sample_point_in_basin(rng, b, shrink=0.92)
            regimes[i] = b
        return phis, psis, regimes

    # Stage 2 & 3: persistent quasi-periodic motifs joined by short transitions
    if stage == 2:
        dwell_ranges = [(5, 9), (4, 8), (1, 3)]
        init_probs = np.array([0.45, 0.45, 0.10])
    else:
        dwell_ranges = [(5, 11), (4, 8), (2, 4)]
        init_probs = np.array([0.48, 0.36, 0.16])

    i = 0
    while i < n_links:
        b = int(rng.choice(3, p=init_probs))
        lo, hi = dwell_ranges[b]
        run_len = int(rng.integers(lo, hi + 1))
        end = min(n_links, i + run_len)
        # Anchor near a motif center and perturb smoothly inside the basin
        anchor_phi, anchor_psi = sample_point_in_basin(rng, b, shrink=0.45)
        c_phi, c_psi, h_phi, h_psi, _, _ = OMEGA_BASINS[b]
        for k in range(i, end):
            jitter_s = 0.18 if b in (0, 1) else 0.35
            cand_phi = wrap_angle(anchor_phi + rng.normal(0.0, jitter_s * h_phi))
            cand_psi = wrap_angle(anchor_psi + rng.normal(0.0, jitter_s * h_psi))
            # Pull back radially if outside 0.94 ellipse boundary
            u = wrap_angle(cand_phi - c_phi) / h_phi
            v = wrap_angle(cand_psi - c_psi) / h_psi
            rad = np.hypot(u, v)
            if rad > 0.94:
                scale = 0.92 / rad
                cand_phi = wrap_angle(c_phi + u * scale * h_phi)
                cand_psi = wrap_angle(c_psi + v * scale * h_psi)
            phis[k] = float(cand_phi)
            psis[k] = float(cand_psi)
            regimes[k] = b
        i = end
    return phis, psis, regimes


def forward_kinematics(
    phis: np.ndarray,
    psis: np.ndarray,
    R0: np.ndarray,
    step_length: float = DEFAULT_STEP_LENGTH,
    bend_angle: float = DEFAULT_BEND_ANGLE,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Immersion iota: SE(3) x T^{2(N-1)} -> SE(3)^N via right-multiplication.
    Centered on zero-centroid translation subspace R_0^{3N}.
    """
    n_links = len(phis)
    N = n_links + 1
    R = np.zeros((N, 3, 3), dtype=np.float64)
    t = np.zeros((N, 3), dtype=np.float64)
    R[0] = project_so3(R0)
    step_vec = np.array([step_length, 0.0, 0.0], dtype=np.float64)

    for i in range(n_links):
        t[i + 1] = t[i] + R[i] @ step_vec
        R_next = R[i] @ delta_rotation_xzx(phis[i], psis[i], bend_angle)
        if (i + 1) % 8 == 0:
            R_next = project_so3(R_next)
        R[i + 1] = R_next

    # Quotient out translation symmetry (zero-centroid subspace)
    t -= t.mean(axis=0, keepdims=True)
    return R, t


def build_partial_observation(
    rng: np.random.Generator,
    R: np.ndarray,
    t: np.ndarray,
    stage: int,
    max_cycles: int = 3,
    contact_cutoff: float = 2.8,
) -> dict:
    """
    Construct partial observable y = O(T, eps):
      - sparse symmetric distance mask with noisy intervals [d_min, d_max]
      - random anchor frame mask (subset of nodes with known frame conditioning)
      - fundamental cycle closures (chain path i->j paired with closing edge j->i)
    """
    N = R.shape[0]
    D = pairwise_distance_matrix(t)
    mask = np.zeros((N, N), dtype=np.uint8)

    # Local edges: always keep sequential (i, i+1), subsample offsets 2..4
    for i in range(N - 1):
        mask[i, i + 1] = mask[i + 1, i] = 1
    local_prob = {1: 0.70, 2: 0.50, 3: 0.35}[stage]
    for off in (2, 3, 4):
        for i in range(N - off):
            if rng.random() < local_prob:
                mask[i, i + off] = mask[i + off, i] = 1

    # Long-range contact edges (|i - j| >= 5)
    lr_candidates = []
    for i in range(N):
        for j in range(i + 5, N):
            if D[i, j] <= contact_cutoff:
                lr_candidates.append((i, j))
    rng.shuffle(lr_candidates)
    n_contacts = min(len(lr_candidates), max(2, N // 3))
    for i, j in lr_candidates[:n_contacts]:
        mask[i, j] = mask[j, i] = 1

    # Also add sparse non-contact long-range constraints so graph is globally rigid
    extra_target = max(1, N // 6)
    non_contacts = [(i, j) for i in range(N) for j in range(i + 5, N) if mask[i, j] == 0]
    rng.shuffle(non_contacts)
    for i, j in non_contacts[:extra_target]:
        mask[i, j] = mask[j, i] = 1

    # Noisy interval bounds bracketing exact ground truth
    noise_rad = rng.uniform(0.02, 0.12, size=(N, N))
    noise_rad = 0.5 * (noise_rad + noise_rad.T)
    eps_shift = rng.uniform(-0.4, 0.4, size=(N, N)) * noise_rad
    eps_shift = 0.5 * (eps_shift + eps_shift.T)
    dist_obs = np.where(mask == 1, np.maximum(0.0, D + eps_shift), 0.0)
    dist_min = np.where(mask == 1, np.maximum(0.0, D - noise_rad), 0.0)
    dist_max = np.where(mask == 1, D + noise_rad, 0.0)
    np.fill_diagonal(dist_obs, 0.0)
    np.fill_diagonal(dist_min, 0.0)
    np.fill_diagonal(dist_max, 0.0)

    # Sparse anchor mask (always include node 0 to fix gauge, plus ~10% random nodes)
    anchor_mask = np.zeros(N, dtype=np.uint8)
    anchor_mask[0] = 1
    for i in range(1, N):
        if rng.random() < 0.10:
            anchor_mask[i] = 1

    # Fundamental cycles: pick up to max_cycles long-range edges (j -> i closing path)
    cycle_edges = np.full((max_cycles, 2), -1, dtype=np.int64)
    cycle_rel_R = np.repeat(np.eye(3)[None, :, :], max_cycles, axis=0)
    cycle_rel_t = np.zeros((max_cycles, 3), dtype=np.float64)
    cycle_valid = np.zeros(max_cycles, dtype=np.uint8)

    pool = lr_candidates[:max_cycles]
    if len(pool) < max_cycles and len(non_contacts) > 0:
        # Fallback to span chords if chain is extended
        pool = pool + non_contacts[: max_cycles - len(pool)]
    for c_idx, (i_n, j_n) in enumerate(pool[:max_cycles]):
        Rc, tc = se3_relative(R[j_n], t[j_n], R[i_n], t[i_n])
        cycle_edges[c_idx] = [i_n, j_n]
        cycle_rel_R[c_idx] = Rc
        cycle_rel_t[c_idx] = tc
        cycle_valid[c_idx] = 1

    return {
        "dist_exact": D,
        "dist_obs": dist_obs,
        "dist_min": dist_min,
        "dist_max": dist_max,
        "dist_mask": mask,
        "anchor_mask": anchor_mask,
        "cycle_edges": cycle_edges,
        "cycle_rel_R": cycle_rel_R,
        "cycle_rel_t": cycle_rel_t,
        "cycle_valid": cycle_valid,
    }


def generate_dataset(
    n_samples: int,
    length: int,
    stage: int,
    seed: int,
    r_excl: float = 0.85,
    rg_max: float | None = None,
    max_cycles: int = 3,
    global_frame_random: bool = True,
) -> tuple[dict, dict]:
    """
    Generate n_samples verified feasible configurations on SE(3)^length.
    Uses rejection sampling (and compactness selection for stage 3).
    """
    rng = np.random.default_rng(seed)
    N = length

    R_all = np.zeros((n_samples, N, 3, 3), dtype=np.float32)
    t_all = np.zeros((n_samples, N, 3), dtype=np.float32)
    phi_all = np.zeros((n_samples, N - 1), dtype=np.float32)
    psi_all = np.zeros((n_samples, N - 1), dtype=np.float32)
    reg_all = np.zeros((n_samples, N - 1), dtype=np.uint8)
    D_exact = np.zeros((n_samples, N, N), dtype=np.float32)
    D_obs = np.zeros((n_samples, N, N), dtype=np.float32)
    D_min = np.zeros((n_samples, N, N), dtype=np.float32)
    D_max = np.zeros((n_samples, N, N), dtype=np.float32)
    D_mask = np.zeros((n_samples, N, N), dtype=np.uint8)
    anchors = np.zeros((n_samples, N), dtype=np.uint8)
    cyc_edges = np.zeros((n_samples, max_cycles, 2), dtype=np.int64)
    cyc_R = np.zeros((n_samples, max_cycles, 3, 3), dtype=np.float32)
    cyc_t = np.zeros((n_samples, max_cycles, 3), dtype=np.float32)
    cyc_valid = np.zeros((n_samples, max_cycles), dtype=np.uint8)
    rg_all = np.zeros(n_samples, dtype=np.float32)

    attempts = 0
    accepted = 0
    while accepted < n_samples:
        attempts += 1
        phis, psis, regs = sample_regime_sequence(rng, N - 1, stage)
        R0 = random_so3(rng) if global_frame_random else np.eye(3)
        R, t = forward_kinematics(phis, psis, R0)

        # Quick excluded volume rejection
        D = pairwise_distance_matrix(t)
        ii, jj = np.triu_indices(N, k=DEFAULT_ADJ_SKIP + 1)
        if np.min(D[ii, jj]) < r_excl:
            continue

        rg = radius_of_gyration(t)
        if rg_max is not None and rg > rg_max:
            continue

        obs = build_partial_observation(rng, R, t, stage=stage, max_cycles=max_cycles)
        # Full deterministic audit before accepting
        valid_cyc = obs["cycle_valid"].astype(bool)
        ver = verify_configuration(
            R, t,
            r_excl=r_excl,
            dist_min=obs["dist_min"],
            dist_max=obs["dist_max"],
            dist_mask=obs["dist_mask"],
            cycle_edges=obs["cycle_edges"][valid_cyc],
            cycle_rel_R=obs["cycle_rel_R"][valid_cyc],
            cycle_rel_t=obs["cycle_rel_t"][valid_cyc],
            rg_max=rg_max,
        )
        if not ver["valid"]:
            continue

        R_all[accepted] = R.astype(np.float32)
        t_all[accepted] = t.astype(np.float32)
        phi_all[accepted] = phis.astype(np.float32)
        psi_all[accepted] = psis.astype(np.float32)
        reg_all[accepted] = regs.astype(np.uint8)
        D_exact[accepted] = obs["dist_exact"].astype(np.float32)
        D_obs[accepted] = obs["dist_obs"].astype(np.float32)
        D_min[accepted] = obs["dist_min"].astype(np.float32)
        D_max[accepted] = obs["dist_max"].astype(np.float32)
        D_mask[accepted] = obs["dist_mask"]
        anchors[accepted] = obs["anchor_mask"]
        cyc_edges[accepted] = obs["cycle_edges"]
        cyc_R[accepted] = obs["cycle_rel_R"].astype(np.float32)
        cyc_t[accepted] = obs["cycle_rel_t"].astype(np.float32)
        cyc_valid[accepted] = obs["cycle_valid"]
        rg_all[accepted] = np.float32(rg)
        accepted += 1

    arrays = {
        "R": R_all,
        "t": t_all,
        "phi": phi_all,
        "psi": psi_all,
        "regime_id": reg_all,
        "dist_exact": D_exact,
        "dist_obs": D_obs,
        "dist_min": D_min,
        "dist_max": D_max,
        "dist_mask": D_mask,
        "anchor_mask": anchors,
        "cycle_edges": cyc_edges,
        "cycle_rel_R": cyc_R,
        "cycle_rel_t": cyc_t,
        "cycle_valid": cyc_valid,
        "rg": rg_all,
        "step_length": np.float32(DEFAULT_STEP_LENGTH),
        "bend_angle": np.float32(DEFAULT_BEND_ANGLE),
        "r_excl": np.float32(r_excl),
    }
    stats = {
        "n_samples": int(n_samples),
        "length": int(N),
        "stage": int(stage),
        "seed": int(seed),
        "r_excl": float(r_excl),
        "rg_max": float(rg_max) if rg_max is not None else None,
        "attempts": int(attempts),
        "acceptance_rate": float(accepted / attempts),
        "rg_mean": float(np.mean(rg_all)),
        "rg_p10": float(np.quantile(rg_all, 0.10)),
        "rg_p90": float(np.quantile(rg_all, 0.90)),
        "mean_observed_edge_frac": float(np.mean(D_mask) ),
        "regime_fracs": {
            "helical_pos_torsion": float(np.mean(reg_all == 0)),
            "quasi_planar_extended": float(np.mean(reg_all == 1)),
            "minor_turn_basin": float(np.mean(reg_all == 2)),
        },
    }
    return arrays, stats


def main():
    p = argparse.ArgumentParser(description="Generate synthetic SE(3)^N manifold dataset.")
    p.add_argument("--n_samples", type=int, default=1000)
    p.add_argument("--length", type=int, default=24)
    p.add_argument("--stage", type=int, choices=[1, 2, 3], default=2)
    p.add_argument("--seed", type=int, default=2026)
    p.add_argument("--r_excl", type=float, default=0.85)
    p.add_argument("--rg_max", type=float, default=None)
    p.add_argument("--out", type=str, default="se3_custom.npz")
    args = p.parse_args()

    arrays, stats = generate_dataset(
        n_samples=args.n_samples,
        length=args.length,
        stage=args.stage,
        seed=args.seed,
        r_excl=args.r_excl,
        rg_max=args.rg_max,
    )
    np.savez_compressed(args.out, **arrays)
    print(f"Saved {args.out} | stats={stats}")


if __name__ == "__main__":
    main()
