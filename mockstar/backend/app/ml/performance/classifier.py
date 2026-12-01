"""
Runtime interview performance classifier.

* Lazily loads the Random Forest artifact once (thread-safe), after verifying
  its SHA-256, feature schema, class labels and model version against
  ``model_metadata.json``. Any mismatch or load error -> heuristic fallback.
* Explains each prediction with exact per-feature contributions obtained by
  decomposing every tree's decision path (the "tree interpreter" method):
  ``P(class) = bias + sum(feature contributions)``.
* Never raises into request handlers via ``classify_safely``.
"""
import hashlib
import json
import logging
import os
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from app.ml.performance.config import (
    ARTIFACT_DIR,
    HEURISTIC_DISCLAIMER,
    HEURISTIC_VERSION,
    METADATA_FILENAME,
    MODEL_FILENAME,
    MODEL_VERSION,
    SYNTHETIC_DISCLAIMER,
)
from app.ml.performance.features import (
    CONTEXT_FEATURES,
    FEATURE_LABELS,
    FEATURE_NAMES,
    FEATURE_SCHEMA_VERSION,
    extract_features,
    normalize_messages,
    to_vector,
)
from app.ml.performance.tiers import TIER_QUALITY_WEIGHT, TIERS, tier_from_score

logger = logging.getLogger(__name__)

SOURCE_MODEL = "model"
SOURCE_HEURISTIC = "heuristic"
METHOD_ML = "machine_learning"
METHOD_RULE_BASED = "rule_based"
MAX_KEY_FACTORS = 6
PROBABILITY_DECIMALS = 4
# Setup adjustments smaller than this (on the 0..1 quality scale, i.e. 1%) are
# reported as "neutral" rather than overstated as having raised/lowered the estimate.
SETUP_NEUTRAL_THRESHOLD = 0.01

# Heuristic fallback: (feature, weight, value giving 0 points, value giving full points).
# Used only when the trained artifact is unavailable. Content and relevance carry
# most of the weight; length is a minor, capped term (see features.ANSWER_WORDS_CAP).
_HEURISTIC_RULES: Tuple[Tuple[str, float, float, float], ...] = (
    ("answer_rate", 0.16, 0.3, 1.0),
    ("substantive_ratio", 0.14, 0.2, 0.9),
    ("question_coverage", 0.12, 0.0, 0.5),
    ("question_relevance", 0.12, 0.0, 0.25),
    ("star_structure", 0.08, 0.0, 0.6),
    ("quantification_rate", 0.08, 0.0, 0.6),
    ("technical_term_density", 0.08, 0.0, 6.0),
    ("avg_answer_words", 0.08, 10.0, 80.0),
    ("non_answer_ratio", 0.06, 0.5, 0.0),
    ("repetition_rate", 0.04, 0.3, 0.0),
    ("filler_rate", 0.04, 3.0, 0.0),
)

# Interview-setup features are grouped for explanations (the type one-hot becomes one factor).
_SETUP_GROUPS: Tuple[Tuple[str, str, Tuple[str, ...]], ...] = (
    ("difficulty", "Interview difficulty", ("difficulty_level",)),
    ("interview_type", "Interview type", ("type_technical", "type_behavioral", "type_mixed")),
    ("question_count", "Number of questions", ("question_count",)),
)
_DIFFICULTY_NAMES = {0.0: "Easy", 1.0: "Medium", 2.0: "Hard"}
# Maps the 0..1 heuristic quality onto the same 0..100 scale the UI thresholds use.
_HEURISTIC_SCORE_RANGE = (20.0, 97.0)


def _describe(name: str, value: float) -> str:
    """Plain-language description of an observed feature value."""
    if name == "answer_rate":
        return f"Gave a substantive answer to {value:.0%} of questions"
    if name == "avg_answer_words":
        return f"Answers averaged {value:.0f} words of specific, on-topic content (counted up to 150)"
    if name == "short_answer_ratio":
        return f"{value:.0%} of answers had under 15 words of specific content"
    if name == "non_answer_ratio":
        return f"{value:.0%} of answers were skipped, \"don't know\" or had no specific content"
    if name == "lexical_diversity":
        return f"Vocabulary variety index of {value:.1f}"
    if name == "avg_sentence_words":
        return f"Sentences averaged {value:.0f} words"
    if name == "filler_rate":
        return f"{value:.1f} filler words per 100 words"
    if name == "repetition_rate":
        return f"{value:.0%} of phrases repeated earlier wording"
    if name == "question_relevance":
        return f"Answers stayed on the question's topic (relevance {value:.2f})"
    if name == "question_coverage":
        return f"Answers addressed {value:.0%} of each question's key terms"
    if name == "substantive_ratio":
        return f"{value:.0%} of sentences carried specific, on-topic content"
    if name == "technical_term_density":
        return f"{value:.1f} technical terms per 100 words"
    if name == "star_structure":
        return f"Situation/Task/Action/Result coverage of {value:.0%}"
    if name == "quantification_rate":
        return f"{value:.0%} of answers included concrete numbers or measurable results"
    return f"{FEATURE_LABELS.get(name, name)}: {value:g}"


