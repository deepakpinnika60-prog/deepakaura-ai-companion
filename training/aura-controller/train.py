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

ROOT = pathlib.Path(__file__).resolve().parents[2]
DIM, HIDDEN, EPOCHS, SEED = 512, 24, 700, 20261213
LANGUAGES = ["english", "tanglish", "other"]
INTENTS = ["conversation", "explain", "research", "build"]

def normalize(text):
    text = unicodedata.normalize("NFKC", text[:2048]).lower()
    return " ".join("".join(c if c.isalpha() else " " for c in text).split())

def fnv(text):
    h = 2166136261
    units = np.frombuffer(text.encode("utf-16-le"), dtype="<u2")
    for unit in units:
        h = ((h ^ int(unit)) * 16777619) & 0xffffffff
    return h % DIM

def features(text):
    x = np.zeros(DIM)
    for word in normalize(text).split():
        x[fnv("w:" + word)] += 1
        padded = "^" + word + "$"
        for n in range(2, 5):
            for start in range(len(padded) - n + 1):
                x[fnv(padded[start:start+n])] += 1
    length = np.linalg.norm(x)
    return x / length if length else x

def softmax(logits):
    exps = np.exp(logits - logits.max(axis=1, keepdims=True))
    return exps / exps.sum(axis=1, keepdims=True)

def main():
    data = rows()
    normalized = [normalize(r["text"]) for r in data]
    assert len(normalized) == len(set(normalized)), "Duplicate/leaking split utterance"
    splits = {s: [r for r in data if r["split"] == s] for s in ["train", "validation", "test"]}
    train = splits["train"]
    X = np.array([features(r["text"]) for r in train])
    targets = [np.array([labels.index(r[key]) for r in train]) for key, labels in [("language", LANGUAGES), ("intent", INTENTS)]]
    rng = np.random.default_rng(SEED)
    p = [rng.normal(0, .12, (DIM, HIDDEN)), np.zeros(HIDDEN),
         rng.normal(0, .12, (HIDDEN, 3)), np.zeros(3),
         rng.normal(0, .12, (HIDDEN, 4)), np.zeros(4)]
    m = [np.zeros_like(a) for a in p]
    v = [np.zeros_like(a) for a in p]
    losses = []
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
    # Evaluate the exact rounded artifact that TypeScript serves, not float64 originals.
    p = [np.round(a, 6) for a in p]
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
            if key == "language":
                ranked = np.sort(pred, axis=1)
                accepted = (ranked[:, -1] >= .70) & ((ranked[:, -1] - ranked[:, -2]) >= .20)
                metrics[split]["languageAcceptedCount"] = int(accepted.sum())
                metrics[split]["languageAcceptedAccuracy"] = float(np.mean(np.array(correct)[accepted])) if accepted.any() else None
        if split == "test":
            for j, row in enumerate(examples):
                cases.append({**row, "languageProbabilities": predictions[0][j].round(8).tolist(), "intentProbabilities": predictions[1][j].round(8).tolist()})
    # Fixed conservative acceptance policy, NOT chosen on the test set.
    # Intent is shadow-only until independently reviewed; never authorizes actions.
    artifact = {"version": 1, "kind": "supervised-mlp-controller", "dimensions": DIM,
                "hiddenSize": HIDDEN, "maxChars": 2048, "minConfidence": .70,
                "minMargin": .20, "languages": LANGUAGES, "intents": INTENTS,
                "inputWeights": p[0].tolist(), "hiddenBias": p[1].tolist(),
                "languageWeights": p[2].tolist(), "languageBias": p[3].tolist(),
                "intentWeights": p[4].tolist(), "intentBias": p[5].tolist()}
    encoded = json.dumps(artifact, separators=(",", ":"), ensure_ascii=False) + "\n"
    path = ROOT / "src/lib/auraController.weights.json"
    path.write_text(encoded)
    report = {"method": "supervised MLP, cross entropy, Adam, CPU", "seed": SEED,
              "epochs": EPOCHS, "parameters": sum(a.size for a in p),
              "datasetOrigin": "developer-authored synthetic; no private chats",
              "datasetSha256": hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest(),
              "artifactSha256": hashlib.sha256(encoded.encode()).hexdigest(),
              "artifactBytes": len(encoded.encode()), "initialLoss": losses[0], "finalLoss": losses[-1],
              "metrics": metrics, "testCases": cases,
              "limitations": ["Small synthetic dataset, not independent certification", "Not a generative language model", "Intent head shadow-only", "No conversational weights, SFT or DPO training performed", "Unknown languages and ambiguous short inputs may abstain"]}
    (ROOT / "training/aura-controller/report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    (ROOT / "training/aura-controller/dataset.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in data))
    print(json.dumps({k: v for k, v in report.items() if k not in ["testCases"]}, indent=2))

if __name__ == "__main__":
    main()