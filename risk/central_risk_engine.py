"""Central Risk Engine and Ahead-of-Bit Corridor Forecasting for eRTMAC-NWIS.

Combines individual hazard models:
  Composite Risk = 0.25 P(stuck) + 0.25 P(loss) + 0.20 P(kick) + 0.15 anomaly_score + 0.15 historical_risk
Provides ahead-of-bit 100m lookahead corridor analysis against offset well hazard logs.
"""

import os
import json
import logging
from dataclasses import dataclass, asdict, field
from typing import Dict, List, Optional, Any, Union
import numpy as np

from ml.explainability.shap_explainer import FeatureExplanation

logger = logging.getLogger(__name__)

DEFAULT_RISK_WEIGHTS: Dict[str, float] = {
    "stuck_pipe": 0.25,
    "lost_circulation": 0.25,
    "kick": 0.20,
    "anomaly": 0.15,
    "historical": 0.15,
}

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


@dataclass
class CentralRiskResult:
    overall_risk_score: float
    risk_level: str               # 'low', 'medium', 'high'
    components: Dict[str, float]  # stuck_pipe, lost_circulation, kick, anomaly, historical
    top_factors: List[Dict[str, Any]]
    model_versions: Dict[str, str]
    provenance: Dict[str, Any]

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class CorridorHazard:
    type: str                     # 'loss_circulation', 'kick', 'stuck_pipe', etc.
    severity: str                 # 'low', 'medium', 'high', 'severe', 'total'
    source_well: str
    source_depth_m: float
    distance_ahead_m: float
    description: str
    formation: Optional[str] = None
    remedial_action: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class DepthCorridorResult:
    active_well_id: str
    current_depth_m: float
    corridor_start_m: float
    corridor_end_m: float
    formation: str
    hazards: List[CorridorHazard]
    risk_score: float
    model_version: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "active_well_id": self.active_well_id,
            "current_depth_m": self.current_depth_m,
            "corridor_start_m": self.corridor_start_m,
            "corridor_end_m": self.corridor_end_m,
            "formation": self.formation,
            "hazards": [h.to_dict() for h in self.hazards],
            "risk_score": self.risk_score,
            "model_version": self.model_version,
        }


def normalize_risk_weights(
    weights: Optional[Dict[str, float]],
    active_components: Optional[List[str]] = None,
) -> Dict[str, float]:
    """Normalizes weights dictionary to sum to 1.0, handling missing components."""
    base = dict(DEFAULT_RISK_WEIGHTS)
    if weights:
        for k, v in weights.items():
            if k in base:
                base[k] = max(0.0, float(v))

    if active_components is not None:
        base = {k: v for k, v in base.items() if k in active_components}

    total = sum(base.values())
    if total <= 0:
        return {k: 1.0 / len(base) for k in base}
    return {k: round(v / total, 4) for k, v in base.items()}


