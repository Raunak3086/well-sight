"""DDR extraction validation & entity normalizer.

Ensures extracted events match the 10-class taxonomy and structured domain parameters,
computes confidence scores, flags domain validation warnings, and supports non-persisting preview mode.
"""

import uuid
import logging
from typing import Dict, List, Any, Optional

from data_foundation.master_schema import DocumentMetadata, HistoricalEventRecord
from ingestion.ddr_parser import parse_ddr_text, parse_ddr_file, sanitize_document_text

logger = logging.getLogger(__name__)

SUPPORTED_EVENT_TYPES = {
    "kick", "loss_circulation", "stuck_pipe", "bit_failure",
    "high_torque", "wellbore_instability", "cement_failure",
    "casing_problem", "NPT", "fishing", "other"
}


def extract_and_validate_ddr(
    source_file_or_text: str,
    filename: str = "",
    is_file: bool = False
) -> Dict[str, Any]:
    """Extracts structured DDR entities and validates them for the preview endpoint."""
    if is_file:
        parsed = parse_ddr_file(source_file_or_text)
    else:
        parsed = parse_ddr_text(source_file_or_text, filename=filename)

    meta_raw = parsed.get("metadata", {})
    events_raw = parsed.get("detected_events", [])
    warnings = []

    # 1. Validate Document Metadata
    well_id = meta_raw.get("well_id", "UNKNOWN")
    if well_id in ("UNKNOWN", "UNKNOWN-WELL", ""):
        warnings.append("Well ID could not be confidently identified in document header.")

    if not events_raw:
        warnings.append("No historical drilling events or incidents were detected in document.")

    doc_id = meta_raw.get("document_id") or f"DOC-{uuid.uuid4().hex[:8]}"
    doc_metadata = DocumentMetadata(
        document_id=doc_id,
        well_id=well_id,
        well_name=meta_raw.get("well_name") or well_id,
        document_type=meta_raw.get("document_type", "daily_drilling_report"),
        document_date=meta_raw.get("document_date"),
        field=meta_raw.get("field", ""),
        basin=meta_raw.get("basin", ""),
        formation=meta_raw.get("formation"),
        source_file=meta_raw.get("source_file", filename),
        depth_from_m=meta_raw.get("depth_from_m"),
        depth_to_m=meta_raw.get("depth_to_m"),
        operator=meta_raw.get("operator", "OIL"),
    )

    # 2. Validate & Normalize Extracted Events
    validated_events = []
    confidence_map = {}
    detected_event_types = set()

    for idx, ev in enumerate(events_raw):
        raw_type = ev.get("event_type", "other").lower().strip()
        etype = raw_type if raw_type in SUPPORTED_EVENT_TYPES else "other"
        detected_event_types.add(etype)

        depth = float(ev.get("depth_m", 0.0) or 0.0)
        if depth <= 0.0:
            warnings.append(f"Event #{idx + 1} ({etype}): depth is missing or non-positive.")
        elif depth > 8000.0:
            warnings.append(f"Event #{idx + 1} ({etype}): depth {depth}m exceeds normal drilling depth envelope.")

        remedial = ev.get("remedial_action") or ""
        if not remedial or remedial == "Standard operational response executed":
            warnings.append(f"Event #{idx + 1} ({etype}): no specific remedial action recorded.")

        # Compute confidence
        score = 0.5
        if etype != "other":
            score += 0.2
        if depth > 0:
            score += 0.1
        if ev.get("formation"):
            score += 0.1
        if ev.get("parameters"):
            score += 0.1
        score = min(round(score, 2), 1.0)
        confidence_map[f"event_{idx + 1}"] = score

        event_rec = HistoricalEventRecord(
            event_id=ev.get("event_id") or f"EVT-{doc_id}-{idx + 1}",
            well_id=well_id,
            event_type=etype,
            depth_m=depth,
            severity=ev.get("severity", "moderate"),
            mud_weight_ppg=ev.get("mud_weight_ppg"),
            npt_hours=ev.get("npt_hours", 0.0),
            description=ev.get("description", ""),
            remedial_action=remedial,
            formation=ev.get("formation") or doc_metadata.formation,
            start_depth_m=ev.get("start_depth_m"),
            end_depth_m=ev.get("end_depth_m"),
            volume_lost_bbl=ev.get("volume_lost_bbl"),
            lcm_pill=ev.get("lcm_pill"),
            influx_volume_bbl=ev.get("influx_volume_bbl"),
            sicp_psi=ev.get("sicp_psi"),
            sidpp_psi=ev.get("sidpp_psi"),
            lessons_learned=ev.get("lessons_learned"),
            source_document=ev.get("source_document") or filename,
            source_page=ev.get("source_page", 1),
            confidence=score,
            parameters=ev.get("parameters") or {},
            source_bbox=ev.get("source_bbox"),
        )
        validated_events.append(event_rec.model_dump())

    overall_confidence = (
        sum(confidence_map.values()) / len(confidence_map)
        if confidence_map else (0.8 if well_id not in ("UNKNOWN", "UNKNOWN-WELL", "") else 0.4)
    )

    is_valid = len(validated_events) > 0 and well_id not in ("UNKNOWN", "UNKNOWN-WELL", "")

    return {
        "document_metadata": doc_metadata.model_dump(),
        "detected_wells": parsed.get("detected_wells", []),
        "detected_formations": parsed.get("detected_formations", []),
        "detected_depths": parsed.get("detected_depths", {}),
        "detected_event_types": sorted(list(detected_event_types)),
        "extracted_events": validated_events,
        "confidence_scores": {
            "overall": round(overall_confidence, 2),
            **confidence_map
        },
        "validation_warnings": warnings,
        "is_valid": is_valid
    }
