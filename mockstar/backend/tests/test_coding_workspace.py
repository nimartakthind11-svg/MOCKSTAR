"""
Tests for the Integrated Code & SQL Editor backend endpoints, security boundaries,
minimal starter templates, question variety, and repeat avoidance.
"""
import ast
import inspect
import json
import uuid
from unittest.mock import AsyncMock, MagicMock

from app import models
from app.config import settings
from app.services import code_executor
from app.services.coding_bank import (
    CODING_CHALLENGES,
    SUPPORTED_LANGUAGES,
    select_coding_challenges,
)


def test_supported_languages_match_project_stack(client, auth_headers):
    resp = client.get("/api/coding/languages", headers=auth_headers)
    assert resp.status_code == 200
    langs = resp.json()
    ids = [item["id"] for item in langs]
    assert ids == ["python", "javascript", "cpp", "java", "sql"]
    assert all(item["execution_mode"] in ("browser_sandbox", "remote_sandbox") for item in langs)


def test_bank_covers_easy_medium_hard_for_programming_and_sql():
    assert len(SUPPORTED_LANGUAGES) == 5
    for diff in ("easy", "medium", "hard"):
        prog = [c for c in CODING_CHALLENGES if c["difficulty"] == diff and c["problem_type"] == "programming"]
        sql = [c for c in CODING_CHALLENGES if c["difficulty"] == diff and c["problem_type"] == "sql"]
        assert len(prog) >= 2, f"Expected >=2 programming challenges for {diff}"
        assert len(sql) >= 2, f"Expected >=2 SQL challenges for {diff}"


def test_starter_code_is_minimal_and_separate_from_reference_solutions():
    solution_markers = ("DENSE_RANK", "OVER (", "WHERE salary", "LEFT JOIN", "seen[", "last_seen[", "dp[")
    for ch in CODING_CHALLENGES:
        starter = ch.get("starter_code") or {}
        refs = ch.get("reference_solutions") or {}
        assert starter, f"{ch['id']} missing starter_code"
        assert refs, f"{ch['id']} missing reference_solutions"
        for lang, ref_code in refs.items():
            assert lang in starter, f"{ch['id']} missing starter_code for {lang}"
            assert starter[lang].strip() != ref_code.strip(), f"{ch['id']} starter_code equals solution for {lang}"
            for marker in solution_markers:
                assert marker not in starter[lang], f"{ch['id']} starter_code for {lang} leaks solution marker '{marker}'"


def test_api_never_exposes_reference_solutions_or_hidden_tests(client, auth_headers):
    start_resp = client.post(
        "/api/sessions/start",
        json={"interview_type": "coding", "difficulty": "easy", "question_count": 3},
        headers=auth_headers,
    )
    assert start_resp.status_code == 201
    start_challenges = start_resp.json()["challenges"]

    list_resp = client.get("/api/coding/challenges?count=20", headers=auth_headers)
    assert list_resp.status_code == 200
    listed_challenges = list_resp.json()

    for ch in start_challenges + listed_challenges:
        assert "reference_solutions" not in ch
        assert ch.get("hidden_test_count", 0) >= 1
        cases = ch.get("sql_test_cases") if ch["problem_type"] == "sql" else ch.get("test_cases")
        assert cases, f"{ch['id']} should include sample test cases"
        assert all(tc.get("is_sample") is True for tc in cases)


def test_list_coding_challenges_filters_by_difficulty_and_type(client, auth_headers):
    sql_only = client.get("/api/coding/challenges?problem_type=sql", headers=auth_headers)
    assert sql_only.status_code == 200
    assert len(sql_only.json()) >= 6
    assert all(c["problem_type"] == "sql" for c in sql_only.json())

    easy_only = client.get("/api/coding/challenges?difficulty=easy", headers=auth_headers)
    assert easy_only.status_code == 200
    assert len(easy_only.json()) >= 4
    assert all(c["difficulty"] == "easy" for c in easy_only.json())


def test_consecutive_sessions_avoid_recently_attempted_challenges(client, auth_headers, db):
    first_resp = client.post(
        "/api/sessions/start",
        json={"interview_type": "coding", "difficulty": "medium", "question_count": 2},
        headers=auth_headers,
    )
    assert first_resp.status_code == 201
    first_data = first_resp.json()
    first_ids = {ch["id"] for ch in first_data["challenges"]}
    assert len(first_ids) == 2

    # Verify challenge_ids were persisted on the session record without DB schema changes
    sess = db.get(models.InterviewSession, uuid.UUID(first_data["session_id"]))
    assert set(sess.transcript["challenge_ids"]) == first_ids

    second_resp = client.post(
        "/api/sessions/start",
        json={"interview_type": "coding", "difficulty": "medium", "question_count": 2},
        headers=auth_headers,
    )
    assert second_resp.status_code == 201
    second_ids = {ch["id"] for ch in second_resp.json()["challenges"]}
    assert len(second_ids) == 2
    assert first_ids.isdisjoint(second_ids), f"Repeated challenges across sessions: {first_ids & second_ids}"


