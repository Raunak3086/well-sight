"""
Telemetry Validation Layer
==========================
Validates and sanitizes real-time drilling sensor frames.
Ensures boundary checks on physical parameters (depth, pressures,
rates, weights) and protects streaming pipelines from malformed data.
"""

import logging
import math
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)


@dataclass
class TelemetryValidationResult:
    """Result of validating a single telemetry frame."""
    is_valid: bool
    sanitized_data: Optional[Dict[str, Any]] = None
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)


# Physical bounds for drilling parameters (for warning/error classification)
PARAMETER_BOUNDS = {
    "depth_m": {"min": 0.0, "max": 15000.0, "strict_min": 0.0},
    "rop_m_hr": {"min": 0.0, "max": 250.0, "strict_min": 0.0},
    "wob_klb": {"min": 0.0, "max": 150.0, "strict_min": 0.0},
    "rpm": {"min": 0.0, "max": 350.0, "strict_min": 0.0},
    "torque_kft_lb": {"min": 0.0, "max": 60.0, "strict_min": 0.0},
    "standpipe_pressure_psi": {"min": 0.0, "max": 8000.0, "strict_min": 0.0},
    "flow_rate_gpm": {"min": 0.0, "max": 2000.0, "strict_min": 0.0},
    "mud_weight_in_ppg": {"min": 6.0, "max": 22.0, "strict_min": 0.01},
    "mud_weight_out_ppg": {"min": 6.0, "max": 22.0, "strict_min": 0.01},
    "ecd": {"min": 6.0, "max": 25.0, "strict_min": 0.01},
    "hook_load_klb": {"min": 0.0, "max": 1500.0, "strict_min": 0.0},
    "gas_units": {"min": 0.0, "max": 5000.0, "strict_min": 0.0},
    "temperature_c": {"min": -10.0, "max": 250.0, "strict_min": -50.0},
}


def _is_finite_num(val: Any) -> bool:
    """Checks if value is a finite float/int and not NaN/None."""
    if val is None:
        return False
    try:
        f = float(val)
        return not (math.isnan(f) or math.isinf(f))
    except (ValueError, TypeError):
        return False


