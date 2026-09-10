"""
SIH 2026 Presentation & Jury Demo State Machine
=================================================
Deterministic 10-state demo workflow guiding the Smart India Hackathon jury presentation
for Problem Statement 26121 (Oil India Limited - eRTMAC-NWIS).

Operational Flow:
IDLE -> WELL_SELECTED -> SIMILAR_WELLS_LOADED -> REPLAY_STARTED ->
CORRIDOR_UPCOMING -> CORRIDOR_ACTIVE -> RISK_EXPLAINED -> EVIDENCE_VIEWED ->
RECOMMENDATION_DISPLAYED -> ACTION_ACKNOWLEDGED -> COMPLETED

Safety Guarantee:
autonomous_action_permitted is strictly False at all stages.
All outputs carry explicit provenance and decision-support disclaimers.
"""
from __future__ import annotations

from enum import Enum
from typing import Dict, Any, List, Optional
import datetime
from pydantic import BaseModel, Field


class DemoStateEnum(str, Enum):
    IDLE = "IDLE"
    WELL_SELECTED = "WELL_SELECTED"
    SIMILAR_WELLS_LOADED = "SIMILAR_WELLS_LOADED"
    REPLAY_STARTED = "REPLAY_STARTED"
    CORRIDOR_UPCOMING = "CORRIDOR_UPCOMING"
    CORRIDOR_ACTIVE = "CORRIDOR_ACTIVE"
    RISK_EXPLAINED = "RISK_EXPLAINED"
    EVIDENCE_VIEWED = "EVIDENCE_VIEWED"
    RECOMMENDATION_DISPLAYED = "RECOMMENDATION_DISPLAYED"
    ACTION_ACKNOWLEDGED = "ACTION_ACKNOWLEDGED"
    COMPLETED = "COMPLETED"


class DemoStateResponse(BaseModel):
    current_step: int = Field(default=0, ge=0, le=10)
    total_steps: int = 10
    state: DemoStateEnum = DemoStateEnum.IDLE
    title: str
    description: str
    well_id: str = "OIL-ASSAM-0012"
    depth_m: float = 2850.0
    formation: str = "Tipam Sandstone"
    basin: str = "Upper Assam"
    timestamp: str
    labels: List[str] = Field(default_factory=lambda: [
        "[SYNTHETIC DEMO DATA]",
        "[HISTORICAL VOLVE REPLAY]",
        "[DECISION SUPPORT ONLY]"
    ])
    autonomous_action_permitted: bool = False
    payload: Dict[str, Any] = Field(default_factory=dict)
    history: List[Dict[str, Any]] = Field(default_factory=list)


