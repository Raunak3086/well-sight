"""
eRTMAC Data Simulator
=====================
Generates realistic synthetic drilling data streams that mimic
WITSML-like real-time sensor data from a drilling rig.

Used for demos and SIH hackathon presentations when actual eRTMAC
data is unavailable.
"""

import asyncio
import math
import random
import time
from dataclasses import dataclass, field, asdict
from typing import Optional, AsyncIterator, Any


@dataclass
class DrillingDataPoint:
    """Single data point from a simulated drilling sensor array."""
    timestamp: float
    well_id: str
    depth_m: float
    rop_m_hr: Optional[float] = None              # Rate of Penetration
    wob_klb: Optional[float] = None               # Weight on Bit (kilo-pounds)
    rpm: Optional[float] = None                   # Rotary Speed
    torque_kft_lb: Optional[float] = None         # Torque (kilo-foot-pounds)
    standpipe_pressure_psi: Optional[float] = None
    mud_weight_in_ppg: Optional[float] = None     # Mud Weight In
    mud_weight_out_ppg: Optional[float] = None    # Mud Weight Out
    flow_rate_gpm: Optional[float] = None         # Flow Rate (gallons/min)
    hook_load_klb: Optional[float] = None         # Hook Load
    gas_units: Optional[float] = None             # Total Gas (background gas)
    formation: str = ""
    status: str = "drilling"     # drilling, tripping, circulating, connection

    # Anomaly flags (set by anomaly detector)
    anomalies: list = field(default_factory=list)

    # Extended telemetry fields (Phase 4A)
    ecd: Optional[float] = None                  # Equivalent Circulating Density (ppg)
    temperature_c: Optional[float] = None        # Downhole/Return Mud Temperature (°C)
    anomaly_score: Optional[float] = None        # ML Anomaly Score (0.0 to 1.0)
    anomaly_severity: Optional[str] = None       # normal, warning, high
    anomaly_flags: list = field(default_factory=list) # Contributing feature deviation flags
    model_version: Optional[str] = None          # Anomaly detection model version

    # Historical replay fields (Phase 7)
    historical_timestamp: Optional[float] = None # Historical log epoch timestamp
    historical_datetime: Optional[str] = None    # ISO-8601 string from raw log
    is_replay: bool = False                      # True if from historical replay


