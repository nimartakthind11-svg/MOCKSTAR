"""
End-to-end API tests: the new classification endpoints, the /submit + /report
integration, unchanged Gemini failure handling and backward compatibility with
sessions stored before this feature existed.
"""
import time
import uuid

import pytest

from app import models
from app.ml.performance import classifier as clf_module
from conftest import STRONG_TRANSCRIPT, WEAK_TRANSCRIPT, start_session

EXISTING_SESSION_KEYS = {
    "id", "user_id", "interview_type", "custom_role", "difficulty", "question_count",
    "focus_areas", "score", "transcript", "status", "created_at", "updated_at",
}
EXISTING_REPORT_KEYS = {"score", "role", "date", "feedback", "strengths", "weaknesses"}


def _submit(client, headers, session_id, transcript=STRONG_TRANSCRIPT):
    return client.post(f"/api/sessions/{session_id}/submit", json=transcript, headers=headers)


# --------------------------------------------------------------- submit/report
def test_submit_stores_classification_and_report_exposes_it(client, auth_headers, mock_gemini, db):
    sid = start_session(client, auth_headers)
    resp = _submit(client, auth_headers, sid)
    assert resp.status_code == 200
    body = resp.json()
    assert set(body) == EXISTING_SESSION_KEYS  # /submit response contract unchanged
    assert body["status"] == "completed" and body["score"] == 85
    assert [m["text"] for m in body["transcript"]] == [m["text"] for m in STRONG_TRANSCRIPT]

    report = client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()
    assert EXISTING_REPORT_KEYS <= set(report)
    ml = report["ml_classification"]
    assert ml["tier"] == "Strong"
    assert ml["source"] == "model"
    assert ml["reference_score"] == 85 and ml["reference_tier"] == "Strong"
    assert "synthetic" in ml["disclaimer"].lower()

    stored = db.get(models.InterviewSession, uuid.UUID(sid)).transcript
    assert set(stored) == {"messages", "evaluation", "ml_classification"}


def test_gemini_failure_handling_is_unchanged(client, auth_headers, mock_gemini, db):
    sid = start_session(client, auth_headers)
    mock_gemini["fail"] = True
    resp = _submit(client, auth_headers, sid)
    assert resp.status_code == 502
    assert resp.json()["detail"] == "Failed to evaluate interview. Please try submitting again."

    session = db.get(models.InterviewSession, uuid.UUID(sid))
    assert session.status == "in_progress" and session.score is None and session.transcript is None

    # Classification is not available for a failed session...
    assert client.get(f"/api/sessions/{sid}/classification", headers=auth_headers).status_code == 409

    # ...and a retry after Gemini recovers works exactly as before, now with a tier.
    mock_gemini["fail"] = False
    assert _submit(client, auth_headers, sid).status_code == 200
    assert client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()["ml_classification"]["tier"]


def test_ml_failure_never_breaks_submit(client, auth_headers, mock_gemini, monkeypatch, db):
    def explode(*args, **kwargs):
        raise RuntimeError("model crashed")

    monkeypatch.setattr(clf_module.performance_classifier, "classify", explode)
    sid = start_session(client, auth_headers)
    resp = _submit(client, auth_headers, sid)
    assert resp.status_code == 200 and resp.json()["score"] == 85

    report = client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()
    assert report["ml_classification"] is None
    assert report["feedback"] == "Solid answers."
    assert set(db.get(models.InterviewSession, uuid.UUID(sid)).transcript) == {"messages", "evaluation"}


def test_resubmit_is_still_idempotent(client, auth_headers, mock_gemini):
    sid = start_session(client, auth_headers)
    first = _submit(client, auth_headers, sid).json()
    second = _submit(client, auth_headers, sid, transcript=WEAK_TRANSCRIPT).json()
    assert mock_gemini["calls"] == 1
    assert second["score"] == first["score"]
    assert second["transcript"] == first["transcript"]


def test_existing_list_and_detail_endpoints_keep_their_shape(client, auth_headers, mock_gemini):
    sid = start_session(client, auth_headers)
    _submit(client, auth_headers, sid)
    listed = client.get("/api/sessions", headers=auth_headers).json()
    assert len(listed) == 1 and set(listed[0]) == EXISTING_SESSION_KEYS
    assert all(set(m) == {"role", "text", "time"} for m in listed[0]["transcript"])
    detail = client.get(f"/api/sessions/{sid}", headers=auth_headers).json()
    assert set(detail) == EXISTING_SESSION_KEYS