def _describe_setup(group: str, features: Dict[str, float]) -> Tuple[float, str]:
    if group == "difficulty":
        level = features["difficulty_level"]
        return level, f"{_DIFFICULTY_NAMES.get(level, 'Medium')} difficulty"
    if group == "interview_type":
        for kind in ("technical", "behavioral", "mixed"):
            if features[f"type_{kind}"] == 1.0:
                return 1.0, f"{kind.capitalize()} interview"
        return 1.0, "Mixed interview"
    count = features["question_count"]
    return count, f"{count:.0f} question{'s' if count != 1 else ''} in the session"


def _normalize_probabilities(classes: List[str], proba: np.ndarray) -> Dict[str, float]:
    """
    Validates the forest's output and returns probabilities rounded to
    ``PROBABILITY_DECIMALS`` that sum to 1 (rounding residue goes to the largest
    class). Raises ``ValueError`` on anything invalid so the caller falls back.
    """
    proba = np.asarray(proba, dtype=float)
    if proba.shape != (len(TIERS),) or set(classes) != set(TIERS):
        raise ValueError(f"unexpected probability vector {proba!r} for classes {classes}")
    if not np.all(np.isfinite(proba)) or np.any(proba < 0) or proba.sum() <= 0:
        raise ValueError(f"invalid probabilities {proba!r}")
    proba = proba / proba.sum()
    rounded = {c: round(float(p), PROBABILITY_DECIMALS) for c, p in zip(classes, proba)}
    largest = max(rounded, key=rounded.get)
    rounded[largest] = round(1.0 - sum(v for c, v in rounded.items() if c != largest), PROBABILITY_DECIMALS)
    if any(not 0.0 <= v <= 1.0 for v in rounded.values()):
        raise ValueError(f"probabilities out of range after normalisation: {rounded}")
    return {tier: rounded[tier] for tier in TIERS}


