"""
Telemetry Sources & Historical Playback Foundation
==================================================
Defines the TelemetrySource abstraction for feeding streaming pipelines
either from synthetic rig simulation or historical time-series replays
(e.g., Volve field dataset).
"""

import abc
import bisect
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

    def seek(self, position: int) -> bool:
        """Seeks to a specific record position. Returns True if successful."""
        return False  # Default: not supported

    def pause(self) -> None:
        """Pauses playback."""
        pass

    def resume(self) -> None:
        """Resumes paused playback."""
        pass

    @property
    def total_records(self) -> int:
        """Total number of records in the dataset."""
        return 0

    @property
    def current_position(self) -> int:
        """Current playback position (record index)."""
        return 0

    @property
    def is_paused(self) -> bool:
        """True if playback is currently paused."""
        return False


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
        self.playback_speed = max(0.25, min(playback_speed, 10.0))
        self.loop = loop

        self.records: List[Dict[str, Any]] = []
        self._depth_index: List[float] = []
        self._current_index: int = 0
        self._paused: bool = False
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
        self._depth_index = []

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

                    # Parse historical timestamp
                    dt_str = row.get("DATE_TIME") or row.get("TIMESTAMP") or row.get("TIME")
                    if dt_str:
                        dt_clean = str(dt_str).strip()
                        pt_dict["historical_datetime"] = dt_clean
                        try:
                            iso_str = dt_clean.replace("Z", "+00:00")
                            pt_dict["historical_timestamp"] = datetime.fromisoformat(iso_str).timestamp()
                        except Exception:
                            pt_dict["historical_timestamp"] = None
                    else:
                        pt_dict["historical_datetime"] = None
                        pt_dict["historical_timestamp"] = None

                    pt_dict["timestamp"] = time.time()
                    pt_dict["is_replay"] = True

                    # Map standard numeric channels
                    for std_key, actual_key in header_lookup.items():
                        raw_val = row.get(actual_key)
                        if raw_val is not None and str(raw_val).strip():
                            try:
                                pt_dict[std_key] = float(raw_val)
                            except ValueError:
                                pt_dict[std_key] = None
                        else:
                            pt_dict[std_key] = None

                    # If downhole temperature is not in log, compute geothermal baseline
                    if pt_dict.get("temperature_c") is None:
                        depth_val = pt_dict.get("depth_m", 1000.0) or 1000.0
                        pt_dict["temperature_c"] = round(35.0 + (depth_val / 100.0) * 2.0, 1)

                    pt_dict["status"] = "drilling"
                    pt_dict["formation"] = "Volve Carbonate / Sandstone"
                    pt_dict["anomalies"] = []

                    # Sanitize and validate
                    clean_frame = sanitize_telemetry_frame(pt_dict, fallback_well_id=pt_dict["well_id"])
                    self.records.append(clean_frame)

            # Sort records chronologically
            self.records.sort(
                key=lambda r: (
                    r.get("historical_timestamp") if r.get("historical_timestamp") is not None else float("-inf"),
                    r.get("depth_m", 0.0),
                )
            )
            self._depth_index = [float(r.get("depth_m", 0.0)) for r in self.records]
            logger.info("Loaded %d Volve telemetry points from %s", len(self.records), self.file_path)
        except Exception as e:
            logger.error("Failed to load Volve dataset from %s: %s", self.file_path, e)
            self.records = []
            self._depth_index = []

    def get_next_delta_sec(self) -> float:
        """Calculates proportional scaled delay between consecutive historical records."""
        if not self.records or self._current_index <= 0 or self._current_index >= len(self.records):
            return max(0.01, min(2.0 / max(self.playback_speed, 0.01), 5.0))
        prev_rec = self.records[self._current_index - 1]
        curr_rec = self.records[self._current_index]
        t_prev = prev_rec.get("historical_timestamp")
        t_curr = curr_rec.get("historical_timestamp")
        if t_prev is not None and t_curr is not None and t_curr > t_prev:
            dt = t_curr - t_prev
        else:
            dt = 2.0
        scaled = dt / max(self.playback_speed, 0.01)
        return max(0.01, min(scaled, 5.0))

    def get_next_point(self) -> Optional[DrillingDataPoint]:
        """Returns the next record converted to a DrillingDataPoint. Returns None if paused."""
        if getattr(self, "_paused", False):
            return None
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
            rop_m_hr=rec.get("rop_m_hr"),
            wob_klb=rec.get("wob_klb"),
            rpm=rec.get("rpm"),
            torque_kft_lb=rec.get("torque_kft_lb"),
            standpipe_pressure_psi=rec.get("standpipe_pressure_psi"),
            mud_weight_in_ppg=rec.get("mud_weight_in_ppg"),
            mud_weight_out_ppg=rec.get("mud_weight_out_ppg"),
            flow_rate_gpm=rec.get("flow_rate_gpm"),
            hook_load_klb=rec.get("hook_load_klb"),
            gas_units=rec.get("gas_units"),
            formation=rec.get("formation", "Volve Formation"),
            status=rec.get("status", "drilling"),
            anomalies=rec.get("anomalies", []),
            ecd=rec.get("ecd"),
            temperature_c=rec.get("temperature_c"),
            historical_timestamp=rec.get("historical_timestamp"),
            historical_datetime=rec.get("historical_datetime"),
            is_replay=True,
        )

    def has_more(self) -> bool:
        if self.loop:
            return True
        return self._current_index < len(self.records)

    def reset(self):
        self._current_index = 0

    def seek(self, position: int) -> bool:
        """Seeks to a specific record index. Clamps to valid range."""
        if not self.records:
            return False
        self._current_index = max(0, min(position, len(self.records) - 1))
        logger.info("Replay seeked to position %d of %d", self._current_index, len(self.records))
        return True

    def seek_to_depth(self, depth_m: float) -> bool:
        """Seeks to the record closest to the given depth using binary search. Returns True if found."""
        if not self.records or not self._depth_index:
            return False
        if depth_m <= self._depth_index[0]:
            self._current_index = 0
            logger.info("Replay seeked to depth %sm (before start) -> position 0", depth_m)
            return True
        if depth_m >= self._depth_index[-1]:
            self._current_index = len(self.records) - 1
            logger.info("Replay seeked to depth %sm (after end) -> position %d", depth_m, self._current_index)
            return True

        idx = bisect.bisect_left(self._depth_index, depth_m)
        if idx > 0:
            d_prev = abs(self._depth_index[idx - 1] - depth_m)
            d_curr = abs(self._depth_index[idx] - depth_m)
            self._current_index = idx - 1 if d_prev <= d_curr else idx
        else:
            self._current_index = 0
        logger.info("Replay seeked to depth %sm -> position %d", depth_m, self._current_index)
        return True

    def pause(self) -> None:
        """Pauses playback."""
        self._paused = True
        logger.info("Replay paused")

    def resume(self) -> None:
        """Resumes paused playback."""
        self._paused = False
        logger.info("Replay resumed")

    @property
    def total_records(self) -> int:
        return len(self.records)

    @property
    def current_position(self) -> int:
        return self._current_index

    @property
    def is_paused(self) -> bool:
        return getattr(self, '_paused', False)