# ------------------------------------------------------- backward compatibility
def _legacy_session(db, client, headers, **overrides):
    """Inserts a session exactly as the app stored it before this feature (no ml_classification)."""
    user_id = uuid.UUID(client.get("/api/auth/me", headers=headers).json()["id"])
    fields = dict(
        user_id=user_id, interview_type="behavioral", difficulty="easy", question_count=2, status="completed",
        score=72,
        transcript={"messages": STRONG_TRANSCRIPT, "evaluation": {"feedback": "ok", "strengths": [], "weaknesses": []}},
    )
    fields.update(overrides)
    session = models.InterviewSession(**fields)
    db.add(session)
    db.commit()
    return str(session.id)


def test_legacy_session_report_still_works(client, auth_headers, db):
    sid = _legacy_session(db, client, auth_headers)
    report = client.get(f"/api/sessions/{sid}/report", headers=auth_headers)
    assert report.status_code == 200
    assert report.json()["ml_classification"] is None
    assert report.json()["feedback"] == "ok"


def test_legacy_session_classified_on_demand_and_cached(client, auth_headers, db):
    sid = _legacy_session(db, client, auth_headers)
    resp = client.get(f"/api/sessions/{sid}/classification", headers=auth_headers)
    assert resp.status_code == 200
    result = resp.json()
    assert result["reference_score"] == 72 and result["reference_tier"] == "Competent"

    db.expire_all()
    stored = db.get(models.InterviewSession, uuid.UUID(sid)).transcript
    assert stored["ml_classification"]["computed_at"] == result["computed_at"]
    assert stored["evaluation"] == {"feedback": "ok", "strengths": [], "weaknesses": []}  # untouched
    assert stored["messages"] == STRONG_TRANSCRIPT

    # Second call is served from the cache (same timestamp) and the report now includes it.
    again = client.get(f"/api/sessions/{sid}/classification", headers=auth_headers).json()
    assert again["computed_at"] == result["computed_at"]
    assert client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()["ml_classification"]["tier"] == result["tier"]


def test_on_demand_classification_does_not_modify_session_fields(client, auth_headers, db):
    """Caching the result must not bump updated_at or change anything the existing endpoints return."""
    sid = _legacy_session(db, client, auth_headers)
    detail_before = client.get(f"/api/sessions/{sid}", headers=auth_headers).json()
    list_before = client.get("/api/sessions", headers=auth_headers).json()
    time.sleep(1.1)  # SQLite now() has 1-second resolution; ensure a bump would be visible

    assert client.get(f"/api/sessions/{sid}/classification", headers=auth_headers).status_code == 200

    db.expire_all()
    assert "ml_classification" in db.get(models.InterviewSession, uuid.UUID(sid)).transcript  # it was cached
    assert client.get(f"/api/sessions/{sid}", headers=auth_headers).json() == detail_before
    assert client.get("/api/sessions", headers=auth_headers).json() == list_before


def test_stale_cached_result_from_old_model_version_is_recomputed(client, auth_headers, db):
    stale = {"tier": "Strong", "model_version": "perf-rf-0.0.1", "source": "model", "disclaimer": "old",
             "computed_at": "2020-01-01T00:00:00+00:00"}
    sid = _legacy_session(db, client, auth_headers, transcript={"messages": WEAK_TRANSCRIPT, "ml_classification": stale})
    result = client.get(f"/api/sessions/{sid}/classification", headers=auth_headers).json()
    assert result["computed_at"] != stale["computed_at"]
    assert result["tier"] == "Needs Improvement"


def test_legacy_list_shaped_transcript_is_classified_without_rewriting(client, auth_headers, db):
    sid = _legacy_session(db, client, auth_headers, transcript=STRONG_TRANSCRIPT)
    assert client.get(f"/api/sessions/{sid}/classification", headers=auth_headers).status_code == 200
    db.expire_all()
    assert db.get(models.InterviewSession, uuid.UUID(sid)).transcript == STRONG_TRANSCRIPT


# --------------------------------------------------------------- authorization
def test_classification_requires_auth_and_ownership(client, auth_headers, other_auth_headers, mock_gemini):
    sid = start_session(client, auth_headers)
    _submit(client, auth_headers, sid)
    assert client.get(f"/api/sessions/{sid}/classification").status_code == 401
    assert client.get(f"/api/sessions/{sid}/classification", headers=other_auth_headers).status_code == 404
    assert client.get(f"/api/sessions/{uuid.uuid4()}/classification", headers=auth_headers).status_code == 404
    assert client.post("/api/performance/classify", json={"transcript": STRONG_TRANSCRIPT}).status_code == 401
    assert client.get("/api/performance/model-info").status_code == 401


# ---------------------------------------------------------- ad-hoc + model info
def test_classify_endpoint(client, auth_headers, db):
    resp = client.post(
        "/api/performance/classify",
        json={"transcript": WEAK_TRANSCRIPT, "interview_type": "mixed", "difficulty": "medium", "question_count": 2},
        headers=auth_headers,
    )
    assert resp.status_code == 200
    assert resp.json()["tier"] == "Needs Improvement"
    assert resp.json()["reference_tier"] is None
    assert db.query(models.InterviewSession).count() == 0  # nothing persisted