class DrillingSimulator:
    """Simulates realistic drilling operations with configurable scenarios.

    The simulator progresses through configurable formation layers,
    adjusting parameters to reflect realistic drilling behavior including:
    - Formation-dependent ROP and torque
    - Realistic parameter correlations
    - Occasional anomalous events (kicks, losses, stuck pipe indicators)
    - Connection/tripping operations
    """

    # Formation profiles: (name, hardness_factor, pore_pressure_ppg, frac_gradient_ppg)
    DEFAULT_FORMATIONS = [
        {"name": "Surface Alluvium",   "top": 0,    "base": 200,  "hardness": 0.3, "pp": 8.5,  "fg": 14.0},
        {"name": "Tipam Sandstone",    "top": 200,  "base": 800,  "hardness": 0.5, "pp": 8.8,  "fg": 13.5},
        {"name": "Girujan Clay",       "top": 800,  "base": 1400, "hardness": 0.7, "pp": 9.2,  "fg": 13.0},
        {"name": "Namsang Sandstone",  "top": 1400, "base": 2200, "hardness": 0.6, "pp": 10.0, "fg": 13.8},
        {"name": "Barail Shale",       "top": 2200, "base": 3000, "hardness": 0.9, "pp": 11.5, "fg": 14.5},
        {"name": "Reservoir Sand",     "top": 3000, "base": 3500, "hardness": 0.4, "pp": 12.0, "fg": 15.0},
    ]

    # Pre-configured anomaly scenarios at specific depths
    DEFAULT_ANOMALY_EVENTS = [
        {"depth": 850,  "type": "loss_circulation", "duration_points": 15, "severity": 0.6},
        {"depth": 1650, "type": "kick_indicator",   "duration_points": 10, "severity": 0.7},
        {"depth": 2400, "type": "stuck_pipe",        "duration_points": 20, "severity": 0.5},
        {"depth": 2850, "type": "torque_spike",      "duration_points": 8,  "severity": 0.8},
    ]

    def __init__(
        self,
        well_id: str = "SIM-001",
        start_depth: float = 0.0,
        target_depth: float = 3200.0,
        base_rop: float = 15.0,
        interval_sec: float = 2.0,
        formations: Optional[list] = None,
        anomaly_events: Optional[list] = None,
        source: Optional[Any] = None,
    ):
        self.well_id = well_id
        self.current_depth = start_depth
        self.target_depth = target_depth
        self.base_rop = base_rop
        self.interval_sec = interval_sec
        self.formations = formations or self.DEFAULT_FORMATIONS
        self.anomaly_events = anomaly_events or self.DEFAULT_ANOMALY_EVENTS
        self.source = source
        self._running = False
        self._active_anomaly = None
        self._anomaly_countdown = 0
        self._connection_countdown = 0
        self._paused = False
        self._last_point: Optional[DrillingDataPoint] = None

    def _get_formation(self, depth: float) -> dict:
        """Returns the formation at the given depth."""
        for fm in self.formations:
            if fm["top"] <= depth < fm["base"]:
                return fm
        return self.formations[-1]

    def _check_anomaly(self, depth: float) -> Optional[dict]:
        """Checks if an anomaly event should trigger at this depth."""
        for event in self.anomaly_events:
            if abs(depth - event["depth"]) < 5 and random.random() < 0.3:
                return event
        return None

    def _generate_point(self) -> Optional[DrillingDataPoint]:
        """Generates a single data point based on current state or historical replay source."""
        if self.source is not None:
            pt = self.source.get_next_point()
            if pt is not None:
                self.current_depth = pt.depth_m
                self._last_point = pt
                return pt
            return None

        fm = self._get_formation(self.current_depth)
        noise = lambda base, pct: base * (1 + random.gauss(0, pct))


        # Base parameters adjusted for formation
        rop = noise(self.base_rop * (1 - fm["hardness"] * 0.6), 0.08)
        wob = noise(15 + fm["hardness"] * 20, 0.05)
        rpm = noise(120 - fm["hardness"] * 30, 0.03)
        torque = noise(5 + fm["hardness"] * 12 + wob * 0.15, 0.06)
        spp = noise(2500 + fm["hardness"] * 1000, 0.04)
        mud_in = fm["pp"] + 0.5 + random.gauss(0, 0.05)
        mud_out = mud_in - 0.1 + random.gauss(0, 0.03)
        flow = noise(450, 0.03)
        hook_load = noise(180 + self.current_depth * 0.02, 0.02)
        gas = noise(20 + random.random() * 10, 0.1)

        status = "drilling"
        anomalies = []

        # Handle connection stops every ~30m (every ~90 points at 15m/hr ROP)
        if self._connection_countdown <= 0 and random.random() < 0.02:
            self._connection_countdown = 3
        if self._connection_countdown > 0:
            self._connection_countdown -= 1
            status = "connection"
            rop = 0
            wob = 0
            rpm = 0
            torque = 0

        # Handle anomaly events
        if self._active_anomaly is None:
            event = self._check_anomaly(self.current_depth)
            if event:
                self._active_anomaly = event
                self._anomaly_countdown = event["duration_points"]

        if self._active_anomaly and self._anomaly_countdown > 0:
            sev = self._active_anomaly["severity"]
            atype = self._active_anomaly["type"]

            if atype == "kick_indicator":
                mud_out += sev * 1.5
                gas *= 1 + sev * 3
                flow *= 1 + sev * 0.3
                spp *= 1 + sev * 0.15
                anomalies.append("kick_indicator")
            elif atype == "loss_circulation":
                flow *= 1 - sev * 0.4
                spp *= 1 - sev * 0.25
                mud_out -= sev * 0.5
                anomalies.append("loss_circulation")
            elif atype == "stuck_pipe":
                torque *= 1 + sev * 2
                hook_load *= 1 + sev * 0.5
                rop *= 0.1
                anomalies.append("stuck_pipe_indicator")
            elif atype == "torque_spike":
                torque *= 1 + sev * 3
                rpm *= 1 - sev * 0.3
                anomalies.append("torque_spike")

            self._anomaly_countdown -= 1
            if self._anomaly_countdown <= 0:
                self._active_anomaly = None

        # Advance depth
        if status == "drilling":
            depth_increment = (rop / 3600) * self.interval_sec
            self.current_depth += depth_increment

        # Calculate realistic ECD and downhole mud return temperature
        ecd = round(max(mud_in + (flow / 1500.0) * 0.4, 0.0), 2)
        temp_c = round(35.0 + (self.current_depth / 100.0) * 2.2 + random.gauss(0, 0.3), 1)

        pt = DrillingDataPoint(
            timestamp=time.time(),
            well_id=self.well_id,
            depth_m=round(self.current_depth, 2),
            rop_m_hr=round(max(rop, 0), 2),
            wob_klb=round(max(wob, 0), 2),
            rpm=round(max(rpm, 0), 1),
            torque_kft_lb=round(max(torque, 0), 2),
            standpipe_pressure_psi=round(max(spp, 0), 1),
            mud_weight_in_ppg=round(max(mud_in, 0), 2),
            mud_weight_out_ppg=round(max(mud_out, 0), 2),
            flow_rate_gpm=round(max(flow, 0), 1),
            hook_load_klb=round(max(hook_load, 0), 2),
            gas_units=round(max(gas, 0), 1),
            formation=fm["name"],
            status=status,
            anomalies=anomalies,
            ecd=ecd,
            temperature_c=temp_c,
            is_replay=False,
        )
        self._last_point = pt
        return pt


    async def stream(self) -> AsyncIterator[dict]:
        """Async generator yielding data points at configured interval."""
        self._running = True
        while self._running:
            if self.source is not None:
                if not self.source.has_more():
                    break
            elif self.current_depth >= self.target_depth:
                break

            if self._paused:
                await asyncio.sleep(0.1)  # Wait while paused
                continue

            point = self._generate_point()
            if point is None:
                if self.source is not None and not self.source.has_more():
                    break
                await asyncio.sleep(0.1)
                continue

            yield asdict(point)

            if self.source is not None and hasattr(self.source, "get_next_delta_sec"):
                delay = self.source.get_next_delta_sec()
                if self.interval_sec < 0.2:
                    delay = min(delay, self.interval_sec)
                await asyncio.sleep(delay)
            else:
                await asyncio.sleep(self.interval_sec)
        self._running = False

    @property
    def running(self) -> bool:
        """Returns True if the simulator is active."""
        return self._running

    def start(self):
        """Starts or marks the simulator as running."""
        self._running = True

    def stop(self):
        """Stops the simulator."""
        self._running = False

    def pause(self):
        """Pauses the simulator stream."""
        self._paused = True

    def resume(self):
        """Resumes the simulator stream."""
        self._paused = False

    @property
    def is_paused(self) -> bool:
        return self._paused

    def get_snapshot(self) -> dict:
        """Returns a single data point (for polling endpoints)."""
        pt = self._generate_point()
        if pt is not None:
            return asdict(pt)
        if self._last_point is not None:
            return asdict(self._last_point)
        return {}

