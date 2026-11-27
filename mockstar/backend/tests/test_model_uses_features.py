"""
Checks that the committed Random Forest genuinely relies on the extracted
interview features rather than reproducing a hard-coded score threshold.

All checks run on a FRESH synthetic dataset (different seed from training), so
they measure generalisation to unseen transcripts from the generator. Being
synthetic, they do not say anything about real-world accuracy.
"""
import numpy as np
import pytest
from sklearn.metrics import f1_score
from sklearn.tree import DecisionTreeClassifier

from app.ml.performance.classifier import performance_classifier
from app.ml.performance.dataset import build_synthetic_dataset
from app.ml.performance.features import CONTEXT_FEATURES, FEATURE_NAMES, extract_features, to_vector
from conftest import STRONG_TRANSCRIPT

FRESH_SEED = 2024  # training used seed 42


@pytest.fixture(scope="module")
def model():
    assert performance_classifier.source == "model", performance_classifier.load_error
    return performance_classifier.model


@pytest.fixture(scope="module")
def fresh():
    data = build_synthetic_dataset(n_samples=900, seed=FRESH_SEED)
    return data.X, np.array(data.y)


def _macro_f1(model, X, y):
    return f1_score(y, model.predict(X), average="macro")


def test_model_inputs_are_exactly_the_transcript_features(model):
    assert model.n_features_in_ == len(FEATURE_NAMES)
    assert not any("score" in name for name in FEATURE_NAMES)


def test_importance_is_spread_across_many_features(model):
    importances = dict(zip(FEATURE_NAMES, model.feature_importances_))
    behavioural = {k: v for k, v in importances.items() if k not in CONTEXT_FEATURES}
    assert sum(v > 0.02 for v in behavioural.values()) >= 8, importances
    assert max(importances.values()) < 0.35, importances


def test_generalises_to_unseen_synthetic_transcripts(model, fresh):
    X, y = fresh
    majority = max(set(y), key=list(y).count)
    majority_f1 = f1_score(y, [majority] * len(y), average="macro")
    model_f1 = _macro_f1(model, X, y)
    assert model_f1 > 0.6
    assert model_f1 > majority_f1 + 0.4


def test_beats_every_single_feature_rule(model, fresh):
    """No single feature thresholded optimally (depth-3 tree) matches the forest."""
    X, y = fresh
    half = len(y) // 2
    model_f1 = _macro_f1(model, X[half:], y[half:])
    for idx, name in enumerate(FEATURE_NAMES):
        stump = DecisionTreeClassifier(max_depth=3, random_state=0).fit(X[:half, [idx]], y[:half])
        single_f1 = f1_score(y[half:], stump.predict(X[half:, [idx]]), average="macro")
        assert model_f1 > single_f1 + 0.03, f"{name}: single={single_f1:.3f} model={model_f1:.3f}"


def test_destroying_feature_information_destroys_performance(model, fresh):
    X, y = fresh
    rng = np.random.default_rng(0)
    shuffled = np.column_stack([rng.permutation(X[:, j]) for j in range(X.shape[1])])
    assert _macro_f1(model, shuffled, y) < 0.45 < _macro_f1(model, X, y)


def test_content_features_matter_beyond_answer_length(model, fresh):
    """Permuting only the content/structure features (keeping length features) must hurt."""
    X, y = fresh
    content = [FEATURE_NAMES.index(n) for n in (
        "question_relevance", "question_coverage", "substantive_ratio", "repetition_rate", "technical_term_density",
        "star_structure", "quantification_rate", "non_answer_ratio", "answer_rate", "filler_rate", "lexical_diversity",
    )]
    rng = np.random.default_rng(1)
    X_perm = X.copy()
    for j in content:
        X_perm[:, j] = rng.permutation(X_perm[:, j])
    assert _macro_f1(model, X, y) - _macro_f1(model, X_perm, y) > 0.05


def test_changing_only_the_answers_changes_the_prediction(model):
    base = extract_features(STRONG_TRANSCRIPT, "mixed", "medium", 2)
    degraded = dict(base, quantification_rate=0.0, star_structure=0.0, technical_term_density=0.0,
                    question_relevance=0.0, question_coverage=0.0, substantive_ratio=0.0,
                    non_answer_ratio=0.5, answer_rate=0.5)
    p_base = model.predict_proba(to_vector(base))[0]
    p_degraded = model.predict_proba(to_vector(degraded))[0]
    strong_idx = list(model.classes_).index("Strong")
    assert p_degraded[strong_idx] < p_base[strong_idx] - 0.1
