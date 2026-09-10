"""Tests for Phase 1: Data Foundation & Master Schema.

Covers unit conversions, Pydantic schema models, Parquet I/O,
and data validation.
"""

import json
import math
import os
import shutil
import tempfile
import unittest


class TestUnitConversions(unittest.TestCase):
    """Tests for utils/units.py conversion functions."""

    def test_ft_to_m_known_value(self):
        from utils.units import ft_to_m
        self.assertAlmostEqual(ft_to_m(1000), 304.8, places=1)

    def test_m_to_ft_known_value(self):
        from utils.units import m_to_ft
        self.assertAlmostEqual(m_to_ft(304.8), 1000.0, places=1)

    def test_ft_m_roundtrip(self):
        from utils.units import ft_to_m, m_to_ft
        original = 5280.0
        self.assertAlmostEqual(m_to_ft(ft_to_m(original)), original, places=4)

    def test_psi_to_bar_known_value(self):
        from utils.units import psi_to_bar
        # 14.5038 psi ≈ 1 bar
        self.assertAlmostEqual(psi_to_bar(14.5038), 1.0, places=2)

    def test_bar_to_psi_roundtrip(self):
        from utils.units import psi_to_bar, bar_to_psi
        original = 3000.0
        self.assertAlmostEqual(bar_to_psi(psi_to_bar(original)), original, places=2)

    def test_ppg_to_sg_known_value(self):
        from utils.units import ppg_to_sg
        # 8.33 ppg ≈ 1.0 SG (water)
        result = ppg_to_sg(8.33)
        self.assertAlmostEqual(result, 0.999, places=2)

    def test_sg_to_ppg_roundtrip(self):
        from utils.units import ppg_to_sg, sg_to_ppg
        original = 12.5
        self.assertAlmostEqual(sg_to_ppg(ppg_to_sg(original)), original, places=3)

    def test_fahrenheit_to_celsius_known_values(self):
        from utils.units import fahrenheit_to_celsius
        self.assertAlmostEqual(fahrenheit_to_celsius(32), 0.0, places=2)
        self.assertAlmostEqual(fahrenheit_to_celsius(212), 100.0, places=2)

    def test_none_returns_none(self):
        from utils.units import ft_to_m, psi_to_bar, ppg_to_sg, fahrenheit_to_celsius
        self.assertIsNone(ft_to_m(None))
        self.assertIsNone(psi_to_bar(None))
        self.assertIsNone(ppg_to_sg(None))
        self.assertIsNone(fahrenheit_to_celsius(None))

    def test_nan_returns_none(self):
        from utils.units import ft_to_m, psi_to_bar
        self.assertIsNone(ft_to_m(float('nan')))
        self.assertIsNone(psi_to_bar(float('nan')))

    def test_normalize_depth_ft(self):
        from utils.units import normalize_depth
        self.assertAlmostEqual(normalize_depth(1000, 'ft'), 304.8, places=1)

    def test_normalize_depth_m_passthrough(self):
        from utils.units import normalize_depth
        self.assertAlmostEqual(normalize_depth(500, 'm'), 500.0)

    def test_normalize_pressure_psi(self):
        from utils.units import normalize_pressure
        result = normalize_pressure(1000, 'psi')
        self.assertAlmostEqual(result, 68.95, places=1)

    def test_normalize_density_ppg(self):
        from utils.units import normalize_density
        result = normalize_density(10.0, 'ppg')
        self.assertIsNotNone(result)
        self.assertGreater(result, 0)

    def test_normalize_unknown_unit_raises(self):
        from utils.units import normalize_depth
        with self.assertRaises(ValueError):
            normalize_depth(100, 'furlongs')


