"""Data quality validation for the master schema.

Provides validators for each record type and a comprehensive dataset
validation function that returns a structured report.
"""

import os
import logging
from dataclasses import dataclass, field
from typing import Optional, Union

logger = logging.getLogger(__name__)

# ── Allowed enums ─────────────────────────────────────────────────

ALLOWED_EVENT_TYPES = {
    "kick", "loss_circulation", "stuck_pipe", "blowout", "NPT", "other",
    "bit_failure", "high_torque", "wellbore_instability",
    "cement_failure", "casing_problem", "fishing",
}

ALLOWED_SEVERITIES = {
    "low", "medium", "high", "minor", "moderate", "severe", "critical",
}

ALLOWED_TRAJECTORIES = {
    "vertical", "directional", "horizontal", "ERD",
}


@dataclass
class ValidationReport:
    """Accumulates validation errors and warnings."""
    errors: list = field(default_factory=list)
    warnings: list = field(default_factory=list)
    records_checked: int = 0
    records_valid: int = 0
    records_invalid: int = 0

    @property
    def is_valid(self) -> bool:
        return len(self.errors) == 0

    def add_error(self, record_type: str, record_id: str, message: str):
        self.errors.append({"type": record_type, "id": record_id, "message": message})

    def add_warning(self, record_type: str, record_id: str, message: str):
        self.warnings.append({"type": record_type, "id": record_id, "message": message})

    def summary(self) -> dict:
        return {
            "records_checked": self.records_checked,
            "records_valid": self.records_valid,
            "records_invalid": self.records_invalid,
            "error_count": len(self.errors),
            "warning_count": len(self.warnings),
            "is_valid": self.is_valid,
        }


def validate_well_record(record: dict, report: Optional[ValidationReport] = None) -> bool:
    """Validate a well master record."""
    if report is None:
        report = ValidationReport()
    report.records_checked += 1
    valid = True
    rid = record.get("well_id", "UNKNOWN")

    if not record.get("well_id"):
        report.add_error("well", rid, "Missing required field: well_id")
        valid = False

    lat = record.get("latitude")
    if lat is not None and (lat < -90 or lat > 90):
        report.add_error("well", rid, f"Latitude {lat} out of range [-90, 90]")
        valid = False

    lon = record.get("longitude")
    if lon is not None and (lon < -180 or lon > 180):
        report.add_error("well", rid, f"Longitude {lon} out of range [-180, 180]")
        valid = False

    depth = record.get("total_depth_m")
    if depth is not None and depth <= 0:
        report.add_error("well", rid, f"Total depth {depth} must be positive")
        valid = False

    traj = record.get("wellbore_trajectory")
    if traj is not None and traj not in ALLOWED_TRAJECTORIES:
        report.add_warning("well", rid, f"Unrecognized trajectory: {traj}")

    if valid:
        report.records_valid += 1
    else:
        report.records_invalid += 1
    return valid


def validate_formation_record(record: dict, report: Optional[ValidationReport] = None) -> bool:
    """Validate a formation record."""
    if report is None:
        report = ValidationReport()
    report.records_checked += 1
    valid = True
    rid = f"{record.get('well_id', 'UNKNOWN')}:{record.get('formation_name', 'UNKNOWN')}"

    if not record.get("well_id"):
        report.add_error("formation", rid, "Missing required field: well_id")
        valid = False

    if not record.get("formation_name"):
        report.add_error("formation", rid, "Missing required field: formation_name")
        valid = False

    top = record.get("top_depth_m")
    base = record.get("base_depth_m")
    if top is not None and base is not None and top >= base:
        report.add_error("formation", rid, f"top_depth_m ({top}) >= base_depth_m ({base})")
        valid = False

    lithology = record.get("lithology", "")
    if not lithology or not lithology.strip():
        report.add_warning("formation", rid, "Empty lithology field")

    if valid:
        report.records_valid += 1
    else:
        report.records_invalid += 1
    return valid


