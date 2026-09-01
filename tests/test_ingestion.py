import json
import tempfile
import unittest
from pathlib import Path

from extraction.llm_extract import merge_extractions
from ingestion.extract_csv import extract_csv_data
from ingestion.router import process_document


class IngestionTests(unittest.TestCase):
    def test_csv_chunks_include_summary_and_row_provenance(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "materials.csv"
            path.write_text("a,b\n1,2\n3,4\n", encoding="utf-8")
            pages = extract_csv_data(path, chunk_size=1)
        self.assertEqual(pages[0]["source"], "csv_summary")
        self.assertEqual(pages[1]["row_start"], 2)
        self.assertEqual(pages[2]["row_end"], 3)

    def test_router_rejects_missing_and_unsupported_files(self):
        with self.assertRaises(FileNotFoundError):
            process_document("does-not-exist.pdf")
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "report.txt"
            path.write_text("not supported", encoding="utf-8")
            with self.assertRaises(ValueError):
                process_document(path)

    def test_merge_preserves_schema_field_and_source_pages(self):
        merged = merge_extractions([
            {"well_id": "W-1", "well_name": "Alpha", "drilling_events": [],
             "formations": [], "lessons_learned_text": "Use centralizers", "_source_pages": [1]},
            {"well_id": "W-1", "well_name": "", "drilling_events": [],
             "formations": [], "lessons_learned_text": "Check returns", "_source_pages": [2]},
        ])
        self.assertEqual(merged["lessons_learned_text"], "Use centralizers\nCheck returns")
        self.assertEqual(merged["extraction_sources"], [1, 2])


if __name__ == "__main__":
    unittest.main()
