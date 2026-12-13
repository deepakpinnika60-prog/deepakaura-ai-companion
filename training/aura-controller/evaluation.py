"""Calibration and selective risk metrics without test-driven tuning."""
import math
import numpy as np


def wilson_lower(correct, count):
    if count == 0:
        return 0.0
    z = 1.959963984540054
    proportion = correct / count
    return (proportion + z*z/(2*count) - z * math.sqrt(proportion*(1-proportion)/count + z*z/(4*count*count))) / (1 + z*z/count)


def head_metrics(probabilities, targets, threshold, margin, labels):
    predicted = probabilities.argmax(axis=1)
    correct = predicted == targets
    ranked = np.sort(probabilities, axis=1)
    accepted = (ranked[:, -1] >= threshold) & (ranked[:, -1] - ranked[:, -2] >= margin)
    confusion = np.zeros((len(labels), len(labels)), dtype=int)
    for truth, prediction in zip(targets, predicted):
        confusion[truth, prediction] += 1
    recalls = [float(correct[targets == i].mean()) for i in range(len(labels)) if (targets == i).any()]
    confidence = ranked[:, -1]
    ece = 0.0
    for lower in np.arange(0, 1, .1):
        bucket = (confidence >= lower) & (confidence < lower + .1 if lower < .9 else confidence <= 1)
        if bucket.any():
            ece += bucket.mean() * abs(confidence[bucket].mean() - correct[bucket].mean())
    count = int(accepted.sum())
    return {"accuracy": float(correct.mean()), "balancedAccuracy": float(np.mean(recalls)),
            "acceptedCount": count, "coverage": float(accepted.mean()),
            "acceptedAccuracy": float(correct[accepted].mean()) if count else None,
            "acceptedPrecisionLower95": wilson_lower(int(correct[accepted].sum()), count),
            "logLoss": float(-np.log(probabilities[np.arange(len(targets)), targets] + 1e-12).mean()),
            "brierScore": float(np.mean(np.sum((probabilities - np.eye(len(labels))[targets])**2, axis=1))),
            "expectedCalibrationError": float(ece), "labels": labels, "confusionMatrix": confusion.tolist()}


def validate_splits(data, normalize):
    normalized = [normalize(row["text"]) for row in data]
    if len(normalized) != len(set(normalized)):
        raise ValueError("Duplicate/leaking normalized utterance")
    families = {}
    for row in data:
        family = row.get("family", "")
        if not family.startswith("scenario:"):
            continue
        previous = families.setdefault(family, row["split"])
        if previous != row["split"]:
            raise ValueError("Topic family leaked across splits: " + family)