"""Pydantic models for the Well Similarity Engine."""

from typing import List, Dict, Optional, Any
from pydantic import BaseModel, ConfigDict, Field


class SimilarityPillar(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="allow")
    pillar: str               # "geo", "formation", "depth", "trajectory", "logs", "risk"
    label: str                # e.g. "Geographic Proximity"
    score: float              # [0.0, 1.0]
    weight: float             # e.g. 0.30
    weighted_score: float     # score * weight
    detail: str = ""          # human-readable explanation


class SimilarityResult(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="allow")
    well_id: str
    well_name: str = ""
    composite_score: float = 0.0    # [0.0, 1.0]
    distance_km: float = 0.0
    field_name: str = ""
    basin: str = ""
    total_depth_m: Optional[float] = None
    geo_score: Optional[float] = None
    formation_score: Optional[float] = None
    depth_score: Optional[float] = None
    trajectory_score: Optional[float] = None
    log_score: Optional[float] = None
    risk_score: Optional[float] = None
    pillars: List[SimilarityPillar] = Field(default_factory=list)


class SimilarityRequest(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="allow")
    reference_well_id: Optional[str] = None
    active_well: Optional[Any] = None
    radius_km: float = 50.0
    top_k: int = 10
    weights: Optional[Dict[str, float]] = None


class SimilarityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="allow")
    reference_well_id: str = ""
    reference_well_name: str = ""
    total_candidates: int = 0
    weights_used: Dict[str, float] = Field(default_factory=dict)
    results: List[SimilarityResult] = Field(default_factory=list)


class ActiveWell(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="allow")
    well_id: str
    name: str = ""
    lat: float
    lon: float
    basin: str = ""
    field: str = ""
    status: str = "historical"
    total_depth_m: Optional[float] = None
    wellbore_trajectory: Optional[str] = None
    depth: Optional[float] = None
    formations: List[str] = Field(default_factory=list)
    trajectory: Optional[str] = None
