from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from uuid import UUID
from app.database import get_db
from app import models, schemas, auth
from app.services.coding_bank import (
    get_challenge_by_id,
    select_coding_challenges,
    serialize_challenge_for_client,
)
from app.services.gemini import gemini_service
from app.ml.performance.classifier import classify_safely, performance_classifier

router = APIRouter(
    prefix="/api/sessions",
    tags=["Interview Sessions"]
)

@router.post("/start", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED)
def start_session(
    config: schemas.InterviewSessionBase,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """
    Starts a new interview session. Fetches candidate details, generates
    customized questions (or selects coding/SQL problems for 'coding' sessions),
    and saves the session skeleton in the database.
    """
    # Fetch user resume (if any) to contextualize questions
    latest_resume = db.query(models.Resume).filter(models.Resume.user_id == current_user.id).order_by(models.Resume.uploaded_at.desc()).first()
    resume_text = latest_resume.file_content if latest_resume else None

    # Fetch user profile to get focus domain as fallback when no custom role is supplied
    profile = db.query(models.Profile).filter(models.Profile.user_id == current_user.id).first()
    profile_domain = profile.focus_domain.strip() if profile and profile.focus_domain else ""
    target_role = config.custom_role or profile_domain or "Software Engineer"

    is_coding = (config.interview_type or "").strip().lower() == "coding"
    coding_challenges: List[Dict[str, Any]] = []

    if is_coding:
        recent_sessions = (
            db.query(models.InterviewSession)
            .filter(
                models.InterviewSession.user_id == current_user.id,
                models.InterviewSession.interview_type == "coding",
            )
            .order_by(models.InterviewSession.created_at.desc())
            .limit(10)
            .all()
        )
        recent_challenge_ids: List[str] = []
        for past in recent_sessions:
            if isinstance(past.transcript, dict):
                recent_challenge_ids.extend(past.transcript.get("challenge_ids") or [])

        coding_challenges = select_coding_challenges(
            difficulty=config.difficulty,
            question_count=config.question_count,
            focus_areas=config.focus_areas,
            exclude_ids=recent_challenge_ids,
        )
        questions = [
            f"{idx + 1}. {ch['title']} ({ch['problem_type'].upper()} · {ch['difficulty'].capitalize()}): {ch['description']}"
            for idx, ch in enumerate(coding_challenges)
        ]
    else:
        try:
            # Generate questions using Gemini Service
            questions = gemini_service.generate_questions(
                interview_type=config.interview_type,
                difficulty=config.difficulty,
                focus_areas=config.focus_areas,
                question_count=config.question_count,
                resume_text=resume_text,
                custom_role=target_role,
            )
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Gemini API Error: {str(e)}"
            )

    if not questions:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate interview questions. The model returned an empty list."
        )

    # Save initial interview session in database
    initial_transcript = (
        {"challenge_ids": [ch["id"] for ch in coding_challenges], "coding_submissions": {}}
        if is_coding
        else None
    )
    db_session = models.InterviewSession(
        user_id=current_user.id,
        interview_type=config.interview_type,
        custom_role=config.custom_role,
        difficulty=config.difficulty,
        question_count=len(coding_challenges) if is_coding else config.question_count,
        focus_areas=config.focus_areas,
        score=None,
        transcript=initial_transcript,
        status="in_progress"
    )
    db.add(db_session)
    db.commit()
    db.refresh(db_session)

    response_payload: Dict[str, Any] = {
        "session_id": db_session.id,
        "questions": questions,
    }
    if is_coding:
        response_payload["challenges"] = [
            serialize_challenge_for_client(ch) for ch in coding_challenges
        ]
    return response_payload


