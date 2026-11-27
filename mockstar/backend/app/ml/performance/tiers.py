"""
Performance tier definitions.

The score thresholds deliberately match the existing UI colour bands used by
``PerformanceReport.jsx``, ``Dashboard`` and ``App.jsx`` (>= 80 green,
>= 60 amber, otherwise red) so the ML tier and the score band always speak the
same language.

These thresholds are used ONLY to:
  * turn a known score (synthetic latent score or a stored Gemini score) into a
    training label, and
  * report the Gemini score's band next to the ML prediction for comparison.

They are never applied to model inputs: the Random Forest predicts a tier from
transcript features alone and has no access to any score.
"""
from typing import Optional

STRONG = "Strong"
COMPETENT = "Competent"
NEEDS_IMPROVEMENT = "Needs Improvement"

# Ordered from lowest to highest performance.
TIERS = (NEEDS_IMPROVEMENT, COMPETENT, STRONG)

STRONG_THRESHOLD = 80
COMPETENT_THRESHOLD = 60

# Numeric "quality" weight per tier, used to express per-feature contributions
# as a single helped/hurt direction (see classifier._quality_contributions).
TIER_QUALITY_WEIGHT = {NEEDS_IMPROVEMENT: 0.0, COMPETENT: 0.5, STRONG: 1.0}


def tier_from_score(score: Optional[float]) -> Optional[str]:
    """Maps a 0-100 score to a tier using the UI thresholds (80 / 60)."""
    if score is None:
        return None
    try:
        value = float(score)
    except (TypeError, ValueError):
        return None
    if value >= STRONG_THRESHOLD:
        return STRONG
    if value >= COMPETENT_THRESHOLD:
        return COMPETENT
    return NEEDS_IMPROVEMENT
