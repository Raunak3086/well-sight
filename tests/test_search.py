import unittest
from unittest.mock import patch
import json
import os
import tempfile

import faiss
import numpy as np

from search.faiss_index import FAISSIndex
import search.faiss_index as faiss_index_module


class SearchTests(unittest.TestCase):
    def test_keyword_fallback_is_ranked_and_filterable(self):
        index = FAISSIndex()
        index.metadata = [
            {"well_id": "W1", "text": "severe lost circulation in shale", "source_label": "W1 — report.pdf, page(s) 3"},
            {"well_id": "W2", "text": "normal drilling through sandstone", "source_label": "W2 — report.pdf, page(s) 1"},
        ]
        results = index.keyword_search("lost circulation", k=5)
        self.assertEqual(results[0]["metadata"]["well_id"], "W1")
        self.assertEqual(index.keyword_search("lost circulation", filter_well_ids={"W2"}), [])

    def test_empty_search_is_safe(self):
        self.assertEqual(FAISSIndex().search("anything"), [])

    @patch("search.faiss_index.get_embedding", return_value=np.array([0.0, 0.0], dtype="float32"))
    @patch("search.faiss_index.get_embeddings", return_value=np.array([[0.0, 0.0], [4.0, 4.0]], dtype="float32"))
    def test_hybrid_search_fuses_bm25_and_hnsw_then_reranks(self, mock_embeddings, mock_embedding):
        index = FAISSIndex(dim=2)
        index.add_texts(
            ["lost circulation in shale required LCM", "normal drilling through sandstone"],
            [{"well_id": "W1", "text": "lost circulation in shale required LCM"},
             {"well_id": "W2", "text": "normal drilling through sandstone"}],
        )
        results = index.search("lost circulation treatment", k=1)
        self.assertEqual(results[0]["metadata"]["well_id"], "W1")
        self.assertIn("bm25_score", results[0])
        self.assertIn("vector_rank", results[0])
        self.assertIn("rerank_score", results[0])

    def test_existing_flat_index_migrates_to_hnsw_without_embeddings(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            index_path = os.path.join(temp_dir, "faiss_index.bin")
            metadata_path = os.path.join(temp_dir, "faiss_metadata.json")
            legacy_index = faiss.IndexFlatL2(2)
            legacy_index.add(np.array([[0.0, 0.0]], dtype="float32"))
            faiss.write_index(legacy_index, index_path)
            with open(metadata_path, "w", encoding="utf-8") as handle:
                json.dump([{"well_id": "W1", "text": "lost circulation"}], handle)

            with patch.object(faiss_index_module, "INDEX_PATH", index_path), patch.object(faiss_index_module, "METADATA_PATH", metadata_path):
                index = FAISSIndex(dim=2)
                self.assertTrue(index.load())
                self.assertTrue(hasattr(index.index, "hnsw"))
                self.assertEqual(index.keyword_search("lost circulation")[0]["metadata"]["well_id"], "W1")


if __name__ == "__main__":
    unittest.main()
