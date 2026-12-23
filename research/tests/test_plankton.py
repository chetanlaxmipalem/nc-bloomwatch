import io
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compare_plankton import OUTPUT, compare, index, write


class PlanktonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = compare()
        cls.test_set = [r for r in cls.rows if r["outcome"]]
        cls.bio = [r for r in cls.rows if r["deq_station"]]

    def test_dates_and_cohorts(self):
        self.assertEqual(len(self.test_set), 9)
        self.assertEqual(len({r["sample_date"] for r in self.test_set}), 6)
        self.assertEqual(len(self.bio), 3)
        self.assertTrue(all(r["score"] is None for r in self.bio))
        self.assertEqual([r["sample_date"] for r in self.test_set if r["outcome"] == "hit"],
                         ["2016-10-19"] * 2)

    def test_exact_station_date(self):
        may, west, east = self.bio
        self.assertEqual(may["station_id"], "PAS0123A")
        self.assertIsNone(may["deq_photic_chla_ug_l"])
        self.assertEqual((west["station_id"], west["sample_date"], west["sample_day_usgs_mean_c"],
                          west["deq_photic_chla_ug_l"]), ("0208458892", "2017-07-25", 29.2, "140"))
        self.assertEqual([west["cyanobacteria_density_pct"], west["cyanobacteria_biovolume_pct"]],
                         ["98", "97"])
        self.assertEqual(east["sample_date"], "2017-07-26")
        self.assertIsNone(east["deq_photic_chla_ug_l"])
        self.assertIsNone(east["sample_day_usgs_mean_c"])

    def test_duplicate_aliases_rejected(self):
        with self.assertRaises(ValueError):
            index([dict(station=s, date="2017-07-25") for s in ["208458892", "0208458892"]])

    def test_rain_sensitivity(self):
        misses = [r for r in self.test_set if r["outcome"] == "miss"]
        self.assertEqual([r["score_with_max_rain"] for r in misses], [21, 21, 21, 22, 38])
        self.assertTrue(all(r["prior_day_mean_c"] < 20 and r["prior_day_ph"] < 8 for r in misses))

    def test_export_current(self):
        stream = io.StringIO()
        write(self.rows, stream)
        self.assertEqual(OUTPUT.read_text(), stream.getvalue())