STEP_METADATA = [
    {
        "step": 0,
        "state": DemoStateEnum.IDLE,
        "title": "System Standby & Ready",
        "description": "eRTMAC-NWIS platform initialized. Awaiting active drilling well selection in Upper Assam basin.",
        "depth_m": 2750.0,
    },
    {
        "step": 1,
        "state": DemoStateEnum.WELL_SELECTED,
        "title": "Active Well Context Loaded",
        "description": "Active well OIL-ASSAM-0012 connected. Formation: Tipam Sandstone, target depth 3,200m, basin Upper Assam.",
        "depth_m": 2780.0,
    },
    {
        "step": 2,
        "state": DemoStateEnum.SIMILAR_WELLS_LOADED,
        "title": "6-Pillar Offset Well Similarity",
        "description": "Multi-dimensional similarity engine discovered top 5 offset wells (OIL-ASSAM-0004, 0007, 0003, 0009, 0002).",
        "depth_m": 2800.0,
    },
    {
        "step": 3,
        "state": DemoStateEnum.REPLAY_STARTED,
        "title": "High-Frequency Telemetry Replay @ 5x",
        "description": "Historical Volve drilling telemetry stream initialized with dual-timestamp preservation and is_replay=True.",
        "depth_m": 2820.0,
    },
    {
        "step": 4,
        "state": DemoStateEnum.CORRIDOR_UPCOMING,
        "title": "Ahead-of-Bit Corridor Warning (100m Lookahead)",
        "description": "Corridor scanner flags upcoming kick and lost circulation hazard interval between 2840m and 2865m.",
        "depth_m": 2835.0,
    },
    {
        "step": 5,
        "state": DemoStateEnum.CORRIDOR_ACTIVE,
        "title": "Active Hazard Corridor Reached",
        "description": "Bit reaches 2850m in Tipam Sandstone. Real-time telemetry detects +5% pit gain and gas influx (corridor ACTIVE).",
        "depth_m": 2850.0,
    },
    {
        "step": 6,
        "state": DemoStateEnum.RISK_EXPLAINED,
        "title": "Central Risk & SHAP Feature Attribution",
        "description": "Composite risk escalates to 0.76 (Critical). Explainability engine pinpoints flow differential and offset kick proximity.",
        "depth_m": 2850.0,
    },
    {
        "step": 7,
        "state": DemoStateEnum.EVIDENCE_VIEWED,
        "title": "Empirical Offset DDR Case Retrieval",
        "description": "GraphRAG & BM25 retrieve documented historical kick at 2852m in OIL-ASSAM-0004 with exact report citation.",
        "depth_m": 2850.0,
    },
    {
        "step": 8,
        "state": DemoStateEnum.RECOMMENDATION_DISPLAYED,
        "title": "Multi-Tier Grounded Recommendations",
        "description": "Categorized guidance generated across Historical DDR Evidence, Engineering SOP (API RP 59), and ML Predictive Guidance.",
        "depth_m": 2850.0,
    },
    {
        "step": 9,
        "state": DemoStateEnum.ACTION_ACKNOWLEDGED,
        "title": "Decision-Support Action Acknowledged",
        "description": "Drilling supervisor reviewed guidance and executed SOP shut-in protocol. Autonomous rig control strictly disabled.",
        "depth_m": 2850.0,
    },
    {
        "step": 10,
        "state": DemoStateEnum.COMPLETED,
        "title": "Demonstration Scenario Completed",
        "description": "Full end-to-end operational story completed with complete audit trail and zero autonomous actuation.",
        "depth_m": 2850.0,
    },
]