class TestWellMasterRecord(unittest.TestCase):
    """Tests for WellMasterRecord Pydantic model."""

    def test_valid_record(self):
        from data_foundation.master_schema import WellMasterRecord
        record = WellMasterRecord(
            well_id="TEST-001",
            well_name="Test Well",
            field_name="Test Field",
            basin="Upper_Assam",
            latitude=27.5,
            longitude=94.9,
            total_depth_m=3000.0,
            wellbore_trajectory="vertical",
        )
        self.assertEqual(record.well_id, "TEST-001")
        self.assertEqual(record.basin, "Upper_Assam")
        self.assertEqual(record.operator, "OIL")
        self.assertEqual(record.status, "historical")

    def test_minimal_record(self):
        from data_foundation.master_schema import WellMasterRecord
        record = WellMasterRecord(well_id="MIN-001")
        self.assertEqual(record.well_id, "MIN-001")
        self.assertIsNone(record.latitude)
        self.assertIsNone(record.total_depth_m)

    def test_missing_well_id_raises(self):
        from data_foundation.master_schema import WellMasterRecord
        from pydantic import ValidationError
        with self.assertRaises(ValidationError):
            WellMasterRecord()  # well_id is required


class TestFormationRecord(unittest.TestCase):
    """Tests for FormationRecord Pydantic model."""

    def test_valid_formation(self):
        from data_foundation.master_schema import FormationRecord
        record = FormationRecord(
            well_id="TEST-001",
            formation_name="Tipam Sandstone",
            lithology="Sandstone",
            top_depth_m=600.0,
            base_depth_m=1400.0,
        )
        self.assertEqual(record.formation_name, "Tipam Sandstone")
        self.assertEqual(record.top_depth_m, 600.0)


class TestHistoricalEventRecord(unittest.TestCase):
    """Tests for HistoricalEventRecord Pydantic model."""

    def test_valid_event(self):
        from data_foundation.master_schema import HistoricalEventRecord
        record = HistoricalEventRecord(
            well_id="TEST-001",
            event_type="kick",
            depth_m=1500.0,
            severity="high",
            npt_hours=24.0,
            mud_weight_ppg=10.5,
            description="Gas influx detected",
        )
        self.assertEqual(record.event_type, "kick")
        self.assertEqual(record.npt_hours, 24.0)

    def test_default_severity(self):
        from data_foundation.master_schema import HistoricalEventRecord
        record = HistoricalEventRecord(
            well_id="TEST-001",
            event_type="loss_circulation",
            depth_m=2000.0,
        )
        self.assertEqual(record.severity, "medium")
        self.assertEqual(record.npt_hours, 0.0)


