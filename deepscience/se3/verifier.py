"""
Deterministic verifier oracle V(T, y) and geometric metrics on SE(3)^N.
Pure Lie-group, Euclidean distance matrix, and discrete differential geometry utilities.
No external dependencies beyond NumPy.
"""

from __future__ import annotations
import numpy as np

# Fixed kinematic parameters (must match generator configuration)
DEFAULT_STEP_LENGTH = 1.0
DEFAULT_BEND_ANGLE = 1.25  # radians (~71.62 deg), far from X-Z-X gimbal singularities (0, pi)
DEFAULT_ADJ_SKIP = 2       # excluded volume enforced for |i - j| > DEFAULT_ADJ_SKIP

# Disjoint compact toroidal basins in T^2 = (-pi, pi]^2
# Format: (center_phi, center_psi, half_phi, half_psi, regime_id, regime_name)
# Designed so negative reflection (-phi, -psi) maps every basin strictly outside Omega.
OMEGA_BASINS = [
    (-1.05, -0.80, 0.32, 0.32, 0, "helical_pos_torsion"),
    (-2.10,  2.25, 0.48, 0.48, 1, "quasi_planar_extended"),
    ( 1.05,  0.45, 0.25, 0.28, 2, "minor_turn_basin"),
]


def wrap_angle(angle: np.ndarray) -> np.ndarray:
    """Wrap radians into (-pi, pi]."""
    return (angle + np.pi) % (2.0 * np.pi) - np.pi


def rx(angle: float) -> np.ndarray:
    c, s = np.cos(angle), np.sin(angle)
    return np.array([[1.0, 0.0, 0.0],
                     [0.0,   c,  -s],
                     [0.0,   s,   c]], dtype=np.float64)


def rz(angle: float) -> np.ndarray:
    c, s = np.cos(angle), np.sin(angle)
    return np.array([[  c,  -s, 0.0],
                     [  s,   c, 0.0],
                     [0.0, 0.0, 1.0]], dtype=np.float64)


def delta_rotation_xzx(phi: float, psi: float, theta0: float = DEFAULT_BEND_ANGLE) -> np.ndarray:
    """Proper rotation R_x(phi) R_z(theta0) R_x(psi) in SO(3)."""
    return rx(phi) @ rz(theta0) @ rx(psi)


def extract_xzx_angles(R: np.ndarray) -> tuple[float, float, float]:
    """
    Invert R = R_x(phi) R_z(theta) R_x(psi) for theta in (0, pi).
    Returns (phi, theta, psi).
    """
    c_theta = float(np.clip(R[0, 0], -1.0, 1.0))
    theta = float(np.arccos(c_theta))
    if np.sin(theta) < 1e-8:
        phi = float(np.arctan2(-R[1, 2], R[1, 1]))
        psi = 0.0
    else:
        phi = float(np.arctan2(R[2, 0], R[1, 0]))
        psi = float(np.arctan2(R[0, 2], -R[0, 1]))
    return phi, theta, psi


def so3_log(R: np.ndarray) -> np.ndarray:
    """Logarithm map SO(3) -> so(3) returned as skew-symmetric 3x3 matrix."""
    cos_angle = np.clip((np.trace(R) - 1.0) * 0.5, -1.0, 1.0)
    theta = np.arccos(cos_angle)
    if theta < 1e-8:
        return 0.5 * (R - R.T)
    if np.pi - theta < 1e-5:
        # Near cut locus: extract axis from symmetric part (R + I)/2
        M = 0.5 * (R + np.eye(3))
        idx = int(np.argmax(np.diag(M)))
        axis = M[:, idx]
        n = np.linalg.norm(axis)
        axis = axis / (n if n > 1e-12 else 1.0)
        return np.pi * skew(axis)
    return (theta / (2.0 * np.sin(theta))) * (R - R.T)


def skew(w: np.ndarray) -> np.ndarray:
    return np.array([[0.0, -w[2], w[1]],
                     [w[2], 0.0, -w[0]],
                     [-w[1], w[0], 0.0]], dtype=np.float64)


