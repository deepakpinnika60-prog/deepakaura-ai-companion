import unittest
import numpy as np
from evaluation import head_metrics, validate_splits, wilson_lower
from train import normalize
from scenarios import scenario_rows


class TrainingContracts(unittest.TestCase):
    def test_paraphrases_and_languages_share_topic_split(self):
        data = scenario_rows()
        validate_splits(data, normalize)
        row = dict(data[0], text="A genuinely distinct phrase", split="test")
        with self.assertRaisesRegex(ValueError, "family leaked"):
            validate_splits(data + [row], normalize)

    def test_punctuation_duplicate_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            validate_splits([dict(text="Hello!"), dict(text="hello")], normalize)

    def test_zero_observed_errors_is_not_perfect_population_precision(self):
        self.assertLess(wilson_lower(6, 6), .95)
        self.assertLess(wilson_lower(32, 32), .95)
        self.assertGreater(wilson_lower(100, 100), .95)

    def test_wrong_confident_prediction_has_risk(self):
        metrics = head_metrics(np.array([[.99, .01], [.98, .02]]), np.array([0, 1]), .97, .5, ["a", "b"])
        self.assertEqual(metrics["accuracy"], .5)
        self.assertEqual(metrics["acceptedAccuracy"], .5)
        self.assertEqual(metrics["confusionMatrix"], [[1, 0], [1, 0]])
        self.assertGreater(metrics["expectedCalibrationError"], .4)


if __name__ == "__main__":
    unittest.main()