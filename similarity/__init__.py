"""Well Similarity Engine package."""

from similarity.models import (
    SimilarityPillar,
    SimilarityResult,
    SimilarityRequest,
    SimilarityResponse,
    ActiveWell,
)
from similarity.similarity_engine import (
    DEFAULT_WEIGHTS,
    PILLAR_LABELS,
    normalize_weights,
    calculate_geo_similarity,
    calculate_formation_similarity,
    calculate_depth_similarity,
    calculate_trajectory_similarity,
    calculate_log_similarity,
    calculate_risk_similarity,
    calculate_composite_similarity,
    compute_well_similarity,
    rank_similar_wells,
)

__all__ = [
    "SimilarityPillar",
    "SimilarityResult",
    "SimilarityRequest",
    "SimilarityResponse",
    "ActiveWell",
    "DEFAULT_WEIGHTS",
    "PILLAR_LABELS",
    "normalize_weights",
    "calculate_geo_similarity",
    "calculate_formation_similarity",
    "calculate_depth_similarity",
    "calculate_trajectory_similarity",
    "calculate_log_similarity",
    "calculate_risk_similarity",
    "calculate_composite_similarity",
    "compute_well_similarity",
    "rank_similar_wells",
]
