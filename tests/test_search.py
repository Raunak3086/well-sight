import unittest

from search.faiss_index import FAISSIndex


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


if __name__ == "__main__":
    unittest.main()
