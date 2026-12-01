"""
Deterministic feature extraction for interview transcripts.

Turns a transcript (the same ``[{role, text, time}, ...]`` message list the
frontend submits and the backend stores) into a fixed-length numeric vector.
No LLM or network call is involved, so extraction is fast, reproducible and
works even when Gemini is unavailable.

Every feature is computed from the candidate's own words (plus the interview
configuration). No score of any kind is an input.
"""
import math
import re
from collections import Counter
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

from app.services.parser import TECH_SKILLS_DB

# Bump whenever FEATURE_NAMES or any feature's definition changes. A trained
# artifact records the version it was built with; a mismatch makes the
# classifier refuse the artifact and fall back to the heuristic.
FEATURE_SCHEMA_VERSION = 2

# Ordered feature list: this order IS the model's input layout.
FEATURE_NAMES: Tuple[str, ...] = (
    "answer_rate",
    "avg_answer_words",
    "short_answer_ratio",
    "non_answer_ratio",
    "lexical_diversity",
    "avg_sentence_words",
    "filler_rate",
    "repetition_rate",
    "question_relevance",
    "question_coverage",
    "substantive_ratio",
    "technical_term_density",
    "star_structure",
    "quantification_rate",
    "difficulty_level",
    "type_technical",
    "type_behavioral",
    "type_mixed",
    "question_count",
)

# Human-readable labels used in explanations and the UI.
FEATURE_LABELS: Dict[str, str] = {
    "answer_rate": "Questions answered",
    "avg_answer_words": "Substantive depth (on-topic words per answer, capped)",
    "short_answer_ratio": "Answer completeness",
    "non_answer_ratio": "Skipped, \"don't know\" or content-free answers",
    "lexical_diversity": "Vocabulary variety",
    "avg_sentence_words": "Sentence length",
    "filler_rate": "Filler words",
    "repetition_rate": "Repetition / padding",
    "question_relevance": "Relevance to the question",
    "question_coverage": "Coverage of the question's key terms",
    "substantive_ratio": "Substantive content",
    "technical_term_density": "Technical vocabulary",
    "star_structure": "Structured storytelling (STAR)",
    "quantification_rate": "Quantified results",
    "difficulty_level": "Interview difficulty",
    "type_technical": "Technical interview",
    "type_behavioral": "Behavioral interview",
    "type_mixed": "Mixed interview",
    "question_count": "Number of questions",
}

# Features that describe the interview setup rather than the candidate.
# They are model inputs (so the model can adjust for difficulty/type) but are
# never surfaced to the candidate as a "strength" or "weakness".
CONTEXT_FEATURES = frozenset(
    {"difficulty_level", "type_technical", "type_behavioral", "type_mixed", "question_count"}
)

# Feature groups used for grouped importance reporting and the length-vs-content checks.
LENGTH_FEATURES = ("avg_answer_words", "avg_sentence_words", "short_answer_ratio")
CONTENT_FEATURES = tuple(n for n in FEATURE_NAMES if n not in CONTEXT_FEATURES and n not in LENGTH_FEATURES)

DIFFICULTY_LEVELS = {"easy": 0.0, "medium": 1.0, "hard": 2.0}
INTERVIEW_TYPES = ("technical", "behavioral", "mixed")

# Bounds to keep extraction cheap on adversarial / oversized input.
MAX_MESSAGE_CHARS = 20_000
MAX_MESSAGES = 200

SHORT_ANSWER_WORDS = 15

# Length has diminishing returns: words beyond these caps earn nothing. Answer
# depth also counts only words in substantive sentences, so vague padding
# cannot raise the length features at all.
ANSWER_WORDS_CAP = 150
SENTENCE_WORDS_CAP = 30

_TOKEN_RE = re.compile(r"[a-z0-9]+(?:['+#][a-z0-9+#]*)*")
_SENTENCE_SPLIT_RE = re.compile(r"[.!?]+(?:\s+|$)")
_NUMBER_RE = re.compile(r"\d|\b(?:percent|twice|double|half|tripled|doubled|halved)\b")

