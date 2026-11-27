"""Shared constants for the performance classifier (paths, versioning, disclosures)."""
import os

ARTIFACT_DIR = os.path.join(os.path.dirname(__file__), "artifacts")
MODEL_FILENAME = "performance_classifier.joblib"
METADATA_FILENAME = "model_metadata.json"

# Bump when retraining changes the model in a way cached results should not survive.
# Cached per-session classifications store this and are recomputed on mismatch.
MODEL_VERSION = "perf-rf-2.0.0"
HEURISTIC_VERSION = "perf-heuristic-2.0.0"

SYNTHETIC_DISCLAIMER = (
    "Experimental signal. This classifier was trained on synthetically generated interview "
    "transcripts, not real interviews, and has not been validated against real-world outcomes. "
    "It looks only at answer characteristics (relevance, depth, structure, specificity, fluency). "
    "The AI evaluation score remains the primary assessment."
)

REAL_DATA_DISCLAIMER = (
    "Experimental signal. This classifier was trained on past MOCKSTAR sessions labelled by their "
    "AI evaluation score band, so it inherits that evaluator's judgements and biases. It looks only at "
    "answer characteristics (relevance, depth, structure, specificity, fluency). "
    "The AI evaluation score remains the primary assessment."
)

HEURISTIC_DISCLAIMER = (
    "Rule-based estimate, not a machine-learning prediction: the trained model is unavailable, "
    "so a fixed weighting of answer characteristics was used instead. It has no probabilities "
    "or confidence. Treat this as a rough indicator only."
)
