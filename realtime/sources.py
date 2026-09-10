"""
Telemetry Sources & Historical Playback Foundation
==================================================
Defines the TelemetrySource abstraction for feeding streaming pipelines
either from synthetic rig simulation or historical time-series replays
(e.g., Volve field dataset).
"""

import abc
import csv
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, Iterator, List, Optional

from realtime.simulator import DrillingDataPoint
from realtime.validation import sanitize_telemetry_frame, validate_telemetry_frame

logger = logging.getLogger(__name__)

# Default location for the Volve sample fixture
DEFAULT_FIXTURE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data", "fixtures", "volve_sample.csv"
)


class TelemetrySource(abc.ABC):
    """Abstract base class for all drilling telemetry feeds."""

    @property
    @abc.abstractmethod
    def source_name(self) -> str:
        """Name of the telemetry source (e.g. 'synthetic', 'volve')."""
        pass

    @abc.abstractmethod
    def get_next_point(self) -> Optional[DrillingDataPoint]:
        """Produces the next instantaneous drilling data point."""
        pass

    @abc.abstractmethod
    def has_more(self) -> bool:
        """Returns True if points remain in the stream."""
        pass

    @abc.abstractmethod
    def reset(self):
        """Resets the playback position or simulation parameters."""
        pass


class SyntheticTelemetrySource(TelemetrySource):
    """
    Adapter wrapping synthetic drilling rig simulation.
    Generates dynamic formation changes and sensor noise.
    """

    def __init__(
        self,
        well_id: str = "SIM-001",
        start_depth: float = 0.0,
        target_depth: float = 3500.0,
        base_rop: float = 15.0,
    ):
        from realtime.simulator import DrillingSimulator
        self._sim = DrillingSimulator(
            well_id=well_id,
            start_depth=start_depth,
            target_depth=target_depth,
            base_rop=base_rop,
        )
        self.well_id = well_id

    @property
    def source_name(self) -> str:
        return "synthetic"

    def get_next_point(self) -> Optional[DrillingDataPoint]:
        return self._sim._generate_point()

    def has_more(self) -> bool:
        return self._sim.current_depth < self._sim.target_depth

    def reset(self):
        self._sim.current_depth = 0.0
        self._sim._active_anomaly = None


