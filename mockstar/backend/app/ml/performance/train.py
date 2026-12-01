"""
Trains the interview performance Random Forest and writes the artifact.

Usage (from ``mockstar/backend``)::

    python -m app.ml.performance.train                       # synthetic data (default, reproducible)
    python -m app.ml.performance.train --source combined     # synthetic + real completed sessions
    python -m app.ml.performance.train --source db           # real completed sessions only

Outputs ``artifacts/performance_classifier.joblib`` plus a human-readable
``artifacts/model_metadata.json`` holding the feature schema, hyperparameters,
evaluation metrics, baselines, feature importances, the SHA-256 of the model
file and the training-data disclosure.

Metrics on synthetic data measure how well the model recovers the synthetic
generator's latent quality. They are NOT evidence of real-world accuracy.
"""
import argparse
import hashlib
import json
import os
import sys
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import joblib
import numpy as np
import sklearn
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

from app.ml.performance import dataset as ds
from app.ml.performance.config import (
    ARTIFACT_DIR,
    METADATA_FILENAME,
    MODEL_FILENAME,
    MODEL_VERSION,
    REAL_DATA_DISCLAIMER,
    SYNTHETIC_DISCLAIMER,
)
from app.ml.performance.features import (
    CONTENT_FEATURES,
    CONTEXT_FEATURES,
    FEATURE_NAMES,
    FEATURE_SCHEMA_VERSION,
    LENGTH_FEATURES,
)
from app.ml.performance.tiers import COMPETENT_THRESHOLD, STRONG_THRESHOLD, TIERS

MIN_REAL_SAMPLES = 50

HYPERPARAMETERS: Dict[str, Any] = {
    "n_estimators": 120,
    "max_depth": 9,
    "min_samples_leaf": 8,
    "max_features": "sqrt",
    "class_weight": "balanced",
}

LENGTH_ONLY_FEATURE = "avg_answer_words"


def build_model(seed: int) -> RandomForestClassifier:
    return RandomForestClassifier(random_state=seed, n_jobs=1, **HYPERPARAMETERS)


def _sha256(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _round(value: float, digits: int = 4) -> float:
    return float(round(float(value), digits))


def evaluate(data: ds.Dataset, seed: int) -> Dict[str, Any]:
    """Held-out + cross-validated evaluation, with baselines for context."""
    X, y = data.X, np.array(data.y)
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=seed)

    model = build_model(seed).fit(X_train, y_train)
    y_pred = model.predict(X_test)

    majority = DummyClassifier(strategy="most_frequent").fit(X_train, y_train)
    length_idx = FEATURE_NAMES.index(LENGTH_ONLY_FEATURE)
    length_only = LogisticRegression(max_iter=1000, class_weight="balanced").fit(X_train[:, [length_idx]], y_train)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
    cv_scores = cross_val_score(build_model(seed), X, y, cv=cv, scoring="f1_macro")

    perm = permutation_importance(model, X_test, y_test, scoring="f1_macro", n_repeats=5, random_state=seed)

    # Grouped permutation importance: shuffle each group's columns jointly (rows
    # permuted together) so correlated features cannot hide behind each other.
    rng = np.random.default_rng(seed)
    base_f1 = f1_score(y_test, y_pred, average="macro")
    grouped = {}
    for group, names in (("answer_length", LENGTH_FEATURES), ("answer_content", CONTENT_FEATURES),
                         ("interview_setup", tuple(sorted(CONTEXT_FEATURES)))):
        cols = [FEATURE_NAMES.index(n) for n in names]
        drops = []
        for _ in range(5):
            X_perm = X_test.copy()
            X_perm[:, cols] = X_test[rng.permutation(len(X_test))][:, cols]
            drops.append(base_f1 - f1_score(y_test, model.predict(X_perm), average="macro"))
        grouped[group] = _round(np.mean(drops))

    report = classification_report(y_test, y_pred, labels=list(TIERS), output_dict=True, zero_division=0)
    return {
        "holdout_size": int(len(y_test)),
        "holdout_accuracy": _round(accuracy_score(y_test, y_pred)),
        "holdout_macro_f1": _round(f1_score(y_test, y_pred, average="macro")),
        "cv_macro_f1_mean": _round(cv_scores.mean()),
        "cv_macro_f1_std": _round(cv_scores.std()),
        "baselines": {
            "majority_class_macro_f1": _round(f1_score(y_test, majority.predict(X_test), average="macro")),
            "answer_length_only_macro_f1": _round(
                f1_score(y_test, length_only.predict(X_test[:, [length_idx]]), average="macro")
            ),
        },
        "per_class": {
            tier: {k: _round(report[tier][k]) for k in ("precision", "recall", "f1-score")} | {"support": int(report[tier]["support"])}
            for tier in TIERS
        },
        "confusion_matrix": {
            "labels": list(TIERS),
            "matrix": confusion_matrix(y_test, y_pred, labels=list(TIERS)).tolist(),
        },
        "grouped_permutation_importance_macro_f1": grouped,
        "permutation_importance_macro_f1": {
            name: _round(perm.importances_mean[i]) for i, name in enumerate(FEATURE_NAMES)
        },
    }