@router.post("/{session_id}/submit", response_model=schemas.InterviewSessionOut)
def submit_session(
    session_id: UUID,
    transcript: List[schemas.ChatMessage],
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """
    Submits a completed interview transcript. Calls Gemini to evaluate performance,
    updates the session score and transcript in the database, and returns the details.
    """
    # Fetch session from database
    session = db.query(models.InterviewSession).filter(
        models.InterviewSession.id == session_id,
        models.InterviewSession.user_id == current_user.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found."
        )

    def _serialize(sess, transcript_msgs):
        return {
            "id": sess.id,
            "user_id": sess.user_id,
            "interview_type": sess.interview_type,
            "custom_role": sess.custom_role,
            "difficulty": sess.difficulty,
            "question_count": sess.question_count,
            "focus_areas": sess.focus_areas,
            "score": sess.score,
            "transcript": transcript_msgs,
            "status": sess.status,
            "created_at": sess.created_at,
            "updated_at": sess.updated_at
        }

    # Idempotency guard #1: if this session was already submitted (e.g. the
    # user double-clicked, retried after a network blip, or called the API
    # directly), don't re-run evaluation. Just hand back the existing report.
    if session.status == "completed":
        existing_msgs = session.transcript.get("messages", []) if session.transcript else []
        return _serialize(session, existing_msgs)

    # Idempotency guard #2 (race condition): atomically flip status from
    # 'in_progress' -> 'completed' as a single conditional UPDATE. If two
    # submit requests land at nearly the same time, only one of them can
    # win this update (rowcount == 1); the other sees rowcount == 0 and
    # falls back to returning whatever the winner produces, instead of
    # both running evaluation and overwriting each other's results.
    claimed = db.query(models.InterviewSession).filter(
        models.InterviewSession.id == session.id,
        models.InterviewSession.status == "in_progress"
    ).update({"status": "completed"}, synchronize_session=False)
    db.commit()

    if claimed == 0:
        db.refresh(session)
        existing_msgs = session.transcript.get("messages", []) if session.transcript else []
        return _serialize(session, existing_msgs)

    # Convert Pydantic chat objects to dictionaries for evaluation
    transcript_dicts = [msg.model_dump() for msg in transcript]
    prior_transcript = dict(session.transcript) if isinstance(session.transcript, dict) else {}

    # Fetch user profile to feed domain context to evaluation
    profile = db.query(models.Profile).filter(models.Profile.user_id == current_user.id).first()
    focus_domain = profile.focus_domain if profile else "Software Engineering"

    eval_transcript = list(transcript_dicts)
    if (session.interview_type or "").strip().lower() == "coding":
        challenge_ids = prior_transcript.get("challenge_ids") or []
        coding_subs = prior_transcript.get("coding_submissions") or {}
        ref_notes = []
        for cid in challenge_ids:
            ch = get_challenge_by_id(cid)
            if not ch:
                continue
            sub = coding_subs.get(cid) or {}
            lang = sub.get("language") or (ch.get("supported_languages") or ["python"])[0]
            ref_sol = (ch.get("reference_solutions") or {}).get(lang) or next(
                iter((ch.get("reference_solutions") or {}).values()), ""
            )
            hidden_info = ""
            if sub.get("hidden_total"):
                if sub.get("hidden_passed") is not None:
                    hidden_info = f" | Hidden tests: {sub['hidden_passed']}/{sub['hidden_total']} passed"
                else:
                    hidden_info = f" | Hidden tests pending AI/reference review ({sub['hidden_total']} cases)"
            if ref_sol:
                ref_notes.append(
                    f"[Backend Reference Rubric for {ch['title']} ({lang}){hidden_info}]\n{ref_sol}"
                )
        if ref_notes:
            eval_transcript.append({
                "role": "interviewer",
                "text": "Server-only evaluation rubric (do not echo verbatim):\n\n" + "\n\n".join(ref_notes),
                "time": "",
            })

    try:
        # Run AI evaluation
        evaluation = gemini_service.evaluate_interview(
            transcript=eval_transcript,
            focus_domain=focus_domain
        )

        # Supplementary ML performance tier (see app/ml/performance). It runs
        # only after a successful Gemini evaluation and classify_safely never
        # raises, so the failure handling below is unaffected; on any ML error
        # the session is simply stored without an "ml_classification" key.
        ml_classification = classify_safely(
            transcript_dicts,
            interview_type=session.interview_type,
            difficulty=session.difficulty,
            question_count=session.question_count,
            reference_score=evaluation["score"],
        )

        # Update database record
        session.score = evaluation["score"]
        # Store detailed evaluation and conversation in the transcript column
        # We combine transcription texts and evaluation metadata into JSON
        stored_transcript = {
            "messages": transcript_dicts,
            "evaluation": {
                "feedback": evaluation["feedback"],
                "strengths": evaluation["strengths"],
                "weaknesses": evaluation["weaknesses"]
            }
        }
        if "challenge_ids" in prior_transcript:
            stored_transcript["challenge_ids"] = prior_transcript["challenge_ids"]
        if "coding_submissions" in prior_transcript:
            stored_transcript["coding_submissions"] = prior_transcript["coding_submissions"]
        if ml_classification is not None:
            stored_transcript["ml_classification"] = ml_classification
        session.transcript = stored_transcript
        db.commit()
        db.refresh(session)
    except Exception:
        # We already claimed 'completed' above to block concurrent submits.
        # If evaluation actually fails, release the claim so the user (or a
        # retry) can submit again instead of being permanently locked out
        # with no score and no report.
        session.status = "in_progress"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to evaluate interview. Please try submitting again."
        )

    return _serialize(session, transcript_dicts)


