"""Specialized parser for Daily Drilling Reports (DDR) and unstructured drilling documents.

Supports PDF, CSV, TXT, and JSON files, preserving page numbers, section headers,
operational parameters, and prompt-injection defense sanitization.
"""

import os
import re
import json
import logging
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple

logger = logging.getLogger(__name__)

KNOWN_FORMATIONS = [
    "Tipam Sandstone", "Barail Group", "Kopili Shale", "Girujan Clay",
    "Sylhet Limestone", "Lakadong", "Disang Group", "Surma Group",
    "Bhuban", "Bokabil", "Zechstein", "Alluvium"
]

EVENT_TYPE_KEYWORDS = {
    "kick": [r"\bkick\b", r"\binflux\b", r"pit gain", r"sidpp", r"sicp", r"driller's method", r"gas kick"],
    "loss_circulation": [r"loss(?:ed)? circulation", r"mud loss(?:es)?", r"\blcm\b", r"\bseepage\b", r"lost returns"],
    "stuck_pipe": [r"stuck pipe", r"differential stick(?:ing)?", r"overpull", r"pipe freeing", r"jarred down", r"jarring"],
    "bit_failure": [r"bit failure", r"ring(?:ed)? out", r"lost cones", r"bit ball(?:ing)?", r"damaged bit"],
    "high_torque": [r"high torque", r"erratic torque", r"tight hole", r"excessive drag", r"back-ream(?:ing)?"],
    "wellbore_instability": [r"wellbore instability", r"hole collapse", r"sloughing shale", r"shale swelling", r"pack-off tendency"],
    "cement_failure": [r"cement failure", r"shoe leak", r"squeeze job", r"leaked at", r"cement squeeze"],
    "casing_problem": [r"casing leak", r"casing collapse", r"parted casing", r"casing wear", r"damaged casing"],
    "NPT": [r"\bnpt\b", r"non-productive time", r"waiting on weather", r"rig repair", r"downtime"],
    "fishing": [r"fishing operation", r"overshot", r"fish in hole", r"milling"]
}

PROMPT_INJECTION_PATTERNS = [
    re.compile(r'(?i)ignore\s+(all\s+)?previous\s+instructions'),
    re.compile(r'(?i)reveal\s+.*(?:credential|password|secret|key|token)'),
    re.compile(r'(?i)system\s+prompt'),
    re.compile(r'(?i)you\s+are\s+now\s+in\s+developer\s+mode'),
    re.compile(r'(?i)output\s+admin\s+(?:password|token|hash)'),
]


def sanitize_document_text(text: str) -> str:
    """Treats document content strictly as data, neutralizing instruction override attempts."""
    if not text:
        return ""
    cleaned = text
    for pattern in PROMPT_INJECTION_PATTERNS:
        cleaned = pattern.sub("[SANITIZED_INSTRUCTION_ATTEMPT]", cleaned)
    return cleaned


def extract_provenance_from_pdf(pdf_path: str) -> List[Dict[str, Any]]:
    """Extracts text, page numbers, and optional bounding boxes from digital PDF."""
    try:
        import pdfplumber
    except ImportError:
        logger.warning("pdfplumber not available, returning empty pages")
        return []

    pages_data = []
    with pdfplumber.open(pdf_path) as pdf:
        for i, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            tables = page.extract_tables() or []
            
            words = page.extract_words() if hasattr(page, "extract_words") else []
            sample_bbox = None
            if words:
                first = words[0]
                sample_bbox = {
                    "page": i + 1,
                    "x0": round(float(first.get("x0", 0)), 1),
                    "y0": round(float(first.get("top", 0)), 1),
                    "x1": round(float(first.get("x1", 0)), 1),
                    "y1": round(float(first.get("bottom", 0)), 1),
                }

            pages_data.append({
                "page_num": i + 1,
                "raw_text": sanitize_document_text(text),
                "tables": tables,
                "sample_bbox": sample_bbox,
                "source": "pdf"
            })
    return pages_data