def test_randomization_produces_variety_across_seeds():
    picks = {tuple(c["id"] for c in select_coding_challenges(difficulty="medium", question_count=3, seed=s)) for s in range(15)}
    assert len(picks) > 1


def test_coding_session_submit_and_report_integration(client, auth_headers, mock_gemini, db):
    start_resp = client.post(
        "/api/sessions/start",
        json={"interview_type": "coding", "difficulty": "easy", "question_count": 2},
        headers=auth_headers,
    )
    assert start_resp.status_code == 201
    sid = start_resp.json()["session_id"]
    assigned_ids = [ch["id"] for ch in start_resp.json()["challenges"]]

    # Submit an individual challenge (backend-side)
    expected_lang = "sql" if start_resp.json()["challenges"][0]["problem_type"] == "sql" else "javascript"
    ch_sub = client.post(
        "/api/coding/submit",
        json={
            "session_id": sid,
            "challenge_id": assigned_ids[0],
            "language": expected_lang,
            "code": "// candidate submission",
            "sample_passed": 2,
            "sample_total": 2,
        },
        headers=auth_headers,
    )
    assert ch_sub.status_code == 200
    assert ch_sub.json()["challenge_id"] == assigned_ids[0]
    assert "reference_solutions" not in ch_sub.json()

    transcript = [
        {
            "role": "interviewer",
            "text": "Problem 1: Two Sum [PROGRAMMING · easy]\nReturn indices of two numbers adding up to target.",
            "time": "10:00",
        },
        {
            "role": "candidate",
            "text": (
                "Language: JavaScript | Sample Tests: 2/2 passed\n\n"
                "```javascript\nfunction twoSum(nums, target) { return [0, 1]; }\n```"
            ),
            "time": "10:05",
        },
    ]

    submit_resp = client.post(f"/api/sessions/{sid}/submit", json=transcript, headers=auth_headers)
    assert submit_resp.status_code == 200
    submitted = submit_resp.json()
    assert submitted["interview_type"] == "coding"
    assert submitted["status"] == "completed"
    assert submitted["score"] == 85

    # Challenge IDs remain stored for repeat avoidance after completion
    stored = db.get(models.InterviewSession, uuid.UUID(sid)).transcript
    assert stored["challenge_ids"] == assigned_ids
    assert assigned_ids[0] in stored["coding_submissions"]

    report_resp = client.get(f"/api/sessions/{sid}/report", headers=auth_headers)
    assert report_resp.status_code == 200
    report = report_resp.json()
    assert report["score"] == 85
    assert report["ml_classification"]["tier"] in ("Strong", "Competent", "Needs Improvement")
    assert isinstance(report["coding_summary"], list)
    assert len(report["coding_summary"]) == len(assigned_ids)
    first_item = report["coding_summary"][0]
    assert first_item["challenge_id"] == assigned_ids[0]
    assert first_item["language"] == expected_lang
    assert "reference_solutions" not in json.dumps(report["coding_summary"])
    assert "hidden_tests" not in json.dumps(report["coding_summary"])


