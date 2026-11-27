"""
ML-based interview performance classifier.

Classifies a completed mock-interview transcript into one of three performance
tiers (Strong / Competent / Needs Improvement) using a Random Forest trained on
features extracted from the candidate's answers.

This package is self-contained and independent of the resume domain classifier
in ``app/ml/classifier.py``. The Gemini evaluation score remains the primary
assessment; this classifier is a supplementary, explainable signal.

IMPORTANT: the bundled model is trained on *synthetic* transcripts. See
``README.md`` in this package for details and limitations.
"""