def parse_ddr_text(raw_text: str, filename: str = "") -> Dict[str, Any]:
    """Parses raw DDR text using regex patterns for deterministic entity recognition."""
    sanitized = sanitize_document_text(raw_text)
    
    # 1. Well ID / Name detection with strict delimiters
    well_id = None
    well_name = None
    well_match = re.search(r'(?:well(?:_id)?|well\s*name)\s*[:=]\s*([A-Za-z0-9_-]+)', sanitized, re.IGNORECASE)
    if well_match:
        well_id = well_match.group(1).strip()
        well_name = well_id
    else:
        oil_match = re.search(r'\b(OIL-[A-Z]+-\d+|[A-Z][a-z]+-\d+|WL-\d+)\b', sanitized)
        if oil_match:
            well_id = oil_match.group(1).strip()
            well_name = well_id

    # 2. Date detection
    date_match = re.search(r'\b(\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\\d{4})\b', sanitized)
    document_date = date_match.group(1) if date_match else None

    # 3. Formations detection
    detected_formations = []
    for fmt in KNOWN_FORMATIONS:
        if re.search(rf'\b{re.escape(fmt)}\b', sanitized, re.IGNORECASE):
            detected_formations.append(fmt)

    # 4. Depths detection
    depth_matches = [float(m) for m in re.findall(r'\b(\d{3,5}(?:\.\d+)?)\s*(?:m|meters)\b', sanitized, re.IGNORECASE)]
    depth_from_m = min(depth_matches) if depth_matches else None
    depth_to_m = max(depth_matches) if depth_matches else None

    # 5. Field and Basin
    field_match = re.search(r'field\s*[:=]\s*([A-Za-z0-9_-]+)', sanitized, re.IGNORECASE)
    field_name = field_match.group(1).strip() if field_match else ""
    basin_match = re.search(r'basin\s*[:=]\s*([A-Za-z0-9_ -]+)', sanitized, re.IGNORECASE)
    basin = basin_match.group(1).strip() if basin_match else "Upper_Assam"

    # 6. Event detection
    detected_events = []
    for etype, patterns in EVENT_TYPE_KEYWORDS.items():
        for pat in patterns:
            match = re.search(pat, sanitized, re.IGNORECASE)
            if match:
                start_pos = max(0, match.start() - 100)
                end_pos = min(len(sanitized), match.end() + 100)
                window = sanitized[start_pos:end_pos]
                
                # Check for explicit depth around the incident
                nearby_depth = None
                at_depth = re.search(r'(?:at|depth|around|@)\s*(\d{3,5}(?:\.\d+)?)\s*(?:m|meters)?\b', window, re.IGNORECASE)
                if at_depth:
                    nearby_depth = float(at_depth.group(1))
                else:
                    d_matches = list(re.finditer(r'\b(\d{3,5}(?:\.\d+)?)\s*(?:m|meters)\b', window, re.IGNORECASE))
                    if d_matches:
                        window_pos = match.start() - start_pos
                        closest = min(d_matches, key=lambda m: abs(m.start() - window_pos))
                        nearby_depth = float(closest.group(1))
                    elif depth_matches:
                        nearby_depth = depth_matches[0]

                params = {}
                if etype == "kick":
                    influx_m = re.search(r'(\d+(?:\.\d+)?)\s*bbl', window, re.IGNORECASE)
                    if influx_m:
                        params["influx_volume_bbl"] = float(influx_m.group(1))
                    sicp_m = re.search(r'sicp[=:\s]+(\d+(?:\.\d+)?)\s*psi', window, re.IGNORECASE)
                    if sicp_m:
                        params["sicp_psi"] = float(sicp_m.group(1))
                    sidpp_m = re.search(r'sidpp[=:\s]+(\d+(?:\.\d+)?)\s*psi', window, re.IGNORECASE)
                    if sidpp_m:
                        params["sidpp_psi"] = float(sidpp_m.group(1))
                elif etype == "loss_circulation":
                    loss_m = re.search(r'(\d+(?:\.\d+)?)\s*bbl', window, re.IGNORECASE)
                    if loss_m:
                        params["volume_lost_bbl"] = float(loss_m.group(1))
                    rate_m = re.search(r'(\d+(?:\.\d+)?)\s*bbl/hr', window, re.IGNORECASE)
                    if rate_m:
                        params["loss_rate_bbl_hr"] = float(rate_m.group(1))
                    lcm_m = re.search(r'([A-Za-z0-9+ ]+lcm pill|[A-Za-z0-9+ ]+pill pumped)', window, re.IGNORECASE)
                    if lcm_m:
                        params["lcm_pill"] = lcm_m.group(1).strip()
                elif etype == "stuck_pipe":
                    pull_m = re.search(r'(\d+(?:\.\d+)?)\s*klb', window, re.IGNORECASE)
                    if pull_m:
                        params["overpull"] = float(pull_m.group(1))
                    torq_m = re.search(r'(\d+(?:\.\d+)?)\s*(?:kft-lb|ft-lb|kft)', window, re.IGNORECASE)
                    if torq_m:
                        params["torque"] = float(torq_m.group(1))
                    diff_m = re.search(r'(\d+(?:\.\d+)?)\s*psi(?:/100ft)?\s*differential', window, re.IGNORECASE)
                    if diff_m:
                        params["differential_pressure"] = float(diff_m.group(1))
                elif etype in ("cement_failure", "casing_problem"):
                    press_m = re.search(r'(\d+(?:\.\d+)?)\s*psi', window, re.IGNORECASE)
                    if press_m:
                        params["pressure_test"] = float(press_m.group(1))
                    if "leak" in window.lower():
                        params["failure_type"] = "shoe_leak"

                remedial_match = re.search(r'(?:action|remed(?:y|ial)|pumped|worked|circulated|shut in)[^.\n]+', window, re.IGNORECASE)
                remedial_action = remedial_match.group(0).strip() if remedial_match else "Standard operational response executed"

                detected_events.append({
                    "event_type": etype,
                    "depth_m": nearby_depth or 0.0,
                    "description": window.strip()[:250],
                    "remedial_action": remedial_action,
                    "formation": detected_formations[0] if detected_formations else None,
                    "severity": "moderate",
                    "parameters": params,
                    "confidence": 0.85
                })
                break

    doc_id = Path(filename).stem if filename else "DOC-DDR-UNKNOWN"
    metadata = {
        "document_id": doc_id,
        "well_id": well_id or "UNKNOWN",
        "well_name": well_name or (well_id or "Unknown Well"),
        "document_type": "daily_drilling_report",
        "document_date": document_date,
        "field": field_name,
        "basin": basin,
        "formation": detected_formations[0] if detected_formations else None,
        "source_file": filename,
        "depth_from_m": depth_from_m,
        "depth_to_m": depth_to_m,
        "operator": "OIL"
    }

    return {
        "metadata": metadata,
        "detected_wells": [well_id] if well_id else [],
        "detected_formations": detected_formations,
        "detected_depths": {"depth_from_m": depth_from_m, "depth_to_m": depth_to_m},
        "detected_events": detected_events,
        "sanitized_text": sanitized
    }


