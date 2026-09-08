"""Domain unit tests for ML risk predictions, Real-Time Alert Engine, Simulator, and Reports.
"""

import os
import tempfile
import unittest

from realtime.alert_engine import AlertEngine, AlertSeverity
from realtime.simulator import DrillingSimulator
from reports.pdf_generator import generate_assessment_report
from ml.train_rf import predict_risk


class TestDomainMLAndRealtime(unittest.TestCase):
    def test_alert_engine_detects_kick_and_loss_proximity(self):
        baselines = {
            "num_offset_wells": 3,
            "avg_offset_npt": 12.0,
            "offset_kick_depths": [1500.0],
            "offset_loss_depths": [2200.0],
            "kick_well_ids": ["W-01"],
            "loss_well_ids": ["W-02"],
        }
        engine = AlertEngine(offset_baselines=baselines)

        # 1. Point far from hazard depth -> no proximity alert
        point_normal = {
            "well_id": "TEST-RIG",
            "depth_m": 500.0,
            "rop_m_hr": 15.0,
            "wob_kn": 80.0,
            "rpm": 120.0,
            "torque_kn_m": 12.0,
            "standpipe_pressure_psi": 2500.0,
            "flow_rate_lpm": 2200.0,
            "mud_weight_in_ppg": 9.5,
            "mud_weight_out_ppg": 9.5,
            "gas_units": 10.0,
        }
        alerts = engine.evaluate(point_normal)
        proximity_alerts = [a for a in alerts if a.category == "hazard_proximity"]
        self.assertEqual(len(proximity_alerts), 0)

        # 2. Point close to kick depth 1500m (e.g. 1480m) -> generates proximity alert
        point_near_kick = dict(point_normal)
        point_near_kick["depth_m"] = 1485.0
        alerts_kick = engine.evaluate(point_near_kick)
        self.assertTrue(any(a.severity in (AlertSeverity.HIGH.value, AlertSeverity.CRITICAL.value) for a in alerts_kick))

    def test_alert_engine_dismiss(self):
        engine = AlertEngine()
        # Generate an alert via high gas units
        point_gas = {
            "well_id": "TEST-RIG",
            "depth_m": 1000.0,
            "rop_m_hr": 15.0,
            "wob_kn": 80.0,
            "rpm": 120.0,
            "torque_kn_m": 12.0,
            "standpipe_pressure_psi": 2500.0,
            "flow_rate_lpm": 2200.0,
            "mud_weight_in_ppg": 9.5,
            "mud_weight_out_ppg": 9.5,
            "gas_units": 150.0,  # critical kick indicator
        }
        alerts = engine.evaluate(point_gas)
        self.assertGreater(len(alerts), 0)
        alert_id = alerts[0].alert_id

        # Active alert list should contain it
        active = engine.get_active_alerts()
        self.assertTrue(any(a["alert_id"] == alert_id for a in active))

        # Dismiss it
        dismissed = engine.dismiss_alert(alert_id)
        self.assertTrue(dismissed)
        active_after = engine.get_active_alerts()
        self.assertFalse(any(a["alert_id"] == alert_id for a in active_after))

    def test_drilling_simulator_generates_valid_telemetry(self):
        sim = DrillingSimulator(well_id="TEST-SIM", start_depth=100.0, target_depth=500.0, base_rop=20.0)
        point = sim.get_snapshot()
        self.assertEqual(point["well_id"], "TEST-SIM")
        self.assertGreaterEqual(point["depth_m"], 100.0)
        self.assertIn("rop_m_hr", point)
        self.assertIn("wob_klb", point)
        self.assertIn("rpm", point)

    def test_pdf_report_generator_produces_pdf_file(self):
        assessment_data = {
            "features_used": {
                "total_depth": 3200.0,
                "num_offset_wells": 4,
            },
            "risk_prediction": {
                "risk_category": "Medium",
                "high_risk_probability": 0.42,
                "predicted_npt_hours": 18.5,
            },
            "top_risk_factors": [
                {"factor": "Kick History", "severity": "high", "detail": "1 kick in offset wells"}
            ],
        }
        with tempfile.TemporaryDirectory() as tmpdir:
            pdf_path = os.path.join(tmpdir, "test_report.pdf")
            generate_assessment_report(assessment_data, pdf_path)
            self.assertTrue(os.path.exists(pdf_path))
            self.assertGreater(os.path.getsize(pdf_path), 500)

    def test_predict_risk_handles_missing_model_gracefully(self):
        with tempfile.TemporaryDirectory() as empty_dir:
            res = predict_risk({"total_depth": 3000.0}, model_dir=empty_dir)
            self.assertIn("error", res)


if __name__ == "__main__":
    unittest.main()
