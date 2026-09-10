"""Comprehensive test suite for Hybrid Retrieval (FAISS + BM25), Strict Metadata Filtering, and GraphRAG."""

import os
import json
import unittest
from fastapi.testclient import TestClient

from api.main import app
from search.hybrid_retriever import HybridRetriever
from search.models import RAGSearchRequest, RAGSearchResponse
from search.bm25 import BM25Index
from graph.graph_rag import expand_event_graph_context
from auth.jwt_auth import create_token

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class GraphRAGTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.token = create_token("engineer_user", "engineer")
        cls.headers = {"Authorization": f"Bearer {cls.token}"}
        cls.retriever = HybridRetriever()

    def test_bm25_lexical_scoring(self):
        corpus = [
            "Severe lost circulation in vuggy limestone with 140 bbl mud lost",
            "Gas influx detected at 2850m during connection shut in annular",
            "Normal drilling ahead in shale section at 1500m"
        ]
        bm25 = BM25Index(corpus)
        scores = bm25.scores("lost circulation limestone")
        self.assertEqual(len(scores), 3)
        self.assertGreater(scores[0], scores[1])
        self.assertGreater(scores[0], scores[2])

    def test_strict_metadata_filter_formation(self):
        # Querying for limestone with formation filter "Sylhet Limestone"
        req = RAGSearchRequest(
            query="lost circulation",
            formation="Sylhet Limestone",
            include_graph_expansion=True
        )
        res = self.retriever.search(req)
        self.assertGreaterEqual(len(res.results), 1)
        for r in res.results:
            self.assertEqual(r.formation, "Sylhet Limestone")

    def test_strict_metadata_filter_depth_range(self):
        # Filter depth between 2800m and 2900m
        req = RAGSearchRequest(
            query="gas influx",
            depth_from_m=2800.0,
            depth_to_m=2900.0,
            include_graph_expansion=True
        )
        res = self.retriever.search(req)
        self.assertGreaterEqual(len(res.results), 1)
        for r in res.results:
            self.assertIsNotNone(r.depth_m)
            self.assertGreaterEqual(r.depth_m, 2800.0)
            self.assertLessEqual(r.depth_m, 2900.0)

    def test_strict_metadata_filter_event_type(self):
        # Query for kick events only
        req = RAGSearchRequest(
            query="incident and well shut-in",
            event_type="kick",
            include_graph_expansion=True
        )
        res = self.retriever.search(req)
        self.assertGreaterEqual(len(res.results), 1)
        for r in res.results:
            self.assertEqual(r.event_type, "kick")

    def test_strict_metadata_filter_well_id(self):
        req = RAGSearchRequest(
            query="drilling hazard",
            well_id="OIL-ASSAM-0025",
            include_graph_expansion=True
        )
        res = self.retriever.search(req)
        self.assertGreaterEqual(len(res.results), 1)
        for r in res.results:
            self.assertEqual(r.well_id, "OIL-ASSAM-0025")

    def test_unmatched_filter_returns_empty_gracefully(self):
        req = RAGSearchRequest(
            query="lost circulation",
            formation="NonExistentFormation999",
            include_graph_expansion=True
        )
        res = self.retriever.search(req)
        self.assertEqual(len(res.results), 0)
        self.assertEqual(res.retrieval_metadata["candidates_after_filtering"], 0)

    def test_traceable_source_citation(self):
        req = RAGSearchRequest(
            query="lost circulation in limestone",
            formation="Sylhet Limestone",
            include_graph_expansion=True
        )
        res = self.retriever.search(req)
        self.assertGreaterEqual(len(res.results), 1)
        ev = res.results[0]
        self.assertIsNotNone(ev.citation)
        self.assertIn("OIL_ASSAM_0018_DDR", ev.citation.document_name)
        self.assertGreaterEqual(ev.citation.page_number, 1)
        self.assertTrue(len(ev.citation.source_excerpt) > 0)

    def test_graphrag_bounded_expansion(self):
        ctx = expand_event_graph_context(
            well_id="OIL-ASSAM-0012",
            event_type="kick",
            depth_m=2850.0,
            formation="Tipam Sandstone"
        )
        self.assertIn("formation", ctx)
        self.assertIn("remedial_actions", ctx)
        self.assertIn("offset_wells", ctx)
        self.assertIn("co_occurring_hazards", ctx)
        self.assertIn(ctx["source"], ["neo4j_graph", "local_fallback_graph"])

    def test_api_rag_search_endpoint(self):
        payload = {
            "query": "gas influx pit gain",
            "event_type": "kick",
            "top_k": 5,
            "include_graph_expansion": True
        }
        res = self.client.post("/rag/search", json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["query"], "gas influx pit gain")
        self.assertGreaterEqual(len(data["results"]), 1)
        first = data["results"][0]
        self.assertEqual(first["event_type"], "kick")
        self.assertIn("citation", first)
        self.assertIn("graph_context", data)

    def test_api_rag_search_validation_empty_query(self):
        payload = {"query": "   "}
        res = self.client.post("/rag/search", json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 400)


if __name__ == "__main__":
    unittest.main()