class TestParquetIO(unittest.TestCase):
    """Tests for Parquet read/write round-trip."""

    def setUp(self):
        self.tmpdir = tempfile.mkdtemp(prefix="test_master_")
        # Create a minimal structured JSON file
        self.structured_dir = os.path.join(self.tmpdir, "structured")
        os.makedirs(self.structured_dir)
        well_data = {
            "well_id": "TEST-PARQUET-001",
            "well_name": "Parquet Test Well",
            "field_name": "Test Field",
            "latitude": 27.5,
            "longitude": 94.9,
            "total_depth_m": 3000.0,
            "wellbore_trajectory": "vertical",
            "pore_pressure_ppg": 9.5,
            "fracture_gradient_ppg": 14.0,
            "_basin": "Upper_Assam",
            "formations": [
                {"name": "Tipam Sandstone", "lithology": "Sandstone",
                 "top_depth_m": 600, "base_depth_m": 1400},
                {"name": "Barail Shale", "lithology": "Shale",
                 "top_depth_m": 1400, "base_depth_m": 2200},
            ],
            "drilling_events": [
                {"event_type": "kick", "depth_m": 1500.0, "severity": "high",
                 "npt_hours": 24.0, "mud_weight_ppg": 10.5,
                 "description": "Gas influx in Barail Shale"},
            ],
            "casing_program": [],
            "equipment": ["Top Drive", "PDC Bit"],
            "lessons_learned_text": "Test lessons.",
        }
        with open(os.path.join(self.structured_dir, "TEST-PARQUET-001_structured.json"), "w") as f:
            json.dump(well_data, f)

        # Create a second well
        well_data2 = dict(well_data)
        well_data2["well_id"] = "TEST-PARQUET-002"
        well_data2["well_name"] = "Parquet Test Well 2"
        well_data2["latitude"] = 27.6
        well_data2["longitude"] = 95.0
        well_data2["drilling_events"] = []
        with open(os.path.join(self.structured_dir, "TEST-PARQUET-002_structured.json"), "w") as f:
            json.dump(well_data2, f)

        # Also create a raw JSON that should be ignored
        with open(os.path.join(self.structured_dir, "dummy_raw.json"), "w") as f:
            json.dump({"raw": True}, f)

    def tearDown(self):
        shutil.rmtree(self.tmpdir, ignore_errors=True)

    def test_build_from_structured_json(self):
        from data_foundation.master_schema import build_master_from_structured_json
        import data_foundation.master_schema as ms
        # Override MASTER_DIR for test
        original_dir = ms.MASTER_DIR
        ms.MASTER_DIR = os.path.join(self.tmpdir, "master")
        try:
            result = build_master_from_structured_json(self.structured_dir)
            self.assertEqual(result["wells"], 2)
            self.assertEqual(result["formations"], 4)  # 2 formations x 2 wells
            self.assertEqual(result["events"], 1)  # Only 1 well has events
        finally:
            ms.MASTER_DIR = original_dir

    def test_load_wells_roundtrip(self):
        from data_foundation.master_schema import build_master_from_structured_json, load_wells_master
        import data_foundation.master_schema as ms
        original_dir = ms.MASTER_DIR
        ms.MASTER_DIR = os.path.join(self.tmpdir, "master")
        try:
            build_master_from_structured_json(self.structured_dir)
            df = load_wells_master()
            self.assertEqual(len(df), 2)
            self.assertIn("well_id", df.columns)
            self.assertIn("basin", df.columns)
            self.assertIn("latitude", df.columns)
        finally:
            ms.MASTER_DIR = original_dir

    def test_load_formations_roundtrip(self):
        from data_foundation.master_schema import build_master_from_structured_json, load_formations_master
        import data_foundation.master_schema as ms
        original_dir = ms.MASTER_DIR
        ms.MASTER_DIR = os.path.join(self.tmpdir, "master")
        try:
            build_master_from_structured_json(self.structured_dir)
            df = load_formations_master()
            self.assertEqual(len(df), 4)
            self.assertIn("formation_name", df.columns)
            self.assertIn("lithology", df.columns)
        finally:
            ms.MASTER_DIR = original_dir

    def test_load_events_roundtrip(self):
        from data_foundation.master_schema import build_master_from_structured_json, load_events_master
        import data_foundation.master_schema as ms
        original_dir = ms.MASTER_DIR
        ms.MASTER_DIR = os.path.join(self.tmpdir, "master")
        try:
            build_master_from_structured_json(self.structured_dir)
            df = load_events_master()
            self.assertEqual(len(df), 1)
            self.assertEqual(df.iloc[0]["event_type"], "kick")
        finally:
            ms.MASTER_DIR = original_dir

    def test_load_missing_file_returns_empty_df(self):
        from data_foundation.master_schema import load_wells_master
        df = load_wells_master(path=os.path.join(self.tmpdir, "nonexistent.parquet"))
        self.assertEqual(len(df), 0)
        self.assertIn("well_id", df.columns)

    def test_raw_json_files_ignored(self):
        """Verify that *_raw.json files are not processed."""
        from data_foundation.master_schema import build_master_from_structured_json
        import data_foundation.master_schema as ms
        original_dir = ms.MASTER_DIR
        ms.MASTER_DIR = os.path.join(self.tmpdir, "master")
        try:
            result = build_master_from_structured_json(self.structured_dir)
            # Should only see 2 wells, not 3 (raw file should be ignored)
            self.assertEqual(result["wells"], 2)
        finally:
            ms.MASTER_DIR = original_dir


