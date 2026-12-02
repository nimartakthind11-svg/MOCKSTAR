"""
Coding & SQL Interview Workspace endpoints.

Provides supported language definitions, sanitized coding/SQL challenges
(never exposing reference solutions or hidden test expectations),
a secure remote sandbox proxy endpoint for sample runs, and a backend-side
challenge submission endpoint for full/hidden evaluation.
"""
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.database import get_db
from app.services.code_executor import ALLOWED_LANGUAGE_IDS, execute_code_in_sandbox
from app.services.coding_bank import (
    CODING_CHALLENGES,
    SUPPORTED_LANGUAGES,
    get_challenge_by_id,
    serialize_challenge_for_client,
)

router = APIRouter(
    prefix="/api/coding",
    tags=["Coding Workspace"],
)


@router.get("/languages", response_model=List[Dict[str, Any]])
def list_supported_languages(
    current_user: models.User = Depends(auth.get_current_user),
):
    """Lists programming and SQL languages supported by the integrated editor."""
    return SUPPORTED_LANGUAGES


@router.get("/challenges", response_model=List[Dict[str, Any]])
def list_coding_challenges(
    difficulty: Optional[str] = Query(None),
    problem_type: Optional[str] = Query(None),
    count: int = Query(10, ge=1, le=20),
    current_user: models.User = Depends(auth.get_current_user),
):
    """
    Returns sanitized programming and SQL interview challenges.
    Reference solutions and hidden test cases are always stripped.
    """
    items = list(CODING_CHALLENGES)
    if difficulty:
        items = [c for c in items if c["difficulty"].lower() == difficulty.strip().lower()]
    if problem_type:
        items = [c for c in items if c["problem_type"].lower() == problem_type.strip().lower()]
    return [serialize_challenge_for_client(c) for c in items[:count]]


@router.post("/execute", response_model=schemas.CodeExecuteResponse)
async def execute_code(
    payload: schemas.CodeExecuteRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    """
    Proxies sample/custom code execution to a configured external isolated sandbox.
    Never executes arbitrary code on the main backend and never returns hidden tests.
    """
    lang = payload.language.strip().lower()
    if lang not in ALLOWED_LANGUAGE_IDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Unsupported language '{payload.language}'. Supported: {', '.join(sorted(ALLOWED_LANGUAGE_IDS))}.",
        )
    if not payload.code or not payload.code.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Code cannot be empty.",
        )
    try:
        res = await execute_code_in_sandbox(
            language=lang,
            code=payload.code,
            stdin=payload.stdin,
            mode=payload.mode,
            challenge_id=payload.challenge_id,
            include_hidden=False,
        )
        return schemas.CodeExecuteResponse(
            status=res["status"],
            language=res["language"],
            stdout=res.get("stdout", ""),
            stderr=res.get("stderr", ""),
            exit_code=res.get("exit_code"),
            execution_time_ms=res.get("execution_time_ms", 0),
            sandbox_configured=bool(res.get("sandbox_configured", False)),
            message=res.get("message"),
            test_results=res.get("test_results") or [],
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc


@router.post("/submit", response_model=schemas.CodingChallengeSubmitResponse)
async def submit_coding_challenge(
    payload: schemas.CodingChallengeSubmitRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """
    Submits a candidate's solution for backend-side evaluation against hidden
    test cases (via external sandbox when configured) and stores the submission
    on the active session for final AI/ML grading. Hidden inputs, expected
    outputs, and reference solutions are never exposed in the response.
    """
    challenge = get_challenge_by_id(payload.challenge_id)
    if not challenge:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Coding challenge not found.",
        )

    lang = payload.language.strip().lower()
    if lang not in (challenge.get("supported_languages") or []):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Language '{payload.language}' is not supported for challenge '{challenge['id']}'.",
        )
    if not payload.code or not payload.code.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Code cannot be empty before submitting.",
        )

    is_sql = challenge.get("problem_type") == "sql"
    all_cases = challenge.get("sql_test_cases" if is_sql else "test_cases") or []
    hidden_total = sum(1 for tc in all_cases if not tc.get("is_sample"))

    exec_res = await execute_code_in_sandbox(
        language=lang,
        code=payload.code,
        stdin="",
        mode="test",
        challenge_id=challenge["id"],
        include_hidden=True,
    )

    sandbox_configured = bool(exec_res.get("sandbox_configured", False))
    if sandbox_configured and exec_res["status"] not in ("sandbox_unreachable", "sandbox_error"):
        status_val = exec_res["status"]
        hidden_eval_mode = "external_sandbox"
        hidden_passed = exec_res.get("hidden_passed")
        sample_results = exec_res.get("test_results") or []
        msg = exec_res.get("message")
    else:
        status_val = "submitted_for_evaluation"
        hidden_eval_mode = "ai_and_reference_review"
        hidden_passed = None
        sample_results = []
        msg = (
            "Solution saved on the backend. Hidden test criteria and reference comparison "
            "will be evaluated when you finish the session."
        )

    # Persist submission snapshot on the active session (no DB schema migration needed)
    if payload.session_id:
        sess = db.query(models.InterviewSession).filter(
            models.InterviewSession.id == payload.session_id,
            models.InterviewSession.user_id == current_user.id,
        ).first()
        if sess and sess.status == "in_progress":
            existing_transcript = dict(sess.transcript) if isinstance(sess.transcript, dict) else {}
            subs = dict(existing_transcript.get("coding_submissions") or {})
            subs[challenge["id"]] = {
                "challenge_id": challenge["id"],
                "language": lang,
                "code": payload.code,
                "status": status_val,
                "sample_passed": payload.sample_passed,
                "sample_total": payload.sample_total,
                "hidden_passed": hidden_passed,
                "hidden_total": hidden_total,
                "hidden_evaluation_mode": hidden_eval_mode,
            }
            existing_transcript["coding_submissions"] = subs
            sess.transcript = existing_transcript
            db.commit()

    return schemas.CodingChallengeSubmitResponse(
        status=status_val,
        challenge_id=challenge["id"],
        language=lang,
        sandbox_configured=sandbox_configured,
        hidden_evaluation_mode=hidden_eval_mode,
        sample_results=sample_results,
        hidden_passed=hidden_passed,
        hidden_total=hidden_total,
        message=msg,
    )
