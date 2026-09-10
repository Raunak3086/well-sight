"""
Phase 10 — SIH Presentation & Jury Demo Integration Tests
==========================================================
Verifies the deterministic 10-state SIH jury presentation flow,
safety invariants (no autonomous control), provenance integrity,
and FastAPI demo endpoints.
"""
import unittest
import os
import sys

# Ensure repository root is on Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from demo import (
    SIHDemoStateMachine,
    DemoStateEnum,
    DemoStateResponse,
    get_demo_state_machine,
    reset_demo_state_machine,
)
from auth.database import init_db
from auth.seed import seed_demo_users
from auth.jwt_auth import create_token
from fastapi.testclient import TestClient


class TestPhase10Demo(unittest.TestCase):
    """Test suite for Phase 10 SIH presentation demo machine and endpoints."""

    @classmethod
    def setUpClass(cls):
        init_db()
        seed_demo_users()
        cls.engineer_token = create_token("engineer", "engineer")
        cls.headers = {"Authorization": f"Bearer {cls.engineer_token}"}
        from api.main import app
        cls.client = TestClient(app)

    def setUp(self):
        reset_demo_state_machine()

    def test_01_demo_state_machine_initial_state(self):
        """Initial state is IDLE (step 0) with all required metadata and safety guardrails."""
        sm = get_demo_state_machine()
        state = sm.get_state()
        self.assertEqual(state.current_step, 0)
        self.assertEqual(state.total_steps, 10)
        self.assertEqual(state.state, DemoStateEnum.IDLE)
        self.assertEqual(state.well_id, "OIL-ASSAM-0012")
        self.assertEqual(state.formation, "Tipam Sandstone")
        self.assertEqual(state.basin, "Upper Assam")
        self.assertFalse(state.autonomous_action_permitted)
        self.assertIn("[SYNTHETIC DEMO DATA]", state.labels)
        self.assertIn("[HISTORICAL VOLVE REPLAY]", state.labels)
        self.assertIn("[DECISION SUPPORT ONLY]", state.labels)
        self.assertEqual(state.payload.get("status"), "standby")

    def test_02_sequential_stepping_through_all_10_states(self):
        """Sequential stepping walks through all 10 operational states in correct order."""
        sm = get_demo_state_machine()
        expected_states = [
            DemoStateEnum.IDLE,
            DemoStateEnum.WELL_SELECTED,
            DemoStateEnum.SIMILAR_WELLS_LOADED,
            DemoStateEnum.REPLAY_STARTED,
            DemoStateEnum.CORRIDOR_UPCOMING,
            DemoStateEnum.CORRIDOR_ACTIVE,
            DemoStateEnum.RISK_EXPLAINED,
            DemoStateEnum.EVIDENCE_VIEWED,
            DemoStateEnum.RECOMMENDATION_DISPLAYED,
            DemoStateEnum.ACTION_ACKNOWLEDGED,
            DemoStateEnum.COMPLETED,
        ]

        self.assertEqual(sm.get_state().state, expected_states[0])
        for idx in range(1, 11):
            st = sm.step()
            self.assertEqual(st.current_step, idx)
            self.assertEqual(st.state, expected_states[idx])
            self.assertFalse(st.autonomous_action_permitted)

    def test_03_direct_jump_and_clamping(self):
        """Direct stepping jumps directly to specified step, clamping out-of-bounds indices."""
        sm = get_demo_state_machine()

        st5 = sm.step(5)
        self.assertEqual(st5.current_step, 5)
        self.assertEqual(st5.state, DemoStateEnum.CORRIDOR_ACTIVE)

        st8 = sm.step(8)
        self.assertEqual(st8.current_step, 8)
        self.assertEqual(st8.state, DemoStateEnum.RECOMMENDATION_DISPLAYED)

        # Clamping above 10
        st_max = sm.step(999)
        self.assertEqual(st_max.current_step, 10)
        self.assertEqual(st_max.state, DemoStateEnum.COMPLETED)

        # Clamping below 0
        st_min = sm.step(-5)
        self.assertEqual(st_min.current_step, 0)
        self.assertEqual(st_min.state, DemoStateEnum.IDLE)

    def test_04_reset_demo_state_machine(self):
        """Reset clears execution history and returns state to IDLE (step 0)."""
        sm = get_demo_state_machine()
        sm.step(7)
        self.assertEqual(sm.get_state().current_step, 7)

        reset_st = sm.reset()
        self.assertEqual(reset_st.current_step, 0)
        self.assertEqual(reset_st.state, DemoStateEnum.IDLE)
        self.assertEqual(len(reset_st.history), 0)

    def test_05_acknowledge_action_logs_and_sets_state(self):
        """Acknowledge action records operator decision-support details and transitions to state 9."""
        sm = get_demo_state_machine()
        st = sm.acknowledge_action(
            action_id="REC-HIST-001",
            notes="Space out and hard shut-in annular ram per API RP 59",
            user="rig_superintendent"
        )
        self.assertEqual(st.current_step, 9)
        self.assertEqual(st.state, DemoStateEnum.ACTION_ACKNOWLEDGED)
        self.assertEqual(st.payload.get("action_id"), "REC-HIST-001")
        self.assertEqual(st.payload.get("acknowledged_by"), "rig_superintendent")
        self.assertIn("hard shut-in", st.payload.get("notes", "").lower())
        self.assertFalse(st.autonomous_action_permitted)

    def test_06_safety_invariant_autonomous_action_strictly_disabled(self):
        """Safety invariant: autonomous_action_permitted is False across every single step."""
        sm = get_demo_state_machine()
        for s in range(11):
            st = sm.step(s)
            self.assertFalse(
                st.autonomous_action_permitted,
                f"Step {s} must have autonomous_action_permitted=False"
            )
            self.assertIn(
                "[DECISION SUPPORT ONLY]",
                st.labels,
                f"Step {s} must carry [DECISION SUPPORT ONLY] disclaimer"
            )

    def test_07_recommendations_in_step_8_have_valid_provenance(self):
        """Step 8 contains recommendations from all 3 provenance tiers without mixing."""
        sm = get_demo_state_machine()
        st = sm.step(8)
        recs = st.payload.get("recommendations", [])
        self.assertGreaterEqual(len(recs), 3)

        provenances = [r.get("provenance") for r in recs]
        self.assertIn("HISTORICAL_DDR_EVIDENCE", provenances)
        self.assertIn("ENGINEERING_SOP", provenances)
        self.assertIn("ML_PREDICTIVE_GUIDANCE", provenances)

        # Verify DDR evidence item has specific citation
        ddr_items = [r for r in recs if r.get("provenance") == "HISTORICAL_DDR_EVIDENCE"]
        self.assertTrue(len(ddr_items) > 0)
        ddr_rec = ddr_items[0]
        self.assertIn("OIL-ASSAM-0004", ddr_rec.get("supporting_wells", []))
        self.assertIn("OIL-DDR-2023-Q2", str(ddr_rec.get("supporting_evidence")))

    def test_08_corridor_progression_in_steps_4_and_5(self):
        """Step 4 is UPCOMING lookahead; Step 5 is ACTIVE corridor at bit depth."""
        sm = get_demo_state_machine()

        # Step 4: UPCOMING
        st4 = sm.step(4)
        self.assertEqual(st4.payload.get("corridor_status"), "UPCOMING")
        self.assertGreater(st4.payload.get("lookahead_window_m", 0), 0)

        # Step 5: ACTIVE
        st5 = sm.step(5)
        self.assertEqual(st5.payload.get("corridor_status"), "ACTIVE")
        self.assertEqual(st5.payload.get("current_depth_m"), 2850.0)
        self.assertGreater(st5.payload.get("telemetry_signature", {}).get("pit_gain_bbl", 0), 0)

    def test_09_demo_api_endpoints_get_and_step(self):
        """GET /demo/state and POST /demo/step endpoints return valid demo responses."""
        # Test GET /demo/state
        resp = self.client.get("/demo/state", headers=self.headers)
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["well_id"], "OIL-ASSAM-0012")
        self.assertFalse(data["autonomous_action_permitted"])

        # Test POST /demo/step with no payload (advances 1 step)
        resp_step = self.client.post("/demo/step", json={}, headers=self.headers)
        self.assertEqual(resp_step.status_code, 200)
        step_data = resp_step.json()
        self.assertEqual(step_data["current_step"], 1)
        self.assertEqual(step_data["state"], "WELL_SELECTED")

        # Test POST /demo/step with target step = 6 (jump to RISK_EXPLAINED)
        resp_jump = self.client.post("/demo/step", json={"step": 6}, headers=self.headers)
        self.assertEqual(resp_jump.status_code, 200)
        jump_data = resp_jump.json()
        self.assertEqual(jump_data["current_step"], 6)
        self.assertEqual(jump_data["state"], "RISK_EXPLAINED")
        self.assertIn("shap_explanation", jump_data["payload"])

    def test_10_demo_api_endpoints_reset_and_action(self):
        """POST /demo/reset and POST /demo/action endpoints work correctly with audit logging."""
        # Jump to step 7
        self.client.post("/demo/step", json={"step": 7}, headers=self.headers)

        # Test POST /demo/reset
        resp_reset = self.client.post("/demo/reset", headers=self.headers)
        self.assertEqual(resp_reset.status_code, 200)
        reset_data = resp_reset.json()
        self.assertEqual(reset_data["current_step"], 0)
        self.assertEqual(reset_data["state"], "IDLE")

        # Test POST /demo/action
        action_payload = {
            "action_id": "REC-HIST-001",
            "notes": "Verified by Company Man. Annular closed, SICP stable at 505 psi.",
            "acknowledged_by": "company_man_oil",
        }
        resp_action = self.client.post("/demo/action", json=action_payload, headers=self.headers)
        self.assertEqual(resp_action.status_code, 200)
        action_data = resp_action.json()
        self.assertEqual(action_data["current_step"], 9)
        self.assertEqual(action_data["state"], "ACTION_ACKNOWLEDGED")
        self.assertEqual(action_data["payload"].get("action_id"), "REC-HIST-001")
        self.assertEqual(action_data["payload"].get("acknowledged_by"), "company_man_oil")
        self.assertFalse(action_data["autonomous_action_permitted"])

    def test_11_demo_unauthenticated_requests_rejected(self):
        """Unauthenticated requests to demo endpoints are rejected with 401/403."""
        resp = self.client.get("/demo/state")
        self.assertIn(resp.status_code, [401, 403])

        resp_step = self.client.post("/demo/step", json={"step": 2})
        self.assertIn(resp_step.status_code, [401, 403])

        resp_reset = self.client.post("/demo/reset")
        self.assertIn(resp_reset.status_code, [401, 403])

        resp_action = self.client.post("/demo/action", json={"action_id": "REC-01"})
        self.assertIn(resp_action.status_code, [401, 403])


if __name__ == "__main__":
    unittest.main(verbosity=2)