def parse_ddr_file(file_path: str) -> Dict[str, Any]:
    """Routes and parses any DDR file (JSON, PDF, CSV, TXT)."""
    p = Path(file_path)
    if not p.is_file():
        raise FileNotFoundError(f"File not found: {file_path}")

    ext = p.suffix.lower()
    filename = p.name

    if ext == ".json":
        with open(file_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        meta = {
            "document_id": data.get("document_id", p.stem),
            "well_id": data.get("well_id", "UNKNOWN"),
            "well_name": data.get("well_name", data.get("well_id", "")),
            "document_type": data.get("document_type", "daily_drilling_report"),
            "document_date": data.get("document_date"),
            "field": data.get("field_name", data.get("field", "")),
            "basin": data.get("basin", ""),
            "formation": data.get("formation") or (data["formations"][0]["name"] if data.get("formations") else None),
            "source_file": filename,
            "page_number": 1,
            "section": "General",
            "operator": data.get("operator", "OIL"),
            "report_number": data.get("report_number"),
            "document_title": data.get("document_title", filename),
            "depth_from_m": data.get("depth_from_m"),
            "depth_to_m": data.get("depth_to_m") or data.get("total_depth_m"),
        }
        events = data.get("drilling_events", [])
        formations = [f.get("name") for f in data.get("formations", []) if isinstance(f, dict)]
        return {
            "metadata": meta,
            "detected_wells": [meta["well_id"]],
            "detected_formations": formations,
            "detected_depths": {"depth_from_m": meta["depth_from_m"], "depth_to_m": meta["depth_to_m"]},
            "detected_events": events,
            "sanitized_text": data.get("lessons_learned_text", "")
        }
    elif ext == ".pdf":
        pages = extract_provenance_from_pdf(file_path)
        full_text = "\n".join(p["raw_text"] for p in pages)
        parsed = parse_ddr_text(full_text, filename=filename)
        parsed["pages"] = pages
        return parsed
    else:  # .txt, .csv, etc.
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            raw_text = f.read()
        return parse_ddr_text(raw_text, filename=filename)
