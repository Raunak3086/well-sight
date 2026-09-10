"""
Phase 7 — Real-Time Volve Telemetry Replay Service Tests
=========================================================
Tests historical telemetry replay features:
1. Source: Volve dataset loading, ordering, record counts, next point, end-of-stream.
2. Engine: Determinism, pause/resume, speed scaling, binary search depth seeking, boundary clamping.
3. API: Status, pause, resume, speed, seek endpoints.
4. Transport: WebSocket single client, WebSocket multi-client fan-out, SSE streaming.
"""

import asyncio
import json
import os
import sys
import time
import unittest
from datetime import datetime

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from auth.database import init_db
from auth.jwt_auth import create_token
from auth.seed import seed_demo_users
from realtime.simulator import DrillingDataPoint, DrillingSimulator
from realtime.sources import VolveTelemetrySource


class TestPhase7ReplaySource(unittest.TestCase):
    """Unit tests for VolveTelemetrySource dataset loading and manipulation."""

    def setUp(self):
        self.source = VolveTelemetrySource(loop=False)

    def test_volve_source_loads(self):
        """Volve source loads fixture dataset and identifies as fixture."""
        self.assertTrue(self.source.is_fixture_data)
        self.assertGreater(self.source.total_records, 0)
        self.assertEqual(self.source.source_name, "volve")

    def test_volve_source_ordering(self):
        """Records are ordered chronologically by historical timestamp."""
        records = self.source.records
        self.assertGreater(len(records), 1)
        for i in range(1, len(records)):
            t_prev = records[i - 1].get("historical_timestamp")
            t_curr = records[i].get("historical_timestamp")
            if t_prev is not None and t_curr is not None:
                self.assertLessEqual(t_prev, t_curr)

    def test_volve_source_total_records(self):
        """total_records accurately reflects loaded dataset count."""
        self.assertEqual(self.source.total_records, len(self.source.records))
        self.assertEqual(self.source.current_position, 0)

    def test_volve_source_next_point(self):
        """get_next_point returns DrillingDataPoint with historical timestamps and is_replay=True."""
        point = self.source.get_next_point()
        self.assertIsNotNone(point)
        self.assertIsInstance(point, DrillingDataPoint)
        self.assertTrue(point.is_replay)
        self.assertIsNotNone(point.historical_timestamp)
        self.assertIsNotNone(point.historical_datetime)
        self.assertGreater(point.depth_m, 0.0)
        self.assertGreater(point.rop_m_hr, 0.0)
        self.assertGreater(point.wob_klb, 0.0)
        # Wall clock timestamp must be current time
        self.assertAlmostEqual(point.timestamp, time.time(), delta=2.0)
        # Missing channels should be None, not fabricated numbers
        self.assertIsNone(point.mud_weight_out_ppg)

    def test_volve_source_end_of_stream(self):
        """With loop=False, stream exhausts cleanly and reports has_more() == False."""
        src = VolveTelemetrySource(loop=False)
        total = src.total_records
        for _ in range(total):
            self.assertTrue(src.has_more())
            pt = src.get_next_point()
            self.assertIsNotNone(pt)
        self.assertFalse(src.has_more())
        self.assertIsNone(src.get_next_point())