def validate_telemetry_frame(data: Dict[str, Any]) -> TelemetryValidationResult:
    """
    Validates a telemetry frame against physical drilling boundaries.

    Returns TelemetryValidationResult with is_valid=True and sanitized_data
    if the frame passes essential constraints, or is_valid=False with errors.
    """
    if not isinstance(data, dict):
        return TelemetryValidationResult(
            is_valid=False,
            errors=["Telemetry frame must be a dictionary"]
        )

    errors: List[str] = []
    warnings: List[str] = []
    sanitized: Dict[str, Any] = dict(data)

    # 1. Timestamp validation
    ts = data.get("timestamp")
    if ts is None:
        warnings.append("Missing timestamp; defaulted to current epoch time")
        sanitized["timestamp"] = time.time()
    elif not _is_finite_num(ts) or float(ts) <= 0:
        errors.append(f"Invalid timestamp: {ts}")
    else:
        sanitized["timestamp"] = float(ts)

    # 2. Well ID validation
    well_id = data.get("well_id")
    if not well_id or not str(well_id).strip():
        warnings.append("Missing well_id; set to 'UNKNOWN'")
        sanitized["well_id"] = "UNKNOWN"
    else:
        sanitized["well_id"] = str(well_id).strip()

    # 3. Depth validation (depth >= 0 required)
    depth = data.get("depth_m")
    if depth is None or not _is_finite_num(depth):
        errors.append("depth_m is required and must be a valid number")
    elif float(depth) < 0.0:
        errors.append(f"depth_m cannot be negative: {depth}")
    else:
        sanitized["depth_m"] = float(depth)

    # 4. Strict physical parameter non-negativity checks
    non_negative_fields = [
        ("rop_m_hr", "ROP"),
        ("wob_klb", "WOB"),
        ("rpm", "RPM"),
        ("standpipe_pressure_psi", "SPP"),
        ("flow_rate_gpm", "Flow Rate"),
    ]
    for field_key, label in non_negative_fields:
        val = data.get(field_key)
        if val is not None:
            if not _is_finite_num(val):
                warnings.append(f"{label} has invalid non-numeric value: {val}")
                sanitized[field_key] = 0.0
            elif float(val) < 0.0:
                errors.append(f"{label} ({field_key}) cannot be negative: {val}")
            else:
                sanitized[field_key] = float(val)

    # 5. Density checks (mud weight and ECD must be > 0 where present)
    density_fields = [
        ("mud_weight_in_ppg", "Mud Weight In"),
        ("mud_weight_out_ppg", "Mud Weight Out"),
        ("ecd", "ECD"),
    ]
    for field_key, label in density_fields:
        val = data.get(field_key)
        if val is not None:
            if not _is_finite_num(val):
                warnings.append(f"{label} has invalid non-numeric value: {val}")
                sanitized[field_key] = None
            elif float(val) <= 0.0:
                errors.append(f"{label} ({field_key}) must be greater than 0: {val}")
            else:
                sanitized[field_key] = float(val)

    # 6. Optional numeric fields sanitization
    optional_numerics = ["torque_kft_lb", "hook_load_klb", "gas_units", "temperature_c"]
    for field_key in optional_numerics:
        val = data.get(field_key)
        if val is not None and _is_finite_num(val):
            sanitized[field_key] = float(val)

    # Plausibility range warnings (does not invalidate, logs warnings)
    for field_key, bounds in PARAMETER_BOUNDS.items():
        val = sanitized.get(field_key)
        if val is not None and _is_finite_num(val):
            f_val = float(val)
            if f_val < bounds["min"] or f_val > bounds["max"]:
                warnings.append(
                    f"{field_key} value {f_val} outside typical drilling range "
                    f"[{bounds['min']}, {bounds['max']}]"
                )

    is_valid = len(errors) == 0
    if not is_valid:
        logger.warning(f"Telemetry frame validation failed for {sanitized.get('well_id')}: {errors}")

    return TelemetryValidationResult(
        is_valid=is_valid,
        sanitized_data=sanitized if is_valid else None,
        errors=errors,
        warnings=warnings,
    )


def sanitize_telemetry_frame(data: Dict[str, Any], fallback_well_id: str = "UNKNOWN") -> Dict[str, Any]:
    """
    Non-crashing frame sanitizer: clamps out-of-bounds numbers and replaces NaNs
    so the streaming loop remains continuous.
    """
    cleaned: Dict[str, Any] = dict(data)
    
    # Ensure timestamp
    if not _is_finite_num(cleaned.get("timestamp")):
        cleaned["timestamp"] = time.time()
    else:
        cleaned["timestamp"] = float(cleaned["timestamp"])

    cleaned["well_id"] = str(cleaned.get("well_id") or fallback_well_id).strip()

    # Ensure depth >= 0
    depth = cleaned.get("depth_m")
    if not _is_finite_num(depth) or float(depth) < 0:
        cleaned["depth_m"] = 0.0
    else:
        cleaned["depth_m"] = float(depth)

    # Numeric fields with clamp min 0
    zero_min_fields = [
        "rop_m_hr", "wob_klb", "rpm", "torque_kft_lb",
        "standpipe_pressure_psi", "flow_rate_gpm",
        "hook_load_klb", "gas_units",
    ]
    for k in zero_min_fields:
        v = cleaned.get(k)
        if not _is_finite_num(v):
            cleaned[k] = 0.0
        else:
            cleaned[k] = max(0.0, float(v))

    # Density fields with reasonable defaults
    for k in ["mud_weight_in_ppg", "mud_weight_out_ppg", "ecd"]:
        v = cleaned.get(k)
        if not _is_finite_num(v) or float(v) <= 0:
            cleaned[k] = None
        else:
            cleaned[k] = float(v)

    return cleaned
