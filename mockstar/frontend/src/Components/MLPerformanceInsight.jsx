import React, { useEffect, useState } from "react";
import { performanceApi } from "../utils/api";

/**
 * MLPerformanceInsight — supplementary, explainable performance tier from the
 * backend Random Forest classifier (see backend/app/ml/performance).
 *
 * Renders nothing when no classification is available (e.g. the AI evaluation
 * failed), so the existing report is unchanged in that case.
 *
 * When the backend had to fall back to its rule-based estimate, the card is
 * explicitly titled and badged as rule-based and shows no ML confidence or
 * probabilities, so a fallback is never presented as an ML prediction.
 */

const v = (n) => `var(${n})`;

// Same colour bands as the score ring in PerformanceReport (>= 80 / >= 60 / below).
const TIER_COLORS = {
  Strong: "#3a8f5e",
  Competent: "#C17D2B",
  "Needs Improvement": "#B84040",
};
const TIER_ORDER = ["Strong", "Competent", "Needs Improvement"];

const labelStyle = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: "0.7rem",
  color: v("--text-muted"),
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  margin: "0 0 8px",
};

const pct = (x) => `${Math.round((x || 0) * 100)}%`;

const FactorList = ({ title, factors, color, symbol }) => {
  if (!factors.length) return null;
  return (
    <div style={{ flex: "1 1 240px", minWidth: 0 }}>
      <p style={labelStyle}>{title}</p>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {factors.map((f) => (
          <li key={f.feature} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <span aria-hidden="true" style={{ color, fontSize: "0.75rem", lineHeight: "1.4rem", flexShrink: 0 }}>{symbol}</span>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: "0.9rem", fontWeight: 600, color: v("--text-primary") }}>{f.label}</p>
              <p style={{ margin: "2px 0 0", fontSize: "0.85rem", color: v("--text-muted"), lineHeight: 1.5 }}>{f.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

const MLPerformanceInsight = ({ classification, sessionId }) => {
  const [data, setData] = useState(classification || null);

  // Older sessions (or a report that came back without the key) can still be
  // classified on demand. Any error simply hides the card.
  useEffect(() => {
    if (classification) {
      setData(classification);
      return undefined;
    }
    if (!sessionId) return undefined;
    let cancelled = false;
    performanceApi
      .getSessionClassification(sessionId)
      .then((res) => { if (!cancelled) setData(res); })
      .catch(() => { if (!cancelled) setData(null); });
    return () => { cancelled = true; };
  }, [classification, sessionId]);

  if (!data || !data.tier) return null;

  const tierColor = TIER_COLORS[data.tier] || v("--accent");
  // Only an explicit ML result with probabilities is presented as ML. Anything
  // else (rule-based fallback, or an unexpected shape) is shown as rule-based.
  const isModel =
    data.source === "model" &&
    data.prediction_method !== "rule_based" &&
    data.is_ml_prediction !== false &&
    !!data.probabilities;
  const allSetupFactors = isModel ? data.setup_factors || [] : [];
  const setupFactors = allSetupFactors.filter((f) => f.effect === "raised" || f.effect === "lowered");
  const factors = data.key_factors || [];
  const helped = factors.filter((f) => f.effect === "helped").slice(0, 3);
  const hurt = factors.filter((f) => f.effect === "hurt").slice(0, 3);

  return (
    <section
      className="pr-fade-up print-clean"
      aria-labelledby="ml-insight-title"
      style={{
        animationDelay: "0.18s", background: v("--bg-card"), border: `1px solid ${v("--border")}`,
        borderRadius: 24, padding: "clamp(20px, 4vw, 32px)", boxShadow: v("--shadow-sm"),
        display: "flex", flexDirection: "column", gap: 24,
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 id="ml-insight-title" style={{ fontFamily: "'Fraunces', serif", fontSize: "1.4rem", fontWeight: 600, color: v("--text-primary"), margin: 0, letterSpacing: "-0.01em" }}>
            {isModel ? "ML Performance Tier" : "Rule-Based Performance Estimate"}
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: "0.85rem", color: v("--text-muted") }}>
            {isModel
              ? "An independent classification of your answer patterns, separate from the AI score."
              : "The ML model is unavailable, so this is a fixed rule-based estimate, not a machine-learning prediction."}
          </p>
        </div>
        <span className="ms-badge" title={data.disclaimer}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: v("--accent"), display: "inline-block" }} />
          {isModel ? "Experimental ML" : "Rule-based · not ML"}
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 24 }}>
        {/* Tier */}
        <div>
          <p style={labelStyle}>{isModel ? "Predicted tier" : "Estimated tier"}</p>
          <p style={{ fontFamily: "'Fraunces', serif", fontSize: "2rem", fontWeight: 600, color: tierColor, margin: 0, lineHeight: 1.1 }}>
            {data.tier}
          </p>
          <p style={{ margin: "8px 0 0", fontSize: "0.85rem", color: v("--text-muted") }}>
            {isModel ? `${pct(data.confidence)} model confidence` : "No ML confidence: rule-based estimate"}
          </p>
          {data.reference_tier && (
            <p style={{ margin: "6px 0 0", fontSize: "0.85rem", color: v("--text-muted") }}>
              AI score band: <strong style={{ color: TIER_COLORS[data.reference_tier] }}>{data.reference_tier}</strong>
              {" · "}
              {data.agrees_with_reference ? "agrees" : "differs"}
            </p>
          )}
        </div>

        {/* Probability breakdown */}
        {isModel && (
          <div>
            <p style={labelStyle}>Probability by tier</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {TIER_ORDER.map((tier) => {
                const p = data.probabilities[tier] || 0;
                return (
                  <div key={tier}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", color: v("--text-secondary"), marginBottom: 4 }}>
                      <span>{tier}</span>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{pct(p)}</span>
                    </div>
                    <div
                      role="meter"
                      aria-label={`${tier} probability`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(p * 100)}
                      style={{ height: 8, borderRadius: 999, background: v("--bg-subtle"), overflow: "hidden" }}
                    >
                      <div style={{ width: pct(p), height: "100%", borderRadius: 999, background: TIER_COLORS[tier], transition: "width 0.8s ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Key factors */}
      {(helped.length > 0 || hurt.length > 0) && (
        <>
          <div style={{ height: 1, background: v("--border") }} />
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            <FactorList title="What helped" factors={helped} color={TIER_COLORS.Strong} symbol="▲" />
            <FactorList title="What held you back" factors={hurt} color={TIER_COLORS["Needs Improvement"]} symbol="▼" />
          </div>
        </>
      )}

      {/* Interview setup (ML only): not the candidate's doing, so shown separately from
          what helped / held back. Effects under 1% are reported as no meaningful effect. */}
      {allSetupFactors.length > 0 && (
        <div>
          <p style={labelStyle}>Interview setup</p>
          <p style={{ margin: 0, fontSize: "0.85rem", color: v("--text-muted"), lineHeight: 1.6 }}>
            {setupFactors.length > 0
              ? setupFactors.map((f, i) => (
                  <span key={f.feature}>
                    {i > 0 && " · "}
                    {f.description} slightly {f.effect} the estimate
                  </span>
                ))
              : "Difficulty, interview type and number of questions had no meaningful effect on this estimate."}
          </p>
        </div>
      )}

      {/* Disclosure */}
      <p style={{ margin: 0, fontSize: "0.75rem", color: v("--text-faint"), lineHeight: 1.6 }}>
        {data.disclaimer}
      </p>
    </section>
  );
};

export default MLPerformanceInsight;