class TestValidation(unittest.TestCase):
    """Tests for data_foundation/validation.py."""

    def test_valid_well_passes(self):
        from data_foundation.validation import validate_well_record, ValidationReport
        report = ValidationReport()
        result = validate_well_record({
            "well_id": "VALID-001",
            "latitude": 27.5,
            "longitude": 94.9,
            "total_depth_m": 3000.0,
        }, report)
        self.assertTrue(result)
        self.assertEqual(report.records_valid, 1)
        self.assertEqual(len(report.errors), 0)

    def test_missing_well_id_fails(self):
        from data_foundation.validation import validate_well_record, ValidationReport
        report = ValidationReport()
        result = validate_well_record({"latitude": 27.5}, report)
        self.assertFalse(result)
        self.assertEqual(report.records_invalid, 1)
        self.assertTrue(any("well_id" in e["message"] for e in report.errors))

    def test_out_of_range_latitude_fails(self):
        from data_foundation.validation import validate_well_record, ValidationReport
        report = ValidationReport()
        result = validate_well_record({"well_id": "BAD-LAT", "latitude": 91.0}, report)
        self.assertFalse(result)

    def test_negative_depth_fails(self):
        from data_foundation.validation import validate_well_record, ValidationReport
        report = ValidationReport()
        result = validate_well_record({"well_id": "NEG-D", "total_depth_m": -100}, report)
        self.assertFalse(result)

    def test_formation_top_gte_base_fails(self):
        from data_foundation.validation import validate_formation_record, ValidationReport
        report = ValidationReport()
        result = validate_formation_record({
            "well_id": "TEST",
            "formation_name": "Bad Formation",
            "top_depth_m": 2000,
            "base_depth_m": 1000,
        }, report)
        self.assertFalse(result)

    def test_empty_lithology_warns(self):
        from data_foundation.validation import validate_formation_record, ValidationReport
        report = ValidationReport()
        validate_formation_record({
            "well_id": "TEST",
            "formation_name": "No Lith",
            "lithology": "",
            "top_depth_m": 100,
            "base_depth_m": 200,
        }, report)
        self.assertTrue(len(report.warnings) > 0)

    def test_wireline_gr_negative_fails(self):
        from data_foundation.validation import validate_wireline_record, ValidationReport
        report = ValidationReport()
        result = validate_wireline_record({
            "well_id": "TEST", "depth_m": 1000, "gr": -10,
        }, report)
        self.assertFalse(result)

    def test_wireline_rhob_out_of_range_fails(self):
        from data_foundation.validation import validate_wireline_record, ValidationReport
        report = ValidationReport()
        result = validate_wireline_record({
            "well_id": "TEST", "depth_m": 1000, "rhob": 5.0,
        }, report)
        self.assertFalse(result)

    def test_wireline_valid_passes(self):
        from data_foundation.validation import validate_wireline_record, ValidationReport
        report = ValidationReport()
        result = validate_wireline_record({
            "well_id": "TEST", "depth_m": 1000,
            "gr": 75.0, "rhob": 2.5, "nphi": 0.2, "rdep": 10.0,
        }, report)
        self.assertTrue(result)

    def test_event_unknown_type_warns(self):
        from data_foundation.validation import validate_event_record, ValidationReport
        report = ValidationReport()
        validate_event_record({
            "well_id": "TEST", "event_type": "alien_invasion",
            "depth_m": 1000,
        }, report)
        # Should still pass (warning, not error) but should have warning
        self.assertTrue(len(report.warnings) > 0)

    def test_event_missing_type_fails(self):
        from data_foundation.validation import validate_event_record, ValidationReport
        report = ValidationReport()
        result = validate_event_record({
            "well_id": "TEST", "depth_m": 1000,
        }, report)
        self.assertFalse(result)

    def test_validation_report_summary(self):
        from data_foundation.validation import ValidationReport
        report = ValidationReport()
        report.records_checked = 10
        report.records_valid = 8
        report.records_invalid = 2
        report.add_error("test", "id1", "error1")
        report.add_warning("test", "id2", "warn1")
        summary = report.summary()
        self.assertEqual(summary["records_checked"], 10)
        self.assertEqual(summary["error_count"], 1)
        self.assertEqual(summary["warning_count"], 1)
        self.assertFalse(summary["is_valid"])

    def test_validation_report_is_valid_when_no_errors(self):
        from data_foundation.validation import ValidationReport
        report = ValidationReport()
        report.records_checked = 5
        report.records_valid = 5
        self.assertTrue(report.is_valid)


if __name__ == "__main__":
    unittest.main()
