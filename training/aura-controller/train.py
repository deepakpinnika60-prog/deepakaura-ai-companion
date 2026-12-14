"""CPU-only supervised MLP: hashed character features -> tanh -> two heads.

Actual learned parameters, cross entropy and Adam backpropagation. This is
not LLM fine-tuning, DPO, a response generator or prompt/example injection.
Run: OPENBLAS_NUM_THREADS=1 python3 training/aura-controller/train.py
Dependency: numpy 2.4.3. No network, user data, credentials or GPU required.
"""
import hashlib
import json
import pathlib
import unicodedata
import numpy as np
from dataset import rows
from curriculum import curriculum_rows
from scenarios import scenario_rows
from curriculum_v5 import v5_rows
from evaluation import head_metrics, validate_splits, wilson_lower
import argparse

ROOT = pathlib.Path(__file__).resolve().parents[2]
DIM, HIDDEN, EPOCHS, SEED = 1024, 48, 700, 20261213
# Fixed before evaluating test rows; candidates compete on selection loss only.
CANDIDATE_HIDDEN = (32, 48, 64)
LANGUAGES = ["english", "tanglish", "other"]
INTENTS = ["conversation", "explain", "research", "build", "identity"]

def normalize(text):
    bounded = text.encode("utf-16-le", errors="surrogatepass")[:4096].decode("utf-16-le", errors="surrogatepass")
    text = unicodedata.normalize("NFKC", bounded).lower()
    return " ".join("".join(c if c.isalpha() else " " for c in text).split())

def fnv(text):
    h = 2166136261
    units = np.frombuffer(text.encode("utf-16-le", errors="surrogatepass"), dtype="<u2")
    for unit in units:
        h = ((h ^ int(unit)) * 16777619) & 0xffffffff
    return h % DIM

def features(text):
    x = np.zeros(DIM)
    words = normalize(text).split()
    for left, right in zip(words, words[1:]):
        x[fnv("b:" + left + ":" + right)] += 1
    for word in words:
        x[fnv("w:" + word)] += 1
        # JavaScript slices UTF-16 code units, including astral letters.
        padded = ("^" + word + "$").encode("utf-16-le")
        padded = "".join(chr(int(unit)) for unit in np.frombuffer(padded, dtype="<u2"))
        for n in range(2, 5):
            for start in range(len(padded) - n + 1):
                x[fnv(padded[start:start+n])] += 1
    length = np.linalg.norm(x)
    return x / length if length else x

def softmax(logits):
    exps = np.exp(logits - logits.max(axis=1, keepdims=True))
    return exps / exps.sum(axis=1, keepdims=True)

def serving_usable(text, vocabulary, negative=False):
    if len(text.encode("utf-16-le", errors="surrogatepass")) // 2 > 2048:
        return False
    words = normalize(text).split()
    letters = [c for c in text if c.isalpha()]
    known = sum(word in vocabulary for word in words)
    latin = all("LATIN" in unicodedata.name(c, "") for c in letters)
    basic_latin = any("a" <= c.lower() <= "z" for c in text)
    usable = bool(words) and known >= 1 and known / len(words) >= .5 and latin and basic_latin
    return usable and (not negative or (len(words) >= 3 and known / len(words) >= .75))


