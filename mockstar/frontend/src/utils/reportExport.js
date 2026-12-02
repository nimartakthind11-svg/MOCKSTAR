/**
 * reportExport.js — Shared helpers to normalize session + report payloads
 * and download interview reports as standalone HTML or plain text.
 */

export function scoreToColor(score) {
  if (score == null) return "var(--text-muted)";
  if (score >= 80) return "#3a8f5e";
  if (score >= 60) return "#b07d2e";
  return "#D33F3F";
}

export function formatSessionSummary(s) {
  const isCompleted = s.status === "completed" || s.score != null;
  const score = s.score ?? null;
  return {
    id: s.id,
    role: s.custom_role || s.interview_type || "Practice Session",
    date: new Date(s.created_at).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }),
    createdAt: s.created_at,
    interviewType: s.interview_type || "mixed",
    difficulty: s.difficulty || "medium",
    questionCount: s.question_count ?? null,
    focusAreas: Array.isArray(s.focus_areas) ? s.focus_areas : [],
    status: isCompleted ? "completed" : "in_progress",
    score: score ?? 0,
    hasScore: score != null,
    scoreColor: score != null ? scoreToColor(score) : "#857770",
  };
}

export function buildFullReport(session, reportData) {
  const formattedDate = session?.created_at
    ? new Date(session.created_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : reportData?.date || "";

  return {
    sessionId: session?.id || null,
    score: reportData?.score ?? session?.score ?? null,
    integrity: null,
    integrityDetail: null,
    date: formattedDate,
    role: reportData?.role || session?.custom_role || session?.interview_type || "Practice Session",
    type: session?.interview_type || null,
    difficulty: session?.difficulty || null,
    questionsCount: session?.question_count ?? null,
    focusAreas: Array.isArray(session?.focus_areas) ? session.focus_areas : [],
    status: session?.status || "completed",
    transcript: Array.isArray(session?.transcript) ? session.transcript : [],
    feedback: reportData?.feedback || null,
    strengths: Array.isArray(reportData?.strengths) ? reportData.strengths : [],
    weaknesses: Array.isArray(reportData?.weaknesses) ? reportData.weaknesses : [],
    mlClassification: reportData?.ml_classification || null,
    codingSummary: Array.isArray(reportData?.coding_summary) ? reportData.coding_summary : null,
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractQAPairs(transcript) {
  if (!Array.isArray(transcript) || transcript.length === 0) return [];
  const pairs = [];
  for (let i = 0; i < transcript.length; i++) {
    const msg = transcript[i];
    if (msg?.role === "candidate") {
      const prev = i > 0 ? transcript[i - 1] : null;
      pairs.push({
        question: prev?.role === "interviewer" ? prev.text : `Question ${pairs.length + 1}`,
        answer: msg.text || "",
        time: msg.time || "",
      });
    }
  }
  return pairs;
}

function buildFilename(report, ext) {
  const safeRole = (report.role || "session")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "session";
  const safeDate = (report.date || "report")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `mockstar-report-${safeRole}-${safeDate}.${ext}`;
}

function triggerDownload(content, mimeType, filename) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadReportAsText(report) {
  if (!report) return;
  const pairs = extractQAPairs(report.transcript);
  const lines = [
    "MOCKSTAR — INTERVIEW PERFORMANCE REPORT",
    "=========================================",
    `Role / Focus : ${report.role || "Practice Session"}`,
    `Date         : ${report.date || "—"}`,
    `Score        : ${report.score != null ? `${report.score}/100` : "Not scored"}`,
    `Type         : ${report.type || "—"}`,
    `Difficulty   : ${report.difficulty || "—"}`,
    `Questions    : ${report.questionsCount ?? "—"}`,
  ];

  if (typeof report.integrity === "number") {
    lines.push(`Integrity    : ${report.integrity}%`);
  }
  if (report.focusAreas?.length) {
    lines.push(`Focus Areas  : ${report.focusAreas.join(", ")}`);
  }
  if (report.mlClassification?.tier) {
    lines.push(`ML Tier      : ${report.mlClassification.tier}`);
  }

  if (report.feedback) {
    lines.push("", "OVERALL FEEDBACK", "----------------", report.feedback);
  }
  if (report.strengths?.length) {
    lines.push("", "STRENGTHS", "---------", ...report.strengths.map((s) => `- ${s}`));
  }
  if (report.weaknesses?.length) {
    lines.push("", "AREAS FOR IMPROVEMENT", "---------------------", ...report.weaknesses.map((w) => `- ${w}`));
  }
  if (report.codingSummary?.length) {
    lines.push(
      "",
      "CODING & SQL BREAKDOWN",
      "----------------------",
      ...report.codingSummary.map((item) => {
        const parts = [`- ${item.title} [${item.problem_type}/${item.difficulty}/${item.language}]`];
        if (item.sample_total > 0 && item.sample_passed != null) {
          parts.push(`Sample ${item.sample_passed}/${item.sample_total}`);
        }
        if (item.hidden_total > 0 && item.hidden_passed != null) {
          parts.push(`Hidden ${item.hidden_passed}/${item.hidden_total}`);
        } else if (item.status === "not_submitted") {
          parts.push("Not Submitted");
        } else if (item.hidden_evaluation_mode === "ai_and_reference_review") {
          parts.push("AI & reference review (not executed locally)");
        }
        return parts.join(" · ");
      })
    );
  }

  lines.push("", "FULL TRANSCRIPT", "---------------");
  if (pairs.length === 0) {
    lines.push("No transcript responses recorded.");
  } else {
    pairs.forEach((pair, idx) => {
      lines.push(
        `\nQ${idx + 1}. ${pair.question}`,
        `Answer: ${pair.answer}`
      );
    });
  }

  triggerDownload(lines.join("\n"), "text/plain;charset=utf-8", buildFilename(report, "txt"));
}

export function downloadReportAsHtml(report) {
  if (!report) return;
  const pairs = extractQAPairs(report.transcript);
  const scoreDisplay = report.score != null ? `${report.score}/100` : "Not scored";
  const scoreColor = report.score != null ? scoreToColor(report.score) : "#6b635e";

  const strengthsHtml = report.strengths?.length
    ? `<div class="card"><h2>Strengths</h2><ul>${report.strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul></div>`
    : "";

  const weaknessesHtml = report.weaknesses?.length
    ? `<div class="card"><h2>Areas for Improvement</h2><ul>${report.weaknesses.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul></div>`
    : "";

  const codingSummaryHtml = report.codingSummary?.length
    ? `<div class="card"><h2>Coding &amp; SQL Breakdown</h2><ul>${report.codingSummary
        .map((item) => {
          const stats = [];
          if (item.sample_total > 0 && item.sample_passed != null) {
            stats.push(`Sample: ${item.sample_passed}/${item.sample_total}`);
          }
          if (item.hidden_total > 0 && item.hidden_passed != null) {
            stats.push(`Hidden: ${item.hidden_passed}/${item.hidden_total}`);
          } else if (item.status === "not_submitted") {
            stats.push("Not Submitted");
          } else {
            stats.push("AI & reference review");
          }
          return `<li><strong>${escapeHtml(item.title)}</strong> (${escapeHtml(item.problem_type)} · ${escapeHtml(item.difficulty)} · ${escapeHtml(item.language)}) — ${escapeHtml(stats.join(" · "))}</li>`;
        })
        .join("")}</ul></div>`
    : "";

  const feedbackHtml = report.feedback
    ? `<div class="card"><h2>Overall Feedback</h2><p>${escapeHtml(report.feedback)}</p></div>`
    : "";

  const transcriptHtml = pairs.length
    ? pairs
        .map(
          (pair, idx) => `
          <div class="qa-card">
            <div class="label">Question ${idx + 1}</div>
            <p class="question">${escapeHtml(pair.question)}</p>
            <div class="label answer-label">Your Answer</div>
            <p class="answer">${escapeHtml(pair.answer)}</p>
          </div>`
        )
        .join("")
    : `<div class="card"><p class="muted">No transcript responses recorded for this session.</p></div>`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mockstar Report — ${escapeHtml(report.role)} (${escapeHtml(report.date)})</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #faf7f2; color: #1c1b1a; margin: 0; padding: 40px 20px; line-height: 1.6; }
    .container { max-width: 820px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 1px solid #eadcd0; padding-bottom: 24px; margin-bottom: 24px; flex-wrap: wrap; }
    .brand { font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: #c45337; font-weight: 700; margin-bottom: 6px; }
    h1 { margin: 0 0 6px; font-size: 28px; }
    .meta { color: #6f655f; font-size: 14px; margin: 0; }
    .score-pill { background: #fff; border: 2px solid ${scoreColor}; color: ${scoreColor}; border-radius: 16px; padding: 12px 20px; text-align: center; min-width: 110px; }
    .score-val { font-size: 26px; font-weight: 700; line-height: 1.1; }
    .score-lbl { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6f655f; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .stat { background: #fff; border: 1px solid #eadcd0; border-radius: 14px; padding: 14px 16px; }
    .stat-k { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #857770; margin-bottom: 4px; }
    .stat-v { font-size: 15px; font-weight: 600; text-transform: capitalize; }
    .card { background: #fff; border: 1px solid #eadcd0; border-radius: 16px; padding: 20px 24px; margin-bottom: 20px; }
    .qa-card { background: #fff; border: 1px solid #eadcd0; border-radius: 16px; padding: 20px 24px; margin-bottom: 14px; }
    h2 { margin: 0 0 12px; font-size: 18px; }
    ul { margin: 0; padding-left: 20px; }
    li { margin-bottom: 6px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #857770; font-weight: 700; margin-bottom: 4px; }
    .answer-label { color: #c45337; margin-top: 14px; }
    .question { margin: 0; font-weight: 600; }
    .answer { margin: 0; color: #4e443f; white-space: pre-wrap; }
    .muted { color: #857770; margin: 0; }
    @media print { body { background: #fff; padding: 0; } }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <div class="brand">Mockstar Interview Report</div>
        <h1>${escapeHtml(report.role || "Practice Session")}</h1>
        <p class="meta">${escapeHtml(report.date || "—")}${report.focusAreas?.length ? ` · Focus: ${escapeHtml(report.focusAreas.join(", "))}` : ""}</p>
      </div>
      <div class="score-pill">
        <div class="score-val">${escapeHtml(scoreDisplay)}</div>
        <div class="score-lbl">Score</div>
      </div>
    </div>

    <div class="grid">
      <div class="stat"><div class="stat-k">Interview Type</div><div class="stat-v">${escapeHtml(report.type || "—")}</div></div>
      <div class="stat"><div class="stat-k">Difficulty</div><div class="stat-v">${escapeHtml(report.difficulty || "—")}</div></div>
      <div class="stat"><div class="stat-k">Questions</div><div class="stat-v">${escapeHtml(report.questionsCount ?? "—")}</div></div>
      ${typeof report.integrity === "number" ? `<div class="stat"><div class="stat-k">Integrity</div><div class="stat-v">${report.integrity}%</div></div>` : ""}
      ${report.mlClassification?.tier ? `<div class="stat"><div class="stat-k">ML Tier</div><div class="stat-v">${escapeHtml(report.mlClassification.tier)}</div></div>` : ""}
    </div>

    ${feedbackHtml}
    ${strengthsHtml}
    ${weaknessesHtml}
    ${codingSummaryHtml}

    <h2>Full Transcript</h2>
    ${transcriptHtml}
  </div>
</body>
</html>`;

  triggerDownload(html, "text/html;charset=utf-8", buildFilename(report, "html"));
}