def validate_wireline_record(record: dict, report: Optional[ValidationReport] = None) -> bool:
    """Validate a wireline log record with physical bounds checking."""
    if report is None:
        report = ValidationReport()
    report.records_checked += 1
    valid = True
    rid = f"{record.get('well_id', 'UNKNOWN')}@{record.get('depth_m', '?')}m"

    if not record.get("well_id"):
        report.add_error("wireline", rid, "Missing required field: well_id")
        valid = False

    depth = record.get("depth_m")
    if depth is None:
        report.add_error("wireline", rid, "Missing required field: depth_m")
        valid = False
    elif depth < 0:
        report.add_error("wireline", rid, f"Negative depth: {depth}")
        valid = False

    # Physical bounds checks
    gr = record.get("gr")
    if gr is not None and gr < 0:
        report.add_error("wireline", rid, f"GR ({gr}) must be >= 0")
        valid = False

    rhob = record.get("rhob")
    if rhob is not None and (rhob < 1.0 or rhob > 3.5):
        report.add_error("wireline", rid, f"RHOB ({rhob}) out of physical range [1.0, 3.5]")
        valid = False

    nphi = record.get("nphi")
    if nphi is not None and (nphi < -0.15 or nphi > 1.0):
        report.add_error("wireline", rid, f"NPHI ({nphi}) out of range [-0.15, 1.0]")
        valid = False

    rdep = record.get("rdep")
    if rdep is not None and rdep < 0:
        report.add_error("wireline", rid, f"RDEP ({rdep}) must be >= 0")
        valid = False

    if valid:
        report.records_valid += 1
    else:
        report.records_invalid += 1
    return valid


def validate_event_record(record: dict, report: Optional[ValidationReport] = None) -> bool:
    """Validate a historical event record."""
    if report is None:
        report = ValidationReport()
    report.records_checked += 1
    valid = True
    rid = f"{record.get('well_id', 'UNKNOWN')}:{record.get('event_type', '?')}@{record.get('depth_m', '?')}m"

    if not record.get("well_id"):
        report.add_error("event", rid, "Missing required field: well_id")
        valid = False

    event_type = record.get("event_type", "")
    if not event_type:
        report.add_error("event", rid, "Missing required field: event_type")
        valid = False
    elif event_type not in ALLOWED_EVENT_TYPES:
        report.add_warning("event", rid, f"Unrecognized event_type: {event_type}")

    severity = record.get("severity", "")
    if severity and severity not in ALLOWED_SEVERITIES:
        report.add_warning("event", rid, f"Unrecognized severity: {severity}")

    depth = record.get("depth_m")
    if depth is not None and depth < 0:
        report.add_error("event", rid, f"Negative depth: {depth}")
        valid = False

    npt = record.get("npt_hours")
    if npt is not None and npt < 0:
        report.add_warning("event", rid, f"Negative NPT hours: {npt}")

    if valid:
        report.records_valid += 1
    else:
        report.records_invalid += 1
    return valid


def validate_master_dataset(data_dir: str = None) -> ValidationReport:
    """Run comprehensive validation on all master Parquet files."""
    import pandas as pd
    from data_foundation.master_schema import (
        MASTER_DIR,
        load_wells_master,
        load_formations_master,
        load_wireline_master,
        load_events_master,
    )

    target_dir = data_dir or MASTER_DIR
    report = ValidationReport()

    # Validate wells
    try:
        wells_df = load_wells_master(os.path.join(target_dir, "wells.parquet") if data_dir else None)
        for _, row in wells_df.iterrows():
            validate_well_record(row.to_dict(), report)
    except Exception as e:
        report.add_error("dataset", "wells.parquet", f"Failed to load: {e}")

    # Validate formations
    try:
        formations_df = load_formations_master(os.path.join(target_dir, "formations.parquet") if data_dir else None)
        for _, row in formations_df.iterrows():
            validate_formation_record(row.to_dict(), report)
    except Exception as e:
        report.add_error("dataset", "formations.parquet", f"Failed to load: {e}")

    # Validate wireline logs
    try:
        wireline_df = load_wireline_master(os.path.join(target_dir, "wireline_logs.parquet") if data_dir else None)
        for _, row in wireline_df.iterrows():
            validate_wireline_record(row.to_dict(), report)
    except Exception as e:
        report.add_error("dataset", "wireline_logs.parquet", f"Failed to load: {e}")

    # Validate events
    try:
        events_df = load_events_master(os.path.join(target_dir, "events.parquet") if data_dir else None)
        for _, row in events_df.iterrows():
            validate_event_record(row.to_dict(), report)
    except Exception as e:
        report.add_error("dataset", "events.parquet", f"Failed to load: {e}")

    logger.info(
        "Validation complete: %d checked, %d valid, %d invalid, %d errors, %d warnings",
        report.records_checked, report.records_valid, report.records_invalid,
        len(report.errors), len(report.warnings),
    )
    return report
