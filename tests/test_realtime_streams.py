"""Integration test for WebSocket and SSE data streaming with real simulator.
"""

import json
import unittest
from starlette.testclient import TestClient

from api.main import app
from auth.jwt_auth import create_token


class TestRealtimeStreams(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.admin_token = create_token("admin", "admin")
        cls.engineer_token = create_token("engineer", "engineer")

    def tearDown(self):
        import api.main
        if getattr(api.main, "_simulator", None) is not None:
            try:
                api.main._simulator.stop()
            except Exception:
                pass
            api.main._simulator = None

    def _h(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_websocket_streaming_delivers_points(self):
        # 1. Start simulator
        res_start = self.client.post(
            "/realtime/start",
            json={"well_id": "WS-TEST-RIG", "start_depth": 100.0, "target_depth": 500.0, "interval_sec": 0.05},
            headers=self._h(self.engineer_token),
        )
        self.assertEqual(res_start.status_code, 200)

        # 2. Connect via WebSocket with token
        with self.client.websocket_connect(f"/ws/realtime?token={self.admin_token}") as ws:
            msg = ws.receive_json()
            self.assertEqual(msg.get("type"), "drilling_data")
            self.assertIn("data", msg)
            self.assertEqual(msg["data"]["well_id"], "WS-TEST-RIG")
            self.assertIn("alerts", msg)
            self.assertIn("depth_m", msg["data"])

        # 3. Stop simulator
        res_stop = self.client.post("/realtime/stop", headers=self._h(self.engineer_token))
        self.assertEqual(res_stop.status_code, 200)

    def test_sse_streaming_delivers_points(self):
        # 1. Start simulator
        res_start = self.client.post(
            "/realtime/start",
            json={"well_id": "SSE-TEST-RIG", "start_depth": 200.0, "target_depth": 600.0, "interval_sec": 0.05},
            headers=self._h(self.engineer_token),
        )
        self.assertEqual(res_start.status_code, 200)

        # 2. Connect via SSE with stream=True
        with self.client.stream("GET", "/sse/realtime", headers=self._h(self.admin_token)) as response:
            self.assertEqual(response.status_code, 200)
            self.assertIn("text/event-stream", response.headers.get("content-type", ""))
            
            # Read first line
            for line in response.iter_lines():
                if line.startswith("data: "):
                    payload = json.loads(line[6:])
                    self.assertIn("data", payload)
                    self.assertEqual(payload["data"]["well_id"], "SSE-TEST-RIG")
                    break

        # 3. Stop simulator
        res_stop = self.client.post("/realtime/stop", headers=self._h(self.engineer_token))
        self.assertEqual(res_stop.status_code, 200)


if __name__ == "__main__":
    unittest.main()