def se3_inverse(R: np.ndarray, t: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Inverse of T = (R, t) in SE(3): (R^T, -R^T t)."""
    Rt = R.swapaxes(-1, -2)
    return Rt, -np.einsum("...ij,...j->...i", Rt, t)


def se3_compose(R1: np.ndarray, t1: np.ndarray, R2: np.ndarray, t2: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Composition T1 T2 = (R1 R2, R1 t2 + t1)."""
    return R1 @ R2, R1 @ t2 + t1


def se3_relative(R_i: np.ndarray, t_i: np.ndarray, R_j: np.ndarray, t_j: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Left-invariant relative frame T_ij = T_i^{-1} T_j."""
    Ri_T = R_i.T
    return Ri_T @ R_j, Ri_T @ (t_j - t_i)


def se3_matrix(R: np.ndarray, t: np.ndarray) -> np.ndarray:
    M = np.eye(4, dtype=np.float64)
    M[:3, :3] = R
    M[:3, 3] = t
    return M


def se3_log_norm(M: np.ndarray) -> float:
    """
    Geodesic deviation norm from identity I_{SE(3)} combining ||log(R)||_F / sqrt(2)
    and translation norm ||t||_2.
    """
    R = M[:3, :3]
    t = M[:3, 3]
    rot_norm = np.linalg.norm(so3_log(R), ord="fro") / np.sqrt(2.0)
    trans_norm = np.linalg.norm(t)
    return float(np.sqrt(rot_norm**2 + trans_norm**2))


def in_omega_mask(phi: np.ndarray, psi: np.ndarray, margin: float = 0.0) -> np.ndarray:
    """
    Check membership of toroidal pairs (phi, psi) in the compact admissible subset Omega.
    Each basin is an axis-aligned ellipse on T^2 with wrapped geodesic angular differences.
    """
    phi = np.asarray(phi, dtype=np.float64)
    psi = np.asarray(psi, dtype=np.float64)
    inside = np.zeros(phi.shape, dtype=bool)
    for c_phi, c_psi, h_phi, h_psi, _, _ in OMEGA_BASINS:
        d_phi = wrap_angle(phi - c_phi) / (h_phi + margin)
        d_psi = wrap_angle(psi - c_psi) / (h_psi + margin)
        inside |= (d_phi**2 + d_psi**2) <= 1.0
    return inside


def pairwise_distance_matrix(t: np.ndarray) -> np.ndarray:
    diff = t[:, None, :] - t[None, :, :]
    return np.linalg.norm(diff, axis=-1)


def radius_of_gyration(t: np.ndarray) -> float:
    centered = t - t.mean(axis=0, keepdims=True)
    return float(np.sqrt(np.mean(np.sum(centered**2, axis=-1))))


def signed_dihedral_angles(t: np.ndarray) -> np.ndarray:
    """
    Compute signed dihedral angles across consecutive quadruples (t_i, t_{i+1}, t_{i+2}, t_{i+3}).
    Pseudoscalar invariant: negates under improper orthogonal reflections P in O(3)\\SO(3).
    """
    b0 = t[1:-2] - t[:-3]
    b1 = t[2:-1] - t[1:-2]
    b2 = t[3:] - t[2:-1]
    n1 = np.cross(b0, b1)
    n2 = np.cross(b1, b2)
    b1_norm = np.linalg.norm(b1, axis=-1, keepdims=True)
    b1_hat = b1 / np.maximum(b1_norm, 1e-12)
    x = np.sum(n1 * n2, axis=-1)
    y = np.sum(np.cross(n1, n2) * b1_hat, axis=-1)
    return np.arctan2(y, x)


def schoenberg_gram_check(D: np.ndarray, rank_tol: float = 1e-7) -> dict:
    """
    Verify Schoenberg's EDM_3 criterion: B = -1/2 J D^{o2} J >= 0 and rank(B) <= 3.
    """
    N = D.shape[0]
    J = np.eye(N) - np.ones((N, N)) / N
    B = -0.5 * J @ (D**2) @ J
    B = 0.5 * (B + B.T)
    eigvals = np.linalg.eigvalsh(B)[::-1]  # descending
    lmax = max(float(eigvals[0]), 1e-12)
    min_eig = float(eigvals[-1])
    fourth_ratio = float(abs(eigvals[3]) / lmax) if N >= 4 else 0.0
    is_edm3 = (min_eig >= -rank_tol * lmax) and (fourth_ratio <= rank_tol)
    return {
        "is_edm3": bool(is_edm3),
        "min_eig_ratio": float(min_eig / lmax),
        "fourth_eig_ratio": fourth_ratio,
        "top4_eigvals": eigvals[:4].tolist(),
    }


def kabsch_so3(P: np.ndarray, Q: np.ndarray) -> tuple[np.ndarray, np.ndarray, float]:
    """
    Proper orthogonal Procrustes alignment strictly over SE(3) (det(R) = +1).
    Finds R in SO(3), s in R^3 minimizing ||P R^T + s - Q||_F.
    Returns (R, s, rmsd).
    """
    p_mu = P.mean(axis=0)
    q_mu = Q.mean(axis=0)
    Pc = P - p_mu
    Qc = Q - q_mu
    H = Pc.T @ Qc
    U, _, Vt = np.linalg.svd(H)
    d = np.linalg.det(Vt.T @ U.T)
    D = np.diag([1.0, 1.0, 1.0 if d >= 0.0 else -1.0])
    R = Vt.T @ D @ U.T
    s = q_mu - R @ p_mu
    aligned = Pc @ R.T + q_mu
    rmsd = float(np.sqrt(np.mean(np.sum((aligned - Q)**2, axis=-1))))
    return R, s, rmsd


def fape_loss(
    R_pred: np.ndarray,
    t_pred: np.ndarray,
    R_true: np.ndarray,
    t_true: np.ndarray,
    d_clamp: float = 10.0,
) -> float:
    """
    Clamped Frame-Aligned Point Error (FAPE), strictly left-SE(3)-invariant
    and strictly sensitive to improper orthogonal reflections on non-coplanar point sets.
    """
    # Local coordinates of node j as seen from node i's frame: R_i^T (t_j - t_i)
    diff_p = t_pred[None, :, :] - t_pred[:, None, :]
    loc_p = np.einsum("ilk,ijl->ijk", R_pred, diff_p)  # R_i^T (t_j - t_i)

    diff_t = t_true[None, :, :] - t_true[:, None, :]
    loc_t = np.einsum("ilk,ijl->ijk", R_true, diff_t)

    err = np.linalg.norm(loc_p - loc_t, axis=-1)
    return float(np.mean(np.minimum(err, d_clamp)))


def verify_configuration(
    R: np.ndarray,
    t: np.ndarray,
    step_length: float = DEFAULT_STEP_LENGTH,
    bend_angle: float = DEFAULT_BEND_ANGLE,
    r_excl: float = 0.85,
    adj_skip: int = DEFAULT_ADJ_SKIP,
    dist_min: np.ndarray | None = None,
    dist_max: np.ndarray | None = None,
    dist_mask: np.ndarray | None = None,
    cycle_edges: np.ndarray | None = None,
    cycle_rel_R: np.ndarray | None = None,
    cycle_rel_t: np.ndarray | None = None,
    rg_max: float | None = None,
    eps_R: float = 1e-4,
    eps_ell: float = 1e-3,
    eps_ang: float = 1e-3,
    eps_excl: float = 1e-3,
    eps_dist: float = 1e-3,
    eps_hol: float = 1e-3,
) -> dict:
    """
    Deterministic verification oracle V_d(T, y) checking all feasibility axioms:
      1. Proper SO(3) frames: ||R_i^T R_i - I||_F <= eps_R and det(R_i) > 0
      2. Holonomic step lengths: | ||t_{i+1}-t_i|| - step_length | <= eps_ell
      3. Frame-step alignment and toroidal feasibility: (phi_i, psi_i) in Omega, theta_i ~ bend_angle
      4. Excluded-volume inequalities: ||t_i - t_j|| >= r_excl for |i - j| > adj_skip
      5. Partial distance intervals: d_min <= ||t_i - t_j|| <= d_max on observed mask
      6. Cycle holonomy identities: ||log(prod_{(u,v) in C} T_{uv})|| <= eps_hol
      7. Optional compactness: R_g <= rg_max
    """
    N = R.shape[0]
    I3 = np.eye(3)

    # 1. SO(3) checks
    orth_errs = np.array([np.linalg.norm(R[i].T @ R[i] - I3, ord="fro") for i in range(N)])
    dets = np.array([np.linalg.det(R[i]) for i in range(N)])
    ok_so3 = bool(np.max(orth_errs) <= eps_R and np.all(np.abs(dets - 1.0) <= eps_R))

    # 2. Step length norms
    step_vecs = t[1:] - t[:-1]
    step_norms = np.linalg.norm(step_vecs, axis=-1)
    step_errs = np.abs(step_norms - step_length)
    ok_steps = bool(np.max(step_errs) <= eps_ell)

    # 3. Toroidal angle recovery from relative frames T_{i, i+1}
    phis = np.zeros(N - 1, dtype=np.float64)
    psis = np.zeros(N - 1, dtype=np.float64)
    thetas = np.zeros(N - 1, dtype=np.float64)
    frame_step_errs = np.zeros(N - 1, dtype=np.float64)
    for i in range(N - 1):
        R_rel, t_rel = se3_relative(R[i], t[i], R[i + 1], t[i + 1])
        frame_step_errs[i] = np.linalg.norm(t_rel - np.array([step_length, 0.0, 0.0]))
        phi_i, theta_i, psi_i = extract_xzx_angles(R_rel)
        phis[i], thetas[i], psis[i] = phi_i, theta_i, psi_i

    ang_in_omega = in_omega_mask(phis, psis, margin=eps_ang)
    theta_err = float(np.max(np.abs(thetas - bend_angle)))
    ok_torus = bool(np.all(ang_in_omega) and theta_err <= eps_ang and np.max(frame_step_errs) <= eps_ell)

    # 4. Excluded volume
    D = pairwise_distance_matrix(t)
    idx_i, idx_j = np.triu_indices(N, k=adj_skip + 1)
    nonadj_dists = D[idx_i, idx_j]
    min_nonadj = float(np.min(nonadj_dists)) if len(nonadj_dists) > 0 else float("inf")
    ok_excl = bool(min_nonadj >= r_excl - eps_excl)

    # 5. Observed distance interval constraints
    max_dist_viol = 0.0
    ok_dist = True
    if dist_mask is not None and dist_min is not None and dist_max is not None:
        m = dist_mask.astype(bool)
        if np.any(m):
            under = np.maximum(0.0, dist_min[m] - D[m])
            over = np.maximum(0.0, D[m] - dist_max[m])
            max_dist_viol = float(np.max(np.maximum(under, over)))
            ok_dist = bool(max_dist_viol <= eps_dist)

    # 6. Fundamental cycle holonomy check: chain path i -> j followed by stored chord j -> i
    max_hol_err = 0.0
    ok_hol = True
    if cycle_edges is not None and len(cycle_edges) > 0:
        for c_idx in range(len(cycle_edges)):
            i_node, j_node = int(cycle_edges[c_idx, 0]), int(cycle_edges[c_idx, 1])
            if i_node > j_node:
                i_node, j_node = j_node, i_node
            acc = np.eye(4, dtype=np.float64)
            for k in range(i_node, j_node):
                Rk, tk = se3_relative(R[k], t[k], R[k + 1], t[k + 1])
                acc = acc @ se3_matrix(Rk, tk)
            # Closing edge j -> i supplied by constraint tensor
            if cycle_rel_R is not None and cycle_rel_t is not None:
                acc = acc @ se3_matrix(cycle_rel_R[c_idx], cycle_rel_t[c_idx])
            else:
                Rc, tc = se3_relative(R[j_node], t[j_node], R[i_node], t[i_node])
                acc = acc @ se3_matrix(Rc, tc)
            err = se3_log_norm(acc)
            if err > max_hol_err:
                max_hol_err = err
        ok_hol = bool(max_hol_err <= eps_hol)

    # 7. Compactness bound
    rg = radius_of_gyration(t)
    ok_rg = True if rg_max is None else bool(rg <= rg_max + eps_dist)

    valid = ok_so3 and ok_steps and ok_torus and ok_excl and ok_dist and ok_hol and ok_rg
    return {
        "valid": bool(valid),
        "checks": {
            "so3": ok_so3,
            "steps": ok_steps,
            "torus_omega": ok_torus,
            "excluded_volume": ok_excl,
            "distance_intervals": ok_dist,
            "cycle_holonomy": ok_hol,
            "compactness_rg": ok_rg,
        },
        "metrics": {
            "max_orth_err": float(np.max(orth_errs)),
            "det_min": float(np.min(dets)),
            "det_max": float(np.max(dets)),
            "max_step_err": float(np.max(step_errs)),
            "max_frame_step_err": float(np.max(frame_step_errs)),
            "max_theta_err": theta_err,
            "frac_in_omega": float(np.mean(ang_in_omega)),
            "min_nonadj_dist": min_nonadj,
            "max_dist_viol": max_dist_viol,
            "max_holonomy_err": max_hol_err,
            "rg": rg,
        },
    }


def kish_ess(weights: np.ndarray) -> float:
    """Kish's effective sample size: (sum w)^2 / sum(w^2)."""
    w = np.asarray(weights, dtype=np.float64)
    denom = float(np.sum(w**2))
    if denom <= 0.0:
        return 0.0
    return float((np.sum(w) ** 2) / denom)
