import json
import random

import numpy as np
import pytest

from app import models
from app.ml.performance import dataset as ds
from app.ml.performance.classifier import PerformanceClassifier
from app.ml.performance.config import METADATA_FILENAME
from app.ml.performance.features import FEATURE_NAMES
from app.ml.performance.tiers import TIERS, tier_from_score
from app.ml.performance.train import train_and_save
from conftest import STRONG_TRANSCRIPT


def test_synthetic_dataset_is_reproducible_and_balanced():
    a = ds.build_synthetic_dataset(n_samples=120, seed=7)
    b = ds.build_synthetic_dataset(n_samples=120, seed=7)
    np.testing.assert_array_equal(a.X, b.X)
    assert a.y == b.y
    assert a.X.shape == (120, len(FEATURE_NAMES))
    assert set(a.y) == set(TIERS)
    assert a.synthetic_samples == 120 and a.real_samples == 0


def test_synthetic_labels_include_rater_noise():
    """Labels come from latent score + noise, so some disagree with the latent score's own band."""
    rng = random.Random(3)
    mismatches = 0
    for _ in range(600):
        _, label, latent = ds.generate_synthetic_session(rng)
        mismatches += label != tier_from_score(latent)
    assert 0 < mismatches < 300


def test_synthetic_sessions_look_like_real_transcripts():
    session, label, _ = ds.generate_synthetic_session(random.Random(1))
    assert label in TIERS
    assert session["messages"][0]["role"] == "interviewer"
    assert {m["role"] for m in session["messages"]} <= {"interviewer", "candidate"}
    assert all(set(m) == {"role", "text", "time"} for m in session["messages"])


def test_train_and_save_produces_loadable_disclosed_artifact(tmp_path):
    metadata = train_and_save(ds.build_synthetic_dataset(n_samples=450, seed=11), str(tmp_path), seed=11)
    on_disk = json.loads((tmp_path / METADATA_FILENAME).read_text())
    assert on_disk["artifact_sha256"] == metadata["artifact_sha256"]
    assert on_disk["training_data"]["is_synthetic"] is True
    assert "synthetic" in on_disk["disclaimer"].lower()
    assert "do not demonstrate real-world" in on_disk["metrics"]["evaluation_data"]
    assert set(on_disk["metrics"]["baselines"]) == {"majority_class_macro_f1", "answer_length_only_macro_f1"}

    clf = PerformanceClassifier(artifact_dir=str(tmp_path))
    assert clf.source == "model", clf.load_error
    assert clf.classify(STRONG_TRANSCRIPT)["tier"] in TIERS


def test_training_requires_all_tiers(tmp_path):
    data = ds.build_synthetic_dataset(n_samples=60, seed=1)
    keep = [i for i, label in enumerate(data.y) if label != "Strong"]
    partial = ds.Dataset(X=data.X[keep], y=[data.y[i] for i in keep], synthetic_samples=len(keep))
    with pytest.raises(ValueError, match="missing tiers"):
        train_and_save(partial, str(tmp_path))


def test_load_session_samples_uses_completed_scored_sessions(client, db):
    user = models.User(email="loader@example.com", password_hash="x")
    db.add(user)
    db.flush()
    common = dict(user_id=user.id, interview_type="mixed", difficulty="medium", question_count=2)
    db.add_all([
        models.InterviewSession(**common, status="completed", score=88, transcript={"messages": STRONG_TRANSCRIPT}),
        models.InterviewSession(**common, status="completed", score=45, transcript={"messages": STRONG_TRANSCRIPT}),
        models.InterviewSession(**common, status="in_progress", score=None, transcript=None),
        models.InterviewSession(**common, status="completed", score=70, transcript={"messages": []}),
    ])
    db.commit()

    real = ds.load_session_samples(db)
    assert real.real_samples == 2
    assert sorted(real.y) == ["Needs Improvement", "Strong"]
    assert real.X.shape == (2, len(FEATURE_NAMES))

    combined = ds.combine(ds.build_synthetic_dataset(30, seed=2), real)
    assert combined.synthetic_samples == 30 and combined.real_samples == 2 and len(combined.y) == 32
