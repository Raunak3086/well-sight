"""Authentication module tests.

Covers password hashing, user database operations, JWT token lifecycle,
login authentication, disabled-user rejection, and RBAC enforcement.
"""

import os
import tempfile
import unittest
import datetime

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials


class TestPasswordHashing(unittest.TestCase):
    """Verify bcrypt hash/verify round-trip."""

    def setUp(self):
        self._tmpdir = tempfile.mkdtemp()
        self._db_path = os.path.join(self._tmpdir, "test_auth.sqlite3")
        import auth.database as db_mod
        db_mod.reset(self._db_path)
        db_mod.init_db()
        self._db = db_mod

    def tearDown(self):
        self._db.reset()
        import shutil
        shutil.rmtree(self._tmpdir, ignore_errors=True)

    def test_valid_password_hashing_and_verification(self):
        pw_hash = self._db.hash_password("correcthorse")
        self.assertTrue(self._db.verify_password("correcthorse", pw_hash))

    def test_invalid_password_rejected(self):
        pw_hash = self._db.hash_password("correcthorse")
        self.assertFalse(self._db.verify_password("wrongpassword", pw_hash))

    def test_hash_is_not_plaintext(self):
        pw_hash = self._db.hash_password("mypassword")
        self.assertNotEqual(pw_hash, "mypassword")
        self.assertTrue(pw_hash.startswith("$2"))  # bcrypt prefix

    def test_different_hashes_for_same_password(self):
        h1 = self._db.hash_password("samepassword")
        h2 = self._db.hash_password("samepassword")
        self.assertNotEqual(h1, h2)  # different salts


class TestUserDatabase(unittest.TestCase):
    """Verify user CRUD and authentication against the SQLite store."""

    def setUp(self):
        self._tmpdir = tempfile.mkdtemp()
        self._db_path = os.path.join(self._tmpdir, "test_auth.sqlite3")
        import auth.database as db_mod
        db_mod.reset(self._db_path)
        db_mod.init_db()
        self._db = db_mod

    def tearDown(self):
        self._db.reset()
        import shutil
        shutil.rmtree(self._tmpdir, ignore_errors=True)

    def test_create_and_lookup_user(self):
        user = self._db.create_user("testuser", "pass123", "engineer")
        self.assertIsNotNone(user)
        self.assertEqual(user["username"], "testuser")
        self.assertEqual(user["role"], "engineer")
        self.assertEqual(user["is_active"], 1)

        looked_up = self._db.get_user_by_username("testuser")
        self.assertIsNotNone(looked_up)
        self.assertEqual(looked_up["username"], "testuser")

    def test_lookup_nonexistent_user_returns_none(self):
        result = self._db.get_user_by_username("ghost")
        self.assertIsNone(result)

    def test_duplicate_username_returns_none(self):
        self._db.create_user("dup", "pw1", "analyst")
        result = self._db.create_user("dup", "pw2", "admin")
        self.assertIsNone(result)

    def test_authenticate_valid_credentials(self):
        self._db.create_user("alice", "secret", "admin")
        user = self._db.authenticate_user("alice", "secret")
        self.assertIsNotNone(user)
        self.assertEqual(user["username"], "alice")
        self.assertEqual(user["role"], "admin")

    def test_authenticate_invalid_username(self):
        result = self._db.authenticate_user("nobody", "whatever")
        self.assertIsNone(result)

    def test_authenticate_invalid_password(self):
        self._db.create_user("bob", "correct", "analyst")
        result = self._db.authenticate_user("bob", "wrong")
        self.assertIsNone(result)

    def test_authenticate_disabled_user_rejected(self):
        self._db.create_user("charlie", "pass", "engineer")
        # Disable the user directly in the database
        conn = self._db.get_connection()
        conn.execute("UPDATE users SET is_active = 0 WHERE username = 'charlie'")
        conn.commit()

        result = self._db.authenticate_user("charlie", "pass")
        self.assertIsNone(result)

    def test_user_has_timestamps(self):
        user = self._db.create_user("ts_user", "pw", "analyst")
        self.assertIsNotNone(user["created_at"])
        self.assertIsNotNone(user["updated_at"])


