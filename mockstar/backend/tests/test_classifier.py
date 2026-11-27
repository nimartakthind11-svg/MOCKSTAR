import json
import shutil

import numpy as np
import pytest

from app.ml.performance import classifier as clf_module
from app.ml.performance.classifier import PerformanceClassifier, classify_safely, performance_classifier
from app.ml.performance.config import ARTIFACT_DIR, METADATA_FILENAME, MODEL_FILENAME, MODEL_VERSION
from app.ml.performance.features import CONTEXT_FEATURES, extract_features, to_vector
from app.ml.performance.tiers import TIERS
from conftest import STRONG_TRANSCRIPT, WEAK_TRANSCRIPT


def test_committed_artifact_loads_and_is_verified():
    clf = PerformanceClassifier()
    assert clf.source == "model", clf.load_error
    info = clf.info()
    assert info["model_version"] == MODEL_VERSION
    assert info["training_data"]["is_synthetic"] is True
    assert "synthetic" in info["disclaimer"].lower()


def test_output_contract():
    result = performance_classifier.classify(STRONG_TRANSCRIPT, "mixed", "medium", 2, reference_score=85)
    assert result["tier"] in TIERS
    assert result["source"] == "model"
    assert set(result["probabilities"]) == set(TIERS)
    assert sum(result["probabilities"].values()) == pytest.approx(1.0, abs=1e-3)
    assert result["confidence"] == max(result["probabilities"].values())
    assert result["training_data"] == "synthetic"
    assert "synthetic" in result["disclaimer"].lower()
    assert result["reference_tier"] == "Strong"
    assert result["agrees_with_reference"] == (result["tier"] == "Strong")
    assert 0 < len(result["key_factors"]) <= 6
    for factor in result["key_factors"]:
        assert factor["feature"] not in CONTEXT_FEATURES
        assert factor["effect"] == ("helped" if factor["impact"] > 0 else "hurt")
        assert factor["description"]


def test_clear_cases_are_classified_sensibly():
    strong = performance_classifier.classify(STRONG_TRANSCRIPT, "mixed", "medium", 2)
    weak = performance_classifier.classify(WEAK_TRANSCRIPT, "mixed", "medium", 2)
    assert strong["tier"] == "Strong"
    assert weak["tier"] == "Needs Improvement"
    assert all(f["effect"] == "hurt" for f in weak["key_factors"][:3])


def test_reference_score_is_reported_not_used():
    a = performance_classifier.classify(WEAK_TRANSCRIPT, "mixed", "medium", 2, reference_score=99)
    b = performance_classifier.classify(WEAK_TRANSCRIPT, "mixed", "medium", 2, reference_score=1)
    assert a["probabilities"] == b["probabilities"]
    assert a["agrees_with_reference"] is False and b["agrees_with_reference"] is True


def test_tree_contributions_exactly_decompose_probabilities():
    X = to_vector(extract_features(STRONG_TRANSCRIPT, "mixed", "medium", 2))
    bias, contrib = performance_classifier._tree_contributions(X)
    np.testing.assert_allclose(bias + contrib.sum(axis=0), performance_classifier.model.predict_proba(X)[0], atol=1e-9)


def test_classification_is_deterministic():
    a = performance_classifier.classify(STRONG_TRANSCRIPT, "technical", "hard", 2)
    b = performance_classifier.classify(STRONG_TRANSCRIPT, "technical", "hard", 2)
    a.pop("computed_at"), b.pop("computed_at")
    assert a == b


@pytest.fixture()
def artifact_copy(tmp_path):
    for name in (MODEL_FILENAME, METADATA_FILENAME):
        shutil.copy(f"{ARTIFACT_DIR}/{name}", tmp_path / name)
    return tmp_path


def _edit_metadata(path, **changes):
    meta_path = path / METADATA_FILENAME
    meta = json.loads(meta_path.read_text())
    meta.update(changes)
    meta_path.write_text(json.dumps(meta))


