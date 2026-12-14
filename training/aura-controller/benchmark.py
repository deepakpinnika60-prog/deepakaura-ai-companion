"""Score any frozen controller artifact on the fresh V5 benchmark.

Mirrors src/lib/auraController.ts serving logic (features, usable gate,
confidence + margin). Run: python3 benchmark.py [weights.json ...]
"""
import json
import pathlib
import sys
import numpy as np
from benchmark_controller import benchmark_rows
from evaluation import wilson_lower
import train

ROOT = pathlib.Path(__file__).resolve().parents[2]


def predict(artifact, texts):
    train.DIM = artifact["dimensions"]
    vocabulary = set(artifact["vocabulary"])
    W = [np.array(artifact[k]) for k in ["inputWeights", "hiddenBias", "languageWeights", "languageBias", "intentWeights", "intentBias"]]
    X = np.array([train.features(t) for t in texts])
    H = np.tanh(X @ W[0] + W[1])
    lang, intent = train.softmax(H @ W[2] + W[3]), train.softmax(H @ W[4] + W[5])
    usable = np.array([train.serving_usable(t, vocabulary) for t in texts])
    def accept(p, conf, margin):
        r = np.sort(p, axis=1)
        return (r[:, -1] >= conf) & (r[:, -1] - r[:, -2] >= margin) & usable
    return lang, intent, accept(lang, artifact["minConfidence"], artifact["minMargin"]), accept(intent, artifact["intentMinConfidence"], artifact["intentMinMargin"])


def per_class(pred, truth, labels):
    out, f1s = {}, []
    for label in labels:
        tp = sum(p == label and t == label for p, t in zip(pred, truth))
        fp = sum(p == label and t != label for p, t in zip(pred, truth))
        fn = sum(p != label and t == label for p, t in zip(pred, truth))
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        f1s.append(f1)
        out[label] = {"precision": precision, "recall": recall, "f1": f1, "support": tp + fn}
    return out, float(np.mean(f1s)), float(np.mean([out[l]["recall"] for l in labels]))


def ece(probs, correct):
    conf, total = probs.max(axis=1), 0.0
    for lo in np.arange(0, 1, .1):
        b = (conf >= lo) & ((conf < lo + .1) if lo < .9 else (conf <= 1))
        if b.any():
            total += b.mean() * abs(conf[b].mean() - correct[b].mean())
    return float(total)


def evaluate(artifact, rows=None):
    rows = rows or benchmark_rows()
    texts = [r["text"] for r in rows]
    lang, intent, lang_ok, intent_ok = predict(artifact, texts)
    L, I = artifact["languages"], artifact["intents"]
    report = {"count": len(rows)}
    lp = [L[i] for i in lang.argmax(1)]
    lt = [r["language"] for r in rows]
    lc = np.array([p == t for p, t in zip(lp, lt)])
    classes, macro, balanced = per_class(lp, lt, L)
    report["language"] = {"accuracy": float(lc.mean()), "macroF1": macro, "balancedAccuracy": balanced, "perClass": classes,
                          "coverage": float(lang_ok.mean()), "acceptedAccuracy": float(lc[lang_ok].mean()) if lang_ok.any() else None,
                          "expectedCalibrationError": ece(lang, lc)}
    labelled = np.array([r["intent"] in I for r in rows])
    ip = [I[i] for i in intent.argmax(1)]
    it = [r["intent"] for r in rows]
    ic = np.array([p == t for p, t in zip(ip, it)])
    lab_pred = [p for p, k in zip(ip, labelled) if k]
    lab_true = [t for t, k in zip(it, labelled) if k]
    classes, macro, balanced = per_class(lab_pred, lab_true, I)
    confusion = [[sum(1 for p, t in zip(lab_pred, lab_true) if t == a and p == b) for b in I] for a in I]
    acc_mask = intent_ok & labelled
    report["intent"] = {"accuracy": float(ic[labelled].mean()), "macroF1": macro, "balancedAccuracy": balanced,
                        "perClass": classes, "labels": I, "confusionMatrix": confusion,
                        "coverage": float(acc_mask.sum() / labelled.sum()), "acceptedCount": int(acc_mask.sum()),
                        "acceptedAccuracy": float(ic[acc_mask].mean()) if acc_mask.any() else None,
                        "acceptedPrecisionLower95": wilson_lower(int(ic[acc_mask].sum()), int(acc_mask.sum())),
                        "abstentionRate": float(1 - acc_mask.sum() / labelled.sum()),
                        "expectedCalibrationError": ece(intent[labelled], ic[labelled])}
    amb = ~labelled
    report["ambiguous"] = {"count": int(amb.sum()), "correctAbstentions": int((~intent_ok & amb).sum()),
                           "falseAcceptances": [texts[j] for j in np.where(intent_ok & amb)[0]]}
    groups = {}
    for j, r in enumerate(rows):
        if labelled[j]:
            g = groups.setdefault(r["language"], [0, 0])
            g[0] += int(ic[j]); g[1] += 1
    report["intentAccuracyByLanguage"] = {k: v[0] / v[1] for k, v in groups.items()}
    report["failureExamples"] = [{"text": texts[j], "expected": it[j], "predicted": ip[j], "confidence": round(float(intent[j].max()), 4)}
                                 for j in np.where(labelled & ~ic)[0][:40]]
    report["confidentWrong"] = [texts[j] for j in np.where(acc_mask & ~ic)[0]]
    return report


def check_no_leakage(dataset_rows):
    seen = {train.normalize(r["text"]) for r in dataset_rows}
    leaked = [r["text"] for r in benchmark_rows() if train.normalize(r["text"]) in seen]
    if leaked:
        raise ValueError("Benchmark rows leaked into training data: " + ", ".join(leaked[:5]))
    fresh = [train.normalize(r["text"]) for r in benchmark_rows()]
    if len(fresh) != len(set(fresh)):
        raise ValueError("Duplicate benchmark row")


if __name__ == "__main__":
    paths = sys.argv[1:] or [str(ROOT / "src/lib/auraController.weights.json")]
    for path in paths:
        result = evaluate(json.loads(pathlib.Path(path).read_text()))
        brief = {k: result[k] for k in ["count", "intentAccuracyByLanguage", "ambiguous"]}
        brief["language"] = {k: result["language"][k] for k in ["accuracy", "coverage", "acceptedAccuracy"]}
        brief["intent"] = {k: result["intent"][k] for k in ["accuracy", "macroF1", "coverage", "acceptedCount", "acceptedAccuracy", "acceptedPrecisionLower95"]}
        brief["confidentWrong"] = result["confidentWrong"]
        print(path, json.dumps(brief, indent=1, ensure_ascii=False))
