import React, { useState, useRef } from "react";
import { feedbackApi } from "../utils/api";

export const FEEDBACK_CATEGORIES = [
  "General Feedback",
  "Interview Experience",
  "Technical Issue",
  "Feature Request",
  "UI/UX Suggestion",
  "Other",
];

const RATING_LABELS = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

const MIN_MESSAGE_LENGTH = 10;
const MAX_MESSAGE_LENGTH = 2000;

const StarIcon = ({ filled }) => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill={filled ? "var(--accent)" : "none"}
    stroke={filled ? "var(--accent)" : "var(--text-muted)"}
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ transition: "all 0.15s ease" }}
    aria-hidden="true"
  >
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

const FeedbackForm = () => {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState("");

  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState(null);

  // Ref guard prevents accidental duplicate submissions before state updates
  const submitLockRef = useRef(false);

  const validate = () => {
    const errors = {};
    if (!rating || rating < 1 || rating > 5) {
      errors.rating = "Please select a star rating between 1 and 5.";
    }
    if (!category || !FEEDBACK_CATEGORIES.includes(category)) {
      errors.category = "Please select a valid feedback category.";
    }
    const trimmed = message.trim();
    if (!trimmed) {
      errors.message = "Please enter your feedback message.";
    } else if (trimmed.length < MIN_MESSAGE_LENGTH) {
      errors.message = `Message must be at least ${MIN_MESSAGE_LENGTH} characters (currently ${trimmed.length}).`;
    } else if (trimmed.length > MAX_MESSAGE_LENGTH) {
      errors.message = `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`;
    }
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;

    setApiError("");
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const saved = await feedbackApi.submit({
        rating,
        category,
        message: message.trim(),
      });
      setSubmittedData(saved);
      // Reset form after successful submission
      setRating(0);
      setHoverRating(0);
      setCategory("");
      setMessage("");
      setFieldErrors({});
    } catch (err) {
      // Preserve entered feedback on failure
      setApiError(err.message || "Could not submit feedback. Please try again.");
    } finally {
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  const activeRating = hoverRating || rating;
  const trimmedLength = message.trim().length;

  if (submittedData) {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: 20,
          padding: "36px 28px",
          textAlign: "center",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: "rgba(58, 143, 94, 0.14)",
            color: "#3a8f5e",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px",
          }}
        >
          <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
            <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <h3
          style={{
            fontFamily: "'Fraunces', serif",
            fontSize: 22,
            fontWeight: 600,
            color: "var(--text-primary)",
            margin: "0 0 8px",
          }}
        >
          Thank you for your feedback!
        </h3>
        <p
          style={{
            fontSize: 14,
            color: "var(--text-secondary)",
            lineHeight: 1.6,
            margin: "0 0 20px",
          }}
        >
          Your {submittedData.rating}-star <strong>{submittedData.category}</strong> submission has been recorded. We read every note to make Mockstar better.
        </p>

        <button
          type="button"
          onClick={() => setSubmittedData(null)}
          style={{
            padding: "10px 22px",
            borderRadius: 10,
            border: "1.5px solid var(--border-strong)",
            background: "var(--bg-subtle)",
            color: "var(--text-primary)",
            fontSize: 13,
            fontWeight: 600,
            fontFamily: "'Inter', sans-serif",
            cursor: "pointer",
            transition: "all 0.2s ease",
          }}
        >
          Submit another response
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: 20,
        padding: "28px",
        boxShadow: "var(--shadow-sm)",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      <div>
        <span
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--accent)",
          }}
        >
          Share Feedback
        </span>
        <h2
          style={{
            fontFamily: "'Fraunces', serif",
            fontSize: 24,
            fontWeight: 600,
            color: "var(--text-primary)",
            margin: "6px 0 4px",
          }}
        >
          Help us improve Mockstar
        </h2>
        <p style={{ fontSize: 13.5, color: "var(--text-muted)", margin: 0, lineHeight: 1.5 }}>
          Tell us about your interview practice experience, report a bug, or suggest a new feature.
        </p>
      </div>

      {/* Rating */}
      <div>
        <label
          style={{
            display: "block",
            fontSize: 13,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 8,
            fontFamily: "'Inter', sans-serif",
          }}
        >
          Overall Rating <span style={{ color: "var(--accent)" }}>*</span>
        </label>
        <div
          role="radiogroup"
          aria-label="Rating from 1 to 5 stars"
          style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const isSelected = rating === star;
            const isFilled = star <= activeRating;
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${star} star${star > 1 ? "s" : ""} — ${RATING_LABELS[star]}`}
                onClick={() => {
                  setRating(star);
                  if (fieldErrors.rating) setFieldErrors((prev) => ({ ...prev, rating: undefined }));
                }}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                style={{
                  background: isSelected ? "var(--accent-soft)" : "transparent",
                  border: `1.5px solid ${isSelected ? "var(--accent)" : "var(--border)"}`,
                  borderRadius: 12,
                  padding: "8px 10px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "all 0.15s ease",
                  transform: hoverRating === star ? "scale(1.06)" : "scale(1)",
                }}
              >
                <StarIcon filled={isFilled} />
              </button>
            );
          })}
          {activeRating > 0 && (
            <span
              style={{
                marginLeft: 6,
                fontSize: 13,
                fontWeight: 600,
                color: "var(--accent)",
                fontFamily: "'Inter', sans-serif",
              }}
            >
              {activeRating}/5 · {RATING_LABELS[activeRating]}
            </span>
          )}
        </div>
        {fieldErrors.rating && (
          <p role="alert" style={{ color: "var(--danger)", fontSize: 12, margin: "6px 0 0", fontFamily: "'Inter', sans-serif" }}>
            {fieldErrors.rating}
          </p>
        )}
      </div>

      {/* Category */}
      <div>
        <label
          htmlFor="feedback-category"
          style={{
            display: "block",
            fontSize: 13,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 8,
            fontFamily: "'Inter', sans-serif",
          }}
        >
          Feedback Category <span style={{ color: "var(--accent)" }}>*</span>
        </label>
        <select
          id="feedback-category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            if (fieldErrors.category) setFieldErrors((prev) => ({ ...prev, category: undefined }));
          }}
          aria-invalid={!!fieldErrors.category}
          style={{
            width: "100%",
            padding: "11px 14px",
            borderRadius: 12,
            border: `1.5px solid ${fieldErrors.category ? "var(--danger)" : "var(--border-strong)"}`,
            background: "var(--bg-input)",
            color: category ? "var(--text-primary)" : "var(--text-muted)",
            fontSize: 14,
            fontFamily: "'Inter', sans-serif",
            outline: "none",
            cursor: "pointer",
          }}
        >
          <option value="">Select a category...</option>
          {FEEDBACK_CATEGORIES.map((cat) => (
            <option key={cat} value={cat} style={{ color: "var(--text-primary)", background: "var(--bg-input)" }}>
              {cat}
            </option>
          ))}
        </select>
        {fieldErrors.category && (
          <p role="alert" style={{ color: "var(--danger)", fontSize: 12, margin: "6px 0 0", fontFamily: "'Inter', sans-serif" }}>
            {fieldErrors.category}
          </p>
        )}
      </div>

      {/* Message */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <label
            htmlFor="feedback-message"
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "var(--text-primary)",
              fontFamily: "'Inter', sans-serif",
            }}
          >
            Your Message <span style={{ color: "var(--accent)" }}>*</span>
          </label>
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              color: trimmedLength > MAX_MESSAGE_LENGTH ? "var(--danger)" : "var(--text-muted)",
            }}
          >
            {trimmedLength} / {MAX_MESSAGE_LENGTH}
          </span>
        </div>
        <textarea
          id="feedback-message"
          rows={5}
          value={message}
          maxLength={MAX_MESSAGE_LENGTH + 50}
          onChange={(e) => {
            setMessage(e.target.value);
            if (fieldErrors.message) setFieldErrors((prev) => ({ ...prev, message: undefined }));
          }}
          placeholder="Share what worked well, what felt confusing, or any issues you ran into (min. 10 characters)..."
          aria-invalid={!!fieldErrors.message}
          style={{
            width: "100%",
            padding: "12px 14px",
            borderRadius: 12,
            border: `1.5px solid ${fieldErrors.message ? "var(--danger)" : "var(--border-strong)"}`,
            background: "var(--bg-input)",
            color: "var(--text-primary)",
            fontSize: 14,
            fontFamily: "'Inter', sans-serif",
            lineHeight: 1.55,
            resize: "vertical",
            outline: "none",
            boxSizing: "border-box",
          }}
        />
        {fieldErrors.message && (
          <p role="alert" style={{ color: "var(--danger)", fontSize: 12, margin: "6px 0 0", fontFamily: "'Inter', sans-serif" }}>
            {fieldErrors.message}
          </p>
        )}
      </div>

      {apiError && (
        <div
          role="alert"
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            background: "rgba(172, 15, 15, 0.08)",
            border: "1px solid rgba(172, 15, 15, 0.25)",
            color: "var(--danger)",
            fontSize: 13,
            fontFamily: "'Inter', sans-serif",
          }}
        >
          {apiError}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        style={{
          padding: "12px 24px",
          borderRadius: 12,
          border: "none",
          background: isSubmitting ? "var(--border-strong)" : "var(--accent)",
          color: "#F8F5F2",
          fontSize: 14,
          fontWeight: 600,
          fontFamily: "'Inter', sans-serif",
          cursor: isSubmitting ? "not-allowed" : "pointer",
          boxShadow: isSubmitting ? "none" : "0 4px 14px var(--accent-glow)",
          transition: "all 0.2s ease",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        {isSubmitting ? "Submitting Feedback..." : "Submit Feedback"}
      </button>
    </form>
  );
};

export default FeedbackForm;
