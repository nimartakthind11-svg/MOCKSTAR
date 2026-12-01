import pytest

from app.ml.performance.tiers import COMPETENT, NEEDS_IMPROVEMENT, STRONG, TIERS, tier_from_score


@pytest.mark.parametrize(
    "score,expected",
    [
        (100, STRONG), (80, STRONG), (79.99, COMPETENT), (60, COMPETENT),
        (59.99, NEEDS_IMPROVEMENT), (0, NEEDS_IMPROVEMENT), ("85", STRONG),
        (None, None), ("n/a", None),
    ],
)
def test_tier_thresholds_match_ui(score, expected):
    # Same bands as PerformanceReport.jsx / App.jsx: >= 80, >= 60, otherwise.
    assert tier_from_score(score) == expected


def test_tier_names_and_order():
    assert TIERS == ("Needs Improvement", "Competent", "Strong")