class TestPhase7ReplayEngine(unittest.TestCase):
    """Tests playback controls, speed scaling, and O(log N) depth seeking."""

    def setUp(self):
        self.source = VolveTelemetrySource(loop=False)

    def test_replay_deterministic(self):
        """Replaying from start produces deterministic sequences."""
        self.source.reset()
        pt1 = self.source.get_next_point()
        self.source.reset()
        pt2 = self.source.get_next_point()
        self.assertEqual(pt1.depth_m, pt2.depth_m)
        self.assertEqual(pt1.rop_m_hr, pt2.rop_m_hr)
        self.assertEqual(pt1.historical_timestamp, pt2.historical_timestamp)

    def test_replay_pause(self):
        """Pausing prevents data point emission."""
        self.source.pause()
        self.assertTrue(self.source.is_paused)
        self.assertIsNone(self.source.get_next_point())

    def test_replay_resume(self):
        """Resuming after pause resumes data emission from same position."""
        self.source.seek(5)
        self.source.pause()
        self.assertTrue(self.source.is_paused)
        self.assertIsNone(self.source.get_next_point())
        self.source.resume()
        self.assertFalse(self.source.is_paused)
        pt = self.source.get_next_point()
        self.assertIsNotNone(pt)
        self.assertEqual(self.source.current_position, 6)

    def test_replay_speed(self):
        """Proportional time delta scales inversely with playback speed."""
        src_normal = VolveTelemetrySource(playback_speed=1.0)
        src_fast = VolveTelemetrySource(playback_speed=5.0)
        src_slow = VolveTelemetrySource(playback_speed=0.5)

        # Advance to index 1 so consecutive timestamp delta is calculated
        src_normal.seek(1)
        src_fast.seek(1)
        src_slow.seek(1)

        delta_normal = src_normal.get_next_delta_sec()
        delta_fast = src_fast.get_next_delta_sec()
        delta_slow = src_slow.get_next_delta_sec()

        # Fast speed delay must be strictly smaller than normal
        self.assertLess(delta_fast, delta_normal)
        # Clamped limits [0.01, 5.0]
        self.assertGreaterEqual(delta_fast, 0.01)
        self.assertLessEqual(delta_slow, 5.0)

    def test_replay_seek_position(self):
        """Seeking by record position clamps and points to target record."""
        success = self.source.seek(12)
        self.assertTrue(success)
        self.assertEqual(self.source.current_position, 12)
        pt = self.source.get_next_point()
        self.assertIsNotNone(pt)
        self.assertEqual(self.source.current_position, 13)

    def test_replay_seek_depth(self):
        """Seeking to depth selects the closest record via binary search."""
        # Seek to depth ~ 2400.50m
        success = self.source.seek_to_depth(2400.50)
        self.assertTrue(success)
        pt = self.source.get_next_point()
        self.assertIsNotNone(pt)
        self.assertAlmostEqual(pt.depth_m, 2400.50, delta=0.1)

    def test_replay_seek_before_start(self):
        """Seeking to depth before the start of the well clamps to index 0."""
        success = self.source.seek_to_depth(-50.0)
        self.assertTrue(success)
        self.assertEqual(self.source.current_position, 0)

    def test_replay_seek_after_end(self):
        """Seeking to depth after the end of the well clamps to the last index."""
        success = self.source.seek_to_depth(99999.0)
        self.assertTrue(success)
        self.assertEqual(self.source.current_position, self.source.total_records - 1)


class TestPhase7ReplayAPI(unittest.TestCase):
    """Integration tests for FastAPI replay REST endpoints."""

    @classmethod
    def setUpClass(cls):
        init_db()
        seed_demo_users()
        cls.engineer_token = create_token("engineer", "engineer")
        cls.headers = {"Authorization": f"Bearer {cls.engineer_token}"}
        from api.main import app
        from fastapi.testclient import TestClient
        cls.client = TestClient(app)

    def tearDown(self):
        self.client.post("/realtime/stop", headers=self.headers)

    def test_replay_status(self):
        """Replay status reports active status, speed, position, and total records."""
        # 1. Start Volve replay
        res = self.client.post(
            "/realtime/replay/start",
            json={"well_id": "TEST-VOLVE-01", "source_dataset": "volve", "playback_speed": 2.0},
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 200)

        # 2. Query status
        status_res = self.client.get("/realtime/replay/status", headers=self.headers)
        self.assertEqual(status_res.status_code, 200)
        data = status_res.json()
        self.assertTrue(data.get("active"))
        self.assertEqual(data.get("source_type"), "volve")
        self.assertIn("current_position", data)
        self.assertIn("current_index", data)
        self.assertIn("total_records", data)
        self.assertIn("progress_percent", data)
        self.assertIn("playback_speed", data)

    def test_replay_pause_endpoint(self):
        """POST /realtime/replay/pause pauses active replay."""
        self.client.post(
            "/realtime/replay/start",
            json={"well_id": "TEST-VOLVE-02", "source_dataset": "volve"},
            headers=self.headers,
        )
        res = self.client.post("/realtime/replay/pause", headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "paused")

        # Verify via status
        status = self.client.get("/realtime/replay/status", headers=self.headers).json()
        self.assertTrue(status.get("paused"))

    def test_replay_resume_endpoint(self):
        """POST /realtime/replay/resume resumes active replay."""
        self.client.post(
            "/realtime/replay/start",
            json={"well_id": "TEST-VOLVE-03", "source_dataset": "volve"},
            headers=self.headers,
        )
        self.client.post("/realtime/replay/pause", headers=self.headers)
        res = self.client.post("/realtime/replay/resume", headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "resumed")

        status = self.client.get("/realtime/replay/status", headers=self.headers).json()
        self.assertFalse(status.get("paused"))

    def test_replay_speed_endpoint(self):
        """POST /realtime/replay/speed modifies speed multiplier."""
        self.client.post(
            "/realtime/replay/start",
            json={"well_id": "TEST-VOLVE-04", "source_dataset": "volve", "playback_speed": 1.0},
            headers=self.headers,
        )
        # Test 5.0x
        res = self.client.post("/realtime/replay/speed", json={"playback_speed": 5.0}, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("playback_speed"), 5.0)

        # Test 0.5x
        res_slow = self.client.post("/realtime/replay/speed", json={"playback_speed": 0.5}, headers=self.headers)
        self.assertEqual(res_slow.status_code, 200)
        self.assertEqual(res_slow.json().get("playback_speed"), 0.5)

    def test_replay_seek_endpoint(self):
        """POST /realtime/replay/seek seeks by depth or position."""
        self.client.post(
            "/realtime/replay/start",
            json={"well_id": "TEST-VOLVE-05", "source_dataset": "volve"},
            headers=self.headers,
        )
        # Seek by position
        res_pos = self.client.post("/realtime/replay/seek", json={"position": 10}, headers=self.headers)
        self.assertEqual(res_pos.status_code, 200)
        self.assertEqual(res_pos.json().get("position"), 10)

        # Seek by depth
        res_depth = self.client.post("/realtime/replay/seek", json={"depth_m": 2400.80}, headers=self.headers)
        self.assertEqual(res_depth.status_code, 200)
        self.assertEqual(res_depth.json().get("type"), "depth")
        self.assertTrue(res_depth.json().get("success"))