def fit_candidate(X, train, targets, validation, hidden_size):
    rng = np.random.default_rng(SEED)
    p = [rng.normal(0, .12, (DIM, hidden_size)), np.zeros(hidden_size),
         rng.normal(0, .12, (hidden_size, 3)), np.zeros(3),
         rng.normal(0, .12, (hidden_size, len(INTENTS))), np.zeros(len(INTENTS))]
    m = [np.zeros_like(a) for a in p]
    v = [np.zeros_like(a) for a in p]
    losses = []
    best_loss = float("inf")
    best_epoch = 0
    best_parameters = None
    vx = np.array([features(r["text"]) for r in validation])
    for epoch in range(1, EPOCHS + 1):
        hidden = np.tanh(X @ p[0] + p[1])
        grads = [np.zeros_like(a) for a in p]
        dh = np.zeros_like(hidden)
        loss = 0
        for head, target in enumerate(targets):
            wi, bi = 2 + 2*head, 3 + 2*head
            probs = softmax(hidden @ p[wi] + p[bi])
            loss -= np.log(probs[np.arange(len(train)), target] + 1e-12).mean()
            delta = probs.copy()
            delta[np.arange(len(train)), target] -= 1
            delta /= len(train)
            grads[wi], grads[bi] = hidden.T @ delta, delta.sum(axis=0)
            dh += delta @ p[wi].T
        dh *= 1 - hidden**2
        grads[0], grads[1] = X.T @ dh, dh.sum(axis=0)
        for j in range(len(p)):
            grad = grads[j] + (0.001 * p[j] if j % 2 == 0 else 0)
            m[j] = .9*m[j] + .1*grad
            v[j] = .999*v[j] + .001*grad**2
            p[j] -= .01 * (m[j]/(1-.9**epoch)) / (np.sqrt(v[j]/(1-.999**epoch)) + 1e-8)
        losses.append(float(loss))
        vh = np.tanh(vx @ p[0] + p[1])
        vl = 0
        for head, (key, labels) in enumerate([("language", LANGUAGES), ("intent", INTENTS)]):
            vp = softmax(vh @ p[2+2*head] + p[3+2*head])
            vt = np.array([labels.index(r[key]) for r in validation])
            vl -= np.log(vp[np.arange(len(validation)), vt] + 1e-12).mean()
        if vl < best_loss:
            best_loss, best_epoch = float(vl), epoch
            best_parameters = [a.copy() for a in p]
    assert best_parameters is not None
    return best_parameters, best_epoch, best_loss, losses


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=pathlib.Path, default=ROOT)
    out = parser.parse_args().output_dir
    (out / "src/lib").mkdir(parents=True, exist_ok=True)
    (out / "training/aura-controller").mkdir(parents=True, exist_ok=True)
    legacy = rows() + curriculum_rows()
    # All previously published tests are historical, never new unseen scores.
    for row in legacy:
        if row["split"] == "test": row["split"] = "regression"
        if row["split"] == "validation": row["split"] = "selection"
    data = legacy + scenario_rows() + v5_rows()
    validate_splits(data, normalize)
    from benchmark import check_no_leakage
    check_no_leakage(data)  # the fresh benchmark never enters any fitted split
    splits = {s: [r for r in data if r["split"] == s] for s in ["train", "selection", "calibration", "test", "regression"]}
    train = splits["train"]
    X = np.array([features(r["text"]) for r in train])
    targets = [np.array([labels.index(r[key]) for r in train]) for key, labels in [("language", LANGUAGES), ("intent", INTENTS)]]
    candidate_results = []
    for size in CANDIDATE_HIDDEN:
        fitted = fit_candidate(X, train, targets, splits["selection"], size)
        candidate_results.append((size, fitted))
    hidden_size, (p, best_epoch, best_loss, losses) = min(candidate_results, key=lambda item: item[1][2])
    # Evaluate the exact rounded artifact that TypeScript serves, not float64 originals.
    p = [np.round(a, 6) for a in p]
    # Calibration never sees checkpoint selection rows or test rows.
    validation = splits["calibration"]
    vx = np.array([features(r["text"]) for r in validation])
    vh = np.tanh(vx @ p[0] + p[1])
    temperatures = []
    for head, (key, labels) in enumerate([("language", LANGUAGES), ("intent", INTENTS)]):
        logits = vh @ p[2+2*head] + p[3+2*head]
        target = np.array([labels.index(r[key]) for r in validation])
        choices = [0.75, 1.0, 1.5, 2.0, 3.0]
        temperature = min(choices, key=lambda t: -np.log(softmax(logits/t)[np.arange(len(validation)), target]+1e-12).mean())
        temperatures.append(temperature)
        p[2+2*head] /= temperature
        p[3+2*head] /= temperature
    p = [np.round(a, 6) for a in p]
    validation_probs = softmax(vh @ p[2] + p[3])
    correct = validation_probs.argmax(axis=1) == np.array([LANGUAGES.index(r["language"]) for r in validation])
    ranked = np.sort(validation_probs, axis=1)
    # Select only from the predeclared validation grid; full coverage is not required.
    language_threshold = 1.0
    vocabulary = sorted(set(w for r in train for w in normalize(r["text"]).split()))
    supported = np.array([serving_usable(r["text"], vocabulary) for r in validation])
    for threshold in [.70, .80, .90, .95, .97]:
        accepted = (ranked[:, -1] >= threshold) & ((ranked[:, -1]-ranked[:, -2]) >= .20) & supported
        if accepted.sum() >= len(validation)/2 and correct[accepted].all():
            language_threshold = threshold
            break
    metrics = {}
    cases = []
    for split, examples in splits.items():
        xx = np.array([features(r["text"]) for r in examples])
        hh = np.tanh(xx @ p[0] + p[1])
        predictions = [softmax(hh @ p[2+2*i] + p[3+2*i]) for i in range(2)]
        metrics[split] = {"count": len(examples)}
        for head, (key, labels) in enumerate([("language", LANGUAGES), ("intent", INTENTS)]):
            pred = predictions[head]
            correct = [labels[int(pred[j].argmax())] == row[key] for j, row in enumerate(examples)]
            metrics[split][key + "Accuracy"] = sum(correct) / len(correct)
            target = np.array([labels.index(r[key]) for r in examples])
            metrics[split][key + "Details"] = head_metrics(pred, target, language_threshold if key == "language" else .97, .20 if key == "language" else .50, labels)
            if key == "language":
                ranked = np.sort(pred, axis=1)
                accepted = (ranked[:, -1] >= language_threshold) & ((ranked[:, -1] - ranked[:, -2]) >= .20)
                accepted &= np.array([serving_usable(r["text"], vocabulary) for r in examples])
                metrics[split]["languageAcceptedCount"] = int(accepted.sum())
                metrics[split]["languageAcceptedAccuracy"] = float(np.mean(np.array(correct)[accepted])) if accepted.any() else None
            else:
                ranked = np.sort(pred, axis=1)
                accepted = (ranked[:, -1] >= .97) & ((ranked[:, -1] - ranked[:, -2]) >= .50)
                accepted &= np.array([serving_usable(r["text"], vocabulary) for r in examples])
                negative = np.array([labels[int(a.argmax())] in ["conversation", "identity"] for a in pred])
                safe_negative = accepted & negative & np.array([serving_usable(r["text"], vocabulary, negative=True) for r in examples])
                metrics[split]["intentAcceptedCount"] = int(accepted.sum())
                metrics[split]["negativeAcceptedCount"] = int(safe_negative.sum())
                metrics[split]["negativeAcceptedAccuracy"] = float(np.mean(np.array(correct)[safe_negative])) if safe_negative.any() else None
                metrics[split]["negativePrecisionLower95"] = wilson_lower(int(np.array(correct)[safe_negative].sum()), int(safe_negative.sum()))
        if split == "test":
            for j, row in enumerate(examples):
                cases.append({**row, "languageProbabilities": predictions[0][j].round(8).tolist(), "intentProbabilities": predictions[1][j].round(8).tolist()})
    # Fixed conservative acceptance policy, NOT chosen on the test set.
    # Intent is shadow-only until independently reviewed; never authorizes actions.
    artifact = {"version": 5, "kind": "supervised-mlp-controller", "dimensions": DIM, "wordBigrams": True,
                "hiddenSize": hidden_size, "maxChars": 2048, "minConfidence": language_threshold,
                "minMargin": .20, "intentMinConfidence": .97, "intentMinMargin": .50,
                "negativeGateEnabled": metrics["calibration"]["negativePrecisionLower95"] >= .95,
                "vocabulary": vocabulary,
                "languages": LANGUAGES, "intents": INTENTS,
                "inputWeights": p[0].tolist(), "hiddenBias": p[1].tolist(),
                "languageWeights": p[2].tolist(), "languageBias": p[3].tolist(),
                "intentWeights": p[4].tolist(), "intentBias": p[5].tolist()}
    encoded = json.dumps(artifact, separators=(",", ":"), ensure_ascii=False) + "\n"
    path = out / "src/lib/auraController.weights.json"
    path.write_text(encoded)
    report = {"method": "supervised MLP, cross entropy, Adam, CPU", "seed": SEED,
              "epochs": EPOCHS, "selectedEpoch": best_epoch, "validationLoss": best_loss, "temperatures": temperatures, "parameters": sum(a.size for a in p),
              "datasetOrigin": "developer-authored synthetic; no private chats",
              "datasetSha256": hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest(),
              "artifactSha256": hashlib.sha256(encoded.encode()).hexdigest(),
              "artifactBytes": len(encoded.encode()), "initialLoss": losses[0], "finalLoss": losses[best_epoch-1],
              "selectionCandidates": [{"hiddenSize": size, "selectionLoss": fitted[2], "selectedEpoch": fitted[1]} for size, fitted in candidate_results],
              "protocol": {"architectureSelectionSplit": "selection", "servingAcceptanceReported": True, "checkpointSplit": "selection", "temperatureAndThresholdSplit": "calibration", "topicGrouped": True, "previousTests": "regression", "testStatus": "reused diagnostic, not fresh confirmation", "negativeGateMinimumPrecisionLower95": .95},
              "majorityBaseline": {key: max(sum(r[key] == label for r in train) for label in labels) / len(train) for key, labels in [("language", LANGUAGES), ("intent", INTENTS)]},
              "metrics": metrics, "testCases": cases,
              "limitations": ["Synthetic topic/template curriculum, not independent human certification", "Not a generative language model", "Intent gate requires calibration precision lower 95% bound >= .95, not just zero observed errors", "No conversational weights, SFT or DPO training performed", "Unknown languages and ambiguous short inputs may abstain", "Same author and template families across splits limit external generalization claims"]}
    report["featureParityCases"] = [{"text": text, "features": features(text).round(10).tolist()} for text in ["explain 𐐀𐐁 alphabet", "ＣＯＤＥ İ café", "hello 😀 friend", "తెలుగు code", "e\u0301 explain", "explain " + "𐐀" * 1100]]
    (out / "training/aura-controller/report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    (out / "training/aura-controller/dataset.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in data))
    print(json.dumps({k: v for k, v in report.items() if k not in ["testCases", "featureParityCases"]}, indent=2))

if __name__ == "__main__":
    main()