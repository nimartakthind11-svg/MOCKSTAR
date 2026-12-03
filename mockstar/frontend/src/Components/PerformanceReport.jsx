import React, { useEffect, useRef, useState } from "react";
import MLPerformanceInsight from "./MLPerformanceInsight";
import { downloadReportAsHtml, downloadReportAsText } from "../utils/reportExport";

const injectStyles = () => {
  if (document.getElementById("pr-styles")) return;
  const s = document.createElement("style");
  s.id = "pr-styles";
  s.textContent = `
    @keyframes pr-fadeUp { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:translateY(0); } }
    @keyframes pr-ringFill { from { stroke-dashoffset:283; } to { stroke-dashoffset:var(--offset); } }
    .pr-fade-up { animation: pr-fadeUp 0.5s cubic-bezier(0.22,1,0.36,1) both; }
    .pr-ring { animation: pr-ringFill 1.5s cubic-bezier(0.34,1.56,0.64,1) 0.3s both; }
  `;
  document.head.appendChild(s);
};

const v = (n) => `var(${n})`;

const renderAnswerText = (text) => {
  if (!text) return null;
  const segments = String(text).split(/(```[a-zA-Z0-9_+-]*\n[\s\S]*?```)/g);
  return segments.map((seg, idx) => {
    const match = seg.match(/^```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```$/);
    if (match) {
      const lang = match[1] || "code";
      const codeBody = match[2];
      return (
        <div
          key={idx}
          style={{
            marginTop: 10,
            background: v("--bg-subtle"),
            border: `1px solid ${v("--border")}`,
            borderRadius: 12,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              padding: "6px 12px",
              borderBottom: `1px solid ${v("--border")}`,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: "0.7rem",
              fontWeight: 700,
              color: v("--accent"),
              textTransform: "uppercase",
            }}
          >
            {lang}
          </div>
          <pre
            style={{
              margin: 0,
              padding: "12px 14px",
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: "0.84rem",
              color: v("--text-primary"),
              overflowX: "auto",
              lineHeight: 1.55,
            }}
          >
            {codeBody}
          </pre>
        </div>
      );
    }
    if (!seg.trim()) return null;
    return (
      <p key={idx} style={{ fontSize: "0.95rem", color: v("--text-muted"), margin: 0, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
        {seg.trim()}
      </p>
    );
  });
};

const PerformanceReport = ({ report, onBackToDash, onRetry }) => {
  injectStyles();
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const downloadMenuRef = useRef(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    if (!downloadMenuOpen) return undefined;
    const handleClickOutside = (e) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target)) {
        setDownloadMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setDownloadMenuOpen(false);
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [downloadMenuOpen]);

  if (!report) return null;

  const hasScore = report.score != null;
  const score = hasScore ? report.score : 0;
  const scoreColor = !hasScore ? v("--text-muted") : score >= 80 ? "#3a8f5e" : score >= 60 ? "#C17D2B" : "#B84040";
  const hasIntegrity = typeof report.integrity === "number";
  const integrity = hasIntegrity ? report.integrity : null;
  const integrityColor = !hasIntegrity ? v("--text-muted") : integrity >= 90 ? "#3a8f5e" : integrity >= 70 ? "#C17D2B" : "#B84040";
  const integrityDetail = report.integrityDetail ?? { tabSwitchCount: 0, pasteCount: 0 };
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  const hasEvaluation = Boolean(
    report.feedback ||
    (report.strengths && report.strengths.length > 0) ||
    (report.weaknesses && report.weaknesses.length > 0)
  );
  const candidatePairs = Array.isArray(report.transcript)
    ? report.transcript
        .map((msg, idx) => (msg?.role === "candidate" ? { msg, questionMsg: report.transcript[idx - 1] } : null))
        .filter(Boolean)
    : [];

  return (
    <div style={{ minHeight: "100vh", background: v("--bg-primary"), display: "flex", flexDirection: "column" }}>

      {/* Nav */}
      <nav className="ms-glass no-print" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 40px", height: 64, borderBottom: `1px solid ${v("--border")}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 26, height: 26, borderRadius: "50%", background: "linear-gradient(135deg, var(--accent), var(--accent-light))", boxShadow: "0 0 10px var(--accent-glow)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M6 1L7.8 4.2L11 4.8L8.6 7.2L9.2 10.5L6 8.8L2.8 10.5L3.4 7.2L1 4.8L4.2 4.2L6 1Z" fill="white" /></svg>
          </div>
          <span style={{ fontFamily: "'Fraunces', serif", fontSize: 16, fontWeight: 600, color: v("--text-primary") }}>Mockstar</span>
        </div>
        <button
          onClick={onBackToDash}
          style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 500, color: v("--text-muted"), background: "none", border: "none", cursor: "pointer", transition: "color 0.2s" }}
          onMouseEnter={e => e.currentTarget.style.color = v("--accent")}
          onMouseLeave={e => e.currentTarget.style.color = v("--text-muted")}
        >
          <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>
          Back to Dashboard
        </button>
      </nav>

      <main style={{ flex: 1, padding: "48px 24px 80px", display: "flex", justifyContent: "center" }}>
        <div style={{ width: "100%", maxWidth: 860, display: "flex", flexDirection: "column", gap: 32 }}>

          {/* Header Row */}
          <div className="pr-fade-up" style={{ animationDelay: "0s", display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 24 }}>
            <div>
              <div className="ms-badge" style={{ marginBottom: 16 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: v("--accent"), display: "inline-block" }} />
                Session Report
              </div>
              <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: "clamp(2rem, 4vw, 2.8rem)", fontWeight: 600, color: v("--text-primary"), margin: "0 0 10px", lineHeight: 1.1, letterSpacing: "-0.02em" }}>
                Interview Results
              </h1>
              <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.85rem", color: v("--text-muted"), margin: 0 }}>
                {report.date} · {report.role}
              </p>
            </div>

            {/* Actions */}
            <div className="no-print" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <div ref={downloadMenuRef} style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setDownloadMenuOpen((open) => !open)}
                  aria-expanded={downloadMenuOpen}
                  aria-haspopup="menu"
                  style={{
                    display: "flex", alignItems: "center", gap: 8, padding: "10px 20px",
                    background: "transparent", color: v("--text-primary"), border: `1.5px solid ${v("--border-strong")}`, borderRadius: 999,
                    fontFamily: "'Inter', sans-serif", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s"
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = v("--accent"); e.currentTarget.style.color = v("--accent"); }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = v("--border-strong"); e.currentTarget.style.color = v("--text-primary"); }}
                >
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Download Report
                  <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                {downloadMenuOpen && (
                  <div
                    role="menu"
                    style={{
                      position: "absolute", right: 0, top: "calc(100% + 8px)", minWidth: 210, zIndex: 50,
                      background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 14,
                      boxShadow: v("--shadow-lg"), padding: 6, display: "flex", flexDirection: "column", gap: 2
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { downloadReportAsHtml(report); setDownloadMenuOpen(false); }}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                        padding: "9px 12px", borderRadius: 9, border: "none", background: "transparent",
                        color: v("--text-primary"), fontSize: "0.85rem", fontWeight: 500, cursor: "pointer", textAlign: "left"
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = v("--bg-subtle"); }}
                      onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
                    >
                      <span>Download HTML</span>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted") }}>.html</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { downloadReportAsText(report); setDownloadMenuOpen(false); }}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                        padding: "9px 12px", borderRadius: 9, border: "none", background: "transparent",
                        color: v("--text-primary"), fontSize: "0.85rem", fontWeight: 500, cursor: "pointer", textAlign: "left"
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = v("--bg-subtle"); }}
                      onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
                    >
                      <span>Download Text</span>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted") }}>.txt</span>
                    </button>
                    <div style={{ height: 1, background: v("--border"), margin: "4px 6px" }} />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setDownloadMenuOpen(false); window.print(); }}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                        padding: "9px 12px", borderRadius: 9, border: "none", background: "transparent",
                        color: v("--text-primary"), fontSize: "0.85rem", fontWeight: 500, cursor: "pointer", textAlign: "left"
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = v("--bg-subtle"); }}
                      onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
                    >
                      <span>Print / Save as PDF</span>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted") }}>PDF</span>
                    </button>
                  </div>
                )}
              </div>
              <button
                onClick={onRetry}
                style={{
                  display: "flex", alignItems: "center", gap: 8, padding: "10px 24px",
                  background: v("--accent"), color: "#F8F5F2", border: "none", borderRadius: 999,
                  fontFamily: "'Inter', sans-serif", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
                  boxShadow: "0 4px 16px var(--accent-glow)"
                }}
                onMouseEnter={e => { e.currentTarget.style.background = v("--accent-hover"); e.currentTarget.style.transform = "translateY(-1px)"; }}
                onMouseLeave={e => { e.currentTarget.style.background = v("--accent"); e.currentTarget.style.transform = "translateY(0)"; }}
              >
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><polyline points="3 3 3 8 8 8"/></svg>
                Try Again
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>

            {/* Score Card */}
            <div className="pr-fade-up print-clean" style={{ animationDelay: "0.1s", background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 24, padding: 32, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: v("--shadow-sm") }}>
              <div style={{ position: "relative", width: 140, height: 140, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="140" height="140" viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
                  <circle cx="50" cy="50" r={radius} fill="none" stroke={v("--border")} strokeWidth="6" />
                  {hasScore && (
                    <circle
                      className="pr-ring"
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="none"
                      stroke={scoreColor}
                      strokeWidth="6"
                      strokeDasharray={circumference}
                      style={{ "--offset": offset, strokeLinecap: "round" }}
                    />
                  )}
                </svg>
                <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ fontFamily: "'Fraunces', serif", fontSize: "2.8rem", fontWeight: 600, color: scoreColor, lineHeight: 1 }}>{hasScore ? score : "—"}</span>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), textTransform: "uppercase", letterSpacing: "0.1em" }}>Score</span>
                </div>
              </div>
              <p style={{ marginTop: 24, fontSize: "1rem", fontWeight: 600, color: v("--text-primary"), textAlign: "center" }}>
                {!hasScore
                  ? "Session not yet evaluated."
                  : score >= 80
                  ? "Excellent performance!"
                  : score >= 60
                  ? "Good effort, keep practicing."
                  : "Needs improvement."}
              </p>
            </div>

            {/* Details Card */}
            <div className="pr-fade-up print-clean" style={{ animationDelay: "0.15s", background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 24, padding: 32, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20, boxShadow: v("--shadow-sm") }}>
              <div>
                <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 6px" }}>Interview Type</p>
                <p style={{ fontSize: "1.1rem", fontWeight: 600, color: v("--text-primary"), margin: 0, textTransform: "capitalize" }}>{report.type || "—"}</p>
              </div>
              <div style={{ height: 1, background: v("--border") }} />
              <div>
                <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 6px" }}>Difficulty</p>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", background: v("--accent-soft"), borderRadius: 999 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: v("--accent") }} />
                  <span style={{ fontSize: "0.85rem", fontWeight: 600, color: v("--accent"), textTransform: "capitalize" }}>{report.difficulty || "—"}</span>
                </div>
              </div>
              <div style={{ height: 1, background: v("--border") }} />
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                <div>
                  <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 6px" }}>Questions</p>
                  <p style={{ fontSize: "1.1rem", fontWeight: 600, color: v("--text-primary"), margin: 0 }}>{report.questionsCount ?? "—"}</p>
                </div>
                <div>
                  <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 6px" }}>Integrity</p>
                  <p style={{ fontSize: "1.1rem", fontWeight: 600, color: integrityColor, margin: 0 }}>{hasIntegrity ? `${integrity}%` : "Not recorded"}</p>
                  {hasIntegrity && (integrityDetail.tabSwitchCount > 0 || integrityDetail.pasteCount > 0) && (
                    <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.65rem", color: v("--text-faint"), margin: "4px 0 0" }}>
                      {integrityDetail.tabSwitchCount > 0 && `${integrityDetail.tabSwitchCount} tab switch${integrityDetail.tabSwitchCount === 1 ? "" : "es"}`}
                      {integrityDetail.tabSwitchCount > 0 && integrityDetail.pasteCount > 0 && " · "}
                      {integrityDetail.pasteCount > 0 && `${integrityDetail.pasteCount} paste${integrityDetail.pasteCount === 1 ? "" : "s"}`}
                    </p>
                  )}
                </div>
              </div>
              {report.focusAreas && report.focusAreas.length > 0 && (
                <>
                  <div style={{ height: 1, background: v("--border") }} />
                  <div>
                    <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 8px" }}>Focus Areas</p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {report.focusAreas.map((area) => (
                        <span
                          key={area}
                          style={{
                            fontSize: "0.78rem",
                            padding: "4px 10px",
                            borderRadius: 999,
                            background: "var(--bg-subtle)",
                            color: "var(--text-secondary)",
                            border: "1px solid var(--border)",
                          }}
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

          </div>

          {/* AI Evaluation Feedback */}
          {hasEvaluation && (
            <section className="pr-fade-up print-clean" style={{ animationDelay: "0.17s", background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 24, padding: "clamp(20px, 4vw, 32px)", boxShadow: v("--shadow-sm"), display: "flex", flexDirection: "column", gap: 20 }}>
              <div>
                <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--accent"), textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 6px", fontWeight: 700 }}>AI Evaluation</p>
                <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: "1.4rem", fontWeight: 600, color: v("--text-primary"), margin: 0, letterSpacing: "-0.01em" }}>
                  Feedback &amp; Takeaways
                </h2>
              </div>

              {report.feedback && (
                <p style={{ margin: 0, fontSize: "0.98rem", color: v("--text-secondary"), lineHeight: 1.65 }}>
                  {report.feedback}
                </p>
              )}

              {(report.strengths?.length > 0 || report.weaknesses?.length > 0) && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
                  {report.strengths?.length > 0 && (
                    <div style={{ background: v("--bg-subtle"), border: `1px solid ${v("--border")}`, borderRadius: 16, padding: 18 }}>
                      <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: "#3a8f5e", textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 10px", fontWeight: 700 }}>Strengths</p>
                      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, color: v("--text-primary"), fontSize: "0.9rem", lineHeight: 1.55 }}>
                        {report.strengths.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {report.weaknesses?.length > 0 && (
                    <div style={{ background: v("--bg-subtle"), border: `1px solid ${v("--border")}`, borderRadius: 16, padding: 18 }}>
                      <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: "#C17D2B", textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 10px", fontWeight: 700 }}>Areas for Improvement</p>
                      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, color: v("--text-primary"), fontSize: "0.9rem", lineHeight: 1.55 }}>
                        {report.weaknesses.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Coding & SQL Breakdown (for coding sessions) */}
          {Array.isArray(report.codingSummary) && report.codingSummary.length > 0 && (
            <section className="pr-fade-up print-clean" style={{ animationDelay: "0.18s", background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 24, padding: "clamp(20px, 4vw, 32px)", boxShadow: v("--shadow-sm"), display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--accent"), textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 6px", fontWeight: 700 }}>Hands-On Assessment</p>
                  <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: "1.4rem", fontWeight: 600, color: v("--text-primary"), margin: 0, letterSpacing: "-0.01em" }}>
                    Coding &amp; SQL Breakdown
                  </h2>
                </div>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.75rem", color: v("--text-muted") }}>
                  {report.codingSummary.filter((c) => c.status !== "not_submitted").length}/{report.codingSummary.length} submitted
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
                {report.codingSummary.map((item, idx) => {
                  const hasSample = item.sample_total > 0 && item.sample_passed != null;
                  const sampleAllOk = hasSample && item.sample_passed === item.sample_total;
                  const hasHidden = item.hidden_total > 0 && item.hidden_passed != null;
                  const hiddenAllOk = hasHidden && item.hidden_passed === item.hidden_total;
                  const notSubmitted = item.status === "not_submitted";
                  const unexecutedRemote = item.hidden_evaluation_mode === "ai_and_reference_review" && !hasSample && !notSubmitted;

                  return (
                    <div
                      key={item.challenge_id || idx}
                      style={{
                        background: v("--bg-subtle"),
                        border: `1px solid ${v("--border")}`,
                        borderRadius: 16,
                        padding: 18,
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                        <div>
                          <div style={{ fontFamily: "'Fraunces', serif", fontSize: "1.02rem", fontWeight: 600, color: v("--text-primary") }}>
                            {item.title}
                          </div>
                          <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), marginTop: 4, textTransform: "uppercase" }}>
                            {item.problem_type} · {item.difficulty} · {item.language}
                          </div>
                        </div>
                        <span
                          style={{
                            padding: "3px 9px",
                            borderRadius: 999,
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                            background: notSubmitted
                              ? "rgba(133, 119, 112, 0.14)"
                              : (hiddenAllOk || (sampleAllOk && !hasHidden))
                                ? "rgba(58, 143, 94, 0.14)"
                                : "var(--accent-soft)",
                            color: notSubmitted
                              ? v("--text-muted")
                              : (hiddenAllOk || (sampleAllOk && !hasHidden))
                                ? "#3a8f5e"
                                : v("--accent"),
                          }}
                        >
                          {notSubmitted
                            ? "Not Submitted"
                            : hasHidden
                              ? `${item.hidden_passed}/${item.hidden_total} Hidden`
                              : unexecutedRemote
                                ? "AI Review Only"
                                : "Submitted"}
                        </span>
                      </div>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: "0.74rem", color: v("--text-secondary") }}>
                        {hasSample && (
                          <span style={{ color: sampleAllOk ? "#3a8f5e" : "#C17D2B" }}>
                            Sample: {item.sample_passed}/{item.sample_total}
                          </span>
                        )}
                        {hasHidden ? (
                          <span style={{ color: hiddenAllOk ? "#3a8f5e" : "#C17D2B" }}>
                            Hidden: {item.hidden_passed}/{item.hidden_total}
                          </span>
                        ) : item.hidden_total > 0 ? (
                          <span>
                            {unexecutedRemote
                              ? "Not executed locally (no remote sandbox); evaluated via AI & reference solution"
                              : `${item.hidden_total} hidden cases reviewed by AI`}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ML performance tier (supplementary; renders nothing if unavailable) */}
          <MLPerformanceInsight classification={report.mlClassification} sessionId={report.sessionId} />

          {/* Transcript List */}
          <div className="pr-fade-up" style={{ animationDelay: "0.2s" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
              <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: "1.6rem", fontWeight: 600, color: v("--text-primary"), margin: 0, letterSpacing: "-0.01em" }}>Full Transcript</h2>
              <div style={{ flex: 1, height: 1, background: v("--border") }} />
            </div>

            {candidatePairs.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {candidatePairs.map(({ msg, questionMsg }, i) => (
                  <div key={i} className="print-clean" style={{ background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 20, padding: 28, boxShadow: v("--shadow-xs") }}>
                    {/* Q */}
                    <div style={{ display: "flex", gap: 16, marginBottom: 20 }}>
                      <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg, var(--accent), var(--accent-light))", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "#fff", fontFamily: "'Fraunces', serif", fontWeight: 600 }}>Q</div>
                      <div>
                        <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--text-muted"), margin: "0 0 6px", textTransform: "uppercase", letterSpacing: "0.1em" }}>Interviewer</p>
                        <p style={{ fontSize: "1rem", color: v("--text-primary"), margin: 0, lineHeight: 1.6, fontWeight: 500 }}>{questionMsg?.text || `Question ${i + 1}`}</p>
                      </div>
                    </div>
                    <div style={{ marginLeft: 16, borderLeft: `2px solid ${v("--border")}`, paddingLeft: 24 }}>
                      <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.7rem", color: v("--accent"), margin: "0 0 6px", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>Your Answer</p>
                      {renderAnswerText(msg.text)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="print-clean" style={{ background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 20, padding: 28, color: v("--text-muted"), fontSize: "0.95rem" }}>
                No transcript responses were recorded for this session.
              </div>
            )}
          </div>

        </div>
      </main>
    </div>
  );
};

export default PerformanceReport;