class VolveTelemetrySource(TelemetrySource):
    """
    Replays historical drilling time-series records from Volve or Volve-like CSV logs.
    Supports configurable file paths, channel mapping, unit normalization,
    and accelerated playback speed multipliers (1x, 2x, 5x, 10x).
    """

    # Common WITSML / CSV column name aliases mapped to standard attributes
    COLUMN_MAPPING = {
        "depth_m": ["BIT_DEPTH", "DEPTH", "DEPT", "DEPTH_M", "BIT_DEPTH_M"],
        "rop_m_hr": ["ROP", "ROPA", "ROP_M_HR", "RATE_OF_PENETRATION"],
        "wob_klb": ["WOB", "WOBA", "WOB_KLB", "WEIGHT_ON_BIT"],
        "rpm": ["RPM", "ROTV", "ROTARY_SPEED"],
        "torque_kft_lb": ["TORQUE", "TORQ", "TORQUE_KFT_LB", "SURFACE_TORQUE"],
        "standpipe_pressure_psi": ["SPP", "STANDPIPE_PRESSURE", "SPP_PSI", "PUMP_PRESS"],
        "flow_rate_gpm": ["FLOW_IN", "FLOWRATE", "FLOW_RATE_GPM", "PUMP_FLOW"],
        "mud_weight_in_ppg": ["MUD_WEIGHT", "MUD_IN", "MUD_WEIGHT_IN_PPG", "MUD_DENSITY"],
        "mud_weight_out_ppg": ["MUD_OUT", "MUD_WEIGHT_OUT_PPG"],
        "ecd": ["ECD", "ECD_PPG", "EQUIV_CIRC_DENSITY"],
        "hook_load_klb": ["HOOK_LOAD", "HKLD", "HOOK_LOAD_KLB"],
        "gas_units": ["TOTAL_GAS", "GAS", "GAS_UNITS"],
        "temperature_c": ["TEMP", "TEMP_C", "MUD_TEMP", "TEMPERATURE"],
    }

    def __init__(
        self,
        file_path: Optional[str] = None,
        well_id: Optional[str] = None,
        playback_speed: float = 1.0,
        loop: bool = True,
    ):
        """
        Args:
            file_path: Path to Volve CSV. If None, checks env 'VOLVE_DATA_PATH',
                       falling back to deterministic fixture 'data/fixtures/volve_sample.csv'.
            well_id: Override well ID if desired.
            playback_speed: Multiplier (1.0, 2.0, 5.0, 10.0).
            loop: If True, loops back to the start when file rows are exhausted.
        """
        env_path = os.environ.get("VOLVE_DATA_PATH")
        self.file_path = file_path or env_path or DEFAULT_FIXTURE_PATH
        self.requested_well_id = well_id
        self.playback_speed = max(1.0, min(playback_speed, 10.0))
        self.loop = loop

        self.records: List[Dict[str, Any]] = []
        self._current_index: int = 0
        self.is_fixture_data: bool = False

        self._load_dataset()

    @property
    def source_name(self) -> str:
        return "volve"

    def _load_dataset(self):
        """Loads and parses the CSV file into standardized telemetry records."""
        if not os.path.exists(self.file_path):
            logger.warning(
                f"Volve dataset path '{self.file_path}' not found. "
                f"Falling back to fixture at '{DEFAULT_FIXTURE_PATH}'."
            )
            self.file_path = DEFAULT_FIXTURE_PATH

        self.is_fixture_data = "fixture" in self.file_path.lower() or "sample" in self.file_path.lower()
        self.records = []

        try:
            with open(self.file_path, "r", encoding="utf-8") as f:
                # Filter out comment lines
                lines = [line for line in f if not line.strip().startswith("#")]
                reader = csv.DictReader(lines)
                if not reader.fieldnames:
                    return

                # Build column alias resolution map
                header_lookup: Dict[str, str] = {}
                for standard_col, aliases in self.COLUMN_MAPPING.items():
                    for alias in aliases:
                        for actual_hdr in reader.fieldnames:
                            if actual_hdr.strip().upper() == alias:
                                header_lookup[standard_col] = actual_hdr
                                break
                        if standard_col in header_lookup:
                            break

                for row in reader:
                    pt_dict: Dict[str, Any] = {}

                    # Resolve well ID
                    well_val = self.requested_well_id or row.get("WELL_NAME") or row.get("WELL_ID") or "VOLVE-01"
                    pt_dict["well_id"] = str(well_val).strip()

                    # Parse timestamp
                    dt_str = row.get("DATE_TIME") or row.get("TIMESTAMP") or row.get("TIME")
                    if dt_str:
                        try:
                            # Handle ISO 8601 or standard datetime
                            dt_clean = dt_str.replace("Z", "+00:00")
                            pt_dict["timestamp"] = datetime.fromisoformat(dt_clean).timestamp()
                        except Exception:
                            pt_dict["timestamp"] = time.time()
                    else:
                        pt_dict["timestamp"] = time.time()

                    # Map standard numeric channels
                    for std_key, actual_key in header_lookup.items():
                        raw_val = row.get(actual_key)
                        if raw_val is not None and str(raw_val).strip():
                            try:
                                pt_dict[std_key] = float(raw_val)
                            except ValueError:
                                pass

                    # Default fallback values for non-provided telemetry channels
                    if "mud_weight_out_ppg" not in pt_dict and "mud_weight_in_ppg" in pt_dict:
                        pt_dict["mud_weight_out_ppg"] = round(pt_dict["mud_weight_in_ppg"] - 0.1, 2)
                    if "ecd" not in pt_dict and "mud_weight_in_ppg" in pt_dict:
                        pt_dict["ecd"] = round(pt_dict["mud_weight_in_ppg"] + 0.4, 2)
                    if "temperature_c" not in pt_dict:
                        depth = pt_dict.get("depth_m", 1000.0)
                        pt_dict["temperature_c"] = round(35.0 + (depth / 100.0) * 2.0, 1)

                    pt_dict["status"] = "drilling"
                    pt_dict["formation"] = "Volve Carbonate / Sandstone"
                    pt_dict["anomalies"] = []

                    # Sanitize and validate
                    clean_frame = sanitize_telemetry_frame(pt_dict, fallback_well_id=pt_dict["well_id"])
                    self.records.append(clean_frame)

            logger.info(f"Loaded {len(self.records)} Volve telemetry points from {self.file_path}")
        except Exception as e:
            logger.error(f"Failed to load Volve dataset from {self.file_path}: {e}")
            self.records = []

    def get_next_point(self) -> Optional[DrillingDataPoint]:
        """Returns the next record converted to a DrillingDataPoint."""
        if not self.records:
            return None

        if self._current_index >= len(self.records):
            if self.loop:
                self._current_index = 0
            else:
                return None

        rec = self.records[self._current_index]
        self._current_index += 1

        return DrillingDataPoint(
            timestamp=time.time(),  # Real-time replay epoch timestamp
            well_id=rec.get("well_id", "VOLVE-01"),
            depth_m=rec.get("depth_m", 0.0),
            rop_m_hr=rec.get("rop_m_hr", 0.0),
            wob_klb=rec.get("wob_klb", 0.0),
            rpm=rec.get("rpm", 0.0),
            torque_kft_lb=rec.get("torque_kft_lb", 0.0),
            standpipe_pressure_psi=rec.get("standpipe_pressure_psi", 0.0),
            mud_weight_in_ppg=rec.get("mud_weight_in_ppg") or 10.0,
            mud_weight_out_ppg=rec.get("mud_weight_out_ppg") or 9.9,
            flow_rate_gpm=rec.get("flow_rate_gpm", 0.0),
            hook_load_klb=rec.get("hook_load_klb", 180.0),
            gas_units=rec.get("gas_units", 10.0),
            formation=rec.get("formation", "Volve Formation"),
            status=rec.get("status", "drilling"),
            anomalies=rec.get("anomalies", []),
            ecd=rec.get("ecd"),
            temperature_c=rec.get("temperature_c"),
        )

    def has_more(self) -> bool:
        if self.loop:
            return True
        return self._current_index < len(self.records)

    def reset(self):
        self._current_index = 0
