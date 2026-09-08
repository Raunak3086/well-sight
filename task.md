# NWIS Repair & Implementation Tasks

## Phase 1 — Stabilize (P0 Critical + P1 High)

### P0 — Critical
- [ ] Fix Cypher Cartesian product in `ml/build_features.py`
- [ ] Add `driver.close()` to 4 Neo4j endpoints
- [ ] Standardize coordinate defaults to Assam across all frontend pages
- [ ] Fix real-time timestamp bug (×1000)
- [ ] Fix Dashboard active alerts rendering bug
- [ ] Sync Neo4j password across config files

### P1 — High
- [ ] Add `GET /wells/{well_id}` backend endpoint
- [ ] Fix well detail page to use new endpoint
- [ ] Wire XGBoost ensemble into pipeline
- [ ] Switch real-time to WebSocket
- [ ] Fix correlation page URL param reading
- [ ] Sync Neo4j password across configs

## Phase 2 — Complete Core MVP (P2)
- [ ] Wire alert dismiss in UI
- [ ] Replace mocked ingest "Recent Uploads"
- [ ] Replace mocked Reports metrics
- [ ] Enforce auth on operational endpoints
- [ ] Add frontend route protection
- [ ] Wire Topbar profile to auth + add logout
- [ ] Fix embedding dimension mismatch
- [ ] Wire Topbar search input
- [ ] Wire notification bell
- [ ] Remove dead code (Modal.tsx, DataTable.tsx, update.py, unused utils)
- [ ] Fix synthetic data missing `lessons_learned_text`