def test_classify_endpoint_validation(client, auth_headers):
    only_questions = [{"role": "interviewer", "text": "Q?", "time": "1"}]
    assert client.post("/api/performance/classify", json={"transcript": only_questions}, headers=auth_headers).status_code == 422
    too_many = [{"role": "candidate", "text": "a", "time": "1"}] * 201
    assert client.post("/api/performance/classify", json={"transcript": too_many}, headers=auth_headers).status_code == 422
    bad_count = {"transcript": STRONG_TRANSCRIPT, "question_count": 0}
    assert client.post("/api/performance/classify", json=bad_count, headers=auth_headers).status_code == 422


def test_model_info_discloses_synthetic_training(client, auth_headers):
    info = client.get("/api/performance/model-info", headers=auth_headers).json()
    assert info["source"] == "model" and info["available"] is True
    assert info["training_data"]["is_synthetic"] is True
    assert "synthetic" in info["disclaimer"].lower()
    assert "do not demonstrate real-world" in info["metrics"]["evaluation_data"]
    assert info["tier_thresholds"] == {"Strong": 80, "Competent": 60}


# --------------------------------------------------- existing features untouched
def test_resume_domain_classifier_unchanged():
    from app.ml.classifier import DomainClassifier, classifier

    assert isinstance(classifier, DomainClassifier)
    assert classifier.predict("React, CSS, HTML, Tailwind frontend developer") == "Frontend Development"
    assert classifier.predict("") == "General Software Engineering"


# ---------------------------------------------------- v2 fields / stale results
def test_report_hides_result_from_older_model_version_until_recomputed(client, auth_headers, db):
    v1_result = {"tier": "Strong", "model_version": "perf-rf-1.0.0", "source": "model", "disclaimer": "old",
                 "computed_at": "2020-01-01T00:00:00+00:00"}
    sid = _legacy_session(db, client, auth_headers,
                          transcript={"messages": WEAK_TRANSCRIPT, "evaluation": {"feedback": "ok"}, "ml_classification": v1_result})
    report = client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()
    assert report["ml_classification"] is None          # stale v1 result is not shown
    assert report["feedback"] == "ok"

    fresh = client.get(f"/api/sessions/{sid}/classification", headers=auth_headers).json()
    assert fresh["model_version"] == "perf-rf-2.0.0" and fresh["tier"] == "Needs Improvement"
    assert client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()["ml_classification"]["computed_at"] == fresh["computed_at"]


def test_api_exposes_method_and_setup_explanations(client, auth_headers, mock_gemini):
    sid = start_session(client, auth_headers, interview_type="technical", difficulty="hard")
    _submit(client, auth_headers, sid)
    ml = client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()["ml_classification"]
    assert ml["prediction_method"] == "machine_learning" and ml["is_ml_prediction"] is True
    assert {f["feature"] for f in ml["setup_factors"]} == {"difficulty", "interview_type", "question_count"}
    assert set(ml["quality_breakdown"]) == {"scale", "baseline", "answer_factors", "setup_factors", "expected_quality"}
    assert sum(ml["probabilities"].values()) == pytest.approx(1.0, abs=1e-9)
    info = client.get("/api/performance/model-info", headers=auth_headers).json()
    assert info["prediction_method"] == "machine_learning"
    assert info["metrics"]["grouped_permutation_importance_macro_f1"]["answer_content"] > \
        info["metrics"]["grouped_permutation_importance_macro_f1"]["answer_length"]


def test_rule_based_fallback_is_labelled_through_the_api(client, auth_headers, mock_gemini, monkeypatch, tmp_path):
    from app.ml.performance.classifier import PerformanceClassifier
    import app.routers.performance as perf_router

    fallback = PerformanceClassifier(artifact_dir=str(tmp_path))  # no artifacts -> rule-based
    monkeypatch.setattr(clf_module, "performance_classifier", fallback)
    monkeypatch.setattr(perf_router, "performance_classifier", fallback)
    import app.routers.sessions as sessions_router
    monkeypatch.setattr(sessions_router, "performance_classifier", fallback)

    sid = start_session(client, auth_headers)
    assert _submit(client, auth_headers, sid).status_code == 200
    ml = client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()["ml_classification"]
    assert ml["prediction_method"] == "rule_based" and ml["is_ml_prediction"] is False
    assert ml["probabilities"] is None and ml["confidence"] is None
    assert "not a machine-learning prediction" in ml["disclaimer"]
    info = client.get("/api/performance/model-info", headers=auth_headers).json()
    assert info["prediction_method"] == "rule_based" and info["available"] is False
