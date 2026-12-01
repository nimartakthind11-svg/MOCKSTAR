# ML Interview Performance Classifier

Classifies a completed mock interview into one of three performance tiers from
the candidate's answers:

| Tier | Matching score band (UI colours) |
|---|---|
| **Strong** | ≥ 80 (green) |
| **Competent** | 60 – 79 (amber) |
| **Needs Improvement** | < 60 (red) |

It is a **supplementary, explainable signal**. The Gemini evaluation score is
still the primary assessment and is unchanged by this feature.

> ### ⚠️ Training data is synthetic
> MOCKSTAR has no labelled corpus of real interviews yet, so the bundled model
> is trained on **synthetically generated transcripts** (`dataset.py`). Every
> metric in this document only shows how well the model recovers the synthetic
> generator's hidden quality score. **None of them demonstrates real-world
> prediction accuracy.** Every API response and the UI card include this
> disclosure. Retrain on real sessions (see below) once enough exist.

---

## How it works

```
transcript ──► features.py ──► 18 numeric features ──► Random Forest ──► tier + probabilities
 (role/text)    (no LLM call)                                        └─► answer + setup explanations
```

### Features (`features.py`, schema v2)
All features come from the candidate's own words plus the interview setup.
**No score is ever a model input.**

| Group | Feature | Meaning |
|---|---|---|
| **Content** | `question_relevance` | Cosine similarity between the content words of the question and the answer. Off-topic padding dilutes it |
| | `question_coverage` | Share of the question's key terms that the answer addresses |
| | `substantive_ratio` | Share of sentences carrying substance: on-topic, technical, quantified or part of a STAR story |
| | `answer_rate` | Substantive answers ÷ questions in the session (penalises skipped questions and ending early) |
| | `non_answer_ratio` | Share of skipped, "I don't know" **or content-free** answers. A long answer with no substantive sentence counts here |
| | `technical_term_density` | Technical terms per 100 words |
| | `star_structure` | Coverage of Situation / Task / Action / Result cues |
| | `quantification_rate` | Share of answers with concrete numbers or measurable results |
| | `repetition_rate` | Share of repeated word trigrams (copy-paste or circular padding) |
| | `filler_rate` | Filler words per 100 words |
| | `lexical_diversity` | Guiraud's index (unique ÷ √total words) |
| **Depth** | `avg_answer_words` | Words **in substantive sentences** per answer, capped at 150 |
| | `short_answer_ratio` | Share of answers with under 15 words of substantive content |
| | `avg_sentence_words` | Words per sentence, capped at 30 |
| **Setup** | `difficulty_level`, `type_*`, `question_count` | Interview context, so the model can adjust for it |

### Model (`train.py`)
`RandomForestClassifier` (120 trees, max depth 9, min 8 samples per leaf,
balanced class weights), saved with `joblib` to
`artifacts/performance_classifier.joblib` (~765 KB, committed so that
deployment needs no training step). `artifacts/model_metadata.json` records
the feature schema, hyperparameters, metrics, baselines, per-feature and
grouped importances, library versions, the training-data disclosure and the
artifact's SHA-256.

### Current metrics (model `perf-rf-2.0.0`, synthetic hold-out, seed 42)
These numbers measure agreement with the synthetic generator only. They are
**not** real-world accuracy.

| Metric | Value |
|---|---|
| Hold-out accuracy | 0.645 |
| Hold-out macro-F1 | 0.641 |
| 5-fold CV macro-F1 | 0.655 ± 0.015 |
| Per-class F1: Needs Improvement / Competent / Strong | 0.75 / 0.48 / 0.69 |
| Baseline: majority class (macro-F1) | 0.170 |
| Baseline: depth features only (macro-F1) | 0.544 |
| Grouped importance (macro-F1 drop when shuffled): content / depth / setup | **0.236** / 0.058 / ≈0 |

v1 scored higher (macro-F1 0.664), but mostly because its generator leaked
quality through raw length (see below). v2's numbers are lower and more
honest.

---

## Quality investigations

### Why the Competent F1 is low (about 0.48–0.51)
Class imbalance is **not** the cause. The classes are 1036 / 962 / 1002, and
balanced class weights only move Competent F1 from 0.502 to 0.520. Model
capacity isn't the cause either: five hyperparameter settings, up to a 2 MB
model, all gave 0.495–0.508. The causes are:

1. **Middle-band geometry, which is structural.** Competent is the only tier
   with a threshold on both sides, so misclassification can go either way.
   51% of Competent samples sit within 5 points of the 60 or 80 cut-off,
   against 15% of Needs Improvement samples. Even an **oracle that knows the
   hidden score exactly** reaches only 0.85 F1 on Competent (0.94 on Needs
   Improvement), purely because of rater noise near the boundaries.