_NON_ANSWER_RE = re.compile(
    r"\b(?:i\s+don'?t\s+know|no\s+idea|not\s+sure|i'?m\s+not\s+sure|no\s+clue|"
    r"skip(?:\s+this)?|pass|don'?t\s+remember|can'?t\s+remember|nothing\s+to\s+add)\b"
)
NON_ANSWER_MAX_WORDS = 12

_FILLER_RE = re.compile(
    r"\b(?:um+|uh+|uhm+|erm*|hmm+|basically|literally|you\s+know|i\s+mean|kind\s+of|sort\s+of)\b"
)

# STAR (Situation, Task, Action, Result) cue patterns.
_STAR_PATTERNS = (
    re.compile(
        r"\b(?:when\s+i\s+was|at\s+my\s+(?:previous|last|current)|situation|in\s+my\s+(?:role|internship|team)|"
        r"during\s+(?:my|a|the|our)|while\s+working|on\s+a\s+project|context)\b"
    ),
    re.compile(
        r"\b(?:my\s+(?:task|goal|job|responsibility)|responsible\s+for|needed\s+to|had\s+to|"
        r"challenge|objective|deadline|was\s+asked\s+to)\b"
    ),
    re.compile(
        r"\b(?:i|we)\s+(?:\w+ed|built|led|wrote|made|took|ran|set|chose|drove|began|met|spoke|broke|"
        r"rewrote|brought|taught|sought|found|gave|kept)\b"
    ),
    re.compile(
        r"\b(?:as\s+a\s+result|result(?:ed)?|outcome|improv\w*|reduc\w*|increas\w*|achiev\w*|"
        r"led\s+to|saved|which\s+meant|in\s+the\s+end|learn(?:ed|t))\b"
    ),
)

# General engineering concepts that complement the resume parser's skill list.
_ENGINEERING_CONCEPTS = (
    "algorithm", "complexity", "latency", "throughput", "scalability", "scalable", "cache", "caching",
    "index", "indexing", "database", "schema", "query", "transaction", "concurrency", "thread",
    "asynchronous", "async", "api", "endpoint", "microservice", "load balancer", "queue", "trade-off",
    "tradeoff", "unit test", "integration test", "testing", "deployment", "monitoring", "logging",
    "encryption", "authentication", "authorization", "big o", "o(n)", "hash map", "hashmap",
    "recursion", "memory", "garbage collection", "state management", "component", "virtual dom",
    "normalization", "replication", "sharding", "consistency", "availability", "refactor", "design pattern",
)

_TECH_TERMS = tuple(sorted({t.lower() for t in TECH_SKILLS_DB} | set(_ENGINEERING_CONCEPTS), key=len, reverse=True))
_TECH_RE = re.compile(
    "(?<![a-z0-9])(?:" + "|".join(re.escape(t) for t in _TECH_TERMS) + ")(?![a-z0-9])"
)

_STOP_WORDS = frozenset(ENGLISH_STOP_WORDS) | {
    "would", "could", "also", "really", "just", "like", "thing", "things",
    # Generic interview-question phrasing that says nothing about the topic.
    "tell", "describe", "explain", "give", "example", "time", "difference", "happens", "approach",
}


def _tokenize(text: str) -> List[str]:
    return _TOKEN_RE.findall(text.lower())


def _stem(token: str) -> str:
    """Very light suffix stripping so 'caching'/'cache' and 'tests'/'test' match."""
    for suffix in ("ing", "ed", "es", "s", "ly"):
        if len(token) > len(suffix) + 3 and token.endswith(suffix):
            token = token[: -len(suffix)]
            break
    if len(token) > 4 and token.endswith("e"):
        token = token[:-1]
    return token


def _content_terms(tokens: Iterable[str]) -> Counter:
    return Counter(_stem(t) for t in tokens if t not in _STOP_WORDS and len(t) > 2 and not t.isdigit())


def _cosine(a: Counter, b: Counter) -> float:
    if not a or not b:
        return 0.0
    dot = sum(a[k] * b[k] for k in a.keys() & b.keys())
    norm = math.sqrt(sum(v * v for v in a.values())) * math.sqrt(sum(v * v for v in b.values()))
    return float(dot / norm) if norm else 0.0


