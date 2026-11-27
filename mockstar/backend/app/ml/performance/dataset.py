"""
Training data for the interview performance classifier.

SYNTHETIC DATA DISCLOSURE
-------------------------
MOCKSTAR has no labelled corpus of real interviews yet, so the bundled model is
trained on synthetically generated transcripts produced by this module. The
generator encodes reasonable *assumptions* about what stronger answers look
like (more relevant, more structured, more specific, fewer fillers/skips). A
model trained on it can only be as right as those assumptions; its held-out
metrics measure how well it recovers the generator's latent quality, NOT how
well it predicts real interview outcomes.

How the synthetic data avoids "learning the thresholds"
-------------------------------------------------------
1. A latent 0-100 quality score is sampled for each synthetic candidate.
2. The label is that score plus rater noise, bucketed with the UI thresholds
   (80 / 60). The model never sees the score.
3. Transcript TEXT is generated from the latent quality with substantial
   per-answer noise, independent per-candidate traits (verbosity: some weak
   candidates ramble, some strong ones are concise; filler-word habit),
   early-ending sessions and difficulty effects. Each answer is a
   quality-driven core plus label-neutral padding (vague or repeated
   sentences) scaled by verbosity, so raw length is deliberately a weak
   signal and padding an answer does not make it "better".
4. Features are then extracted from that text by the same ``features.py`` code
   used in production. The model must therefore infer quality from noisy,
   overlapping text signals, exactly as it must at inference time.

Real data
---------
``load_session_samples`` turns completed sessions in the database into
samples labelled by their stored Gemini score band, so the model can be
retrained (``python -m app.ml.performance.train --source db|combined``) once
enough real sessions exist. Those labels are themselves LLM judgements, not
ground truth, and should be treated accordingly.
"""
import random
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from app.ml.performance.features import FEATURE_NAMES, extract_features, normalize_messages
from app.ml.performance.tiers import (
    COMPETENT,
    COMPETENT_THRESHOLD,
    NEEDS_IMPROVEMENT,
    STRONG,
    STRONG_THRESHOLD,
    TIERS,
    tier_from_score,
)

DEFAULT_SEED = 42
DEFAULT_SYNTHETIC_SAMPLES = 3000
RATER_NOISE_STD = 4.0  # label noise (in score points) applied before bucketing

# (question, topic keywords)
_TECHNICAL_QUESTIONS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("How would you design a caching layer for a high-traffic REST API?", ("cache", "latency", "invalidation", "traffic")),
    ("Explain the difference between processes and threads.", ("process", "thread", "memory", "scheduling")),
    ("How does indexing improve database query performance?", ("index", "query", "database", "lookup")),
    ("What is the Virtual DOM in React and why does it help performance?", ("virtual dom", "rendering", "react", "diffing")),
    ("How would you handle authentication in a single page application?", ("authentication", "token", "session", "security")),
    ("Describe how you would scale a service to handle ten times more traffic.", ("scalability", "load balancer", "replication", "traffic")),
    ("What are the trade-offs between SQL and NoSQL databases?", ("schema", "consistency", "database", "flexibility")),
    ("How do you approach writing tests for a new feature?", ("unit test", "integration test", "coverage", "edge case")),
    ("Explain how a hash map works internally.", ("hash", "bucket", "collision", "lookup")),
    ("How would you debug a memory leak in a production service?", ("memory", "profiling", "monitoring", "leak")),
    ("What happens when you type a URL into the browser and press enter?", ("dns", "request", "server", "rendering")),
    ("How would you design a rate limiter for an API?", ("rate", "api", "queue", "window")),
)

_BEHAVIORAL_QUESTIONS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("Tell me about a time you handled a conflict within your team.", ("conflict", "team", "communication", "resolution")),
    ("Describe a situation where you missed a deadline. What did you do?", ("deadline", "planning", "priorities", "stakeholders")),
    ("Tell me about a project you are most proud of.", ("project", "impact", "ownership", "delivery")),
    ("Give an example of when you had to learn something new quickly.", ("learning", "documentation", "practice", "skill")),
    ("Describe a time you received critical feedback.", ("feedback", "improvement", "reflection", "growth")),
    ("Tell me about a time you led a team or initiative.", ("leadership", "team", "initiative", "goals")),
    ("Describe a difficult decision you had to make at work or university.", ("decision", "trade-off", "risk", "outcome")),
    ("Tell me about a time you disagreed with your manager.", ("disagreement", "manager", "data", "compromise")),
)

