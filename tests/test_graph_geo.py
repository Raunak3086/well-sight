import unittest

from geo.map_view import _filter_by_radius, validate_location
from graph.loader import _coordinate
from graph.offset_edges import compute_offset_edges, haversine


class GraphGeoTests(unittest.TestCase):
    def test_invalid_coordinates_are_not_written_as_zero(self):
        self.assertIsNone(_coordinate(None, -90, 90))
        self.assertIsNone(_coordinate("not-a-number", -90, 90))
        self.assertEqual(_coordinate("27.5", -90, 90), 27.5)

    def test_radius_filter_is_applied_even_after_database_query(self):
        wells = [
            {"id": "near", "lat": 0.05, "lon": 0.0},
            {"id": "far", "lat": 1.0, "lon": 0.0},
            {"id": "missing", "lat": None, "lon": 0.0},
        ]
        filtered = _filter_by_radius(wells, 0.0, 0.0, 10)
        self.assertEqual([well["id"] for well in filtered], ["near"])
        self.assertAlmostEqual(haversine(0, 0, 0, 0), 0.0)

    def test_location_and_edge_validation(self):
        validate_location(27.5, 94.9, 10)
        with self.assertRaises(ValueError):
            validate_location(91, 0, 10)
        with self.assertRaises(ValueError):
            validate_location(0, 0, 0)
        with self.assertRaises(ValueError):
            compute_offset_edges(0)


if __name__ == "__main__":
    unittest.main()