def _is_substantive(sentence_lower: str, question_terms: Counter) -> bool:
    """A sentence is substantive if it is on-topic, technical, quantified or part of a STAR story."""
    if question_terms and question_terms.keys() & _content_terms(_tokenize(sentence_lower)).keys():
        return True
    if _TECH_RE.search(sentence_lower) or _NUMBER_RE.search(sentence_lower):
        return True
    return any(p.search(sentence_lower) for p in _STAR_PATTERNS)


def _message_field(msg: Any, key: str) -> Any:
    if isinstance(msg, dict):
        return msg.get(key)
    return getattr(msg, key, None)


def normalize_messages(messages: Any) -> List[Dict[str, str]]:
    """
    Accepts the stored transcript in any shape the app has produced and returns
    a clean ``[{role, text}]`` list:

      * a plain list of messages (what /submit receives),
      * the stored dict ``{"messages": [...], "evaluation": {...}}``,
      * pydantic ``ChatMessage`` objects,
      * ``None`` / malformed values (-> empty list).
    """
    if isinstance(messages, dict):
        messages = messages.get("messages")
    if not isinstance(messages, (list, tuple)):
        return []

    cleaned = []
    for msg in list(messages)[:MAX_MESSAGES]:
        role = _message_field(msg, "role")
        text = _message_field(msg, "text")
        if not isinstance(role, str) or not isinstance(text, str):
            continue
        cleaned.append({"role": role.strip().lower(), "text": text[:MAX_MESSAGE_CHARS]})
    return cleaned


def pair_questions_and_answers(messages: Sequence[Dict[str, str]]) -> Tuple[List[Tuple[str, str]], int]:
    """
    Pairs each candidate answer with the interviewer message right before it.

    Returns ``(pairs, answered_turns)``. Consecutive candidate messages are
    merged into a single answer. Interviewer turns that never received an
    answer (including the closing "Thank you, that concludes..." message) do
    not produce a pair; unanswered questions are accounted for by comparing
    against the session's configured ``question_count``.
    """
    pairs: List[Tuple[str, str]] = []
    last_question = ""
    prev_role: Optional[str] = None
    for msg in messages:
        role = msg["role"]
        if role == "interviewer":
            last_question = msg["text"]
        elif role == "candidate":
            if prev_role == "candidate" and pairs:
                question, answer = pairs[-1]
                pairs[-1] = (question, f"{answer} {msg['text']}")
            else:
                pairs.append((last_question, msg["text"]))
        else:
            continue
        prev_role = role
    return pairs, len(pairs)