def _build_step_payload(step: int) -> Dict[str, Any]:
    """Builds deterministic, realistic demo data for the SIH presentation scenario."""
    if step == 0:
        return {
            "status": "standby",
            "active_wells_count": 12,
            "connected_services": {
                "fastapi_backend": "online",
                "neo4j_graph": "connected",
                "faiss_bm25_rag": "indexed",
                "replay_engine": "ready",
            }
        }
    elif step == 1:
        return {
            "well_id": "OIL-ASSAM-0012",
            "name": "Nahorkatiya NK-12",
            "operator": "Oil India Limited (OIL)",
            "field": "Nahorkatiya",
            "basin": "Upper Assam",
            "formation": "Tipam Sandstone",
            "planned_td_m": 3200.0,
            "current_depth_m": 2780.0,
            "spud_date": "2026-08-15",
            "rig_id": "OIL-RIG-04",
        }
    elif step == 2:
        return {
            "query_well": "OIL-ASSAM-0012",
            "top_k": 5,
            "similar_wells": [
                {
                    "rank": 1,
                    "candidate_well_id": "OIL-ASSAM-0004",
                    "composite_score": 0.942,
                    "distance_km": 1.85,
                    "formation_match": 1.0,
                    "trajectory_match": 0.92,
                    "historical_incidents": 3,
                    "notable_event": "Kick at 2852m in Tipam Sandstone",
                },
                {
                    "rank": 2,
                    "candidate_well_id": "OIL-ASSAM-0007",
                    "composite_score": 0.895,
                    "distance_km": 3.12,
                    "formation_match": 0.95,
                    "trajectory_match": 0.88,
                    "historical_incidents": 2,
                    "notable_event": "Lost circulation at 1650m in Girujan Clay",
                },
                {
                    "rank": 3,
                    "candidate_well_id": "OIL-ASSAM-0003",
                    "composite_score": 0.871,
                    "distance_km": 4.50,
                    "formation_match": 0.90,
                    "trajectory_match": 0.85,
                    "historical_incidents": 1,
                    "notable_event": "Differential sticking at 2420m",
                },
                {
                    "rank": 4,
                    "candidate_well_id": "OIL-ASSAM-0009",
                    "composite_score": 0.840,
                    "distance_km": 5.80,
                    "formation_match": 0.88,
                    "trajectory_match": 0.82,
                    "historical_incidents": 2,
                    "notable_event": "Tight hole and high torque in Barail Coal",
                },
                {
                    "rank": 5,
                    "candidate_well_id": "OIL-ASSAM-0002",
                    "composite_score": 0.815,
                    "distance_km": 7.20,
                    "formation_match": 0.85,
                    "trajectory_match": 0.80,
                    "historical_incidents": 1,
                    "notable_event": "Seepage losses during drilling",
                },
            ]
        }
    elif step == 3:
        return {
            "source": "Volve Historical Telemetry (WITSML)",
            "is_replay": True,
            "playback_speed": 5.0,
            "interval_sec": 0.4,
            "total_records": 1250,
            "current_index": 140,
            "current_depth_m": 2820.0,
            "rop_m_hr": 16.5,
            "wob_klb": 22.0,
            "rpm": 110.0,
            "torque_kft_lb": 8.4,
            "spp_psi": 2540.0,
            "flow_rate_gpm": 450.0,
            "mud_weight_in_ppg": 10.5,
            "ecd_ppg": 10.9,
            "status": "streaming",
        }
    elif step == 4:
        return {
            "lookahead_window_m": 100.0,
            "corridor_status": "UPCOMING",
            "current_depth_m": 2835.0,
            "flagged_intervals": [
                {
                    "hazard_type": "kick",
                    "severity": "critical",
                    "interval_start_m": 2845.0,
                    "interval_end_m": 2860.0,
                    "distance_to_corridor_m": 10.0,
                    "offset_reference_well": "OIL-ASSAM-0004",
                    "historical_depth_m": 2852.0,
                    "corridor_hazard_score": 0.88,
                },
                {
                    "hazard_type": "loss_circulation",
                    "severity": "high",
                    "interval_start_m": 2855.0,
                    "interval_end_m": 2870.0,
                    "distance_to_corridor_m": 20.0,
                    "offset_reference_well": "OIL-ASSAM-0007",
                    "historical_depth_m": 2862.0,
                    "corridor_hazard_score": 0.65,
                }
            ],
            "corridor_hazard_score": 0.88,
            "recommendation_alert": "Pre-charge active mud pits and alert drilling crew for kick corridor entry within 10m."
        }
    elif step == 5:
        return {
            "corridor_status": "ACTIVE",
            "current_depth_m": 2850.0,
            "formation": "Tipam Sandstone",
            "telemetry_signature": {
                "depth_m": 2850.0,
                "rop_m_hr": 24.5,
                "flow_rate_in_gpm": 450.0,
                "flow_rate_out_gpm": 472.5,
                "flow_out_pct": 105.0,
                "pit_volume_bbl": 412.5,
                "pit_gain_bbl": 12.5,
                "mud_weight_in_ppg": 10.5,
                "gas_units": 65.0,
                "standpipe_pressure_psi": 2410.0,
            },
            "active_alerts": [
                {
                    "alert_id": "ALERT-CORR-01",
                    "severity": "critical",
                    "category": "kick_influx",
                    "message": "ACTIVE HAZARD CORRIDOR: Positive pit volume gain (+12.5 bbl) and flow differential (+5%) at 2850m in Tipam Sandstone",
                }
            ],
            "corridor_hazard_score": 0.94,
        }
    elif step == 6:
        return {
            "composite_risk_score": 0.76,
            "risk_level": "critical",
            "model_breakdown": {
                "kick_probability": 0.72,
                "lost_circulation_probability": 0.28,
                "stuck_pipe_risk": 0.35,
                "isolation_forest_anomaly_score": 0.82,
                "historical_corridor_weight": 0.85,
            },
            "shap_explanation": {
                "base_value": 0.20,
                "features": [
                    {"feature": "flow_differential_pct", "value": "+5.0%", "attribution": "+0.28", "impact": "positive"},
                    {"feature": "gas_units", "value": "65 units", "attribution": "+0.18", "impact": "positive"},
                    {"feature": "historical_offset_kick_proximity", "value": "2.0m from 2852m in OIL-0004", "attribution": "+0.15", "impact": "positive"},
                    {"feature": "drilling_break_rop", "value": "24.5 m/hr (+48%)", "attribution": "+0.11", "impact": "positive"},
                    {"feature": "active_mud_weight", "value": "10.5 ppg (vs 11.2 min offset)", "attribution": "+0.04", "impact": "positive"},
                ]
            }
        }
    elif step == 7:
        return {
            "source_well_id": "OIL-ASSAM-0004",
            "event_type": "kick",
            "formation": "Tipam Sandstone",
            "event_depth_m": 2852.0,
            "source_document": "OIL-DDR-2023-Q2",
            "page_number": 42,
            "exact_excerpt": "At 2852m MD in Tipam Sandstone, observed 15 bbl pit gain and gas trip to 78 units. Performed Hard Shut-In per API RP 59. SIDPP=380 psi, SICP=510 psi. Weighted mud from 10.4 ppg to 11.2 ppg. Well killed successfully using Driller's Method.",
            "historical_action": "Performed Hard Shut-In per API RP 59, recorded shut-in pressures (SIDPP 380 psi, SICP 510 psi), weighted up mud to 11.2 ppg, and circulated out kick via Driller's Method.",
            "historical_outcome": "Well killed successfully without surface release or casing damage; resumed drilling after 18.5 hrs NPT.",
            "citations": [
                {
                    "source_type": "DDR",
                    "document_id": "OIL-DDR-2023-Q2",
                    "page": 42,
                    "well_id": "OIL-ASSAM-0004",
                    "depth_m": 2852.0,
                    "confidence": 0.94,
                }
            ],
            "formation_similarity_to_active": 1.0,
            "distance_km": 1.85,
        }
    elif step == 8:
        return {
            "active_well_id": "OIL-ASSAM-0012",
            "depth_m": 2850.0,
            "formation": "Tipam Sandstone",
            "total_recommendations": 3,
            "autonomous_action_permitted": False,
            "recommendations": [
                {
                    "id": "REC-HIST-001",
                    "recommendation_id": "REC-HIST-001",
                    "title": "Execute Verified Offset Remediation: Hard Shut-In & Kill Weight 11.2 ppg",
                    "action": "Execute Hard Shut-In per API RP 59, record SIDPP/SICP, and prepare 11.2 ppg kill mud as proven in offset well OIL-ASSAM-0004.",
                    "recommendation": "Execute Hard Shut-In per API RP 59, record SIDPP/SICP, and prepare 11.2 ppg kill mud as proven in offset well OIL-ASSAM-0004.",
                    "provenance": "HISTORICAL_DDR_EVIDENCE",
                    "source_type": "HISTORICAL_DDR",
                    "priority": "critical",
                    "confidence": 0.94,
                    "risk_score": 0.96,
                    "supporting_wells": ["OIL-ASSAM-0004"],
                    "confidence_basis": [
                        "1 offset well(s) documented identical kick event in Tipam Sandstone",
                        "Formation equivalence 100% to active well formation",
                        "Empirical field record from OIL-DDR-2023-Q2 (Page 42) with verified zero-blowout kill outcome",
                    ],
                    "supporting_evidence": {
                        "source_well_id": "OIL-ASSAM-0004",
                        "event_depth": 2852.0,
                        "source_document": "OIL-DDR-2023-Q2",
                        "page_number": 42,
                        "exact_excerpt": "At 2852m MD in Tipam Sandstone, observed 15 bbl pit gain and gas trip to 78 units. Performed Hard Shut-In per API RP 59...",
                        "historical_action": "Performed Hard Shut-In per API RP 59, recorded shut-in pressures (SIDPP 380 psi, SICP 510 psi), weighted up mud to 11.2 ppg...",
                    },
                    "warnings": [
                        "Certified Well Control Approval Required Before Resuming Operations",
                        "Escalate immediately to Rig Superintendent and Company Man",
                    ],
                    "requires_well_control_approval": True,
                    "requires_superintendent_escalation": True,
                },
                {
                    "id": "RULE-KICK-001",
                    "recommendation_id": "RULE-KICK-001",
                    "title": "Space Out Drillstring, Shut Down Mud Pumps, and Close Annular/Pipe Rams",
                    "action": "Space Out Drillstring, Shut Down Mud Pumps, and Close Annular or Pipe Rams (Hard Shut-In)",
                    "recommendation": "Space Out Drillstring, Shut Down Mud Pumps, and Close Annular or Pipe Rams (Hard Shut-In)",
                    "provenance": "ENGINEERING_SOP",
                    "source_type": "ENGINEERING_RULE",
                    "source": "API RP 59",
                    "source_reference": "API RP 59 Section 4.2 - Well Control Procedures (Hard Shut-In)",
                    "priority": "critical",
                    "confidence": 1.0,
                    "risk_score": 0.95,
                    "confidence_basis": [
                        "API RP 59 Section 4.2 Mandatory Well Control Protocol",
                        "Statutory IADC WellSharp First-Response Procedure",
                    ],
                    "warnings": [
                        "Certified Well Control Approval Required Before Resuming Operations",
                        "Do not exceed maximum allowable annular surface pressure (MAASP).",
                    ],
                    "requires_well_control_approval": True,
                },
                {
                    "id": "REC-ML-001",
                    "recommendation_id": "REC-ML-001",
                    "title": "ML Influx Guidance: Maintain Dynamic Wellbore Pressure Monitoring",
                    "action": "Immediate flow check and well monitoring: high kick probability (0.72) detected.",
                    "recommendation": "Immediate flow check and well monitoring: high kick probability (0.72) detected.",
                    "provenance": "ML_PREDICTIVE_GUIDANCE",
                    "source_type": "ML_MODEL",
                    "source": "eRTMAC Kick Classifier & Isolation Forest",
                    "source_reference": "eRTMAC Multi-Model Early Influx Detection Subsystem",
                    "priority": "critical",
                    "confidence": 0.88,
                    "risk_score": 0.90,
                    "confidence_basis": [
                        "High kick probability (0.72) from trained supervised kick model",
                        "Isolation Forest operational anomaly score 0.82",
                        "Ahead-of-bit corridor risk score 0.94 in active interval",
                    ],
                    "warnings": [
                        "Decision support only: verify all telemetry against manual pit measurements before initiating kill."
                    ],
                }
            ]
        }
    elif step == 9:
        return {
            "status": "acknowledged",
            "action_id": "REC-HIST-001",
            "acknowledged_by": "Senior Drilling Engineer (OIL)",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "operator_notes": "Hard shut-in executed at 2850m. Annular ram closed, pumps stopped. SIDPP=375 psi, SICP=505 psi. Kill mud weighting started per offset OIL-ASSAM-0004 SOP.",
            "rig_status": "SHUT_IN_SECURE",
            "autonomous_action_permitted": False,
            "safety_audit_trail": "Logged to SIH Immutable Audit Log (SHA-256 integrity hash: 8f4e2b...)",
        }
    elif step == 10:
        return {
            "status": "completed",
            "summary": "Full SIH 2026 presentation flow demonstrated successfully across 10 operational states.",
            "operational_metrics": {
                "active_well": "OIL-ASSAM-0012",
                "depth_investigated_m": 2850.0,
                "corridor_detected_ahead_m": 15.0,
                "evidence_cited": "OIL-DDR-2023-Q2 (Page 42)",
                "sop_invoked": "API RP 59 Section 4.2",
                "autonomous_control_enabled": False,
                "safety_compliance": "100%",
            }
        }
    return {}


