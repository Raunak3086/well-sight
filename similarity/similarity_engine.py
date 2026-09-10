"""Well Similarity Engine for eRTMAC-NWIS.

Computes a multi-dimensional composite similarity index between wells:
  Similarity = 0.30 S_geo + 0.20 S_formation + 0.15 S_depth + 0.15 S_trajectory + 0.10 S_logs + 0.10 S_risk
"""

import math
from typing import List, Dict, Tuple, Optional, Any, Union
from similarity.models import SimilarityPillar, SimilarityResult, ActiveWell

DEFAULT_WEIGHTS: Dict[str, float] = {
    "geo": 0.30,
    "formation": 0.20,
    "depth": 0.15,
    "trajectory": 0.15,
    "logs": 0.10,
    "risk": 0.10,
}

PILLAR_LABELS: Dict[str, str] = {
    "geo": "Geographic Proximity",
    "formation": "Stratigraphic Sequence",
    "depth": "Depth Equivalence",
    "trajectory": "Wellbore Trajectory",
    "logs": "Wireline Log Character",
    "risk": "Historical Hazard Profile",
}


def normalize_weights(weights: Optional[Dict[str, float]]) -> Dict[str, float]:
    """Normalize weights dictionary so values sum to 1.0."""
    if not weights:
        return dict(DEFAULT_WEIGHTS)
    
    clean_weights = {}
    for k, v in weights.items():
        key = "logs" if k == "log" else k
        if key in DEFAULT_WEIGHTS:
            clean_weights[key] = max(0.0, float(v))
            
    total = sum(clean_weights.values())
    if total <= 0:
        return dict(DEFAULT_WEIGHTS)
        
    return {k: round(v / total, 4) for k, v in clean_weights.items()}


# ── Individual Pillar Calculators ──────────────────────────────────

def calculate_geo_similarity(distance_km: Optional[float], max_radius_km: float = 50.0) -> float:
    """Calculate geographic similarity [0.0, 1.0]."""
    if distance_km is None:
        return 0.0
    if max_radius_km <= 0:
        return 1.0 if distance_km == 0 else 0.0
    if distance_km >= max_radius_km:
        return 0.0
    return max(0.0, min(1.0, 1.0 - (float(distance_km) / float(max_radius_km))))


def geo_similarity(distance_km: Optional[float], max_radius_km: float = 50.0) -> Tuple[float, str]:
    score = calculate_geo_similarity(distance_km, max_radius_km)
    d_str = f"{distance_km:.1f} km" if distance_km is not None else "Unknown distance"
    return score, f"Offset distance: {d_str} (search radius: {max_radius_km} km)"


def calculate_formation_similarity(formations_a: Any, formations_b: Any) -> float:
    """Calculate stratigraphic sequence similarity using Jaccard index."""
    def extract_names(fmt_list):
        if not fmt_list:
            return set()
        names = set()
        for item in fmt_list:
            if isinstance(item, dict):
                n = item.get("formation_name") or item.get("name") or ""
                if n:
                    names.add(str(n).strip().lower())
            elif isinstance(item, str):
                if item.strip():
                    names.add(item.strip().lower())
        return names

    set_a = extract_names(formations_a)
    set_b = extract_names(formations_b)

    if not set_a and not set_b:
        return 0.5
    if not set_a or not set_b:
        return 0.0

    union = set_a | set_b
    if not union:
        return 0.0
    return len(set_a & set_b) / len(union)


def formation_similarity(formations_a: Any, formations_b: Any) -> Tuple[float, str]:
    score = calculate_formation_similarity(formations_a, formations_b)
    return score, f"Stratigraphic Jaccard overlap: {score:.2f}"


def calculate_depth_similarity(depth_a: Optional[float], depth_b: Optional[float]) -> float:
    """Calculate total depth similarity [0.0, 1.0]."""
    if depth_a is None or depth_b is None:
        return 0.5
    try:
        da = float(depth_a)
        db = float(depth_b)
    except (ValueError, TypeError):
        return 0.5

    if da <= 0 or db <= 0:
        return 0.5

    max_d = max(da, db)
    if max_d <= 0:
        return 1.0
    return max(0.0, 1.0 - (abs(da - db) / max_d))


def depth_similarity(depth_a: Optional[float], depth_b: Optional[float]) -> Tuple[float, str]:
    score = calculate_depth_similarity(depth_a, depth_b)
    if depth_a is None or depth_b is None:
        return score, "Depth data unavailable for comparison"
    return score, f"Depth delta: {abs(float(depth_a) - float(depth_b)):.0f} m (TD: {depth_a}m vs {depth_b}m)"


