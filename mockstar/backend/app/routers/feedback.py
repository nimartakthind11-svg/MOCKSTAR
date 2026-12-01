from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import Optional
from app.database import get_db
from app import models, schemas, auth

router = APIRouter(
    prefix="/api/feedback",
    tags=["Feedback"]
)


@router.post("", response_model=schemas.FeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    feedback_data: schemas.FeedbackCreate,
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(auth.get_current_user_optional)
):
    """
    Submits user feedback (rating 1-5, category, and message).
    Supports both authenticated users (links user_id) and guest visitors (user_id is NULL).
    """
    try:
        db_feedback = models.Feedback(
            user_id=current_user.id if current_user else None,
            rating=feedback_data.rating,
            category=feedback_data.category,
            message=feedback_data.message,
        )
        db.add(db_feedback)
        db.commit()
        db.refresh(db_feedback)
        return db_feedback
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save feedback. Please try again."
        )