def extract_features(
    messages: Any,
    interview_type: Optional[str] = None,
    difficulty: Optional[str] = None,
    question_count: Optional[int] = None,
) -> Dict[str, float]:
    """Computes the ordered feature dictionary for one transcript."""
    msgs = normalize_messages(messages)
    pairs, answered_turns = pair_questions_and_answers(msgs)

    expected_questions = int(question_count) if isinstance(question_count, (int, float)) and question_count > 0 else 0
    questions_asked = max(expected_questions, answered_turns, 1)

    word_counts: List[int] = []
    sentence_lengths: List[float] = []
    all_tokens: List[str] = []
    relevance_scores: List[float] = []
    coverage_scores: List[float] = []
    star_scores: List[float] = []
    total_sentences = 0
    substantive_sentences = 0
    trigrams: List[Tuple[str, str, str]] = []
    filler_hits = 0
    tech_hits = 0
    non_answers = 0
    quantified = 0

    for question, answer in pairs:
        lower = answer.lower()
        tokens = _tokenize(lower)
        n_words = len(tokens)
        all_tokens.extend(tokens)

        sentences = [s for s in _SENTENCE_SPLIT_RE.split(answer) if _tokenize(s)]
        if sentences:
            sentence_lengths.append(min(n_words / len(sentences), SENTENCE_WORDS_CAP))

        question_terms = _content_terms(_tokenize(question))
        answer_terms = _content_terms(tokens)
        if question_terms:
            coverage_scores.append(len(question_terms.keys() & answer_terms.keys()) / len(question_terms))
        substantive = [sentence for sentence in sentences if _is_substantive(sentence.lower(), question_terms)]
        answer_substantive = len(substantive)
        total_sentences += len(sentences)
        substantive_sentences += answer_substantive
        # Depth counts only words in substantive sentences: vague padding adds nothing.
        word_counts.append(sum(len(_tokenize(sentence)) for sentence in substantive))

        # A non-answer is a skip / "don't know" OR an answer with no substantive
        # sentence at all, however long. This stops "I'm not sure" + padding
        # from counting as an answered question.
        if (
            n_words < 3
            or (n_words <= NON_ANSWER_MAX_WORDS and _NON_ANSWER_RE.search(lower))
            or answer_substantive == 0
        ):
            non_answers += 1
        trigrams.extend(zip(tokens, tokens[1:], tokens[2:]))

        filler_hits += len(_FILLER_RE.findall(lower))
        tech_hits += len(_TECH_RE.findall(lower))
        if _NUMBER_RE.search(lower):
            quantified += 1

        relevance_scores.append(_cosine(question_terms, answer_terms))
        star_scores.append(sum(1 for p in _STAR_PATTERNS if p.search(lower)) / len(_STAR_PATTERNS))

    n_answers = len(pairs)
    total_words = len(all_tokens)
    substantive_answers = n_answers - non_answers

    itype = (interview_type or "").strip().lower()
    features = {
        "answer_rate": min(substantive_answers / questions_asked, 1.0) if n_answers else 0.0,
        "avg_answer_words": float(np.mean(np.minimum(word_counts, ANSWER_WORDS_CAP))) if word_counts else 0.0,
        "short_answer_ratio": (sum(1 for w in word_counts if w < SHORT_ANSWER_WORDS) / n_answers) if n_answers else 1.0,
        "non_answer_ratio": (non_answers / n_answers) if n_answers else 1.0,
        # Guiraud's index (unique / sqrt(total)) is far less length-biased than a raw type-token ratio.
        "lexical_diversity": (len(set(all_tokens)) / math.sqrt(total_words)) if total_words else 0.0,
        "avg_sentence_words": float(np.mean(sentence_lengths)) if sentence_lengths else 0.0,
        "filler_rate": (filler_hits / total_words * 100.0) if total_words else 0.0,
        # Share of word trigrams that repeat an earlier trigram (copy-paste / circular padding).
        "repetition_rate": (1.0 - len(set(trigrams)) / len(trigrams)) if trigrams else 0.0,
        # Cosine similarity naturally dilutes as off-topic padding is added.
        "question_relevance": float(np.mean(relevance_scores)) if relevance_scores else 0.0,
        # Share of the question's key terms that the answer actually addresses.
        "question_coverage": float(np.mean(coverage_scores)) if coverage_scores else 0.0,
        # Share of sentences carrying substance (on-topic, technical, quantified or STAR content).
        "substantive_ratio": (substantive_sentences / total_sentences) if total_sentences else 0.0,
        "technical_term_density": (tech_hits / total_words * 100.0) if total_words else 0.0,
        "star_structure": float(np.mean(star_scores)) if star_scores else 0.0,
        "quantification_rate": (quantified / n_answers) if n_answers else 0.0,
        "difficulty_level": DIFFICULTY_LEVELS.get((difficulty or "").strip().lower(), 1.0),
        "type_technical": 1.0 if itype == "technical" else 0.0,
        "type_behavioral": 1.0 if itype == "behavioral" else 0.0,
        "type_mixed": 1.0 if itype not in ("technical", "behavioral") else 0.0,
        "question_count": float(questions_asked),
    }
    return {name: float(features[name]) for name in FEATURE_NAMES}


def to_vector(features: Dict[str, float]) -> np.ndarray:
    """Returns the features as a ``(1, n_features)`` array in model order."""
    return np.array([[float(features[name]) for name in FEATURE_NAMES]], dtype=float)