def _sha256(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


class PerformanceClassifier:
    def __init__(self, artifact_dir: str = ARTIFACT_DIR):
        self.artifact_dir = artifact_dir
        self.model = None
        self.metadata: Dict[str, Any] = {}
        self.load_error: Optional[str] = None
        self._loaded = False
        self._lock = threading.Lock()

    # ------------------------------------------------------------------ loading
    def _load(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            try:
                self.model, self.metadata = self._load_artifact()
                logger.info("Performance classifier loaded (%s).", self.metadata.get("model_version"))
            except Exception as exc:  # noqa: BLE001 - any failure means "use the fallback"
                self.model, self.metadata = None, {}
                # Include the exception type: some loader errors (e.g. a KeyError
                # while unpickling a corrupt file) have a meaningless message alone.
                self.load_error = f"{type(exc).__name__}: {exc}"
                logger.warning("Performance classifier unavailable, using heuristic fallback: %s", self.load_error)
            self._loaded = True

    def _load_artifact(self):
        import joblib  # local import keeps module import cheap

        meta_path = os.path.join(self.artifact_dir, METADATA_FILENAME)
        model_path = os.path.join(self.artifact_dir, MODEL_FILENAME)
        if not os.path.exists(meta_path) or not os.path.exists(model_path):
            raise FileNotFoundError("model artifact or metadata not found; run `python -m app.ml.performance.train`")

        with open(meta_path, encoding="utf-8") as fh:
            metadata = json.load(fh)

        if metadata.get("model_version") != MODEL_VERSION:
            raise ValueError(f"model version {metadata.get('model_version')!r} != expected {MODEL_VERSION!r}")
        if metadata.get("feature_schema_version") != FEATURE_SCHEMA_VERSION:
            raise ValueError("feature schema version mismatch; retrain the model")
        if tuple(metadata.get("feature_names", ())) != FEATURE_NAMES:
            raise ValueError("feature names in metadata do not match the extractor; retrain the model")
        # Integrity check before unpickling: only load the exact file the metadata describes.
        if _sha256(model_path) != metadata.get("artifact_sha256"):
            raise ValueError("model artifact checksum mismatch")

        model = joblib.load(model_path)
        if set(map(str, model.classes_)) != set(TIERS):
            raise ValueError(f"unexpected model classes {list(model.classes_)}")
        if getattr(model, "n_features_in_", len(FEATURE_NAMES)) != len(FEATURE_NAMES):
            raise ValueError("model feature count mismatch")

        try:
            import sklearn

            if metadata.get("sklearn_version") != sklearn.__version__:
                logger.warning(
                    "Performance model trained with scikit-learn %s, running %s.",
                    metadata.get("sklearn_version"), sklearn.__version__,
                )
        except Exception:  # pragma: no cover
            pass
        return model, metadata

    # ----------------------------------------------------------------- public
    @property
    def source(self) -> str:
        self._load()
        return SOURCE_MODEL if self.model is not None else SOURCE_HEURISTIC

    @property
    def version(self) -> str:
        return MODEL_VERSION if self.source == SOURCE_MODEL else HEURISTIC_VERSION

    def info(self) -> Dict[str, Any]:
        self._load()
        if self.model is None:
            return {
                "source": SOURCE_HEURISTIC,
                "prediction_method": METHOD_RULE_BASED,
                "model_version": HEURISTIC_VERSION,
                "available": False,
                "load_error": self.load_error,
                "tiers": list(TIERS),
                "feature_names": list(FEATURE_NAMES),
                "disclaimer": HEURISTIC_DISCLAIMER,
            }
        md = self.metadata
        return {
            "source": SOURCE_MODEL,
            "prediction_method": METHOD_ML,
            "model_version": md.get("model_version"),
            "available": True,
            "algorithm": md.get("algorithm"),
            "trained_at": md.get("trained_at"),
            "tiers": list(TIERS),
            "tier_thresholds": md.get("tier_thresholds"),
            "feature_names": md.get("feature_names"),
            "training_data": md.get("training_data"),
            "metrics": md.get("metrics"),
            "feature_importance": md.get("impurity_feature_importance"),
            "disclaimer": md.get("disclaimer", SYNTHETIC_DISCLAIMER),
        }

    def classify(
        self,
        messages: Any,
        interview_type: Optional[str] = None,
        difficulty: Optional[str] = None,
        question_count: Optional[int] = None,
        reference_score: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Classifies one transcript. ``reference_score`` (e.g. Gemini's) is reported, never used as input."""
        features = extract_features(messages, interview_type, difficulty, question_count)
        self._load()
        if self.model is not None:
            try:
                result = self._predict_model(features)
            except Exception as exc:  # noqa: BLE001
                logger.exception("Performance model prediction failed; using heuristic: %s", exc)
                result = self._predict_heuristic(features)
        else:
            result = self._predict_heuristic(features)

        reference_tier = tier_from_score(reference_score)
        result.update(
            {
                "reference_score": reference_score,
                "reference_tier": reference_tier,
                "agrees_with_reference": (reference_tier == result["tier"]) if reference_tier else None,
                "features": {k: round(v, 4) for k, v in features.items()},
                "computed_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            }
        )
        return result

    # ------------------------------------------------------------- internals
    def _tree_contributions(self, X: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
        """
        Exact decomposition of the forest's predicted probabilities into a bias
        term plus one contribution per feature, by walking each tree's decision
        path and attributing every change in node class-distribution to the
        feature split on at that node. Returns ``(bias[n_classes], contrib[n_features, n_classes])``.
        """
        n_features = X.shape[1]
        n_classes = len(self.model.classes_)
        bias = np.zeros(n_classes)
        contrib = np.zeros((n_features, n_classes))
        for est in self.model.estimators_:
            tree = est.tree_
            values = tree.value[:, 0, :]
            values = values / values.sum(axis=1, keepdims=True)
            path = est.decision_path(X).indices  # node ids root -> leaf for the single sample
            bias += values[path[0]]
            for parent, child in zip(path[:-1], path[1:]):
                contrib[tree.feature[parent]] += values[child] - values[parent]
        n_trees = len(self.model.estimators_)
        return bias / n_trees, contrib / n_trees

    def _predict_model(self, features: Dict[str, float]) -> Dict[str, Any]:
        X = to_vector(features)
        classes = [str(c) for c in self.model.classes_]
        raw = self.model.predict_proba(X)[0]
        probabilities = _normalize_probabilities(classes, raw)
        tier = classes[int(np.argmax(raw))]

        bias, contrib = self._tree_contributions(X)
        # Collapse per-class contributions into one "quality" direction on a
        # 0 (Needs Improvement) .. 0.5 (Competent) .. 1 (Strong) scale:
        # positive = pushed toward stronger tiers, negative = toward weaker tiers.
        weights = np.array([TIER_QUALITY_WEIGHT[c] for c in classes])
        quality_impact = contrib @ weights

        answer_factors = []
        for idx, name in enumerate(FEATURE_NAMES):
            if name in CONTEXT_FEATURES:
                continue
            impact = float(quality_impact[idx])
            if abs(impact) < 1e-4:
                continue
            answer_factors.append(
                {
                    "feature": name,
                    "label": FEATURE_LABELS[name],
                    "value": round(features[name], 4),
                    "impact": round(impact, 4),
                    "effect": "helped" if impact > 0 else "hurt",
                    "description": _describe(name, features[name]),
                }
            )
        answer_factors.sort(key=lambda f: abs(f["impact"]), reverse=True)

        # Interview-setup features are not the candidate's doing, so they are
        # reported separately as adjustments ("raised"/"lowered" the estimate).
        setup_factors = []
        for group, label, members in _SETUP_GROUPS:
            impact = float(sum(quality_impact[FEATURE_NAMES.index(m)] for m in members))
            value, description = _describe_setup(group, features)
            setup_factors.append(
                {
                    "feature": group,
                    "label": label,
                    "value": round(float(value), 4),
                    "impact": round(impact, 4),
                    "effect": "neutral" if abs(impact) < SETUP_NEUTRAL_THRESHOLD else ("raised" if impact > 0 else "lowered"),
                    "description": description,
                }
            )
        setup_factors.sort(key=lambda f: abs(f["impact"]), reverse=True)

        context_idx = [FEATURE_NAMES.index(n) for n in CONTEXT_FEATURES]
        answer_total = float(sum(v for i, v in enumerate(quality_impact) if i not in context_idx))
        setup_total = float(sum(quality_impact[i] for i in context_idx))
        baseline = float(bias @ weights)

        return {
            "tier": tier,
            "confidence": probabilities[tier],
            "probabilities": probabilities,
            "key_factors": answer_factors[:MAX_KEY_FACTORS],
            "setup_factors": setup_factors,
            # Exact additive decomposition: baseline + answer_factors + setup_factors
            # == expected_quality == sum(P(tier) * tier_weight).
            "quality_breakdown": {
                "scale": "0 = Needs Improvement, 0.5 = Competent, 1 = Strong",
                "baseline": round(baseline, 4),
                "answer_factors": round(answer_total, 4),
                "setup_factors": round(setup_total, 4),
                "expected_quality": round(baseline + answer_total + setup_total, 4),
            },
            "source": SOURCE_MODEL,
            "prediction_method": METHOD_ML,
            "is_ml_prediction": True,
            "model_version": self.metadata.get("model_version", MODEL_VERSION),
            "training_data": "synthetic" if self.metadata.get("training_data", {}).get("is_synthetic", True) else "sessions",
            "disclaimer": self.metadata.get("disclaimer", SYNTHETIC_DISCLAIMER),
        }

    def _predict_heuristic(self, features: Dict[str, float]) -> Dict[str, Any]:
        total_weight = sum(w for _, w, _, _ in _HEURISTIC_RULES)
        quality = 0.0
        factors = []
        for name, weight, zero_at, full_at in _HEURISTIC_RULES:
            span = full_at - zero_at
            sub = min(max((features[name] - zero_at) / span, 0.0), 1.0) if span else 0.0
            quality += weight * sub
            impact = weight * (sub - 0.5) / total_weight
            factors.append(
                {
                    "feature": name,
                    "label": FEATURE_LABELS[name],
                    "value": round(features[name], 4),
                    "impact": round(impact, 4),
                    "effect": "helped" if impact > 0 else "hurt",
                    "description": _describe(name, features[name]),
                }
            )
        quality /= total_weight
        low, high = _HEURISTIC_SCORE_RANGE
        estimated_score = low + quality * (high - low)
        factors = [f for f in factors if abs(f["impact"]) >= 1e-4]
        factors.sort(key=lambda f: abs(f["impact"]), reverse=True)
        # Explicitly NOT an ML prediction: no probabilities, no confidence, no
        # model-based explanation, and every field says it is rule-based.
        return {
            "tier": tier_from_score(estimated_score),
            "confidence": None,
            "probabilities": None,
            "key_factors": factors[:MAX_KEY_FACTORS],
            "setup_factors": [],
            "quality_breakdown": None,
            "source": SOURCE_HEURISTIC,
            "prediction_method": METHOD_RULE_BASED,
            "is_ml_prediction": False,
            "model_version": HEURISTIC_VERSION,
            "training_data": None,
            "disclaimer": HEURISTIC_DISCLAIMER,
        }


def has_candidate_answers(transcript: Any) -> bool:
    return any(m["role"] == "candidate" for m in normalize_messages(transcript))


def classify_safely(*args, **kwargs) -> Optional[Dict[str, Any]]:
    """``performance_classifier.classify`` that logs and returns ``None`` instead of raising."""
    try:
        return performance_classifier.classify(*args, **kwargs)
    except Exception as exc:  # noqa: BLE001 - must never break the calling request
        logger.exception("Performance classification failed: %s", exc)
        return None


# Singleton instance (artifact is loaded lazily on first use).
performance_classifier = PerformanceClassifier()
