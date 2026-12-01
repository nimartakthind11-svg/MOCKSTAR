"""
Relevance and answer quality must matter more than raw length, and padding an
answer must not be rewarded.

Checks run on the committed model with FRESH synthetic transcripts (seeds that
differ from training). Being synthetic, they show the model's behaviour, not
its real-world accuracy.
"""
import json
import random

import numpy as np
import pytest
from sklearn.metrics import f1_score

from app.ml.performance import dataset as ds
from app.ml.performance.classifier import performance_classifier
from app.ml.performance.config import ARTIFACT_DIR, METADATA_FILENAME
from app.ml.performance.features import CONTENT_FEATURES, FEATURE_NAMES, LENGTH_FEATURES
from app.ml.performance.tiers import TIERS
from conftest import STRONG_TRANSCRIPT

PAD = ("I think that in general it really depends on a lot of different things and you have to look at the "
       "overall picture. There are many different ways that people usually approach this kind of thing in practice. ")
TIER_ORDER = {tier: i for i, tier in enumerate(TIERS)}


def _quality(result):
    return result["quality_breakdown"]["expected_quality"]


def _pad(messages, times):
    return [dict(m, text=f"{m['text']} {PAD * times}") if m["role"] == "candidate" else m for m in messages]


@pytest.fixture(scope="module")
def fresh_sessions():
    rng = random.Random(4242)
    sessions = []
    while len(sessions) < 150:
        session, _, _ = ds.generate_synthetic_session(rng)
        if any(m["role"] == "candidate" for m in session["messages"]):
            sessions.append(session)
    return sessions


def _classify(session, messages=None):
    return performance_classifier.classify(
        messages or session["messages"], session["interview_type"], session["difficulty"], session["question_count"]
    )


@pytest.mark.parametrize("times", [1, 3, 6])
def test_padding_never_upgrades_a_tier_and_lowers_quality_on_average(fresh_sessions, times):
    deltas, upgrades = [], 0
    for session in fresh_sessions:
        before = _classify(session)
        after = _classify(session, _pad(session["messages"], times))
        deltas.append(_quality(after) - _quality(before))
        upgrades += TIER_ORDER[after["tier"]] > TIER_ORDER[before["tier"]]
    deltas = np.array(deltas)
    assert upgrades == 0
    assert deltas.mean() < -0.05
    assert deltas.max() < 0.05  # no meaningful gain from padding in any session


def test_padding_a_strong_answer_does_not_raise_it():
    base = performance_classifier.classify(STRONG_TRANSCRIPT, "mixed", "medium", 2)
    for times in (1, 3, 6):
        padded = performance_classifier.classify(_pad(STRONG_TRANSCRIPT, times), "mixed", "medium", 2)
        assert _quality(padded) <= _quality(base)
        assert padded["probabilities"]["Strong"] <= base["probabilities"]["Strong"]


def test_concise_relevant_answer_beats_long_vague_answer():
    question = {"role": "interviewer", "text": "How does indexing improve database query performance?"}
    concise = [question, {"role": "candidate", "text": (
        "An index on the filtered columns lets the database skip a full table scan, so the query reads far fewer "
        "rows. Writes get slower, so I index only frequent filters; one index cut a query from 900 ms to 40 ms.")}]
    rambling = [question, {"role": "candidate", "text": (PAD * 5).strip()}]
    good = performance_classifier.classify(concise, "technical", "medium", 1)
    bad = performance_classifier.classify(rambling, "technical", "medium", 1)
    assert bad["features"]["avg_answer_words"] < good["features"]["avg_answer_words"]  # depth counts substance only
    assert good["tier"] == "Strong" and bad["tier"] == "Needs Improvement"
    assert _quality(good) - _quality(bad) > 0.4


def test_content_features_matter_more_than_length_features():
    """Grouped permutation on fresh data: shuffling content must hurt far more than shuffling length."""
    data = ds.build_synthetic_dataset(n_samples=900, seed=777)
    X, y = data.X, np.array(data.y)
    model = performance_classifier.model
    base = f1_score(y, model.predict(X), average="macro")
    rng = np.random.default_rng(0)

    def drop(names):
        cols = [FEATURE_NAMES.index(n) for n in names]
        out = []
        for _ in range(5):
            X_perm = X.copy()
            X_perm[:, cols] = X[rng.permutation(len(X))][:, cols]
            out.append(base - f1_score(y, model.predict(X_perm), average="macro"))
        return float(np.mean(out))

    content, length = drop(CONTENT_FEATURES), drop(LENGTH_FEATURES)
    assert content > 2 * length, (content, length)
    assert content > 0.15


def test_training_metadata_records_content_over_length():
    with open(f"{ARTIFACT_DIR}/{METADATA_FILENAME}", encoding="utf-8") as fh:
        metrics = json.load(fh)["metrics"]
    grouped = metrics["grouped_permutation_importance_macro_f1"]
    assert grouped["answer_content"] > 2 * grouped["answer_length"]
    # The model must clearly beat a classifier that only sees answer length.
    assert metrics["holdout_macro_f1"] > metrics["baselines"]["answer_length_only_macro_f1"] + 0.05


def test_length_features_are_capped_definitions():
    assert set(LENGTH_FEATURES) == {"avg_answer_words", "avg_sentence_words", "short_answer_ratio"}
    assert set(CONTENT_FEATURES) >= {"question_relevance", "question_coverage", "substantive_ratio", "repetition_rate"}
