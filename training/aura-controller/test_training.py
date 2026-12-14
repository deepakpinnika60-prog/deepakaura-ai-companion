import unittest
import numpy as np
from evaluation import head_metrics, validate_splits, wilson_lower
from train import normalize, serving_usable, features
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

    def test_serving_support_is_not_raw_classifier_accuracy(self):
        vocabulary = ["hello", "friend", "explain", "this"]
        self.assertTrue(serving_usable("hello friend", vocabulary))
        self.assertFalse(serving_usable("hello friend", vocabulary, negative=True))
        self.assertFalse(serving_usable("hello qzxv zzzz unknown", vocabulary))
        self.assertFalse(serving_usable("यह hello", vocabulary))
        self.assertFalse(serving_usable("hello " * 400, vocabulary))
        self.assertFalse(serving_usable("", vocabulary))

    def test_utf16_features_handle_astral_letters_without_surrogate_errors(self):
        vector = features("explain 𐐀𐐁 alphabet")
        self.assertEqual(vector.shape, (1024,))
        self.assertAlmostEqual(float(np.linalg.norm(vector)), 1.0)


class FreshBenchmarkContracts(unittest.TestCase):
    def test_benchmark_is_large_fresh_and_balanced(self):
        import json
        from collections import Counter
        from benchmark_controller import benchmark_rows
        from benchmark import check_no_leakage
        rows = benchmark_rows()
        self.assertGreaterEqual(len(rows), 500)
        check_no_leakage([json.loads(l) for l in open(__file__.replace("test_training.py", "dataset.jsonl"))])
        intents = Counter(r["intent"] for r in rows)
        for intent in ["conversation", "explain", "research", "build", "identity", "ambiguous"]:
            self.assertGreaterEqual(intents[intent], 30)
        self.assertGreaterEqual(Counter(r["language"] for r in rows)["other"], 30)

    def test_leaked_row_is_rejected(self):
        from benchmark_controller import benchmark_rows
        from benchmark import check_no_leakage
        with self.assertRaisesRegex(ValueError, "leaked"):
            check_no_leakage([dict(benchmark_rows()[0], text=benchmark_rows()[0]["text"].upper() + "!")])


if __name__ == "__main__":
    unittest.main()