_TECH_WORDS = (
    "redis", "postgresql", "docker", "kubernetes", "python", "react", "node.js", "fastapi", "aws",
    "microservices", "graphql", "typescript", "mongodb", "ci/cd", "git", "async", "caching", "indexing",
)

_TOPIC_SENTENCES = (
    "The core idea is to use {kw} so that {kw2} stays predictable under load.",
    "I would start by clarifying the requirements around {kw} and then look at {kw2}.",
    "A key trade-off here is between {kw} and {tech}, because each one has a cost.",
    "In practice I have used {tech} for this, combined with {kw} to keep the design simple.",
    "One edge case to consider is what happens to {kw} when {kw2} fails.",
    "I would measure {kw} with monitoring and add unit tests around {kw2}.",
    "For example, in a recent project we relied on {tech} to handle {kw}.",
    "The complexity is roughly linear, so {kw} scales well as {kw2} grows.",
    "Under the hood, {kw} works by keeping track of {kw2} and updating it incrementally.",
    "If I had more time I would compare {tech} against a simpler approach for {kw}.",
    # Short but substantive: specificity does not require length.
    "{kw} is the core trade-off here.",
    "I would use {tech} for {kw}.",
    "Measure {kw} before optimising {kw2}.",
    "{kw} directly limits {kw2}.",
)

# Directly addresses the question's own terms ({qterm}); more likely from stronger candidates.
_DIRECT_SENTENCES = (
    "On the {qterm} part of the question specifically, the key is {kw}.",
    "So for {qterm}, I would prioritise {kw} over {kw2}.",
    "To answer directly: {qterm} depends mostly on {kw}.",
    "My answer on {qterm} is to start with {kw}.",
)

_STAR_SENTENCES = (
    (  # Situation
        "During my internship, our team was working on a project with a tight deadline around {kw}.",
        "At my previous role, the situation was that {kw} had become a recurring problem.",
        "While working on a university project, we ran into issues with {kw}.",
    ),
    (  # Task
        "My task was to coordinate the {kw} work and make sure {kw2} was delivered on time.",
        "I was responsible for resolving the {kw} issue without delaying the release.",
        "I needed to get everyone aligned on {kw2} within two weeks.",
    ),
    (  # Action
        "I scheduled a meeting, listened to each person, and proposed a clear plan for {kw}.",
        "I broke the work into smaller pieces and we tracked {kw2} every day.",
        "I documented the {kw} process and reached out to the stakeholders early.",
    ),
    (  # Result
        "As a result, we reduced {kw} problems by {num} percent and shipped {num2} days early.",
        "In the end the team improved {kw2}, and I learned to communicate risks earlier.",
        "The outcome was positive: {kw} improved and the client renewed the contract.",
    ),
)

_QUANTIFIED_SENTENCES = (
    "This cut the response time by about {num} percent.",
    "We went from {num} to {num2} requests per second after the change.",
    "That saved roughly {num} hours of manual work every week.",
)

_VAGUE_SENTENCES = (
    "I think it depends on the situation.",
    "It is something that is pretty important.",
    "I would just try to do it properly.",
    "I have heard about this but not used it much.",
    "It is a good thing to have in general.",
    "I guess you would do it the normal way.",
    "That is a hard question to answer.",
    "Things can go wrong so you have to be careful.",
    # Long but empty: rambling must not look like depth.
    "I think that in general it really depends on a lot of different things and you have to look at the overall picture before deciding.",
    "There are many different ways that people usually approach this kind of thing and each of them has its own pros and cons in practice.",
    "It is one of those topics where there is not really a single right answer, so you just have to see what works best for the team.",
    "Overall I would say that it is quite an important area and it is something that everyone should probably think about carefully.",
)

_NON_ANSWERS = (
    "I'm not sure.",
    "I don't know, sorry.",
    "Can we skip this one?",
    "No idea.",
    "Pass.",
    "I don't remember.",
)

_FILLERS = ("um", "uh", "basically", "you know", "kind of", "like")

_CLOSING = "Thank you, that concludes our interview session. Great effort!"

_TIER_SCORE_RANGES = {
    NEEDS_IMPROVEMENT: (20.0, float(COMPETENT_THRESHOLD)),
    COMPETENT: (float(COMPETENT_THRESHOLD), float(STRONG_THRESHOLD)),
    STRONG: (float(STRONG_THRESHOLD), 97.0),
}


@dataclass
class Dataset:
    X: np.ndarray
    y: List[str]
    synthetic_samples: int = 0
    real_samples: int = 0
    notes: Dict[str, Any] = field(default_factory=dict)