def test_execute_unconfigured_sandbox_never_runs_code_locally(client, auth_headers, monkeypatch):
    monkeypatch.setattr(settings, "CODE_SANDBOX_URL", "")
    resp = client.post(
        "/api/coding/execute",
        json={
            "challenge_id": "two-sum",
            "language": "python",
            "code": "import os; os.system('echo PWNED')",
            "stdin": "",
            "mode": "run",
        },
        headers=auth_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "sandbox_unconfigured"
    assert data["sandbox_configured"] is False
    assert "PWNED" not in data["stdout"]


def test_execute_strips_hidden_tests_while_submit_evaluates_them_backend_side(client, auth_headers, monkeypatch):
    monkeypatch.setattr(settings, "CODE_SANDBOX_URL", "http://sandbox.internal:2000")
    monkeypatch.setattr(settings, "CODE_SANDBOX_PROVIDER", "piston")

    fake_response = MagicMock()
    fake_response.status_code = 200
    fake_response.json.return_value = {
        "run": {
            "stdout": (
                "__MOCKSTAR_RESULTS__:"
                + json.dumps([
                    {"id": "tc-1", "passed": True, "actual": [0, 1], "error": None},
                    {"id": "tc-2", "passed": True, "actual": [1, 2], "error": None},
                    {"id": "tc-3", "passed": True, "actual": [0, 1], "error": None},
                    {"id": "tc-4", "passed": False, "actual": [1, 2], "error": None},
                ])
                + "\n"
            ),
            "stderr": "",
            "code": 0,
        }
    }

    mock_post = AsyncMock(return_value=fake_response)
    mock_client_instance = MagicMock()
    mock_client_instance.post = mock_post
    mock_client_instance.__aenter__ = AsyncMock(return_value=mock_client_instance)
    mock_client_instance.__aexit__ = AsyncMock(return_value=None)
    monkeypatch.setattr(code_executor.httpx, "AsyncClient", MagicMock(return_value=mock_client_instance))

    # 1. Sample execute endpoint must NEVER include hidden cases (tc-3, tc-4)
    exec_resp = client.post(
        "/api/coding/execute",
        json={
            "challenge_id": "two-sum",
            "language": "python",
            "code": "def twoSum(nums, target):\n    return [0, 1]",
            "mode": "test",
        },
        headers=auth_headers,
    )
    assert exec_resp.status_code == 200
    exec_ids = [t["id"] for t in exec_resp.json()["test_results"]]
    assert exec_ids == ["tc-1", "tc-2"]

    # 2. Submit endpoint evaluates hidden cases backend-side and returns ONLY aggregate counts
    sub_resp = client.post(
        "/api/coding/submit",
        json={
            "challenge_id": "two-sum",
            "language": "python",
            "code": "def twoSum(nums, target):\n    return [0, 1]",
        },
        headers=auth_headers,
    )
    assert sub_resp.status_code == 200
    sub_body = sub_resp.json()
    assert sub_body["hidden_evaluation_mode"] == "external_sandbox"
    assert sub_body["hidden_passed"] == 1
    assert sub_body["hidden_total"] == 2
    assert sub_body["status"] == "wrong_answer"
    assert [t["id"] for t in sub_body["sample_results"]] == ["tc-1", "tc-2"]


def test_execute_rejects_unsupported_language(client, auth_headers):
    resp = client.post(
        "/api/coding/execute",
        json={"language": "bash", "code": "ls -la", "mode": "run"},
        headers=auth_headers,
    )
    assert resp.status_code == 422


def test_execute_and_submit_reject_empty_or_whitespace_code(client, auth_headers):
    exec_resp = client.post(
        "/api/coding/execute",
        json={"challenge_id": "two-sum", "language": "python", "code": "   \n\t ", "mode": "run"},
        headers=auth_headers,
    )
    assert exec_resp.status_code == 422

    sub_resp = client.post(
        "/api/coding/submit",
        json={"challenge_id": "two-sum", "language": "sql", "code": "   "},
        headers=auth_headers,
    )
    assert sub_resp.status_code == 422


def test_non_coding_session_report_has_null_coding_summary(client, auth_headers, mock_gemini):
    start_resp = client.post(
        "/api/sessions/start",
        json={"interview_type": "technical", "difficulty": "medium", "question_count": 2},
        headers=auth_headers,
    )
    assert start_resp.status_code == 201
    sid = start_resp.json()["session_id"]

    sub_resp = client.post(
        f"/api/sessions/{sid}/submit",
        json=[
            {"role": "interviewer", "text": "Explain HTTP idempotency.", "time": "10:00"},
            {"role": "candidate", "text": "PUT and DELETE are idempotent methods.", "time": "10:01"},
        ],
        headers=auth_headers,
    )
    assert sub_resp.status_code == 200

    report_resp = client.get(f"/api/sessions/{sid}/report", headers=auth_headers)
    assert report_resp.status_code == 200
    assert report_resp.json()["coding_summary"] is None


def test_code_executor_module_has_no_local_execution_primitives():
    tree = ast.parse(inspect.getsource(code_executor))
    imported_modules = set()
    called_names = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported_modules.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            imported_modules.add(node.module.split(".")[0])
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name):
                called_names.add(node.func.id)
            elif isinstance(node.func, ast.Attribute):
                called_names.add(node.func.attr)

    assert "subprocess" not in imported_modules
    assert "sqlite3" not in imported_modules
    assert not ({"eval", "exec", "compile", "system", "popen"} & called_names)