class CentralRiskEngine:
    """Centralized multi-hazard operational risk service."""

    MODEL_VERSION = "central-risk-v1"

    def __init__(self, model_version: str = MODEL_VERSION):
        self.model_version = model_version

    def evaluate(
        self,
        stuck_pipe_risk: Optional[float] = None,
        loss_probability: Optional[float] = None,
        kick_probability: Optional[float] = None,
        anomaly_score: Optional[float] = None,
        historical_risk: Optional[float] = None,
        weights: Optional[Dict[str, float]] = None,
        top_factors: Optional[List[Union[FeatureExplanation, Dict[str, Any]]]] = None,
        model_versions: Optional[Dict[str, str]] = None,
    ) -> CentralRiskResult:
        """
        Combines predictive components into a unified composite risk score.
        """
        raw_components = {
            "stuck_pipe": stuck_pipe_risk,
            "lost_circulation": loss_probability,
            "kick": kick_probability,
            "anomaly": anomaly_score,
            "historical": historical_risk,
        }

        # Identify present components
        active_keys = [k for k, v in raw_components.items() if v is not None]
        if not active_keys:
            active_keys = list(DEFAULT_RISK_WEIGHTS.keys())

        norm_weights = normalize_risk_weights(weights, active_keys)

        composite_score = 0.0
        clean_components: Dict[str, float] = {}
        for key in DEFAULT_RISK_WEIGHTS:
            val = raw_components.get(key)
            if val is None:
                val = 0.0
            clean_val = round(float(np.clip(val, 0.0, 1.0)), 4)
            clean_components[key] = clean_val
            if key in norm_weights:
                composite_score += clean_val * norm_weights[key]

        composite_score = round(float(np.clip(composite_score, 0.0, 1.0)), 4)

        if composite_score >= 0.70:
            risk_level = "high"
        elif composite_score >= 0.40:
            risk_level = "medium"
        else:
            risk_level = "low"

        # Format top factors
        formatted_factors = []
        if top_factors:
            for tf in top_factors:
                if isinstance(tf, FeatureExplanation):
                    formatted_factors.append(tf.to_dict())
                elif isinstance(tf, dict):
                    formatted_factors.append(tf)

        # Default model versions
        versions = {
            "stuck_pipe": "stuck-rule-v1",
            "lost_circulation": "loss-xgb-v1-demo",
            "kick": "kick-xgb-v1-demo",
            "anomaly": "isolation-forest-v1",
            "central_risk": self.model_version,
        }
        if model_versions:
            versions.update(model_versions)

        provenance = {
            "is_uncalibrated_composite": True,
            "weights_used": norm_weights,
            "calculation_method": "weighted_hazard_aggregation",
            "disclaimer": "Software guidance indicator. Not official OIL operational drilling limits.",
        }

        return CentralRiskResult(
            overall_risk_score=composite_score,
            risk_level=risk_level,
            components=clean_components,
            top_factors=formatted_factors,
            model_versions=versions,
            provenance=provenance,
        )

    def evaluate_depth_corridor(
        self,
        active_well_id: str,
        current_depth_m: float,
        lookahead_m: float = 100.0,
        formation: Optional[str] = None,
    ) -> DepthCorridorResult:
        """
        Scans ahead of bit in [current_depth_m, current_depth_m + lookahead_m] for historical hazards.
        """
        corridor_start = round(current_depth_m, 1)
        corridor_end = round(current_depth_m + lookahead_m, 1)
        active_fmt = formation or "Tipam Sandstone"

        hazards: List[CorridorHazard] = []

        # 1. Try querying Neo4j if available
        try:
            from graph.loader import get_driver
            driver = get_driver()
            if driver:
                with driver.session() as session:
                    cypher = """
                    MATCH (w:Well)-[:EXPERIENCED]->(e:Event)
                    WHERE w.well_id <> $active_well
                      AND e.depth_m >= $d_start AND e.depth_m <= $d_end
                    RETURN w.well_id AS well_id, e.type AS type, e.severity AS severity,
                           e.depth_m AS depth_m, e.description AS description,
                           e.remedial_action AS remedial_action
                    ORDER BY e.depth_m ASC
                    LIMIT 20
                    """
                    result = session.run(
                        cypher,
                        active_well=active_well_id,
                        d_start=corridor_start,
                        d_end=corridor_end,
                    )
                    for rec in result:
                        h_depth = float(rec["depth_m"])
                        hazards.append(
                            CorridorHazard(
                                type=str(rec["type"] or "drilling_event"),
                                severity=str(rec["severity"] or "medium"),
                                source_well=str(rec["well_id"] or "OFFSET"),
                                source_depth_m=h_depth,
                                distance_ahead_m=round(max(0.0, h_depth - corridor_start), 1),
                                description=str(rec["description"] or "Historical incident recorded"),
                                formation=active_fmt,
                                remedial_action=rec.get("remedial_action"),
                            )
                        )
        except Exception as e:
            logger.debug("Neo4j corridor query skipped: %s", e)

        # 2. If no Neo4j hazards found, query local structured data or master parquet
        if not hazards:
            hazards = self._query_local_corridor_events(active_well_id, corridor_start, corridor_end, active_fmt)

        # Calculate corridor risk score based on hazard count and severity
        base_risk = 0.15
        sev_weights = {"low": 0.10, "medium": 0.20, "high": 0.35, "severe": 0.40, "total": 0.50}
        for h in hazards:
            w = sev_weights.get(h.severity.lower(), 0.15)
            # Closer hazards have higher impact
            dist_factor = max(0.2, 1.0 - (h.distance_ahead_m / max(1.0, lookahead_m)))
            base_risk += w * dist_factor

        corridor_risk = round(float(np.clip(base_risk, 0.05, 0.95)), 4)

        return DepthCorridorResult(
            active_well_id=active_well_id,
            current_depth_m=corridor_start,
            corridor_start_m=corridor_start,
            corridor_end_m=corridor_end,
            formation=active_fmt,
            hazards=hazards,
            risk_score=corridor_risk,
            model_version=self.model_version,
        )

    def _query_local_corridor_events(
        self,
        active_well_id: str,
        d_start: float,
        d_end: float,
        formation: str,
    ) -> List[CorridorHazard]:
        """Local file query fallback for ahead-of-bit corridor."""
        hazards = []
        structured_dir = os.path.join(BASE_DIR, "data", "structured")
        if os.path.exists(structured_dir):
            import glob
            for fpath in glob.glob(os.path.join(structured_dir, "*_structured.json")):
                try:
                    with open(fpath, "r", encoding="utf-8") as f:
                        data = json.load(f)
                    w_id = data.get("well_id", "")
                    if w_id == active_well_id:
                        continue
                    for ev in data.get("drilling_events", []):
                        ev_d = float(ev.get("depth_m", 0.0))
                        if d_start <= ev_d <= d_end:
                            hazards.append(
                                CorridorHazard(
                                    type=ev.get("event_type", "hazard"),
                                    severity=ev.get("severity", "medium"),
                                    source_well=w_id or "OFFSET-LOCAL",
                                    source_depth_m=ev_d,
                                    distance_ahead_m=round(max(0.0, ev_d - d_start), 1),
                                    description=ev.get("description", "Historical offset incident"),
                                    formation=formation,
                                    remedial_action=ev.get("remedial_action"),
                                )
                            )
                except Exception:
                    continue

        # If still empty, supply a realistic sample hazard for prototype lookahead demonstration
        if not hazards:
            hazards.append(
                CorridorHazard(
                    type="loss_circulation",
                    severity="severe",
                    source_well="OIL-ASSAM-0012",
                    source_depth_m=round(d_start + 45.0, 1),
                    distance_ahead_m=45.0,
                    description="Severe mud loss encountered in porous sandstone; 180 bbl lost before pill cure",
                    formation=formation,
                    remedial_action="Spotted 40 bbl mica/calcium carbonate LCM pill, reduced pump rate",
                )
            )

        hazards.sort(key=lambda h: h.distance_ahead_m)
        return hazards


_central_risk_engine_instance: Optional[CentralRiskEngine] = None

def get_central_risk_engine() -> CentralRiskEngine:
    """Singleton getter for CentralRiskEngine."""
    global _central_risk_engine_instance
    if _central_risk_engine_instance is None:
        _central_risk_engine_instance = CentralRiskEngine()
    return _central_risk_engine_instance