def train_and_save(data: ds.Dataset, output_dir: str = ARTIFACT_DIR, seed: int = ds.DEFAULT_SEED,
                   source: str = "synthetic") -> Dict[str, Any]:
    if len(data.y) == 0:
        raise ValueError("No training samples available.")
    missing = set(TIERS) - set(data.y)
    if missing:
        raise ValueError(f"Training data is missing tiers: {sorted(missing)}. All three tiers are required.")

    metrics = evaluate(data, seed)
    metrics["evaluation_data"] = (
        "Stratified 20% hold-out and 5-fold CV over the training data "
        f"({'synthetic transcripts' if data.real_samples == 0 else 'synthetic + real sessions' if data.synthetic_samples else 'real sessions'}). "
        + ("These numbers describe agreement with the synthetic generator only and do not demonstrate "
           "real-world prediction accuracy." if data.real_samples == 0 else
           "Real-session labels are AI evaluation score bands, not human ground truth.")
    )

    # Final model is refit on all available data.
    model = build_model(seed).fit(data.X, np.array(data.y))

    os.makedirs(output_dir, exist_ok=True)
    model_path = os.path.join(output_dir, MODEL_FILENAME)
    joblib.dump(model, model_path, compress=3)

    metadata = {
        "model_version": MODEL_VERSION,
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "feature_names": list(FEATURE_NAMES),
        "classes": [str(c) for c in model.classes_],
        "algorithm": "RandomForestClassifier",
        "hyperparameters": HYPERPARAMETERS | {"random_state": seed},
        "sklearn_version": sklearn.__version__,
        "numpy_version": np.__version__,
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "tier_thresholds": {"Strong": STRONG_THRESHOLD, "Competent": COMPETENT_THRESHOLD},
        "training_data": {
            "source": source,
            "is_synthetic": data.real_samples == 0,
            "synthetic_samples": data.synthetic_samples,
            "real_samples": data.real_samples,
            "class_distribution": dict(Counter(data.y)),
            **data.notes,
        },
        "metrics": metrics,
        "impurity_feature_importance": {
            name: _round(model.feature_importances_[i]) for i, name in enumerate(FEATURE_NAMES)
        },
        "disclaimer": SYNTHETIC_DISCLAIMER if data.real_samples == 0 else REAL_DATA_DISCLAIMER,
        "artifact_file": MODEL_FILENAME,
        "artifact_size_bytes": os.path.getsize(model_path),
        "artifact_sha256": _sha256(model_path),
    }
    with open(os.path.join(output_dir, METADATA_FILENAME), "w", encoding="utf-8") as fh:
        json.dump(metadata, fh, indent=2)
        fh.write("\n")
    return metadata


def _load_real(min_samples: int) -> Optional[ds.Dataset]:
    from app.database import SessionLocal

    db = SessionLocal()
    try:
        real = ds.load_session_samples(db)
    finally:
        db.close()
    if real.real_samples < min_samples:
        print(f"Only {real.real_samples} usable completed sessions found (minimum {min_samples}).")
        return None
    return real


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Train the MOCKSTAR interview performance classifier.")
    parser.add_argument("--source", choices=("synthetic", "db", "combined"), default="synthetic")
    parser.add_argument("--samples", type=int, default=ds.DEFAULT_SYNTHETIC_SAMPLES, help="synthetic sample count")
    parser.add_argument("--seed", type=int, default=ds.DEFAULT_SEED)
    parser.add_argument("--output-dir", default=ARTIFACT_DIR)
    parser.add_argument("--min-real-samples", type=int, default=MIN_REAL_SAMPLES)
    args = parser.parse_args(argv)

    parts = []
    if args.source in ("synthetic", "combined"):
        print(f"Generating {args.samples} synthetic transcripts (seed={args.seed})...")
        parts.append(ds.build_synthetic_dataset(args.samples, args.seed))
    if args.source in ("db", "combined"):
        real = _load_real(args.min_real_samples)
        if real is None:
            print("Aborting: not enough real sessions. Use --source synthetic or lower --min-real-samples.")
            return 1
        parts.append(real)

    metadata = train_and_save(ds.combine(*parts), args.output_dir, args.seed, args.source)
    m = metadata["metrics"]
    print(f"Saved model to {os.path.join(args.output_dir, MODEL_FILENAME)} ({metadata['artifact_size_bytes'] / 1024:.0f} KB)")
    print(f"Hold-out accuracy {m['holdout_accuracy']:.3f} | macro-F1 {m['holdout_macro_f1']:.3f} | "
          f"CV macro-F1 {m['cv_macro_f1_mean']:.3f} ± {m['cv_macro_f1_std']:.3f}")
    g = m["grouped_permutation_importance_macro_f1"]
    print(f"Grouped importance (macro-F1 drop): content {g['answer_content']:.3f} | "
          f"length {g['answer_length']:.3f} | setup {g['interview_setup']:.3f}")
    print(f"Baselines: majority {m['baselines']['majority_class_macro_f1']:.3f} | "
          f"length-only {m['baselines']['answer_length_only_macro_f1']:.3f}")
    print("NOTE: " + metadata["disclaimer"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