class TestJWT(unittest.TestCase):
    """Verify JWT creation, verification, expiry, and tamper detection."""

    def setUp(self):
        # Set a known secret for deterministic tests
        os.environ["JWT_SECRET_KEY"] = "test-secret-for-unit-tests"
        # Reimport to pick up the new secret
        import importlib
        import auth.jwt_auth as jwt_mod
        importlib.reload(jwt_mod)
        self._jwt = jwt_mod

    def tearDown(self):
        os.environ.pop("JWT_SECRET_KEY", None)
        import importlib
        import auth.jwt_auth as jwt_mod
        importlib.reload(jwt_mod)

    def test_create_valid_token(self):
        token = self._jwt.create_token("admin", "admin")
        self.assertIsInstance(token, str)
        self.assertTrue(len(token) > 20)

    def test_verify_valid_token(self):
        token = self._jwt.create_token("engineer", "engineer")
        payload = self._jwt.verify_token(token)
        self.assertEqual(payload["sub"], "engineer")
        self.assertEqual(payload["role"], "engineer")
        self.assertIn("exp", payload)

    def test_expired_token_rejected(self):
        import jwt as pyjwt
        payload = {
            "sub": "user",
            "role": "analyst",
            "exp": datetime.datetime.now(datetime.timezone.utc)
                   - datetime.timedelta(hours=1),
        }
        token = pyjwt.encode(payload, "test-secret-for-unit-tests", algorithm="HS256")
        with self.assertRaises(HTTPException) as ctx:
            self._jwt.verify_token(token)
        self.assertEqual(ctx.exception.status_code, 401)
        self.assertIn("expired", ctx.exception.detail.lower())

    def test_invalid_signature_rejected(self):
        import jwt as pyjwt
        payload = {
            "sub": "attacker",
            "role": "admin",
            "exp": datetime.datetime.now(datetime.timezone.utc)
                   + datetime.timedelta(hours=1),
        }
        token = pyjwt.encode(payload, "wrong-secret-key", algorithm="HS256")
        with self.assertRaises(HTTPException) as ctx:
            self._jwt.verify_token(token)
        self.assertEqual(ctx.exception.status_code, 401)
        self.assertIn("invalid", ctx.exception.detail.lower())

    def test_malformed_token_rejected(self):
        with self.assertRaises(HTTPException) as ctx:
            self._jwt.verify_token("not.a.jwt.at.all")
        self.assertEqual(ctx.exception.status_code, 401)

    def test_empty_token_rejected(self):
        with self.assertRaises(HTTPException) as ctx:
            self._jwt.verify_token("")
        self.assertEqual(ctx.exception.status_code, 401)

    def test_token_contains_correct_claims(self):
        token = self._jwt.create_token("analyst", "analyst")
        payload = self._jwt.verify_token(token)
        self.assertEqual(payload["sub"], "analyst")
        self.assertEqual(payload["role"], "analyst")


class TestGetCurrentUser(unittest.TestCase):
    """Verify the FastAPI get_current_user dependency extracts JWT correctly."""

    def setUp(self):
        os.environ["JWT_SECRET_KEY"] = "test-secret-for-unit-tests"
        import importlib
        import auth.jwt_auth as jwt_mod
        importlib.reload(jwt_mod)
        self._jwt = jwt_mod

    def tearDown(self):
        os.environ.pop("JWT_SECRET_KEY", None)
        import importlib
        import auth.jwt_auth as jwt_mod
        importlib.reload(jwt_mod)

    def test_get_current_user_with_valid_token(self):
        token = self._jwt.create_token("admin", "admin")
        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
        user = self._jwt.get_current_user(creds)
        self.assertEqual(user["sub"], "admin")
        self.assertEqual(user["role"], "admin")

    def test_get_current_user_with_invalid_token(self):
        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials="garbage")
        with self.assertRaises(HTTPException) as ctx:
            self._jwt.get_current_user(creds)
        self.assertEqual(ctx.exception.status_code, 401)


