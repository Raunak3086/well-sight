"""RBAC and User Management integration tests (Phase 7 Stages 2 & 5).

Verifies:
1. Role-based restrictions: admin, engineer, analyst permissions.
2. Ingest, simulator, and alert dismiss restricted to admin/engineer; analyst rejected with 403.
3. User management restricted to admin; non-admin rejected with 403.
4. Privilege escalation prevented (non-admin cannot change roles).
5. Self-service password change requires current password.
6. Admin password reset works without current password.
7. Disabled users cannot authenticate.
8. Password hash is never exposed in API responses.
"""

import os
import shutil
import tempfile
import unittest

from starlette.testclient import TestClient

from api.main import app
import auth.database as db_mod
from auth.jwt_auth import create_token
from auth.seed import seed_demo_users


class TestRBACAndUserManagement(unittest.TestCase):
    """Test suite for role-based access control and user management."""

    @classmethod
    def setUpClass(cls):
        cls._tmpdir = tempfile.mkdtemp()
        cls._db_path = os.path.join(cls._tmpdir, "test_rbac.sqlite3")
        os.environ["AUTH_DB_PATH"] = cls._db_path
        db_mod.reset(cls._db_path)
        seed_demo_users()

        cls.client = TestClient(app)
        cls.admin_token = create_token("admin", "admin")
        cls.engineer_token = create_token("engineer", "engineer")
        cls.analyst_token = create_token("analyst", "analyst")

    @classmethod
    def tearDownClass(cls):
        os.environ.pop("AUTH_DB_PATH", None)
        db_mod.reset()
        shutil.rmtree(cls._tmpdir, ignore_errors=True)

    def tearDown(self):
        import api.main
        if getattr(api.main, "_simulator", None) is not None:
            try:
                api.main._simulator.stop()
            except Exception:
                pass
            api.main._simulator = None

    def _headers(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    # ── 1. Operational RBAC (/ingest, /realtime, /alerts/dismiss) ───────────

    def test_analyst_cannot_ingest(self):
        res = self.client.post(
            "/ingest",
            files={"file": ("test.csv", b"a,b\n1,2", "text/csv")},
            headers=self._headers(self.analyst_token),
        )
        self.assertEqual(res.status_code, 403)
        self.assertIn("Insufficient privileges", res.json().get("detail", ""))

    def test_engineer_can_access_ingest(self):
        res = self.client.post(
            "/ingest",
            files={"file": ("test_rbac.csv", b"well_id,name\nW1,Alpha", "text/csv")},
            headers=self._headers(self.engineer_token),
        )
        self.assertEqual(res.status_code, 200)

    def test_analyst_cannot_start_simulator(self):
        res = self.client.post(
            "/realtime/start",
            json={"well_id": "SIM-RBAC"},
            headers=self._headers(self.analyst_token),
        )
        self.assertEqual(res.status_code, 403)

    def test_engineer_can_start_simulator(self):
        res = self.client.post(
            "/realtime/start",
            json={"well_id": "SIM-RBAC-ENG"},
            headers=self._headers(self.engineer_token),
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "started")
        # Cleanup
        self.client.post("/realtime/stop", headers=self._headers(self.engineer_token))

    def test_analyst_cannot_dismiss_alert(self):
        res = self.client.post(
            "/alerts/sample-alert-id/dismiss",
            headers=self._headers(self.analyst_token),
        )
        self.assertEqual(res.status_code, 403)

    def test_admin_can_dismiss_alert(self):
        res = self.client.post(
            "/alerts/sample-alert-id/dismiss",
            headers=self._headers(self.admin_token),
        )
        self.assertEqual(res.status_code, 404)

    # ── 2. User Management RBAC (/users) ────────────────────────────────────

    def test_non_admin_cannot_list_users(self):
        for token in (self.engineer_token, self.analyst_token):
            res = self.client.get("/users", headers=self._headers(token))
            self.assertEqual(res.status_code, 403)

    def test_admin_can_list_users(self):
        res = self.client.get("/users", headers=self._headers(self.admin_token))
        self.assertEqual(res.status_code, 200)
        users = res.json()
        self.assertIsInstance(users, list)
        self.assertGreaterEqual(len(users), 3)
        for u in users:
            self.assertNotIn("password_hash", u)
            self.assertIn("username", u)
            self.assertIn("role", u)

    def test_non_admin_cannot_create_user(self):
        payload = {"username": "evil_user", "password": "password123", "role": "admin"}
        res = self.client.post("/users", json=payload, headers=self._headers(self.analyst_token))
        self.assertEqual(res.status_code, 403)

    def test_admin_can_create_user(self):
        username = "new_field_eng_unique"
        payload = {"username": username, "password": "password123", "role": "engineer"}
        res = self.client.post("/users", json=payload, headers=self._headers(self.admin_token))
        self.assertEqual(res.status_code, 201)
        created = res.json()
        self.assertEqual(created["username"], username)
        self.assertEqual(created["role"], "engineer")
        self.assertNotIn("password_hash", created)

    def test_create_user_with_duplicate_username_fails(self):
        payload = {"username": "admin", "password": "password123", "role": "analyst"}
        res = self.client.post("/users", json=payload, headers=self._headers(self.admin_token))
        self.assertEqual(res.status_code, 409)

    def test_create_user_with_invalid_role_fails(self):
        payload = {"username": "superuser_guy", "password": "password123", "role": "superadmin"}
        res = self.client.post("/users", json=payload, headers=self._headers(self.admin_token))
        self.assertEqual(res.status_code, 400)

    # ── 3. Role Changes and Privilege Escalation Prevention ─────────────────

    def test_non_admin_cannot_patch_user_role(self):
        user = db_mod.get_user_by_username("analyst")
        res = self.client.patch(
            f"/users/{user['id']}",
            json={"role": "admin"},
            headers=self._headers(self.analyst_token),
        )
        self.assertEqual(res.status_code, 403)

    def test_admin_can_update_user_role_and_status(self):
        uname = "user_to_be_modified"
        db_mod.create_user(uname, "temp_password_123", "engineer")
        target = db_mod.get_user_by_username(uname)

        res = self.client.patch(
            f"/users/{target['id']}",
            json={"role": "analyst", "is_active": False},
            headers=self._headers(self.admin_token),
        )
        self.assertEqual(res.status_code, 200)
        updated = res.json()
        self.assertEqual(updated["role"], "analyst")
        self.assertFalse(updated["is_active"])

        # Disabled user cannot login
        login_res = self.client.post("/auth/login", json={"username": uname, "password": "temp_password_123"})
        self.assertEqual(login_res.status_code, 401)
        self.assertIn("Invalid credentials", login_res.json().get("detail", ""))

    def test_admin_cannot_delete_own_account(self):
        admin_user = db_mod.get_user_by_username("admin")
        res = self.client.delete(f"/users/{admin_user['id']}", headers=self._headers(self.admin_token))
        self.assertEqual(res.status_code, 400)
        self.assertIn("Cannot delete your own account", res.json().get("detail", ""))

    # ── 4. Password Management ──────────────────────────────────────────────

    def test_user_can_change_own_password(self):
        uname = "self_pw_change_user"
        db_mod.create_user(uname, "old_password_123", "analyst")
        u = db_mod.get_user_by_username(uname)
        token = create_token(uname, "analyst")

        # 1. Incorrect current password rejected
        res = self.client.post(
            f"/users/{u['id']}/password",
            json={"current_password": "wrong_password", "new_password": "new_password_456"},
            headers=self._headers(token),
        )
        self.assertEqual(res.status_code, 400)

        # 2. Correct current password succeeds
        res = self.client.post(
            f"/users/{u['id']}/password",
            json={"current_password": "old_password_123", "new_password": "new_password_456"},
            headers=self._headers(token),
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "password_updated")

        # 3. New password authenticates
        login_res = self.client.post("/auth/login", json={"username": uname, "password": "new_password_456"})
        self.assertEqual(login_res.status_code, 200)

    def test_admin_can_reset_password_without_current_password(self):
        uname = "admin_reset_user_unique"
        db_mod.create_user(uname, "old_pass_123", "analyst")
        u = db_mod.get_user_by_username(uname)
        res = self.client.post(
            f"/users/{u['id']}/password",
            json={"new_password": "admin_reset_789"},
            headers=self._headers(self.admin_token),
        )
        self.assertEqual(res.status_code, 200)

        # Authenticate with newly reset password
        login_res = self.client.post("/auth/login", json={"username": uname, "password": "admin_reset_789"})
        self.assertEqual(login_res.status_code, 200)


if __name__ == "__main__":
    unittest.main()
