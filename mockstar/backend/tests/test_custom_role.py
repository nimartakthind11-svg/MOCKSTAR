"""
Tests for Feature 2: Custom Role Selection & Role-Specific Interview Questions.
"""
import json
import uuid
from types import SimpleNamespace

from app import models
from app.services.gemini import gemini_service
from conftest import STRONG_TRANSCRIPT


def _get_user(db, client, headers):
    me = client.get("/api/auth/me", headers=headers).json()
    return db.get(models.User, uuid.UUID(me["id"]))


def test_start_session_passes_predefined_and_custom_roles_to_gemini(
    client, auth_headers, monkeypatch, db
):
    captured = []

    def fake_generate_questions(**kwargs):
        captured.append(kwargs)
        return [f"{kwargs.get('custom_role')} Q{i + 1}?" for i in range(kwargs["question_count"])]

    monkeypatch.setattr(gemini_service, "generate_questions", fake_generate_questions)

    for role in ("Frontend Developer", "Data Scientist", "Backend Developer", "  Blockchain Developer  "):
        resp = client.post(
            "/api/sessions/start",
            json={
                "interview_type": "technical",
                "difficulty": "medium",
                "question_count": 3,
                "focus_areas": ["APIs"],
                "custom_role": role,
            },
            headers=auth_headers,
        )
        assert resp.status_code == 201, resp.text
        expected = role.strip()
        assert captured[-1]["custom_role"] == expected
        assert resp.json()["questions"][0].startswith(expected)

        sid = uuid.UUID(resp.json()["session_id"])
        assert db.get(models.InterviewSession, sid).custom_role == expected


def test_start_session_role_fallbacks_for_backward_compatibility(
    client, auth_headers, monkeypatch, db
):
    captured = []

    def fake_generate_questions(**kwargs):
        captured.append(kwargs)
        return ["Q1?", "Q2?"]

    monkeypatch.setattr(gemini_service, "generate_questions", fake_generate_questions)

    # 1. No custom_role and no profile focus_domain -> falls back to Software Engineer
    resp1 = client.post(
        "/api/sessions/start",
        json={"interview_type": "technical", "difficulty": "easy", "question_count": 2},
        headers=auth_headers,
    )
    assert resp1.status_code == 201
    assert captured[-1]["custom_role"] == "Software Engineer"
    assert db.get(models.InterviewSession, uuid.UUID(resp1.json()["session_id"])).custom_role is None

    # 2. Profile focus_domain present + whitespace-only custom_role -> falls back to profile domain
    user = _get_user(db, client, auth_headers)
    profile = db.query(models.Profile).filter(models.Profile.user_id == user.id).first()
    profile.focus_domain = "Data Engineering"
    db.commit()

    resp2 = client.post(
        "/api/sessions/start",
        json={
            "interview_type": "mixed",
            "difficulty": "hard",
            "question_count": 2,
            "custom_role": "   ",
        },
        headers=auth_headers,
    )
    assert resp2.status_code == 201
    assert captured[-1]["custom_role"] == "Data Engineering"
    assert db.get(models.InterviewSession, uuid.UUID(resp2.json()["session_id"])).custom_role is None


def test_custom_role_validation_rejects_overlong_names(client, auth_headers):
    resp = client.post(
        "/api/sessions/start",
        json={
            "interview_type": "technical",
            "difficulty": "medium",
            "question_count": 3,
            "custom_role": "A" * 101,
        },
        headers=auth_headers,
    )
    assert resp.status_code == 422


def test_gemini_prompt_includes_role_difficulty_focus_and_resume(monkeypatch):
    sent = {}

    class DummyModels:
        def generate_content(self, *, model, contents, config):
            sent["model"] = model
            sent["contents"] = contents
            sent["config"] = config
            return SimpleNamespace(text=json.dumps({"questions": ["Q1?", "Q2?", "Q3?"]}))

    monkeypatch.setattr(gemini_service, "client", SimpleNamespace(models=DummyModels()))

    questions = gemini_service.generate_questions(
        interview_type="technical",
        difficulty="hard",
        focus_areas=["React", "JavaScript", "REST APIs"],
        question_count=3,
        resume_text="3 years building React SPAs and optimizing Core Web Vitals.",
        custom_role="Frontend Developer",
    )

    assert len(questions) == 3
    prompt = sent["contents"]
    assert "Frontend Developer" in prompt
    assert "technical" in prompt
    assert "hard" in prompt
    assert "React, JavaScript, REST APIs" in prompt
    assert "3 years building React SPAs" in prompt
    assert "exactly 3" in prompt


def test_role_preserved_in_history_and_report(client, auth_headers, mock_gemini, db):
    user = _get_user(db, client, auth_headers)
    db.add(
        models.Resume(
            user_id=user.id,
            file_name="cv.pdf",
            file_content="Python, Pandas, Scikit-learn experience.",
        )
    )
    db.commit()

    start_resp = client.post(
        "/api/sessions/start",
        json={
            "interview_type": "technical",
            "difficulty": "medium",
            "question_count": 2,
            "focus_areas": ["Machine Learning"],
            "custom_role": "Data Scientist",
        },
        headers=auth_headers,
    )
    assert start_resp.status_code == 201
    sid = start_resp.json()["session_id"]

    submit_resp = client.post(f"/api/sessions/{sid}/submit", json=STRONG_TRANSCRIPT, headers=auth_headers)
    assert submit_resp.status_code == 200
    assert submit_resp.json()["custom_role"] == "Data Scientist"

    history = client.get("/api/sessions", headers=auth_headers).json()
    assert history[0]["custom_role"] == "Data Scientist"

    report = client.get(f"/api/sessions/{sid}/report", headers=auth_headers).json()
    assert report["role"] == "Data Scientist"