2. **Feature resolution.** The features predict the hidden score with an
   error of about 11 points, more than half the 20-point Competent band, so
   errors spill into both neighbouring tiers.
3. **Synthetic-data pattern, which was fixed.** In v1, length alone explained
   most of the predictable variance (R² 0.65 of 0.73), because the generator
   wrote longer answers as quality rose. That artifact is removed in v2.

**Implication:** treat a Competent prediction as "near the middle". The
probability breakdown shows how close it is to the neighbouring tiers.

### Stopping long answers from being rewarded
In v1, the two most important features were sentence length and answer
length. Fixes in v2:

- **The generator separates quality from length.** Each answer is a
  quality-driven core plus padding (vague or repeated sentences) from an
  independent verbosity trait. Padding doesn't change the label. It also
  includes long, empty rambling sentences and short, substantive ones.
- **Depth counts substance only.** Answer depth counts only words in
  substantive sentences, capped at 150, so vague padding adds nothing.
  Sentence length is capped at 30.
- **Closed a loophole.** "I don't know" followed by a long ramble used to stop
  counting as a non-answer. Any answer with no substantive sentence now
  counts as a non-answer, however long it is.
- **New quality features:** question coverage, substantive ratio and
  repetition rate.

**Verified by `tests/test_answer_quality_vs_length.py`, on fresh data:**
- Padding answers 1×, 3× or 6× with vague text never upgrades a tier in 150
  sessions, lowers expected quality on average, and never raises it by more
  than 0.05.
- A concise, relevant 41-word answer is classed Strong, while a 165-word
  vague ramble is classed Needs Improvement.
- Shuffling the content features hurts the model more than twice as much as
  shuffling the depth features (0.236 vs 0.058 in training metadata).

**Note:** by impurity importance the two depth features still rank near the
top. That measure favours continuous features, and both now count only
substantive words. Grouped permutation importance is the more reliable
measure here.

---

## Explanations

Every ML prediction is broken down exactly by walking each tree's decision
path (the "tree interpreter" method: `P(class) = bias + Σ contributions`).
The contributions are mapped onto a quality scale: 0 = Needs Improvement,
0.5 = Competent, 1 = Strong. The response then has three parts:

- **`key_factors`**: the answer characteristics that **helped** or **hurt**
  (top 6).
- **`setup_factors`**: difficulty, interview type (the three type flags
  combined into one factor) and number of questions. These are reported
  separately, because they aren't the candidate's doing, as having **raised**
  or **lowered** the estimate. Effects under 0.01 are reported as `neutral`
  rather than overstated. In practice they are small (median |impact| 0.005,
  max 0.037 over 300 fresh sessions), and the UI says so.
- **`quality_breakdown`**: `baseline + answer_factors + setup_factors =
  expected_quality = Σ P(tier) × tier weight`. This is exact up to 4-decimal
  rounding, and tested.

## Probabilities
The forest's output is checked before use. It must have exactly three
classes, be finite and non-negative, and have a positive sum. It is then
renormalised, rounded to 4 decimals, and any rounding remainder is assigned to
the largest class, so the three values sum to exactly 1. `confidence` always
equals the predicted tier's probability. Invalid output makes the classifier
fall back to the rule-based estimate.

## Rule-based fallback, never presented as ML
If the model file is missing, fails the integrity checks (SHA-256, feature
schema, names, classes, version) or produces invalid output, a fixed
rule-based weighting is used instead. That weighting favours relevance and
substance over length. Every rule-based result:

- has `source: "heuristic"`, `prediction_method: "rule_based"`,
  `is_ml_prediction: false`, and a `perf-heuristic-*` version;
- has **no** probabilities, confidence, setup factors or quality breakdown;
- carries a disclaimer that begins *"Rule-based estimate, not a
  machine-learning prediction"*;
- is shown in the UI as **"Rule-Based Performance Estimate"** with a
  "Rule-based · not ML" badge.

`/model-info` also reports `prediction_method`. `classify_safely` never
raises, so a broken model can't affect `/submit`. Input is bounded to 200
messages of 20,000 characters each.

---

## Integration and backward compatibility

- **No database migration.** The result is stored in the existing
  `interview_sessions.transcript` JSON column under `ml_classification`, next
  to `messages` and `evaluation`.
- **`POST /api/sessions/{id}/submit`**: after a *successful* Gemini
  evaluation, the tier is computed and stored. The request and response
  contract, the idempotency guards and the Gemini failure handling (502, with
  the status reset to `in_progress` so the user can retry) are unchanged.