class SIHDemoStateMachine:
    """Manages the 10-state deterministic presentation workflow for the SIH Jury demo."""

    def __init__(self):
        self._current_step: int = 0
        self._history: List[Dict[str, Any]] = []
        self._action_notes: Optional[Dict[str, Any]] = None

    def reset(self) -> DemoStateResponse:
        """Resets state machine back to IDLE (step 0)."""
        self._current_step = 0
        self._history.clear()
        self._action_notes = None
        return self.get_state()

    def step(self, target_step: Optional[int] = None) -> DemoStateResponse:
        """Advances to the next state or jumps to a specific target step (0 to 10)."""
        if target_step is not None:
            self._current_step = max(0, min(int(target_step), 10))
        else:
            self._current_step = min(self._current_step + 1, 10)

        meta = STEP_METADATA[self._current_step]
        ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
        self._history.append({
            "step": self._current_step,
            "state": meta["state"].value,
            "timestamp": ts,
        })
        return self.get_state()

    def acknowledge_action(
        self,
        action_id: str = "REC-HIST-001",
        notes: str = "",
        user: str = "engineer"
    ) -> DemoStateResponse:
        """Acknowledges a decision-support recommendation and transitions to ACTION_ACKNOWLEDGED."""
        self._current_step = 9  # ACTION_ACKNOWLEDGED
        self._action_notes = {
            "action_id": action_id,
            "acknowledged_by": user,
            "notes": notes or "Hard shut-in executed per offset OIL-ASSAM-0004 SOP.",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        meta = STEP_METADATA[9]
        self._history.append({
            "step": 9,
            "state": meta["state"].value,
            "timestamp": self._action_notes["timestamp"],
            "notes": self._action_notes["notes"],
        })
        return self.get_state()

    def get_state(self) -> DemoStateResponse:
        """Returns the current state response."""
        meta = STEP_METADATA[self._current_step]
        ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
        payload = _build_step_payload(self._current_step)
        if self._action_notes and self._current_step == 9:
            payload.update(self._action_notes)

        return DemoStateResponse(
            current_step=self._current_step,
            total_steps=10,
            state=meta["state"],
            title=meta["title"],
            description=meta["description"],
            well_id="OIL-ASSAM-0012",
            depth_m=meta["depth_m"],
            formation="Tipam Sandstone",
            basin="Upper Assam",
            timestamp=ts,
            labels=[
                "[SYNTHETIC DEMO DATA]",
                "[HISTORICAL VOLVE REPLAY]",
                "[DECISION SUPPORT ONLY]",
            ],
            autonomous_action_permitted=False,
            payload=payload,
            history=list(self._history),
        )


_demo_machine: Optional[SIHDemoStateMachine] = None


def get_demo_state_machine() -> SIHDemoStateMachine:
    global _demo_machine
    if _demo_machine is None:
        _demo_machine = SIHDemoStateMachine()
    return _demo_machine


def reset_demo_state_machine() -> SIHDemoStateMachine:
    global _demo_machine
    _demo_machine = SIHDemoStateMachine()
    return _demo_machine
