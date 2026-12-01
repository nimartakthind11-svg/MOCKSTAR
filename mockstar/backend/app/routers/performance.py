"""
ML interview performance classification endpoints.

All endpoints require authentication; session-scoped endpoints only ever
access the caller's own sessions. Results are supplementary to the Gemini
evaluation and carry a disclosure about the (synthetic) training data.
"""
import logging
from typing import Any, Dict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import auth, models, schemas
from app.database import get_db
from app.ml.performance.classifier import has_candidate_answers, performance_classifier

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Performance Classification"])

CACHE_KEY = "ml_classification"


@router.get("/api/sessions/{session_id}/classification", response_model=schemas.PerformanceClassificationOut)
def get_session_classification(
    session_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """
    Returns the ML performance tier for one of the caller's sessions.

    Sessions submitted after this feature shipped already carry a stored
    result. Older sessions (or results from a previous model version) are
    classified on demand from their stored transcript and the result is cached
    back into the session's transcript JSON, without touching any other field.
    """
    session = db.query(models.InterviewSession).filter(
        models.InterviewSession.id == session_id,
        models.InterviewSession.user_id == current_user.id,
    ).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found.")

    transcript = session.transcript
    if not has_candidate_answers(transcript):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This session has no evaluated transcript to classify yet.",
        )

    if isinstance(transcript, dict):
        cached = transcript.get(CACHE_KEY)
        if isinstance(cached, dict) and cached.get("model_version") == performance_classifier.version:
            return cached

    result = performance_classifier.classify(
        transcript,
        interview_type=session.interview_type,
        difficulty=session.difficulty,
        question_count=session.question_count,
        reference_score=session.score,
    )

    # Cache only on the standard dict shape. Caching is not a user-visible
    # modification, so updated_at is explicitly kept at its current value
    # (setting the column in the UPDATE suppresses its onupdate=now() default).
    # A caching failure never fails the request.
    if isinstance(transcript, dict):
        try:
            db.query(models.InterviewSession).filter(
                models.InterviewSession.id == session.id,
                models.InterviewSession.user_id == current_user.id,
            ).update(
                {
                    models.InterviewSession.transcript: {**transcript, CACHE_KEY: result},
                    models.InterviewSession.updated_at: models.InterviewSession.updated_at,
                },
                synchronize_session=False,
            )
            db.commit()
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            logger.warning("Could not cache performance classification for session %s: %s", session_id, exc)
    return result


@router.post("/api/performance/classify", response_model=schemas.PerformanceClassificationOut)
def classify_transcript(
    payload: schemas.PerformanceClassifyRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    """Classifies an ad-hoc transcript without storing anything."""
    messages = [m.model_dump() for m in payload.transcript]
    if not has_candidate_answers(messages):
        raise HTTPException(
            status_code=422,
            detail="Transcript must contain at least one candidate answer.",
        )
    return performance_classifier.classify(
        messages,
        interview_type=payload.interview_type,
        difficulty=payload.difficulty,
        question_count=payload.question_count,
    )


@router.get("/api/performance/model-info", response_model=Dict[str, Any])
def get_model_info(current_user: models.User = Depends(auth.get_current_user)):
    """Describes the active model: version, training-data disclosure, metrics and feature importances."""
    return performance_classifier.info()
