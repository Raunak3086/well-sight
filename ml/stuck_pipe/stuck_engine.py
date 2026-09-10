"""Engineering Stuck Pipe Risk Engine for eRTMAC-NWIS.

Calculates multi-hazard operational risk index combining:
1. Mechanical sticking risk (overpull, torque oscillations, abnormal hook load)
2. Differential sticking risk (overbalance, static time, permeable formation)
3. Pack-off / hole cleaning risk (flow drop, SPP rise, ROP deterioration)
4. Historical offset proximity (events within depth corridor)

Note: This is an uncalibrated engineering risk index [0.0, 1.0], not a statistical probability.
"""

import math
import logging
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Any

logger = logging.getLogger(__name__)


@dataclass
class StuckPipeRiskResult:
    overall_risk: float
    mechanical_risk: float
    differential_risk: float
    packoff_risk: float
    historical_proximity: float
    risk_level: str
    indicators: List[str]
    model_version: str
    is_engineering_index: bool

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class StuckPipeRiskEngine:
    """Computes drilling stuck pipe operational risk indexes."""

    MODEL_VERSION = "stuck-rule-v1"

    def __init__(self, model_version: str = MODEL_VERSION):
        self.model_version = model_version

    def evaluate(
        self,
        telemetry_frame: Dict[str, Any],
        historical_offset_events: Optional[List[Dict[str, Any]]] = None,
    ) -> StuckPipeRiskResult:
        """
        Evaluates stuck pipe risk components from drilling telemetry and offset events.
        """
        indicators: List[str] = []

        # ── 1. Mechanical Sticking Index ──────────────────────────────
        # Baseline expectations
        hook_load = float(telemetry_frame.get("hook_load_klb") or telemetry_frame.get("hook_load") or 180.0)
        nominal_weight = float(telemetry_frame.get("nominal_string_weight_klb") or 170.0)
        overpull = max(0.0, hook_load - nominal_weight)

        torque = float(telemetry_frame.get("torque_kft_lb") or telemetry_frame.get("torque") or 8.0)
        torque_std = float(telemetry_frame.get("rolling_std_torque") or 0.5)

        mech_score = 0.0
        if overpull > 30.0:
            mech_score += 0.50
            indicators.append("severe_overpull")
        elif overpull > 15.0:
            mech_score += 0.25
            indicators.append("moderate_overpull")

        if torque > 14.0 or torque_std > 3.0:
            mech_score += 0.40
            indicators.append("torque_instability")
        elif torque > 11.0 or torque_std > 1.8:
            mech_score += 0.20
            indicators.append("torque_fluctuations")

        mechanical_risk = min(1.0, mech_score)

        # ── 2. Differential Sticking Index ────────────────────────────
        mud_weight = float(telemetry_frame.get("mud_weight_in_ppg") or telemetry_frame.get("mud_weight_ppg") or 10.5)
        pore_pressure = float(telemetry_frame.get("pore_pressure_ppg") or (mud_weight - 1.2))
        overbalance = max(0.0, mud_weight - pore_pressure)

        rpm = float(telemetry_frame.get("rpm") or 100.0)
        rop = float(telemetry_frame.get("rop_m_hr") or 15.0)
        static_time_min = float(telemetry_frame.get("static_time_min") or (15.0 if (rpm <= 1.0 and rop <= 0.1) else 0.0))

        formation_type = str(telemetry_frame.get("formation") or telemetry_frame.get("lithology") or "").lower()
        is_permeable = any(f in formation_type for f in ["sand", "sandstone", "carbonate", "limestone", "permeable"])

        diff_score = 0.0
        if overbalance > 2.5:
            diff_score += 0.40
            indicators.append("high_overbalance")
        elif overbalance > 1.5:
            diff_score += 0.20

        if static_time_min > 20.0:
            diff_score += 0.45
            indicators.append("prolonged_static_pipe")
        elif static_time_min > 10.0:
            diff_score += 0.25
            indicators.append("static_pipe_duration")

        if is_permeable:
            diff_score += 0.15
            indicators.append("permeable_formation")

        differential_risk = min(1.0, diff_score)

        # ── 3. Hole Cleaning / Pack-off Index ──────────────────────────
        flow_rate = float(telemetry_frame.get("flow_rate_gpm") or telemetry_frame.get("flow_rate") or 500.0)
        spp = float(telemetry_frame.get("spp_psi") or telemetry_frame.get("standpipe_pressure_psi") or 2500.0)
        d_flow = float(telemetry_frame.get("dFlow_dt") or 0.0)
        d_spp = float(telemetry_frame.get("dSPP_dt") or 0.0)

        pack_score = 0.0
        # Flow reduction accompanied by SPP increase indicates pack-off
        if (d_flow < -15.0 or flow_rate < 380.0) and (d_spp > 15.0 or spp > 3100.0):
            pack_score += 0.60
            indicators.append("packoff_flow_spp_divergence")
        elif d_spp > 10.0 or spp > 2900.0:
            pack_score += 0.25
            indicators.append("spp_rise")

        if rop < 3.0 and telemetry_frame.get("wob_klb", 20.0) > 15.0 and rpm > 50.0:
            pack_score += 0.25
            indicators.append("rop_deterioration")

        if torque > 12.0:
            pack_score += 0.15

        packoff_risk = min(1.0, pack_score)

        # ── 4. Historical Offset Proximity Index ───────────────────────
        current_depth = float(telemetry_frame.get("depth_m") or telemetry_frame.get("depth") or 2000.0)
        hist_score = 0.0
        if historical_offset_events:
            for ev in historical_offset_events:
                ev_type = str(ev.get("type") or ev.get("event_type") or "").lower()
                if "stuck" in ev_type:
                    ev_depth = float(ev.get("depth_m") or ev.get("depth") or current_depth)
                    depth_diff = abs(current_depth - ev_depth)
                    if depth_diff <= 25.0:
                        hist_score = max(hist_score, 0.90)
                        indicators.append(f"offset_stuck_pipe_{int(depth_diff)}m_away")
                    elif depth_diff <= 60.0:
                        hist_score = max(hist_score, 0.60)
                    elif depth_diff <= 100.0:
                        hist_score = max(hist_score, 0.35)

        historical_proximity = min(1.0, hist_score)

        # ── Aggregate Composite Stuck Pipe Risk ───────────────────────
        overall_risk = (
            0.30 * mechanical_risk +
            0.25 * differential_risk +
            0.30 * packoff_risk +
            0.15 * historical_proximity
        )
        overall_risk = round(min(1.0, max(0.0, overall_risk)), 4)

        if overall_risk >= 0.70:
            risk_level = "high"
        elif overall_risk >= 0.40:
            risk_level = "medium"
        else:
            risk_level = "low"

        return StuckPipeRiskResult(
            overall_risk=overall_risk,
            mechanical_risk=round(mechanical_risk, 4),
            differential_risk=round(differential_risk, 4),
            packoff_risk=round(packoff_risk, 4),
            historical_proximity=round(historical_proximity, 4),
            risk_level=risk_level,
            indicators=indicators,
            model_version=self.model_version,
            is_engineering_index=True,
        )


_stuck_pipe_engine_instance: Optional[StuckPipeRiskEngine] = None

def get_stuck_pipe_engine() -> StuckPipeRiskEngine:
    """Singleton getter for StuckPipeRiskEngine."""
    global _stuck_pipe_engine_instance
    if _stuck_pipe_engine_instance is None:
        _stuck_pipe_engine_instance = StuckPipeRiskEngine()
    return _stuck_pipe_engine_instance