def test_missing_artifact_falls_back_to_heuristic(tmp_path):
    clf = PerformanceClassifier(artifact_dir=str(tmp_path))
    result = clf.classify(STRONG_TRANSCRIPT, "mixed", "medium", 2)
    assert clf.source == "heuristic"
    assert result["source"] == "heuristic"
    assert result["probabilities"] is None and result["confidence"] is None
    assert result["tier"] in TIERS
    assert "rule-based" in result["disclaimer"].lower()


@pytest.mark.parametrize(
    "changes",
    [
        {"artifact_sha256": "0" * 64},
        {"feature_names": ["a", "b"]},
        {"feature_schema_version": 999},
        {"model_version": "perf-rf-0.0.1"},
    ],
)
def test_invalid_metadata_rejects_artifact(artifact_copy, changes):
    _edit_metadata(artifact_copy, **changes)
    clf = PerformanceClassifier(artifact_dir=str(artifact_copy))
    assert clf.source == "heuristic"
    assert clf.load_error


def test_tampered_model_file_rejected(artifact_copy):
    with open(artifact_copy / MODEL_FILENAME, "ab") as fh:
        fh.write(b"tampered")
    clf = PerformanceClassifier(artifact_dir=str(artifact_copy))
    assert clf.source == "heuristic"
    assert "checksum" in clf.load_error


def test_corrupt_model_with_matching_checksum_falls_back_with_clear_error(artifact_copy):
    """A file that passes the checksum but cannot be unpickled must still fall back safely."""
    import hashlib

    bogus = b"not a pickle"
    (artifact_copy / MODEL_FILENAME).write_bytes(bogus)
    _edit_metadata(artifact_copy, artifact_sha256=hashlib.sha256(bogus).hexdigest())
    clf = PerformanceClassifier(artifact_dir=str(artifact_copy))
    assert clf.classify(STRONG_TRANSCRIPT)["source"] == "heuristic"
    error_type, _, _ = clf.load_error.partition(":")
    assert error_type and error_type[0].isupper() and " " not in error_type, clf.load_error  # e.g. "KeyError: 110"


def test_heuristic_uses_ui_thresholds():
    clf = PerformanceClassifier(artifact_dir="/nonexistent")
    assert clf.classify(STRONG_TRANSCRIPT, "mixed", "medium", 2)["tier"] in ("Strong", "Competent")
    assert clf.classify(WEAK_TRANSCRIPT, "mixed", "medium", 2)["tier"] == "Needs Improvement"


def test_prediction_error_falls_back_to_heuristic(monkeypatch):
    clf = PerformanceClassifier()
    clf._load()
    monkeypatch.setattr(clf, "_predict_model", lambda feats: (_ for _ in ()).throw(RuntimeError("boom")))
    assert clf.classify(STRONG_TRANSCRIPT)["source"] == "heuristic"


def test_classify_safely_never_raises(monkeypatch):
    def explode(*args, **kwargs):
        raise RuntimeError("unexpected")

    monkeypatch.setattr(clf_module.performance_classifier, "classify", explode)
    assert classify_safely(STRONG_TRANSCRIPT) is None


# ------------------------------------------------------------ probabilities
from app.ml.performance import dataset as ds  # noqa: E402
from app.ml.performance.classifier import _normalize_probabilities  # noqa: E402
from app.ml.performance.tiers import TIER_QUALITY_WEIGHT  # noqa: E402


def test_probabilities_valid_on_many_fresh_transcripts():
    import random

    rng = random.Random(31)
    for _ in range(200):
        s, _, _ = ds.generate_synthetic_session(rng)
        r = performance_classifier.classify(s["messages"], s["interview_type"], s["difficulty"], s["question_count"])
        probs = r["probabilities"]
        assert list(probs) == list(TIERS)
        assert all(0.0 <= p <= 1.0 and np.isfinite(p) for p in probs.values())
        assert sum(probs.values()) == pytest.approx(1.0, abs=1e-9)
        assert r["confidence"] == probs[r["tier"]] == max(probs.values())