class TestRequireRole(unittest.TestCase):
    """Verify the require_role() RBAC dependency."""

    def setUp(self):
        os.environ["JWT_SECRET_KEY"] = "test-secret-for-unit-tests"
        import importlib
        import auth.jwt_auth as jwt_mod
        importlib.reload(jwt_mod)
        self._jwt = jwt_mod

    def tearDown(self):
        os.environ.pop("JWT_SECRET_KEY", None)
        import importlib
        import auth.jwt_auth as jwt_mod
        importlib.reload(jwt_mod)

    def test_require_role_allows_matching_role(self):
        dep = self._jwt.require_role("admin", "engineer")
        user_payload = {"sub": "admin_user", "role": "admin"}
        result = dep(user=user_payload)
        self.assertEqual(result["sub"], "admin_user")
        self.assertEqual(result["role"], "admin")

    def test_require_role_allows_second_role(self):
        dep = self._jwt.require_role("admin", "engineer")
        user_payload = {"sub": "eng_user", "role": "engineer"}
        result = dep(user=user_payload)
        self.assertEqual(result["role"], "engineer")

    def test_require_role_rejects_wrong_role(self):
        dep = self._jwt.require_role("admin")
        user_payload = {"sub": "analyst_user", "role": "analyst"}
        with self.assertRaises(HTTPException) as ctx:
            dep(user=user_payload)
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertIn("privileges", ctx.exception.detail.lower())

    def test_require_role_rejects_missing_role(self):
        dep = self._jwt.require_role("admin")
        user_payload = {"sub": "user_no_role"}
        with self.assertRaises(HTTPException) as ctx:
            dep(user=user_payload)
        self.assertEqual(ctx.exception.status_code, 403)


class TestSeedDemoUsers(unittest.TestCase):
    """Verify the demo user seeding is idempotent and passwords are hashed."""

    def setUp(self):
        self._tmpdir = tempfile.mkdtemp()
        self._db_path = os.path.join(self._tmpdir, "test_auth.sqlite3")
        import auth.database as db_mod
        db_mod.reset(self._db_path)
        db_mod.init_db()
        self._db = db_mod

    def tearDown(self):
        self._db.reset()
        import shutil
        shutil.rmtree(self._tmpdir, ignore_errors=True)

    def test_seed_creates_three_demo_users(self):
        from auth.seed import seed_demo_users
        seed_demo_users()
        for uname in ("admin", "engineer", "analyst"):
            user = self._db.get_user_by_username(uname)
            self.assertIsNotNone(user, f"Demo user '{uname}' not found")
            self.assertEqual(user["is_active"], 1)

    def test_seed_is_idempotent(self):
        from auth.seed import seed_demo_users
        seed_demo_users()
        seed_demo_users()  # second call must not raise
        admin = self._db.get_user_by_username("admin")
        self.assertIsNotNone(admin)

    def test_seeded_passwords_are_hashed(self):
        from auth.seed import seed_demo_users
        seed_demo_users()
        admin = self._db.get_user_by_username("admin")
        self.assertNotEqual(admin["password_hash"], "admin123")
        self.assertTrue(admin["password_hash"].startswith("$2"))

    def test_seeded_users_can_authenticate(self):
        from auth.seed import seed_demo_users
        seed_demo_users()
        user = self._db.authenticate_user("admin", "admin123")
        self.assertIsNotNone(user)
        self.assertEqual(user["role"], "admin")

        user = self._db.authenticate_user("engineer", "drill2024")
        self.assertIsNotNone(user)
        self.assertEqual(user["role"], "engineer")

        user = self._db.authenticate_user("analyst", "data2024")
        self.assertIsNotNone(user)
        self.assertEqual(user["role"], "analyst")


if __name__ == "__main__":
    unittest.main()