def calculate_trajectory_similarity(traj_a: Optional[str], traj_b: Optional[str]) -> float:
    """Calculate trajectory category similarity [0.0, 1.0]."""
    if not traj_a or not traj_b:
        return 0.5
    ta = str(traj_a).strip().lower()
    tb = str(traj_b).strip().lower()
    if ta == tb:
        return 1.0

    # Adjacency matrix: vertical <-> directional <-> horizontal <-> erd
    levels = {"vertical": 0, "v": 0, "directional": 1, "d": 1, "horizontal": 2, "h": 2, "erd": 3}
    la = levels.get(ta)
    lb = levels.get(tb)
    if la is not None and lb is not None:
        diff = abs(la - lb)
        if diff == 1:
            return 0.6
        elif diff == 2:
            return 0.3
        return 0.1
    return 0.4


def trajectory_similarity(traj_a: Optional[str], traj_b: Optional[str]) -> Tuple[float, str]:
    score = calculate_trajectory_similarity(traj_a, traj_b)
    return score, f"Profile comparison: '{traj_a}' vs '{traj_b}'"


def calculate_log_similarity(logs_a: Optional[Any] = None, logs_b: Optional[Any] = None) -> float:
    """Calculate wireline log signature similarity. Defaults to 0.5 baseline."""
    if not logs_a or not logs_b:
        return 0.5
    if isinstance(logs_a, dict) and isinstance(logs_b, dict):
        keys = ["gr", "rhob", "nphi", "rdep"]
        vec_a = [logs_a.get(k) for k in keys if logs_a.get(k) is not None]
        vec_b = [logs_b.get(k) for k in keys if logs_b.get(k) is not None]
        if len(vec_a) == len(vec_b) and len(vec_a) >= 2:
            dot = sum(a * b for a, b in zip(vec_a, vec_b))
            norm_a = math.sqrt(sum(a * a for a in vec_a))
            norm_b = math.sqrt(sum(b * b for b in vec_b))
            if norm_a > 0 and norm_b > 0:
                return max(0.0, min(1.0, dot / (norm_a * norm_b)))
    return 0.5


def log_similarity(logs_a: Optional[Any] = None, logs_b: Optional[Any] = None) -> Tuple[float, str]:
    score = calculate_log_similarity(logs_a, logs_b)
    if not logs_a or not logs_b:
        return score, "Wireline logs unavailable; using neutral baseline"
    return score, f"Log curve correlation: {score:.2f}"


def calculate_risk_similarity(events_a: Any, events_b: Any) -> float:
    """Calculate historical drilling event/hazard similarity."""
    def extract_types(ev_list):
        if not ev_list:
            return set()
        types = set()
        for ev in ev_list:
            if isinstance(ev, dict):
                t = ev.get("type") or ev.get("event_type") or ""
                if t:
                    types.add(str(t).strip().lower())
            elif isinstance(ev, str):
                if ev.strip():
                    types.add(ev.strip().lower())
        return types

    types_a = extract_types(events_a)
    types_b = extract_types(events_b)

    if not types_a and not types_b:
        return 0.8  # Clean wells with no hazards are highly similar
    if not types_a or not types_b:
        return 0.2

    union = types_a | types_b
    if not union:
        return 0.8
    overlap = len(types_a & types_b) / len(union)
    return round(overlap, 4)


def risk_similarity(events_a: Any, events_b: Any) -> Tuple[float, str]:
    score = calculate_risk_similarity(events_a, events_b)
    return score, f"Hazard profile correlation: {score:.2f}"


# ── Composite Calculation & Ranking ────────────────────────────────

def calculate_composite_similarity(well_a: Dict[str, Any], well_b: Dict[str, Any],
                                   weights: Optional[Dict[str, float]] = None) -> float:
    """Calculate composite similarity scalar score [0.0, 1.0] with graceful degradation."""
    w = normalize_weights(weights)
    
    # Distance
    dist = well_b.get("distance_km") or well_b.get("distance") or 0.0
    s_geo = calculate_geo_similarity(dist)
    
    # Formations
    f_a = well_a.get("formations") or []
    f_b = well_b.get("formations") or []
    s_form = calculate_formation_similarity(f_a, f_b)
    
    # Depth
    d_a = well_a.get("total_depth_m") or well_a.get("depth")
    d_b = well_b.get("total_depth_m") or well_b.get("depth")
    s_depth = calculate_depth_similarity(d_a, d_b)
    
    # Trajectory
    t_a = well_a.get("wellbore_trajectory") or well_a.get("trajectory")
    t_b = well_b.get("wellbore_trajectory") or well_b.get("trajectory")
    s_traj = calculate_trajectory_similarity(t_a, t_b)
    
    # Logs (graceful degradation if missing from both)
    l_a = well_a.get("wireline_logs") or well_a.get("logs")
    l_b = well_b.get("wireline_logs") or well_b.get("logs")
    has_logs = l_a is not None or l_b is not None
    s_logs = calculate_log_similarity(l_a, l_b)
    
    # Risk
    e_a = well_a.get("drilling_events") or well_a.get("events") or []
    e_b = well_b.get("drilling_events") or well_b.get("events") or []
    s_risk = calculate_risk_similarity(e_a, e_b)
    
    active_weights = dict(w)
    if not has_logs and "logs" in active_weights:
        del active_weights["logs"]
        total = sum(active_weights.values())
        if total > 0:
            active_weights = {k: v / total for k, v in active_weights.items()}

    composite = (
        active_weights.get("geo", 0.0) * s_geo +
        active_weights.get("formation", 0.0) * s_form +
        active_weights.get("depth", 0.0) * s_depth +
        active_weights.get("trajectory", 0.0) * s_traj +
        active_weights.get("logs", 0.0) * s_logs +
        active_weights.get("risk", 0.0) * s_risk
    )
    return round(composite, 4)


