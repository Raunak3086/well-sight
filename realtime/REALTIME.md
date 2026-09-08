# Real-Time Drilling Simulation & Proactive Alert Engine

The `realtime/` module provides a high-fidelity synthetic drilling data streaming engine and a real-time proactive alert evaluation engine. It enables real-time monitoring of drilling telemetry, geological formation transitions, anomaly injection, and automated rule-based hazard detection against historical offset well baselines.

This module fulfills **SIH PS-26121 Requirement (vi)**: *"Generate real-time alerts and recommendations to assist drilling engineers in proactive decision-making."*

---

## Directory Structure

```
d:/PROJECTS/well-sight/realtime/
├── __init__.py           # Package marker and module overview
├── simulator.py          # eRTMAC WITSML-like synthetic drilling stream generator (~250 lines)
├── alert_engine.py       # Rule-based proactive alert detection and lifecycle manager (~300 lines)
└── REALTIME.md           # Module documentation (this file)
```

### Module File Map

| File | Primary Classes / Functions | Purpose |
| :--- | :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/realtime/__init__.py) | Package initialization | Module declaration for real-time telemetry simulation and alert processing. |
| [`simulator.py`](file:///d:/PROJECTS/well-sight/realtime/simulator.py) | [`DrillingSimulator`](file:///d:/PROJECTS/well-sight/realtime/simulator.py#L42-L214), [`DrillingDataPoint`](file:///d:/PROJECTS/well-sight/realtime/simulator.py#L19-L40) | Synthetic WITSML-like drilling stream generator modeling geological formations, physical parameter correlations, connection stops, and drilling anomalies. |
| [`alert_engine.py`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py) | [`AlertEngine`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L48-L317), [`Alert`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L29-L46), [`AlertSeverity`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L21-L26) | Proactive safety and operational alert engine evaluating real-time drilling metrics against offset baselines and rule thresholds. |

---

## Architectural Workflow

The following Mermaid diagram illustrates the data flow from the [`DrillingSimulator`](file:///d:/PROJECTS/well-sight/realtime/simulator.py#L42-L214) through the [`AlertEngine`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L48-L317) to the client delivery mechanisms (WebSocket, SSE, REST Snapshot).

```mermaid
flowchart TD
    subgraph RealTimeSimulation["Real-Time Simulation Layer (simulator.py)"]
        DS["DrillingSimulator"]
        FM["Formation Layer Model\n(Hardness, PP, FG)"]
        Noise["Gaussian Noise &\nParameter Correlations"]
        AnomGen["Anomaly Generator\n(Kicks, Losses, Stuck Pipe, Torque)"]
        Conn["Connection Stop Logic\n(~30m interval)"]
        
        DS --> FM
        FM --> Noise
        AnomGen --> Noise
        Conn --> Noise
        Noise --> DP["DrillingDataPoint\n(ROP, WOB, RPM, Torque, SPP, MW, Flow, Gas, Depth)"]
    end

    subgraph ProactiveAlerting["Proactive Alert Layer (alert_engine.py)"]
        AE["AlertEngine"]
        Baselines["Offset Well Baselines\n(Kick Depths, Loss Zones, Min MW, Avg Flow/Torque)"]
        Rules["7 Alert Rules Evaluation"]
        Cooldown["Cooldown Filter\n(60s per category)"]
        ActiveAlerts["Active Alerts Registry &\nHistory Buffer"]

        DP --> AE
        Baselines --> AE
        AE --> Rules
        Rules --> Cooldown
        Cooldown --> ActiveAlerts
    end

    subgraph APILayer["FastAPI Gateway (api/main.py)"]
        WSEndpoint["WebSocket: /ws/realtime"]
        SSEEndpoint["SSE: /sse/realtime"]
        SnapEndpoint["REST: /realtime/snapshot"]
        AlertsEndpoint["REST: /alerts/active & /alerts/history"]
        DismissEndpoint["REST: /alerts/{id}/dismiss"]

        DP -.-> WSEndpoint
        ActiveAlerts -.-> WSEndpoint
        DP -.-> SSEEndpoint
        ActiveAlerts -.-> SSEEndpoint
        DP -.-> SnapEndpoint
        ActiveAlerts -.-> AlertsEndpoint
        DismissEndpoint -.-> ActiveAlerts
    end
```

---

## eRTMAC Drilling Simulator (`simulator.py`)

The [`DrillingSimulator`](file:///d:/PROJECTS/well-sight/realtime/simulator.py#L42-L214) class produces realistic drilling operations data with realistic physical coupling:
- Harder formations reduce ROP and increase Weight on Bit (WOB), RPM resistance, and Torque.
- Hook load increases linearly with measured depth ($180 + \text{depth} \times 0.02$).
- Random connection stops occur approximately every 30 meters of drilling (2% chance per step), setting ROP, WOB, RPM, and Torque to zero while status switches to `"connection"`.
- Continuous background Gaussian noise ($\pm 2\%$ to $\pm 10\%$) is applied to all sensor readings.

### Simulator Configuration Options

| Parameter | Type | Default Value | Description |
| :--- | :--- | :--- | :--- |
| `well_id` | `str` | `"SIM-001"` | Unique identifier for the simulated wellbore. |
| `start_depth` | `float` | `0.0` | Initial measured depth (meters) where drilling begins. |
| `target_depth` | `float` | `3200.0` | Total measured depth (meters) where simulation stops. |
| `base_rop` | `float` | `15.0` | Nominal rate of penetration (m/hr) before formation and noise scaling. |
| `interval_sec` | `float` | `2.0` | Time delay between emitted telemetry data points in seconds. |
| `formations` | `Optional[list]` | `DEFAULT_FORMATIONS` | Custom list of formation layer dictionaries. |
| `anomaly_events` | `Optional[list]` | `DEFAULT_ANOMALY_EVENTS`| Custom list of anomaly trigger definitions. |

### Stratigraphic Formation Layers (`DEFAULT_FORMATIONS`)

The simulator models 6 geological layers based on Upper Assam / typical petroliferous basin stratigraphy:

| Formation Name | Top Depth (m) | Base Depth (m) | Hardness Factor (0-1) | Pore Pressure `pp` (ppg) | Fracture Gradient `fg` (ppg) | Drilling Characteristics |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Surface Alluvium** | `0` | `200` | `0.3` | `8.5` | `14.0` | Unconsolidated shallow sediments, high ROP, low torque, low mud weight. |
| **Tipam Sandstone** | `200` | `800` | `0.5` | `8.8` | `13.5` | Moderately hard sandstone, stable borehole conditions. |
| **Girujan Clay** | `800` | `1400` | `0.7` | `9.2` | `13.0` | Reactive swelling clay, higher torque, narrow mud weight window. |
| **Namsang Sandstone** | `1400` | `2200` | `0.6` | `10.0` | `13.8` | Interbedded sandstone/siltstone, moderate penetration rate. |
| **Barail Shale** | `2200` | `3000` | `0.9` | `11.5` | `14.5` | High-pressure hard shale, low ROP, elevated torque, overpressure hazard. |
| **Reservoir Sand** | `3000` | `3500` | `0.4` | `12.0` | `15.0` | Target hydrocarbon reservoir, fast drilling, elevated gas readings. |

### Pre-Configured Anomaly Events (`DEFAULT_ANOMALY_EVENTS`)

When the drilling depth reaches within $\pm 5\text{m}$ of a configured depth, the simulator initiates an anomaly scenario with a 30% trigger probability:

| Anomaly Type | Trigger Depth (m) | Duration (points) | Severity | Telemetry Signature & Deviations |
| :--- | :---: | :---: | :---: | :--- |
| `loss_circulation` | `850` | `15` | `0.6` | Flow rate drops by $24\%$ ($40\% \times 0.6$), SPP drops by $15\%$, mud weight out drops by $0.3\text{ ppg}$. |
| `kick_indicator` | `1650` | `10` | `0.7` | Mud weight out spikes by $+1.05\text{ ppg}$, gas spikes by $+210\%$, flow rate gains $+21\%$, SPP increases $+10.5\%$. |
| `stuck_pipe` | `2400` | `20` | `0.5` | Torque increases $+100\%$, hook load increases $+25\%$, ROP drops by $90\%$ ($0.1\times$). |
| `torque_spike` | `2850` | `8` | `0.8` | Torque spikes by $+240\%$, rotary RPM decreases by $24\%$. |

### Telemetry Data Point Schema (`DrillingDataPoint`)

Each telemetry packet generated by [`_generate_point()`](file:///d:/PROJECTS/well-sight/realtime/simulator.py#L107-L196) conforms to the following schema:

| Field Name | Type | Unit | Description |
| :--- | :--- | :--- | :--- |
| `timestamp` | `float` | Unix seconds | Precise epoch timestamp when sensor readings were captured. |
| `well_id` | `str` | — | Wellbore identifier (e.g., `"SIM-001"`). |
| `depth_m` | `float` | meters (m) | Current measured drilling depth, rounded to 2 decimal places. |
| `rop_m_hr` | `float` | m/hr | Rate of Penetration, calculated from formation hardness and noise. |
| `wob_klb` | `float` | kilo-pounds (klb) | Weight on Bit applied to the drill bit. |
| `rpm` | `float` | RPM | Rotary table / top drive rotational speed. |
| `torque_kft_lb` | `float` | kft-lb | Drill string torque in kilo-foot-pounds. |
| `standpipe_pressure_psi`| `float` | psi | Standpipe Pressure (SPP) from the mud circulating system. |
| `mud_weight_in_ppg` | `float` | ppg | Active mud weight entering the drill string. |
| `mud_weight_out_ppg` | `float` | ppg | Mud weight measured in the return flow line. |
| `flow_rate_gpm` | `float` | GPM | Drilling fluid circulating pump rate in gallons per minute. |
| `hook_load_klb` | `float` | kilo-pounds (klb) | Total suspended load supported by the derrick hook. |
| `gas_units` | `float` | units | Total background gas units detected in return mud. |
| `formation` | `str` | — | Name of the active geological formation currently being penetrated. |
| `status` | `str` | — | Operational state (`"drilling"`, `"connection"`, `"tripping"`, `"circulating"`). |
| `anomalies` | `list[str]` | — | Active anomaly tags (e.g. `["kick_indicator"]`, `["loss_circulation"]`). |

---

## Proactive Alert Engine (`alert_engine.py`)

The [`AlertEngine`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L48-L317) evaluates every incoming [`DrillingDataPoint`](file:///d:/PROJECTS/well-sight/realtime/simulator.py#L19-L40) against offset well baselines derived from historical well datasets.

### Alert Severity Levels

The engine categorizes alerts into 5 discrete severity tiers defined by [`AlertSeverity`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L21-L26):

```
CRITICAL ──► Immediate well control hazard (well shut-in, pipe stuck, imminent kick zone)
HIGH     ──► Serious operational hazard (torque spike, loss of circulation, low mud weight)
MEDIUM   ──► Cautionary proximity or elevated readings (approaching loss zone, gas > 50 units)
LOW      ──► Advisory minor parameter deviation
INFO     ──► Informational baseline updates and notifications
```

| Severity Level | Value | Visual Badge / Color | Operational Implication |
| :--- | :--- | :--- | :--- |
| `CRITICAL` | `"critical"` | 🔴 Red | Immediate action required. Risk of blowout, stuck pipe, or severe equipment damage. |
| `HIGH` | `"high"` | 🟠 Orange | Elevated operational risk. Immediate parameter adjustment or inspection warranted. |
| `MEDIUM` | `"medium"` | 🟡 Yellow | Proactive caution. Heightened monitoring or preparatory treatments recommended. |
| `LOW` | `"low"` | 🔵 Blue | Minor variance from offset norms. Continue observing trends. |
| `INFO` | `"info"` | ⚪ Gray | Informational event or standard state change notification. |

### Rule-Based Alert Specifications (7 Rules)

| # | Rule Name | Category | Severity | Trigger Condition | Recommended Action |
| :-: | :--- | :--- | :---: | :--- | :--- |
| **1** | **Historical Kick Proximity** | `kick_proximity` | `CRITICAL` | Current depth is within $50\text{m}$ above a known historical kick depth in offset wells: `0 < (kick_depth - depth) <= 50`. | Increase vigilance on flow checks. Consider increasing mud weight by 0.2–0.5 ppg. Prepare well control equipment. |
| **2** | **Low Mud Weight** | `mud_weight_low` | `HIGH` | Current active mud weight is $> 0.2\text{ ppg}$ below the minimum mud weight recorded across offset wells: `current_mw < min_offset_mw - 0.2`. | Consider increasing mud weight to at least `min_offset_mw` ppg to maintain wellbore stability. |
| **3** | **Torque Spike** | `torque_spike` | `HIGH` | Measured torque exceeds $2.0\times$ the baseline average torque: `torque > avg_torque * 2.0`. | Reduce WOB, increase RPM, and circulate. Check for tight hole or formation caving. Consider wiper trip if persistent. |
| **4a**| **Flow Drop (Losses)** | `flow_drop` | `HIGH` | Measured flow rate drops $> 30\%$ below baseline flow rate: `flow < avg_flow_rate * 0.7`. | Check for losses. Prepare LCM (Lost Circulation Material). Consider reducing pump rate and monitoring pit volume. |
| **4b**| **Flow Gain (Kick/Influx)**| `flow_gain` | `CRITICAL` | Measured flow rate exceeds baseline flow rate by $> 20\%$: `flow > avg_flow_rate * 1.2`. | **STOP DRILLING immediately.** Perform flow check. If confirmed, initiate well shut-in procedure. |
| **5a**| **Elevated Gas (High)** | `gas_increase` | `HIGH` | Total background gas units exceed 100: `gas_units > 100`. | Monitor gas trend closely. Perform flow check. Ensure degasser and gas detectors are operational. Consider increasing mud weight. |
| **5b**| **Gas Above Normal** | `gas_increase` | `MEDIUM` | Total background gas units exceed 50 (and $\le 100$): `gas_units > 50`. | Continue monitoring. Log gas composition. No immediate action required unless trending upward. |
| **6** | **Loss Zone Proximity** | `loss_proximity` | `MEDIUM` | Current depth is within $30\text{m}$ above a historical lost circulation zone in offset wells: `0 < (loss_depth - depth) <= 30`. | Pre-treat mud with LCM. Reduce pump rate when entering the zone. Monitor pit volume and return flow closely. |
| **7** | **Stuck Pipe Indicators** | `stuck_pipe` | `CRITICAL` | Simultaneous occurrence of elevated torque ($> 1.5\times$ baseline), elevated hook load ($> 1.3\times$ baseline), and stalled ROP ($< 2.0\text{ m/hr}$). | Immediately attempt to work the pipe. Apply overpull/slack-off. If mechanical stuck, spot pill. If differential, reduce mud weight. |

### Alert Lifecycle & Cooldown Management

1. **Cooldown Suppression**: To prevent alarm fatigue, [`_in_cooldown()`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L75-L78) enforces a minimum interval of **60 seconds** between successive alerts of the same `category`.
2. **Active Alert Registry**: Generated alerts are stored in `_active_alerts` indexed by `alert_id` (e.g. `ALERT-0001`).
3. **History Buffer**: A rolling log of the last 50+ alerts is maintained in `_alert_history`.
4. **Dismissal**: Operators can dismiss active alerts via [`dismiss_alert(alert_id)`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L306-L312), flagging `auto_dismissed = True`.
5. **Dynamic Baseline Updates**: The engine can update its offset statistics at runtime via [`update_baselines(new_baselines)`](file:///d:/PROJECTS/well-sight/realtime/alert_engine.py#L313-L317).

---

## API Integration (`api/main.py`)

The real-time simulator and alert engine integrate directly into the FastAPI backend via three communication modes: **WebSockets**, **Server-Sent Events (SSE)**, and **REST Polling**.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Frontend / Rig Dashboard
    participant API as FastAPI Gateway
    participant Sim as DrillingSimulator
    participant Alert as AlertEngine

    Note over Client,API: 1. Start Simulation with Offset Context
    Client->>API: POST /realtime/start { well_id, lat, lon, radius_km, ... }
    API->>API: generate_offset_map(lat, lon) -> compute_offset_stats()
    API->>Alert: AlertEngine(offset_baselines)
    API->>Sim: DrillingSimulator(well_id, start_depth, target_depth, base_rop)
    API-->>Client: 200 OK {"status": "started", "well_id": "SIM-001"}

    Note over Client,API: 2. Continuous Telemetry Stream
    alt WebSocket Streaming
        Client->>API: WS /ws/realtime
        loop Every interval_sec (e.g. 2.0s)
            Sim->>API: yield DrillingDataPoint
            API->>Alert: evaluate(point)
            Alert-->>API: list[Alert]
            API-->>Client: JSON { type: "drilling_data", data: point, alerts: [...], active_alert_count: N }
        end
    else Server-Sent Events (SSE)
        Client->>API: GET /sse/realtime
        loop Every interval_sec
            Sim->>API: yield DrillingDataPoint
            API->>Alert: evaluate(point)
            Alert-->>API: list[Alert]
            API-->>Client: data: {"data": point, "alerts": [...]}
        end
    else REST Polling
        Client->>API: GET /realtime/snapshot
        Sim->>API: get_snapshot()
        API->>Alert: evaluate(point)
        API-->>Client: 200 OK {"data": point, "alerts": [...]}
    end

    Note over Client,API: 3. Alert Management
    Client->>API: GET /alerts/active
    API->>Alert: get_active_alerts()
    API-->>Client: list[Alert]

    Client->>API: POST /alerts/ALERT-0001/dismiss
    API->>Alert: dismiss_alert("ALERT-0001")
    API-->>Client: 200 OK {"status": "dismissed", "alert_id": "ALERT-0001"}

    Note over Client,API: 4. Stop Simulation
    Client->>API: POST /realtime/stop
    API->>Sim: stop()
    API-->>Client: 200 OK {"status": "stopped"}
```

### Endpoints Summary

| Endpoint | Method / Protocol | Request Payload / Params | Response Payload | Description |
| :--- | :---: | :--- | :--- | :--- |
| `/realtime/start` | `POST` | `SimulatorConfig` (`well_id`, `start_depth`, `target_depth`, `base_rop`, `interval_sec`, `lat`, `lon`, `radius_km`) | `{"status": "started", "well_id": str, "target_depth": float}` | Initializes the simulator and computes offset baselines for alerts if coordinates are supplied. |
| `/realtime/stop` | `POST` | None | `{"status": "stopped" \| "not_running"}` | Halts the background simulation loop. |
| `/realtime/snapshot` | `GET` | None | `{"data": DrillingDataPoint, "alerts": list[Alert]}` | Fetches a single instantaneous telemetry reading with newly triggered alerts. |
| `/ws/realtime` | `WebSocket` | WebSocket connection handshake | Stream of JSON objects with `type`, `data`, `alerts`, and `active_alert_count` | High-frequency bidirectional stream emitting drilling metrics every `interval_sec`. |
| `/sse/realtime` | `GET` (SSE) | HTTP `Accept: text/event-stream` | Text event stream of `data: {"data": point, "alerts": alerts}` | Unidirectional event stream for clients without WebSocket support. |
| `/alerts/active` | `GET` | None | `list[Alert]` | Retrieves all non-dismissed active alerts. |
| `/alerts/history` | `GET` | `limit: int = 50` | `list[Alert]` | Returns historical alerts in chronological order up to `limit`. |
| `/alerts/{alert_id}/dismiss` | `POST` | Path parameter `alert_id: str` | `{"status": "dismissed", "alert_id": str}` | Dismisses an active alert from the active registry. |

---

## Example Usage

### Python Standalone Simulation

```python
import asyncio
from realtime.simulator import DrillingSimulator
from realtime.alert_engine import AlertEngine, AlertSeverity

async def main():
    # 1. Initialize simulator and alert engine with offset baselines
    simulator = DrillingSimulator(
        well_id="TEST-WELL-01",
        start_depth=840.0,
        target_depth=900.0,
        interval_sec=1.0,
    )
    
    baselines = {
        "offset_kick_depths": [1650.0],
        "offset_loss_depths": [850.0],
        "min_offset_mud_weight": 9.0,
        "avg_torque": 8.5,
        "avg_flow_rate": 450.0,
        "avg_hook_load": 190.0,
    }
    alert_engine = AlertEngine(offset_baselines=baselines)

    # 2. Stream and process telemetry
    print("Starting drilling simulation...")
    async for point in simulator.stream():
        print(f"Depth: {point['depth_m']}m | ROP: {point['rop_m_hr']} m/hr | Formation: {point['formation']}")
        
        # Evaluate for proactive alerts
        alerts = alert_engine.evaluate(point)
        for alert in alerts:
            print(f"[{alert.severity.upper()}] {alert.title}: {alert.message}")
            print(f"  Recommended Action: {alert.recommended_action}")

if __name__ == "__main__":
    asyncio.run(main())
```

### WebSocket Client (JavaScript)

```javascript
const ws = new WebSocket("ws://localhost:8000/ws/realtime");

ws.onopen = () => {
    console.log("Connected to Real-Time Drilling Telemetry Stream");
};

ws.onmessage = (event) => {
    const payload = JSON.parse(event.data);
    const { data, alerts, active_alert_count } = payload;

    // Update real-time gauges / strip charts
    updateDepthGauge(data.depth_m);
    updateRopChart(data.rop_m_hr);
    updateTorqueChart(data.torque_kft_lb);

    // Display incoming alerts
    if (alerts && alerts.length > 0) {
        alerts.forEach((alert) => {
            triggerAlertBanner(alert.severity, alert.title, alert.recommended_action);
        });
    }
};

ws.onerror = (err) => console.error("WebSocket Error:", err);
ws.onclose = () => console.log("Drilling telemetry stream closed.");
```
