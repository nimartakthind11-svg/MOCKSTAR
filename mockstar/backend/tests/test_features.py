import math

import pytest

from app.ml.performance.features import (
    FEATURE_NAMES,
    MAX_MESSAGE_CHARS,
    extract_features,
    normalize_messages,
    pair_questions_and_answers,
    to_vector,
)
from conftest import STRONG_TRANSCRIPT, WEAK_TRANSCRIPT


def test_feature_vector_has_fixed_order_and_length():
    feats = extract_features(STRONG_TRANSCRIPT, "mixed", "medium", 2)
    assert tuple(feats.keys()) == FEATURE_NAMES
    vec = to_vector(feats)
    assert vec.shape == (1, len(FEATURE_NAMES))
    assert all(math.isfinite(v) for v in vec[0])


def test_no_score_is_a_feature():
    assert not any("score" in name for name in FEATURE_NAMES)


@pytest.mark.parametrize("transcript", [None, [], {}, {"messages": None}, "garbage", 42])
def test_empty_or_malformed_transcripts_are_safe(transcript):
    feats = extract_features(transcript)
    assert feats["answer_rate"] == 0.0
    assert feats["avg_answer_words"] == 0.0
    assert feats["non_answer_ratio"] == 1.0
    assert all(math.isfinite(v) for v in feats.values())


def test_accepts_stored_dict_shape_and_skips_bad_messages():
    stored = {
        "messages": [
            {"role": "interviewer", "text": "Q1?"},
            {"role": "candidate", "text": None},  # malformed -> skipped
            {"text": "no role"},                  # malformed -> skipped
            {"role": "Candidate", "text": "A real answer about caching and latency."},
        ],
        "evaluation": {"feedback": "x"},
    }
    msgs = normalize_messages(stored)
    assert [m["role"] for m in msgs] == ["interviewer", "candidate"]
    assert extract_features(stored)["avg_answer_words"] == 7


def test_pairs_answers_with_preceding_question_and_merges_consecutive_answers():
    msgs = normalize_messages(
        [
            {"role": "interviewer", "text": "Q1"},
            {"role": "candidate", "text": "part one"},
            {"role": "candidate", "text": "part two"},
            {"role": "interviewer", "text": "Q2"},
            {"role": "candidate", "text": "answer two"},
            {"role": "interviewer", "text": "Thank you, that concludes our interview session."},
        ]
    )
    pairs, answered = pair_questions_and_answers(msgs)
    assert pairs == [("Q1", "part one part two"), ("Q2", "answer two")]
    assert answered == 2


def test_early_ending_lowers_answer_rate():
    full = extract_features(STRONG_TRANSCRIPT, question_count=2)
    ended_early = extract_features(STRONG_TRANSCRIPT, question_count=8)
    assert full["answer_rate"] == 1.0
    assert ended_early["answer_rate"] == pytest.approx(2 / 8)


def test_non_answers_detected():
    feats = extract_features(WEAK_TRANSCRIPT, question_count=2)
    assert feats["non_answer_ratio"] == 0.5
    assert feats["answer_rate"] == 0.5
    assert feats["short_answer_ratio"] == 1.0


def test_strong_transcript_scores_higher_on_quality_signals():
    strong = extract_features(STRONG_TRANSCRIPT, "mixed", "medium", 2)
    weak = extract_features(WEAK_TRANSCRIPT, "mixed", "medium", 2)
    for name in ("answer_rate", "avg_answer_words", "question_relevance", "question_coverage", "substantive_ratio",
                 "technical_term_density", "star_structure", "quantification_rate", "lexical_diversity"):
        assert strong[name] > weak[name], name
    assert weak["filler_rate"] > strong["filler_rate"]


def test_star_structure_detects_all_components():
    answer = ("During my internship our project slipped. My task was to fix the release plan. "
              "I organized daily check-ins. As a result we delivered on time.")
    feats = extract_features([{"role": "interviewer", "text": "Tell me about a deadline."},
                              {"role": "candidate", "text": answer}])
    assert feats["star_structure"] == 1.0


def test_interview_config_encoding():
    tech_hard = extract_features(STRONG_TRANSCRIPT, "technical", "hard", 2)
    assert (tech_hard["type_technical"], tech_hard["type_behavioral"], tech_hard["type_mixed"]) == (1.0, 0.0, 0.0)
    assert tech_hard["difficulty_level"] == 2.0
    unknown = extract_features(STRONG_TRANSCRIPT, None, None, None)
    assert unknown["type_mixed"] == 1.0 and unknown["difficulty_level"] == 1.0


def test_oversized_input_is_truncated():
    huge = [{"role": "interviewer", "text": "Q?"}, {"role": "candidate", "text": "word " * 50_000}]
    feats = extract_features(huge)
    assert feats["avg_answer_words"] <= MAX_MESSAGE_CHARS / 2 + 1


def test_extraction_is_deterministic():
    assert extract_features(STRONG_TRANSCRIPT, "mixed", "hard", 2) == extract_features(STRONG_TRANSCRIPT, "mixed", "hard", 2)


# ---------------------------------------------------------- schema v2 features
VAGUE = ("I think that in general it really depends on a lot of different things and you have to look "
         "at the overall picture. There are many different ways people approach this kind of thing. ")
INDEX_Q = "How does indexing improve database query performance?"


def _one(answer, question=INDEX_Q):
    return extract_features([{"role": "interviewer", "text": question}, {"role": "candidate", "text": answer}],
                            "technical", "medium", 1)


def test_answer_depth_is_capped():
    specific = "The database index avoids a full table scan for this query. " * 40  # ~440 substantive words
    assert _one(specific)["avg_answer_words"] == 150


def test_vague_padding_adds_no_depth_and_lowers_quality_signals():
    core = "An index lets the database find rows for a query without scanning the whole table."
    base, padded = _one(core), _one(core + " " + VAGUE * 4)
    assert padded["avg_answer_words"] == base["avg_answer_words"]        # padding earns no depth
    assert padded["short_answer_ratio"] == base["short_answer_ratio"]
    assert padded["substantive_ratio"] < base["substantive_ratio"]
    assert padded["question_relevance"] < base["question_relevance"]     # cosine dilutes


def test_content_free_answer_counts_as_non_answer_however_long():
    feats = _one(VAGUE * 5)
    assert feats["non_answer_ratio"] == 1.0 and feats["answer_rate"] == 0.0
    padded_skip = _one("I'm not sure. " + VAGUE * 3)
    assert padded_skip["non_answer_ratio"] == 1.0  # "don't know" + rambling is still not an answer


def test_repetition_rate():
    sentence = "An index lets the database skip a full scan for this query. "
    assert _one(sentence)["repetition_rate"] == 0.0
    assert _one(sentence * 4)["repetition_rate"] > 0.6


def test_question_coverage():
    on_topic = _one("Indexing improves query performance because the database avoids scanning every row.")
    off_topic = _one("I really enjoy working with teams and learning new frameworks every week.")
    assert on_topic["question_coverage"] > 0.5 > off_topic["question_coverage"]


def test_substantive_ratio():
    assert _one("It depends. It is important in general.")["substantive_ratio"] == 0.0
    assert _one("Use a B-tree index on user_id. It cut latency by 40 percent.")["substantive_ratio"] == 1.0