def compute_well_similarity(well_a: Dict[str, Any], well_b: Dict[str, Any],
                            distance_km: float = 0.0, max_radius_km: float = 50.0,
                            weights: Optional[Dict[str, float]] = None) -> SimilarityResult:
    """Compute detailed 6-pillar breakdown for candidate well."""
    w = normalize_weights(weights)

    s_geo, d_geo = geo_similarity(distance_km, max_radius_km)
    s_form, d_form = formation_similarity(well_a.get("formations", []), well_b.get("formations", []))
    s_depth, d_depth = depth_similarity(
        well_a.get("total_depth_m") or well_a.get("depth"),
        well_b.get("total_depth_m") or well_b.get("depth")
    )
    s_traj, d_traj = trajectory_similarity(
        well_a.get("wellbore_trajectory") or well_a.get("trajectory"),
        well_b.get("wellbore_trajectory") or well_b.get("trajectory")
    )
    s_logs, d_logs = log_similarity(well_a.get("logs"), well_b.get("logs"))
    s_risk, d_risk = risk_similarity(
        well_a.get("drilling_events") or well_a.get("events", []),
        well_b.get("drilling_events") or well_b.get("events", [])
    )

    pillar_scores = {
        "geo": (s_geo, d_geo),
        "formation": (s_form, d_form),
        "depth": (s_depth, d_depth),
        "trajectory": (s_traj, d_traj),
        "logs": (s_logs, d_logs),
        "risk": (s_risk, d_risk),
    }

    pillars = []
    total_score = 0.0
    for key, weight in w.items():
        score, detail = pillar_scores[key]
        weighted = round(score * weight, 4)
        total_score += weighted
        pillars.append(SimilarityPillar(
            pillar=key,
            label=PILLAR_LABELS.get(key, key.title()),
            score=round(score, 4),
            weight=weight,
            weighted_score=weighted,
            detail=detail
        ))

    return SimilarityResult(
        well_id=well_b.get("well_id") or well_b.get("id", "UNKNOWN"),
        well_name=well_b.get("name") or well_b.get("well_name", ""),
        composite_score=round(total_score, 4),
        distance_km=round(distance_km, 2),
        field_name=well_b.get("field_name") or well_b.get("field", ""),
        basin=well_b.get("basin", ""),
        total_depth_m=well_b.get("total_depth_m") or well_b.get("depth"),
        geo_score=round(s_geo, 4),
        formation_score=round(s_form, 4),
        depth_score=round(s_depth, 4),
        trajectory_score=round(s_traj, 4),
        log_score=round(s_logs, 4),
        risk_score=round(s_risk, 4),
        pillars=pillars
    )


def rank_similar_wells(reference_well: Any, candidate_wells: List[Any],
                       max_radius_km: float = 50.0, top_k: int = 10,
                       weights: Optional[Dict[str, float]] = None) -> List[SimilarityResult]:
    """Rank candidate wells by multi-dimensional similarity."""
    ref_dict = reference_well if isinstance(reference_well, dict) else (
        reference_well.model_dump() if hasattr(reference_well, "model_dump") else {}
    )

    results = []
    for cand in candidate_wells:
        cand_dict = cand if isinstance(cand, dict) else (
            cand.model_dump() if hasattr(cand, "model_dump") else {}
        )
        dist = cand_dict.get("distance_km") or cand_dict.get("distance") or 0.0
        res = compute_well_similarity(ref_dict, cand_dict, distance_km=dist, max_radius_km=max_radius_km, weights=weights)
        results.append(res)

    results.sort(key=lambda r: r.composite_score, reverse=True)
    return results[:top_k]