- **`GET /api/sessions/{id}/report`**: one additional key,
  `ml_classification`. It is `null` for sessions created before this feature
  **or classified by an older model version**, so outdated reasoning is never
  shown.
- **Older and outdated sessions** are classified on demand by the endpoint
  below. The result is cached back into the transcript JSON without changing
  any other field. `updated_at` is deliberately left as it was, because
  caching isn't a user-visible change.
- The resume **domain** classifier (`app/ml/classifier.py`) is untouched.

### Endpoints (all require a JWT; session endpoints only return the caller's own sessions)

| Method & path | Purpose |
|---|---|
| `GET /api/sessions/{id}/classification` | Stored or on-demand tier for a session. Returns 404 if the session isn't the caller's, or 409 if it has no evaluated transcript yet |
| `POST /api/performance/classify` | Classify an ad-hoc transcript (`{transcript, interview_type?, difficulty?, question_count?}`). Nothing is stored |
| `GET /api/performance/model-info` | Model version, method, training-data disclosure, metrics and importances |

Example ML response (abridged):

```json
{
  "tier": "Strong",
  "confidence": 0.59,
  "probabilities": {"Needs Improvement": 0.07, "Competent": 0.33, "Strong": 0.59},
  "key_factors": [{"feature": "question_coverage", "label": "Coverage of the question's key terms",
                   "impact": 0.06, "effect": "helped", "description": "Answers addressed 67% of each question's key terms"}],
  "setup_factors": [{"feature": "difficulty", "label": "Interview difficulty", "impact": 0.002,
                     "effect": "neutral", "description": "Hard difficulty"}],
  "quality_breakdown": {"baseline": 0.50, "answer_factors": 0.27, "setup_factors": -0.01, "expected_quality": 0.76},
  "source": "model", "prediction_method": "machine_learning", "is_ml_prediction": true,
  "model_version": "perf-rf-2.0.0", "training_data": "synthetic",
  "disclaimer": "Experimental signal. This classifier was trained on synthetically generated ..."
}
```

### Frontend
`MLPerformanceInsight.jsx` is shown on the performance report, between the
score cards and the transcript:

- **For an ML result:** the tier, the confidence, the probability per tier,
  what helped and what held the candidate back, an "Interview setup" line,
  and the disclosure.
- **For a rule-based result:** a different title and badge, and no
  confidence or probabilities.
- **When no classification is available** (for example, the AI evaluation
  failed), it renders nothing.

---

## Retraining

Run these from `mockstar/backend`:

```bash
python -m app.ml.performance.train                       # synthetic data (reproducible, the default)
python -m app.ml.performance.train --source combined     # synthetic + real completed sessions
python -m app.ml.performance.train --source db           # real completed sessions only (needs ≥ 50 by default)
```

If you change a feature's definition, bump `FEATURE_SCHEMA_VERSION`. If you
retrain in a way that should invalidate cached results, bump `MODEL_VERSION`
in `config.py`. Then retrain and commit both artifact files together.

## Known limitations

- **Synthetic training data.** All metrics measure agreement with the
  generator, not real interview outcomes. The generator encodes assumptions
  about what good answers look like, and the model can only be as right as
  those assumptions. The generator's settings and the model's hyperparameters
  were tuned while looking at the seed-42 hold-out, so the fresh-seed tests are
  the more independent check. They are still synthetic.
- **Competent is the least reliable tier** (F1 ≈ 0.48–0.51), mostly for the
  structural reasons above.
- **Depth isn't fully game-proof.** Padding with *on-topic, technical* filler
  (repeating question terms or listing technologies) can still look
  substantive to these features. `repetition_rate` catches only literal
  repetition.
- **English only.** The features rely on simple pattern matching and are
  tuned for typed text.
- **Setup effects are small.** The model has learned little from difficulty,
  type and question count (grouped importance ≈ 0). The explanations report
  this honestly rather than implying a fairness adjustment.
- **Retraining with `--source db`:**
  - Labels are Gemini's score bands, so the model inherits Gemini's
    judgements.
  - The current split doesn't group sessions by user, so the same user's
    sessions can land in both train and test. That would overstate the
    metrics. Switch to `GroupKFold` grouped by `user_id` before relying on
    real-data metrics.
- **The model file is tied to the scikit-learn version it was trained with**
  (pinned to 1.9.0 in `requirements.txt`). After a library upgrade it may fail
  to load, and the app then falls back to the rule-based estimate. Retrain
  after upgrading scikit-learn or NumPy.

## Tests

```bash
cd mockstar/backend
pip install -r requirements-dev.txt
python -m pytest
```

The tests use a throwaway SQLite database and a mocked Gemini service. No
network access or API key is needed.
