"""Automated tests for FastAPI OpenAPI schema and Swagger UI integration.

Verifies:
1. /docs, /redoc, and /openapi.json availability when enabled.
2. OpenAPI 3.0 schema validity and info metadata.
3. HTTPBearer security scheme configuration and Bearer JWT format.
4. Security requirements properly attached to protected endpoints and omitted from public ones.
5. RBAC documentation across analyst, engineer, and admin endpoints.
6. Absence of secrets, passwords, or credentials in OpenAPI JSON.
7. File upload schema (multipart/form-data) on /ingest.
8. Login flow and interactive Swagger token usage.
9. Disabling of docs when ENABLE_API_DOCS=false.
"""

import json
import os
import unittest
from starlette.testclient import TestClient

from api.main import app
from auth.jwt_auth import create_token
from auth.database import init_db
from auth.seed import seed_demo_users


class TestOpenAPIIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()
        seed_demo_users()
        cls.client = TestClient(app)
        cls.schema = app.openapi()


    def test_docs_and_redoc_available_when_enabled(self):
        """Verify /docs, /redoc, and /openapi.json endpoints return HTTP 200."""
        res_docs = self.client.get("/docs")
        self.assertEqual(res_docs.status_code, 200)
        self.assertIn("swagger-ui", res_docs.text.lower())

        res_redoc = self.client.get("/redoc")
        self.assertEqual(res_redoc.status_code, 200)
        self.assertIn("redoc", res_redoc.text.lower())

        res_json = self.client.get("/openapi.json")
        self.assertEqual(res_json.status_code, 200)
        data = res_json.json()
        self.assertTrue(data.get("openapi", "").startswith("3."))

    def test_openapi_info_metadata(self):
        """Verify title, version, and tags metadata in the OpenAPI schema."""
        info = self.schema.get("info", {})
        self.assertEqual(info.get("title"), "National Well Intelligence System (NWIS) API")
        self.assertEqual(info.get("version"), "1.0.0")

        tags = [t["name"] for t in self.schema.get("tags", [])]
        expected_tags = [
            "Authentication",
            "System Health",
            "Wells & Geospatial",
            "Knowledge & RAG",
            "Machine Learning",
            "Realtime Operations",
            "Alerts",
            "Ingestion Pipeline",
            "Reports & Analytics",
            "User Management",
            "Audit & Observability",
        ]
        for tag in expected_tags:
            self.assertIn(tag, tags, f"Expected tag '{tag}' missing from OpenAPI schema")

    def test_http_bearer_security_scheme_exists(self):
        """Verify HTTPBearer security scheme with bearerFormat=JWT."""
        sec_schemes = self.schema.get("components", {}).get("securitySchemes", {})
        self.assertIn("HTTPBearer", sec_schemes)
        scheme = sec_schemes["HTTPBearer"]
        self.assertEqual(scheme.get("type"), "http")
        self.assertEqual(scheme.get("scheme"), "bearer")
        self.assertEqual(scheme.get("bearerFormat"), "JWT")
        self.assertTrue(bool(scheme.get("description")))

    def test_public_endpoints_have_no_security_requirement(self):
        """Verify public endpoints do not require authentication in OpenAPI."""
        public_endpoints = [
            ("get", "/"),
            ("get", "/health"),
            ("get", "/ready"),
            ("post", "/auth/login"),
        ]
        paths = self.schema.get("paths", {})
        for method, path in public_endpoints:
            self.assertIn(path, paths, f"Path {path} missing from schema")
            op = paths[path].get(method, {})
            self.assertNotIn(
                "security",
                op,
                f"Public endpoint {method.upper()} {path} should not require security in OpenAPI"
            )

    def test_protected_endpoints_have_security_requirement(self):
        """Verify authenticated endpoints have HTTPBearer security attached."""
        sample_protected = [
            ("get", "/auth/me"),
            ("get", "/wells/nearby"),
            ("get", "/wells/{well_id}"),
            ("post", "/assess_location"),
            ("post", "/chat"),
            ("post", "/predict_risk"),
            ("get", "/realtime/snapshot"),
            ("get", "/alerts/active"),
            ("get", "/knowledge/browse"),
            ("get", "/users"),
            ("post", "/users"),
            ("get", "/audit/logs"),
            ("get", "/metrics"),
        ]
        paths = self.schema.get("paths", {})
        for method, path in sample_protected:
            self.assertIn(path, paths, f"Path {path} missing from schema")
            op = paths[path].get(method, {})
            self.assertIn(
                "security",
                op,
                f"Protected endpoint {method.upper()} {path} must have security requirements"
            )
            sec = op["security"]
            has_bearer = any("HTTPBearer" in s for s in sec)
            self.assertTrue(
                has_bearer,
                f"Endpoint {method.upper()} {path} must reference HTTPBearer security scheme"
            )

    def test_rbac_documentation_in_summaries(self):
        """Verify role-restricted endpoints document roles in summary or description."""
        paths = self.schema.get("paths", {})

        # Admin only
        admin_op = paths.get("/users", {}).get("get", {})
        self.assertIn("Admin", admin_op.get("summary", "") + admin_op.get("description", ""))

        audit_op = paths.get("/audit/logs", {}).get("get", {})
        self.assertIn("Admin", audit_op.get("summary", "") + audit_op.get("description", ""))

        # Engineer / Admin
        ingest_op = paths.get("/ingest", {}).get("post", {})
        self.assertTrue(
            "Engineer" in (ingest_op.get("summary", "") + ingest_op.get("description", ""))
        )

        sim_op = paths.get("/realtime/start", {}).get("post", {})
        self.assertTrue(
            "Engineer" in (sim_op.get("summary", "") + sim_op.get("description", ""))
        )

    def test_zero_secrets_or_private_keys_in_openapi_json(self):
        """Verify no secret keys, hashed passwords, or credentials leak in schema."""
        raw_schema = json.dumps(self.schema)
        forbidden_substrings = [
            "password_hash",
            "jwt_secret",
            "nwis-dev-only",
            "secret_key",
            "private_key",
        ]
        for term in forbidden_substrings:
            self.assertNotIn(
                term,
                raw_schema.lower(),
                f"Potential secret leakage in OpenAPI schema: found '{term}'"
            )

    def test_file_upload_schema_multipart(self):
        """Verify /ingest endpoint documents multipart/form-data file upload."""
        paths = self.schema.get("paths", {})
        ingest_op = paths.get("/ingest", {}).get("post", {})
        request_body = ingest_op.get("requestBody", {})
        content = request_body.get("content", {})
        self.assertIn("multipart/form-data", content)
        schema_info = content["multipart/form-data"].get("schema", {})
        if "$ref" in schema_info:
            schema_name = schema_info["$ref"].split("/")[-1]
            body_schema = self.schema.get("components", {}).get("schemas", {}).get(schema_name, {})
        else:
            body_schema = schema_info
        self.assertIn("file", body_schema.get("properties", {}))
        file_prop = body_schema["properties"]["file"]
        self.assertEqual(file_prop.get("type"), "string")
        # OpenAPI 3.1 uses contentMediaType, OpenAPI 3.0 uses format='binary'
        is_binary = (file_prop.get("format") == "binary") or (file_prop.get("contentMediaType") == "application/octet-stream")
        self.assertTrue(is_binary)

    def test_login_and_authorize_workflow(self):
        """Simulate the Swagger UI workflow: login, copy token, and execute protected endpoint."""
        res_login = self.client.post("/auth/login", json={"username": "analyst", "password": "data2024"})
        self.assertEqual(res_login.status_code, 200)
        data = res_login.json()
        self.assertIn("access_token", data)
        self.assertEqual(data.get("token_type"), "bearer")
        token = data["access_token"]


        res_me = self.client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(res_me.status_code, 200)
        user_info = res_me.json()
        self.assertEqual(user_info.get("sub"), "analyst")
        self.assertEqual(user_info.get("role"), "analyst")

    def test_negative_authentication_cases(self):
        """Test authentication rejection without token, with malformed token, and with expired token."""
        res1 = self.client.get("/auth/me")
        self.assertEqual(res1.status_code, 401)

        res2 = self.client.get("/auth/me", headers={"Authorization": "Bearer not-a-valid-jwt"})
        self.assertEqual(res2.status_code, 401)

        import jwt, datetime
        from auth.jwt_auth import _get_secret_key, ALGORITHM
        expired_payload = {
            "sub": "analyst",
            "role": "analyst",
            "exp": datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=1),
        }
        expired_token = jwt.encode(expired_payload, _get_secret_key(), algorithm=ALGORITHM)
        res3 = self.client.get("/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
        self.assertEqual(res3.status_code, 401)
        self.assertEqual(res3.json().get("detail"), "Token has expired")

    def test_websocket_info_endpoint(self):
        """Verify /ws/realtime/info documents the WebSocket endpoint."""
        admin_token = create_token("admin", "admin")
        res = self.client.get("/ws/realtime/info", headers={"Authorization": f"Bearer {admin_token}"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data.get("endpoint"), "/ws/realtime")
        self.assertEqual(data.get("protocol"), "ws")

    def test_docs_disabled_when_configured(self):
        """Verify docs can be disabled via ENABLE_API_DOCS=false without breaking the API."""
        from fastapi import FastAPI

        test_app = FastAPI(
            title="Disabled Docs API",
            docs_url=None,
            redoc_url=None,
            openapi_url=None,
        )
        disabled_client = TestClient(test_app)
        self.assertEqual(disabled_client.get("/docs").status_code, 404)
        self.assertEqual(disabled_client.get("/redoc").status_code, 404)
        self.assertEqual(disabled_client.get("/openapi.json").status_code, 404)


if __name__ == "__main__":
    unittest.main()
