"""
Shared pytest fixtures.

Environment variables are set BEFORE the app is imported, because
``app.config.settings`` and ``app.database.engine`` are created at import time.
Tests use a throwaway SQLite file and never contact Gemini.
"""
import os
import tempfile
import uuid

_TEST_DB = os.path.join(tempfile.mkdtemp(prefix="mockstar-tests-"), "test.db")
os.environ.update(
    {
        "ENVIRONMENT": "development",
        "DATABASE_URL": f"sqlite:///{_TEST_DB}",
        "JWT_SECRET_KEY": "test-secret-key-not-for-production",
        "ALLOWED_ORIGINS": "http://localhost:5173",
        "GEMINI_API_KEY": "",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.gemini import GeminiRequestError, gemini_service  # noqa: E402

STRONG_TRANSCRIPT = [
    {"role": "interviewer", "text": "How does indexing improve database query performance?", "time": "10:00"},
    {
        "role": "candidate",
        "text": (
            "An index is a separate data structure, usually a B-tree in PostgreSQL, that lets the database find "
            "rows for a query without scanning the whole table. The trade-off is that writes become slower and the "
            "index uses memory, so I only index columns used in frequent filters or joins. In a recent project I "
            "added a composite index on user_id and created_at, and our slowest query dropped from 900 ms to 40 ms. "
            "I verified it with EXPLAIN ANALYZE and added monitoring to catch regressions."
        ),
        "time": "10:02",
    },
    {"role": "interviewer", "text": "Tell me about a time you handled a conflict within your team.", "time": "10:03"},
    {
        "role": "candidate",
        "text": (
            "During my internship, two teammates disagreed about the API design right before a deadline. My task "
            "was to get the team aligned without delaying the release. I set up a short meeting, asked each person "
            "to list their constraints, and proposed we prototype both options for one day. As a result we picked "
            "the simpler design based on data rather than opinion, shipped two days early, and I learned to surface "
            "disagreements earlier."
        ),
        "time": "10:06",
    },
    {"role": "interviewer", "text": "Thank you, that concludes our interview session. Great effort!", "time": "10:06"},
]

WEAK_TRANSCRIPT = [
    {"role": "interviewer", "text": "How does indexing improve database query performance?", "time": "10:00"},
    {"role": "candidate", "text": "I'm not sure.", "time": "10:00"},
    {"role": "interviewer", "text": "Tell me about a time you handled a conflict within your team.", "time": "10:01"},
    {"role": "candidate", "text": "Um I think it depends on the situation. You just talk.", "time": "10:01"},
    {"role": "interviewer", "text": "Thank you, that concludes our interview session. Great effort!", "time": "10:01"},
]


@pytest.fixture(autouse=True)
def _sqlite_uuid_subject(monkeypatch):
    """
    Test-only shim for a pre-existing, SQLite-only quirk: ``auth.get_current_user``
    compares ``User.id`` with the JWT ``sub`` string; PostgreSQL (production)
    accepts that, but SQLAlchemy's UUID type on SQLite requires a ``uuid.UUID``.
    The real token verification still runs; only the decoded subject is cast.
    """
    from app import auth

    original_decode = auth.jwt.decode

    def decode(*args, **kwargs):
        payload = original_decode(*args, **kwargs)
        try:
            payload["sub"] = uuid.UUID(payload["sub"])
        except (KeyError, TypeError, ValueError):
            pass
        return payload

    monkeypatch.setattr(auth.jwt, "decode", decode)


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as test_client:  # runs the lifespan -> create_all
        yield test_client
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def _signup(client) -> dict:
    email = f"user-{uuid.uuid4().hex[:10]}@example.com"
    resp = client.post("/api/auth/signup", json={"email": email, "password": "password123"})
    assert resp.status_code == 201, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture()
def auth_headers(client):
    return _signup(client)


@pytest.fixture()
def other_auth_headers(client):
    return _signup(client)


@pytest.fixture()
def mock_gemini(monkeypatch):
    """Deterministic stand-in for Gemini. Tests can flip ``state['fail']`` or set ``state['score']``."""
    state = {"fail": False, "score": 85, "calls": 0}

    def generate_questions(**kwargs):
        return [f"Question {i + 1}?" for i in range(kwargs.get("question_count", 2))]

    def evaluate_interview(transcript, focus_domain=None):
        state["calls"] += 1
        if state["fail"]:
            raise GeminiRequestError("simulated Gemini outage")
        return {"score": state["score"], "feedback": "Solid answers.", "strengths": ["Clear"], "weaknesses": ["Depth"]}

    monkeypatch.setattr(gemini_service, "generate_questions", generate_questions)
    monkeypatch.setattr(gemini_service, "evaluate_interview", evaluate_interview)
    return state


def start_session(client, headers, question_count=2, interview_type="mixed", difficulty="medium") -> str:
    resp = client.post(
        "/api/sessions/start",
        json={"interview_type": interview_type, "difficulty": difficulty, "question_count": question_count},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["session_id"]
