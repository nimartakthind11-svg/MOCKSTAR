from pydantic import BaseModel, EmailStr, Field, field_validator
from uuid import UUID
from datetime import datetime
from typing import Dict, List, Optional, Any

# Allowed feedback categories — single source of truth used by both
# the schema validator and the frontend dropdown.
FEEDBACK_CATEGORIES = [
    "General Feedback",
    "Interview Experience",
    "Technical Issue",
    "Feature Request",
    "UI/UX Suggestion",
    "Other",
]

# --- Token & Auth Schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None
    user_id: Optional[str] = None


# --- User Schemas ---
class UserBase(BaseModel):
    email: EmailStr

class UserCreate(UserBase):
    password: str = Field(..., min_length=6, max_length=72) 
    username: Optional[str] = None

class UserLogin(UserBase):
    password: str = Field(..., max_length=72)

class UserOut(UserBase):
    id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- Profile Schemas ---
class ProfileBase(BaseModel):
    username: str
    focus_domain: Optional[str] = None
    core_skills: Optional[str] = None
    college: Optional[str] = None
    course: Optional[str] = None
    is_built: bool = False

class ProfileCreate(ProfileBase):
    pass

class ProfileUpdate(ProfileBase):
    pass

class ProfileOut(ProfileBase):
    id: UUID
    user_id: UUID
    email: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- Resume Schemas ---
class ResumeOut(BaseModel):
    id: UUID
    user_id: UUID
    file_name: str
    predicted_domain: Optional[str] = None
    extracted_skills: Optional[List[str]] = None
    uploaded_at: datetime

    class Config:
        from_attributes = True


# --- Interview Session Schemas ---
class ChatMessage(BaseModel):
    role: str # 'candidate' or 'interviewer'
    text: str
    time: str

class InterviewSessionBase(BaseModel):
    interview_type: str # 'technical', 'behavioral', 'mixed', 'coding'
    difficulty: str # 'easy', 'medium', 'hard'
    question_count: int = Field(5, ge=1, le=10)
    focus_areas: Optional[List[str]] = None
    custom_role: Optional[str] = None

    @field_validator("custom_role")
    @classmethod
    def validate_custom_role(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            return None
        if len(cleaned) > 100:
            raise ValueError("Target role cannot exceed 100 characters.")
        return cleaned


class InterviewSessionCreate(InterviewSessionBase):
    score: Optional[int] = None
    transcript: Optional[List[ChatMessage]] = None

class InterviewSessionOut(InterviewSessionBase):
    id: UUID
    user_id: UUID
    score: Optional[int] = None
    transcript: Optional[List[ChatMessage]] = None
    status: str = "in_progress"
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True



# --- Feedback Schemas ---
class FeedbackCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5, description="Star rating between 1 and 5")
    category: str = Field(..., min_length=1, max_length=100)
    message: str = Field(..., min_length=10, max_length=2000)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        cleaned = v.strip()
        if cleaned not in FEEDBACK_CATEGORIES:
            raise ValueError(f"Invalid category. Must be one of: {', '.join(FEEDBACK_CATEGORIES)}")
        return cleaned

    @field_validator("message")
    @classmethod
    def validate_message(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 10:
            raise ValueError("Feedback message must be at least 10 characters long.")
        if len(cleaned) > 2000:
            raise ValueError("Feedback message cannot exceed 2000 characters.")
        return cleaned


class FeedbackOut(BaseModel):
    id: UUID
    user_id: Optional[UUID] = None
    rating: int
    category: str
    message: str
    created_at: datetime

    class Config:
        from_attributes = True

# --- ML Performance Classification Schemas ---
class PerformanceKeyFactor(BaseModel):
    feature: str
    label: str
    value: float
    impact: float  # signed contribution on the 0..1 quality scale (+ toward stronger tiers)
    effect: str    # answer factors: 'helped' | 'hurt'; setup factors: 'raised' | 'lowered' | 'neutral'
    description: str

class PerformanceClassificationOut(BaseModel):
    tier: str  # 'Strong' | 'Competent' | 'Needs Improvement'
    confidence: Optional[float] = None
    probabilities: Optional[Dict[str, float]] = None
    key_factors: List[PerformanceKeyFactor] = []
    setup_factors: List[PerformanceKeyFactor] = []  # difficulty / type / question count (ML only)
    quality_breakdown: Optional[Dict[str, Any]] = None  # exact additive explanation (ML only)
    source: str  # 'model' | 'heuristic'
    prediction_method: str  # 'machine_learning' | 'rule_based'
    is_ml_prediction: bool
    model_version: str
    training_data: Optional[str] = None  # 'synthetic' | 'sessions' | None (heuristic)
    disclaimer: str
    reference_score: Optional[float] = None
    reference_tier: Optional[str] = None
    agrees_with_reference: Optional[bool] = None
    features: Dict[str, float] = {}
    computed_at: Optional[str] = None

class PerformanceClassifyRequest(BaseModel):
    transcript: List[ChatMessage] = Field(..., max_length=200)
    interview_type: Optional[str] = Field(None, max_length=50)
    difficulty: Optional[str] = Field(None, max_length=50)
    question_count: Optional[int] = Field(None, ge=1, le=50)


# --- Integrated Coding & SQL Schemas ---
class CodeExecuteRequest(BaseModel):
    challenge_id: Optional[str] = Field(None, max_length=100)
    language: str = Field(..., min_length=1, max_length=32)
    code: str = Field(..., min_length=1, max_length=65536)
    stdin: str = Field("", max_length=16384)
    mode: str = Field("run", pattern="^(run|test)$")


class TestCaseResultOut(BaseModel):
    id: str
    label: str
    passed: bool
    input_display: str
    expected_display: str
    actual_display: str = ""
    error: Optional[str] = None
    is_sample: bool = False


class CodeExecuteResponse(BaseModel):
    status: str
    language: str
    stdout: str = ""
    stderr: str = ""
    exit_code: Optional[int] = None
    execution_time_ms: int = 0
    sandbox_configured: bool = False
    message: Optional[str] = None
    test_results: List[TestCaseResultOut] = []


class CodingChallengeSubmitRequest(BaseModel):
    session_id: Optional[UUID] = None
    challenge_id: str = Field(..., min_length=1, max_length=100)
    language: str = Field(..., min_length=1, max_length=32)
    code: str = Field(..., min_length=1, max_length=65536)
    sample_passed: Optional[int] = Field(None, ge=0)
    sample_total: Optional[int] = Field(None, ge=0)


class CodingChallengeSubmitResponse(BaseModel):
    status: str
    challenge_id: str
    language: str
    sandbox_configured: bool = False
    hidden_evaluation_mode: str  # 'external_sandbox' | 'ai_and_reference_review'
    sample_results: List[TestCaseResultOut] = []
    hidden_passed: Optional[int] = None
    hidden_total: int = 0
    message: Optional[str] = None
