"""Data Foundation package for eRTMAC-NWIS master schema and validation."""

from data_foundation.master_schema import (
    WellMasterRecord,
    FormationRecord,
    WirelineLogRecord,
    DrillingParameterRecord,
    HistoricalEventRecord,
    build_master_from_structured_json,
    load_wells_master,
    load_formations_master,
    load_wireline_master,
    load_drilling_params_master,
    load_events_master,
)
from data_foundation.validation import (
    validate_well_record,
    validate_formation_record,
    validate_wireline_record,
    validate_event_record,
    validate_master_dataset,
    ValidationReport,
)

__all__ = [
    "WellMasterRecord",
    "FormationRecord",
    "WirelineLogRecord",
    "DrillingParameterRecord",
    "HistoricalEventRecord",
    "build_master_from_structured_json",
    "load_wells_master",
    "load_formations_master",
    "load_wireline_master",
    "load_drilling_params_master",
    "load_events_master",
    "validate_well_record",
    "validate_formation_record",
    "validate_wireline_record",
    "validate_event_record",
    "validate_master_dataset",
    "ValidationReport",
]