def _clip(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


_QUESTION_STOPWORDS = frozenset({
    "what", "when", "where", "which", "would", "could", "should", "your", "with", "that", "this",
    "tell", "about", "time", "describe", "explain", "give", "example", "does", "into", "them",
    "have", "handled", "most", "make", "made", "between", "difference", "happens", "type", "press",
})


def _question_terms(question: str) -> List[str]:
    words = [w.strip("?.,'\"").lower() for w in question.split()]
    return [w for w in words if len(w) > 3 and w.isalpha() and w not in _QUESTION_STOPWORDS] or ["this"]


def _fill(template: str, keywords: Sequence[str], rng: random.Random, question: str = "") -> str:
    kw, kw2 = rng.sample(list(keywords), 2)
    return template.format(
        qterm=rng.choice(_question_terms(question)) if "{qterm}" in template else "",
        kw=kw,
        kw2=kw2,
        tech=rng.choice(_TECH_WORDS),
        num=rng.randint(10, 60),
        num2=rng.randint(2, 90),
    )


def _with_filler(sentence: str, rate: float, rng: random.Random) -> str:
    if rng.random() >= rate:
        return sentence
    words = sentence.split()
    pos = rng.randint(0, max(0, len(words) - 1))
    words.insert(pos, rng.choice(_FILLERS) + ",")
    return " ".join(words)


def _generate_answer(
    question_kind: str,
    question: str,
    keywords: Sequence[str],
    quality: float,
    verbosity: float,
    filler_habit: float,
    rng: random.Random,
) -> str:
    """
    Generates one answer as a quality-driven *core* plus verbosity-driven *padding*.

    * The core's size and substance grow with quality (relevant, technical,
      structured, quantified sentences; direct engagement with the question).
    * Verbosity is an independent per-candidate trait: concise candidates trim
      the core, verbose candidates pad it with vague or repeated sentences.
      Padding is label-neutral, so length on its own is a weak quality signal.
    """
    q = _clip(quality + rng.gauss(0.0, 0.15))

    if rng.random() < 0.45 * (1.0 - q) ** 2.5:
        return rng.choice(_NON_ANSWERS)

    core_size = max(1, int(round(rng.gauss(2.0 + 3.0 * q, 1.0))))
    if verbosity < 1.0:
        core_size = max(1, int(round(core_size * verbosity)))
    p_vague = _clip(0.85 - 0.85 * q + rng.gauss(0.0, 0.12), 0.02, 0.95)
    # Answers are typed, so fillers are mostly a personal habit; quality has only a weak effect.
    filler_rate = _clip(filler_habit + 0.15 * (1.0 - q) + rng.gauss(0.0, 0.08), 0.0, 0.9)

    core: List[str] = []
    if rng.random() < 0.15 + 0.7 * q:
        core.append(_fill(rng.choice(_DIRECT_SENTENCES), keywords, rng, question))
    if question_kind == "behavioral":
        # Each STAR component is included with a probability that grows with quality.
        for component in _STAR_SENTENCES:
            if rng.random() < 0.15 + 0.75 * q:
                core.append(_fill(rng.choice(component), keywords, rng))
    while len(core) < core_size:
        if rng.random() < p_vague:
            core.append(rng.choice(_VAGUE_SENTENCES))
        elif question_kind == "behavioral":
            core.append(_fill(rng.choice(rng.choice(_STAR_SENTENCES)), keywords, rng))
        else:
            core.append(_fill(rng.choice(_TOPIC_SENTENCES), keywords, rng))
    core = core[: max(core_size, 1)]
    if rng.random() < 0.6 * q ** 1.5:
        core.insert(rng.randint(0, len(core)), _fill(rng.choice(_QUANTIFIED_SENTENCES), keywords, rng))

    padding: List[str] = []
    for _ in range(int(round(len(core) * max(0.0, verbosity - 1.0)))):
        if rng.random() < 0.35:
            padding.append(rng.choice(core + padding))  # circular repetition
        else:
            padding.append(rng.choice(_VAGUE_SENTENCES))

    sentences = core + padding
    return " ".join(_with_filler(s, filler_rate, rng) for s in sentences)


def generate_synthetic_session(rng: random.Random, target_tier: Optional[str] = None) -> Tuple[Dict[str, Any], str, float]:
    """
    Generates one synthetic session.

    Returns ``(session, label, latent_score)`` where ``session`` has the keys
    ``messages``, ``interview_type``, ``difficulty`` and ``question_count``.
    """
    tier = target_tier or rng.choice(TIERS)
    low, high = _TIER_SCORE_RANGES[tier]
    latent_score = rng.uniform(low, high)
    label = tier_from_score(latent_score + rng.gauss(0.0, RATER_NOISE_STD))

    interview_type = rng.choice(("technical", "behavioral", "mixed"))
    difficulty = rng.choice(("easy", "medium", "hard"))
    question_count = rng.randint(3, 10)

    # Same latent skill shows up slightly weaker on harder questions; the
    # model sees difficulty as a feature so it can learn to adjust for it.
    difficulty_penalty = {"easy": -0.05, "medium": 0.0, "hard": 0.07}[difficulty]
    quality = _clip((latent_score - 15.0) / 85.0 - difficulty_penalty)
    # Independent of quality: some weak candidates ramble, some strong ones are concise.
    verbosity = _clip(rng.lognormvariate(0.0, 0.5), 0.4, 3.0)
    filler_habit = rng.uniform(0.0, 0.35)

    answered = question_count
    if rng.random() < 0.3 * (1.0 - quality):
        answered = rng.randint(1, max(1, question_count - 1))

    messages: List[Dict[str, str]] = []
    for idx in range(question_count):
        if interview_type == "mixed":
            kind = "behavioral" if rng.random() < 0.5 else "technical"
        else:
            kind = interview_type
        bank = _BEHAVIORAL_QUESTIONS if kind == "behavioral" else _TECHNICAL_QUESTIONS
        question, keywords = rng.choice(bank)
        messages.append({"role": "interviewer", "text": question, "time": "10:00"})
        if idx >= answered:
            break
        messages.append({"role": "candidate", "text": _generate_answer(kind, question, keywords, quality, verbosity, filler_habit, rng), "time": "10:01"})
    else:
        messages.append({"role": "interviewer", "text": _CLOSING, "time": "10:30"})

    session = {
        "messages": messages,
        "interview_type": interview_type,
        "difficulty": difficulty,
        "question_count": question_count,
    }
    return session, label, latent_score


def build_synthetic_dataset(n_samples: int = DEFAULT_SYNTHETIC_SAMPLES, seed: int = DEFAULT_SEED) -> Dataset:
    """Builds a class-balanced (before label noise), fully reproducible synthetic dataset."""
    rng = random.Random(seed)
    rows, labels = [], []
    for i in range(n_samples):
        session, label, _ = generate_synthetic_session(rng, target_tier=TIERS[i % len(TIERS)])
        feats = extract_features(
            session["messages"], session["interview_type"], session["difficulty"], session["question_count"]
        )
        rows.append([feats[name] for name in FEATURE_NAMES])
        labels.append(label)
    return Dataset(
        X=np.array(rows, dtype=float),
        y=labels,
        synthetic_samples=n_samples,
        notes={"seed": seed, "rater_noise_std": RATER_NOISE_STD},
    )


def load_session_samples(db) -> Dataset:
    """
    Builds samples from completed sessions stored in the database, labelled by
    the band of their stored (Gemini) score. Sessions without a score or
    without stored messages are skipped.
    """
    # Imported lazily so the synthetic pipeline has no database dependency.
    from app import models

    rows, labels = [], []
    sessions = (
        db.query(models.InterviewSession)
        .filter(models.InterviewSession.status == "completed", models.InterviewSession.score.isnot(None))
        .all()
    )
    for sess in sessions:
        messages = normalize_messages(sess.transcript)
        if not any(m["role"] == "candidate" for m in messages):
            continue
        feats = extract_features(messages, sess.interview_type, sess.difficulty, sess.question_count)
        rows.append([feats[name] for name in FEATURE_NAMES])
        labels.append(tier_from_score(sess.score))
    X = np.array(rows, dtype=float) if rows else np.empty((0, len(FEATURE_NAMES)))
    return Dataset(X=X, y=labels, real_samples=len(labels), notes={"label_source": "stored Gemini score band"})


def combine(*datasets: Dataset) -> Dataset:
    parts = [d for d in datasets if len(d.y)]
    if not parts:
        return Dataset(X=np.empty((0, len(FEATURE_NAMES))), y=[])
    return Dataset(
        X=np.vstack([d.X for d in parts]),
        y=[label for d in parts for label in d.y],
        synthetic_samples=sum(d.synthetic_samples for d in parts),
        real_samples=sum(d.real_samples for d in parts),
        notes={k: v for d in parts for k, v in d.notes.items()},
    )