def test_normalize_probabilities_renormalises_and_rejects_invalid():
    classes = ["Competent", "Needs Improvement", "Strong"]
    out = _normalize_probabilities(classes, np.array([0.33333, 0.33333, 0.33334]))
    assert sum(out.values()) == pytest.approx(1.0, abs=1e-12)
    assert _normalize_probabilities(classes, np.array([2.0, 1.0, 1.0]))["Competent"] == 0.5  # renormalised
    for bad in ([np.nan, 0.5, 0.5], [-0.1, 0.6, 0.5], [0.0, 0.0, 0.0], [0.5, 0.5]):
        with pytest.raises(ValueError):
            _normalize_probabilities(classes, np.array(bad))
    with pytest.raises(ValueError):
        _normalize_probabilities(["a", "b", "c"], np.array([0.2, 0.3, 0.5]))


def test_invalid_model_output_falls_back_to_rule_based(monkeypatch):
    clf = PerformanceClassifier()
    clf._load()
    monkeypatch.setattr(clf.model, "predict_proba", lambda X: np.array([[np.nan, 0.5, 0.5]]))
    result = clf.classify(STRONG_TRANSCRIPT)
    assert result["prediction_method"] == "rule_based" and result["probabilities"] is None


# ------------------------------------------------------------- explanations
def test_setup_factors_explain_difficulty_type_and_question_count():
    r = performance_classifier.classify(STRONG_TRANSCRIPT, "technical", "hard", 2)
    setup = {f["feature"]: f for f in r["setup_factors"]}
    assert set(setup) == {"difficulty", "interview_type", "question_count"}
    assert setup["difficulty"]["description"] == "Hard difficulty"
    assert setup["interview_type"]["description"] == "Technical interview"
    assert setup["question_count"]["description"] == "2 questions in the session"
    from app.ml.performance.classifier import SETUP_NEUTRAL_THRESHOLD

    for f in setup.values():
        expected = "neutral" if abs(f["impact"]) < SETUP_NEUTRAL_THRESHOLD else ("raised" if f["impact"] > 0 else "lowered")
        assert f["effect"] == expected
    assert not {f["feature"] for f in r["key_factors"]} & {"difficulty_level", "type_technical", "question_count"}


def test_quality_breakdown_is_exact_and_matches_probabilities():
    import random

    rng = random.Random(8)
    for _ in range(50):
        s, _, _ = ds.generate_synthetic_session(rng)
        r = performance_classifier.classify(s["messages"], s["interview_type"], s["difficulty"], s["question_count"])
        qb = r["quality_breakdown"]
        assert qb["baseline"] + qb["answer_factors"] + qb["setup_factors"] == pytest.approx(qb["expected_quality"], abs=3e-4)
        expected = sum(p * TIER_QUALITY_WEIGHT[t] for t, p in r["probabilities"].items())
        assert qb["expected_quality"] == pytest.approx(expected, abs=1e-3)
        setup_sum = sum(f["impact"] for f in r["setup_factors"])
        assert setup_sum == pytest.approx(qb["setup_factors"], abs=5e-4)


# ------------------------------------------------- ML vs rule-based labelling
def test_ml_result_is_labelled_as_ml():
    r = performance_classifier.classify(STRONG_TRANSCRIPT)
    assert (r["source"], r["prediction_method"], r["is_ml_prediction"]) == ("model", "machine_learning", True)
    assert r["probabilities"] is not None and r["quality_breakdown"] is not None


def test_rule_based_result_is_never_presented_as_ml(tmp_path):
    clf = PerformanceClassifier(artifact_dir=str(tmp_path))
    r = clf.classify(STRONG_TRANSCRIPT, "technical", "hard", 2, reference_score=90)
    assert (r["source"], r["prediction_method"], r["is_ml_prediction"]) == ("heuristic", "rule_based", False)
    assert r["probabilities"] is None and r["confidence"] is None
    assert r["setup_factors"] == [] and r["quality_breakdown"] is None and r["training_data"] is None
    assert r["model_version"].startswith("perf-heuristic-")
    assert "not a machine-learning prediction" in r["disclaimer"]
    info = clf.info()
    assert info["prediction_method"] == "rule_based" and info["available"] is False