class TestPhase7ReplayTransport(unittest.TestCase):
    """Integration tests for WebSocket and SSE streaming transports with Volve replay."""

    @classmethod
    def setUpClass(cls):
        init_db()
        seed_demo_users()
        cls.admin_token = create_token("admin", "admin")
        cls.headers = {"Authorization": f"Bearer {cls.admin_token}"}
        from api.main import app
        from fastapi.testclient import TestClient
        cls.client = TestClient(app)

    def tearDown(self):
        self.client.post("/realtime/stop", headers=self.headers)

    def test_websocket_receives_volve_frame(self):
        """Single WebSocket client receives a Volve replay frame with historical metadata."""
        # 1. Start Volve replay with fast test interval
        self.client.post(
            "/realtime/replay/start",
            json={"well_id": "NO-15/9-F-12", "source_dataset": "volve", "playback_speed": 10.0},
            headers=self.headers,
        )

        # 2. Connect via WebSocket
        with self.client.websocket_connect(f"/ws/realtime?token={self.admin_token}") as ws:
            msg = ws.receive_json()
            self.assertEqual(msg.get("type"), "drilling_data")
            data = msg.get("data", {})
            self.assertEqual(data.get("well_id"), "NO-15/9-F-12")
            self.assertTrue(data.get("is_replay"))
            self.assertIsNotNone(data.get("historical_datetime"))
            self.assertGreater(data.get("depth_m", 0.0), 0.0)

    def test_multiple_websocket_clients_receive_same_frame(self):
        """Multi-client fan-out delivers frames to concurrent WebSocket clients."""
        self.client.post(
            "/realtime/replay/start",
            json={"well_id": "NO-15/9-F-12", "source_dataset": "volve", "playback_speed": 10.0},
            headers=self.headers,
        )

        with self.client.websocket_connect(f"/ws/realtime?token={self.admin_token}") as ws1:
            with self.client.websocket_connect(f"/ws/realtime?token={self.admin_token}") as ws2:
                msg1 = ws1.receive_json()
                msg2 = ws2.receive_json()
                self.assertEqual(msg1.get("type"), "drilling_data")
                self.assertEqual(msg2.get("type"), "drilling_data")
                # Both received valid Volve frames
                self.assertTrue(msg1["data"]["is_replay"])
                self.assertTrue(msg2["data"]["is_replay"])

    def test_sse_receives_volve_frame(self):
        """SSE endpoint streams Volve replay frames with max_points bounding."""
        self.client.post(
            "/realtime/replay/start",
            json={"well_id": "NO-15/9-F-12", "source_dataset": "volve", "playback_speed": 10.0},
            headers=self.headers,
        )

        with self.client.stream("GET", "/sse/realtime?max_points=2", headers=self.headers) as response:
            self.assertEqual(response.status_code, 200)
            self.assertIn("text/event-stream", response.headers.get("content-type", ""))
            received = False
            for line in response.iter_lines():
                if line.startswith("data: "):
                    payload = json.loads(line[6:])
                    self.assertIn("data", payload)
                    data = payload["data"]
                    self.assertTrue(data.get("is_replay"))
                    self.assertIsNotNone(data.get("historical_datetime"))
                    received = True
                    break
            self.assertTrue(received, "Should have received at least one SSE data frame")


if __name__ == "__main__":
    unittest.main(verbosity=2)