@router.get("", response_model=List[schemas.InterviewSessionOut])
def list_sessions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Fetches all past interview sessions for the current authenticated user."""
    sessions = db.query(models.InterviewSession).filter(
        models.InterviewSession.user_id == current_user.id
    ).order_by(models.InterviewSession.created_at.desc()).all()
    
    # Format database JSON back to serializable schema output
    formatted_sessions = []
    for s in sessions:
        msgs = s.transcript.get("messages", []) if s.transcript else []
        formatted_sessions.append({
            "id": s.id,
            "user_id": s.user_id,
            "interview_type": s.interview_type,
            "custom_role": s.custom_role,
            "difficulty": s.difficulty,
            "question_count": s.question_count,
            "focus_areas": s.focus_areas,
            "score": s.score,
            "transcript": msgs,
            "status": s.status,
            "created_at": s.created_at,
            "updated_at": s.updated_at
        })
        
    return formatted_sessions


@router.get("/{session_id}", response_model=schemas.InterviewSessionOut)
def get_session_details(
    session_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Retrieves full details of a specific past mock interview session."""
    session = db.query(models.InterviewSession).filter(
        models.InterviewSession.id == session_id,
        models.InterviewSession.user_id == current_user.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found."
        )

    msgs = session.transcript.get("messages", []) if session.transcript else []
    return {
        "id": session.id,
        "user_id": session.user_id,
        "interview_type": session.interview_type,
        "custom_role": session.custom_role,
        "difficulty": session.difficulty,
        "question_count": session.question_count,
        "focus_areas": session.focus_areas,
        "score": session.score,
        "transcript": msgs,
        "status": session.status,
        "created_at": session.created_at,
        "updated_at": session.updated_at
    }


@router.get("/{session_id}/report", response_model=Dict[str, Any])
def get_session_report(
    session_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Retrieves the performance review and report (strengths, weaknesses, score) for an interview."""
    session = db.query(models.InterviewSession).filter(
        models.InterviewSession.id == session_id,
        models.InterviewSession.user_id == current_user.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found."
        )
        
    evaluation = session.transcript.get("evaluation", {}) if session.transcript else {}
    coding_summary = (
        _build_coding_report_summary(session.transcript)
        if (session.interview_type or "").strip().lower() == "coding"
        else None
    )
    return {
        "score": session.score,
        "role": session.custom_role or session.interview_type,
        "date": session.created_at.strftime("%b %d, %Y"),
        "feedback": evaluation.get("feedback", "No feedback available."),
        "strengths": evaluation.get("strengths", []),
        "weaknesses": evaluation.get("weaknesses", []),
        # Additive key. None for sessions classified before this feature existed or
        # by an older model version; GET /api/sessions/{id}/classification
        # computes (and caches) a current result for those on demand.
        "ml_classification": _current_ml_classification(session.transcript),
        "coding_summary": coding_summary,
    }


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(
    session_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Deletes one of the authenticated user's past interview sessions."""
    session = db.query(models.InterviewSession).filter(
        models.InterviewSession.id == session_id,
        models.InterviewSession.user_id == current_user.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found."
        )

    db.delete(session)
    db.commit()
    return None


def _current_ml_classification(transcript) -> Optional[Dict[str, Any]]:
    stored = transcript.get("ml_classification") if isinstance(transcript, dict) else None
    if isinstance(stored, dict) and stored.get("model_version") == performance_classifier.version:
        return stored
    return None


def _build_coding_report_summary(transcript) -> Optional[List[Dict[str, Any]]]:
    if not isinstance(transcript, dict):
        return None
    challenge_ids = transcript.get("challenge_ids") or []
    submissions = transcript.get("coding_submissions") or {}
    if not challenge_ids and not submissions:
        return None

    ordered_ids = list(challenge_ids) + [cid for cid in submissions if cid not in challenge_ids]
    summary: List[Dict[str, Any]] = []
    for cid in ordered_ids:
        ch = get_challenge_by_id(cid)
        sub = submissions.get(cid) or {}
        summary.append({
            "challenge_id": cid,
            "title": ch["title"] if ch else cid,
            "problem_type": ch["problem_type"] if ch else "programming",
            "difficulty": ch["difficulty"] if ch else "medium",
            "category": ch.get("category") if ch else None,
            "language": sub.get("language"),
            "status": sub.get("status", "not_submitted"),
            "sample_passed": sub.get("sample_passed"),
            "sample_total": sub.get("sample_total"),
            "hidden_passed": sub.get("hidden_passed"),
            "hidden_total": sub.get("hidden_total"),
            "hidden_evaluation_mode": sub.get("hidden_evaluation_mode"),
        })
    return summary
