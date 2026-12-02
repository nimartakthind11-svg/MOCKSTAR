import React, { useState, useEffect, useRef, useCallback } from "react";
import { useTheme } from "../context/ThemeContext";
import { codingApi } from "../utils/api";
import { runJavaScriptInSandbox, runSqlInSandbox } from "../utils/browserSandbox";
import CodeEditorPane from "./CodeEditorPane";

const injectStyles = () => {
  if (document.getElementById("cs-styles")) return;
  const s = document.createElement("style");
  s.id = "cs-styles";
  s.textContent = `
    @keyframes cs-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.85); } }
    @keyframes cs-fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes cs-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    .cs-fade-up { animation: cs-fadeUp 0.25s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .cs-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
    .cs-scroll::-webkit-scrollbar-track { background: transparent; }
    .cs-scroll::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 999px; }
    .cs-scroll::-webkit-scrollbar-thumb:hover { background: var(--accent); }
    .cs-resizer-h:hover { background: var(--accent) !important; }
    .cs-resizer-v:hover { background: var(--accent) !important; }
  `;
  document.head.appendChild(s);
};

const v = (name) => `var(${name})`;

const LANGUAGE_META = {
  python: { id: "python", name: "Python", version: "3.11", ext: ".py", mode: "remote_sandbox" },
  javascript: { id: "javascript", name: "JavaScript", version: "ES2023", ext: ".js", mode: "browser_sandbox" },
  cpp: { id: "cpp", name: "C++", version: "C++17", ext: ".cpp", mode: "remote_sandbox" },
  java: { id: "java", name: "Java", version: "OpenJDK 17", ext: ".java", mode: "remote_sandbox" },
  sql: { id: "sql", name: "SQL", version: "SQLite / SQL", ext: ".sql", mode: "browser_sandbox" },
};

const STATUS_BADGE = {
  accepted: { label: "Sample Tests Passed", color: "#3a8f5e", bg: "rgba(58, 143, 94, 0.14)" },
  completed: { label: "Executed", color: "#3a8f5e", bg: "rgba(58, 143, 94, 0.14)" },
  wrong_answer: { label: "Sample Tests Failed", color: "#B84040", bg: "rgba(184, 64, 64, 0.14)" },
  runtime_error: { label: "Runtime / Syntax Error", color: "#D33F3F", bg: "rgba(211, 63, 63, 0.14)" },
  compile_error: { label: "Compile Error", color: "#D33F3F", bg: "rgba(211, 63, 63, 0.14)" },
  validation_error: { label: "Empty Code", color: "#C17D2B", bg: "rgba(193, 125, 43, 0.14)" },
  timeout: { label: "Time Limit Exceeded", color: "#C17D2B", bg: "rgba(193, 125, 43, 0.14)" },
  sandbox_unconfigured: { label: "Remote Sandbox Unavailable (Not Executed)", color: "#C17D2B", bg: "rgba(193, 125, 43, 0.14)" },
  sandbox_unreachable: { label: "Sandbox Unreachable", color: "#D33F3F", bg: "rgba(211, 63, 63, 0.14)" },
  sandbox_error: { label: "Sandbox Error", color: "#D33F3F", bg: "rgba(211, 63, 63, 0.14)" },
  submitted_for_evaluation: { label: "Saved for AI & Reference Review", color: "#C17D2B", bg: "rgba(193, 125, 43, 0.14)" },
  submission_error: { label: "Submission Failed", color: "#D33F3F", bg: "rgba(211, 63, 63, 0.14)" },
};

/**
 * Renders lightweight inline markdown (**bold** and `code`) safely as React nodes.
 */
function renderInlineText(text) {
  if (!text) return null;
  const parts = String(text).split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: "0.84em",
            background: v("--bg-subtle"),
            border: `1px solid ${v("--border")}`,
            borderRadius: 5,
            padding: "1px 6px",
            color: v("--accent"),
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return <strong key={idx} style={{ color: v("--text-primary"), fontWeight: 600 }}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const CodingSession = ({ config, sessionId = null, onEnd, isSubmitting = false }) => {
  injectStyles();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const challenges = Array.isArray(config?.challenges) ? config.challenges : [];
  const [currentIdx, setCurrentIdx] = useState(0);
  const currentChallenge = challenges[currentIdx] || null;

  // Per-challenge selected language
  const [selectedLangByChallenge, setSelectedLangByChallenge] = useState(() => {
    const initial = {};
    challenges.forEach((ch) => {
      initial[ch.id] = ch.problem_type === "sql"
        ? "sql"
        : (ch.supported_languages?.[0] || "javascript");
    });
    return initial;
  });

  // Per-challenge, per-language editor code state
  const [codeStore, setCodeStore] = useState(() => {
    const initial = {};
    challenges.forEach((ch) => {
      initial[ch.id] = {};
      (ch.supported_languages || []).forEach((langId) => {
        initial[ch.id][langId] = ch.starter_code?.[langId] || "";
      });
    });
    return initial;
  });

  // Per-challenge custom stdin / custom SQL setup
  const [stdinStore, setStdinStore] = useState(() => {
    const initial = {};
    challenges.forEach((ch) => {
      initial[ch.id] = ch.problem_type === "sql" ? (ch.sql_setup || "") : (ch.default_stdin || "");
    });
    return initial;
  });

  // Per-challenge execution output & test results
  const [executionStore, setExecutionStore] = useState({});
  // Per-challenge submitted snapshot for final session evaluation
  const [submissions, setSubmissions] = useState({});

  const [isRunning, setIsRunning] = useState(false);
  const [isSubmittingChallenge, setIsSubmittingChallenge] = useState(false);
  const [submitFeedbackByChallenge, setSubmitFeedbackByChallenge] = useState({});
  const [consoleTab, setConsoleTab] = useState("testcases"); // 'testcases' | 'input' | 'output'
  const [activeTestCaseIdx, setActiveTestCaseIdx] = useState(0);
  const [consoleHeight, setConsoleHeight] = useState(255);
  const [isConsoleCollapsed, setIsConsoleCollapsed] = useState(false);
  const [splitPercent, setSplitPercent] = useState(43);
  const [fontSize, setFontSize] = useState(14);
  const [openHints, setOpenHints] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [mobileTab, setMobileTab] = useState("editor");
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 900
  );

  const containerRef = useRef(null);
  const rightPaneRef = useRef(null);
  const isDraggingH = useRef(false);
  const isDraggingV = useRef(false);

  const nowTime = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 900);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && !isSubmitting) {
        setTabSwitchCount((c) => c + 1);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [isSubmitting]);

  // Reset test-case pill index when switching challenges
  useEffect(() => {
    setActiveTestCaseIdx(0);
  }, [currentIdx]);

  const startResizeH = useCallback((e) => {
    e.preventDefault();
    isDraggingH.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const onMove = (ev) => {
      if (!isDraggingH.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      if (pct >= 26 && pct <= 68) setSplitPercent(Math.round(pct));
    };
    const onUp = () => {
      isDraggingH.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, []);

  const startResizeV = useCallback((e) => {
    e.preventDefault();
    isDraggingV.current = true;
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
    const onMove = (ev) => {
      if (!isDraggingV.current || !rightPaneRef.current) return;
      const rect = rightPaneRef.current.getBoundingClientRect();
      const h = rect.bottom - ev.clientY - 54;
      if (h >= 120 && h <= 460) setConsoleHeight(Math.round(h));
    };
    const onUp = () => {
      isDraggingV.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, []);

  if (!currentChallenge) {
    return (
      <div style={{ minHeight: "100vh", background: v("--bg-primary"), display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 20, padding: 32, maxWidth: 460, textAlign: "center" }}>
          <h2 style={{ fontFamily: "'Fraunces', serif", margin: "0 0 10px", color: v("--text-primary") }}>No Coding Challenges Loaded</h2>
          <p style={{ color: v("--text-muted"), fontSize: 14, margin: "0 0 20px" }}>
            We could not load coding or SQL problems for this session.
          </p>
          <button
            onClick={() => onEnd([], 0, 0)}
            className="ms-btn-primary"
          >
            Return
          </button>
        </div>
      </div>
    );
  }

  const isSql = currentChallenge.problem_type === "sql";
  const supportedLangIds = currentChallenge.supported_languages || (isSql ? ["sql"] : ["python", "javascript", "cpp", "java"]);
  const activeLangId = isSql ? "sql" : (selectedLangByChallenge[currentChallenge.id] || supportedLangIds[0] || "javascript");
  const langMeta = LANGUAGE_META[activeLangId] || LANGUAGE_META.python;
  const activeCode = codeStore[currentChallenge.id]?.[activeLangId] ?? currentChallenge.starter_code?.[activeLangId] ?? "";
  const activeStdin = stdinStore[currentChallenge.id] ?? "";
  const lastExec = executionStore[currentChallenge.id] || null;
  const currentSubmission = submissions[currentChallenge.id] || null;

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleLanguageChange = (nextLangId) => {
    setSelectedLangByChallenge((prev) => ({
      ...prev,
      [currentChallenge.id]: nextLangId,
    }));
  };

  const handleCodeChange = (nextCode) => {
    setCodeStore((prev) => ({
      ...prev,
      [currentChallenge.id]: {
        ...(prev[currentChallenge.id] || {}),
        [activeLangId]: nextCode,
      },
    }));
  };

  const handleResetCode = () => {
    handleCodeChange(currentChallenge.starter_code?.[activeLangId] || "");
  };

  const handleCopyCode = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(activeCode);
      setCopiedId(currentChallenge.id);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const runExecution = async (mode = "run") => {
    if (isRunning || isSubmitting) return;
    setIsConsoleCollapsed(false);
    if (!activeCode || !activeCode.trim()) {
      const emptyRes = {
        status: "validation_error",
        language: activeLangId,
        stdout: "",
        stderr: "Your editor is empty. Write your solution or click Reset to restore the starter template.",
        execution_time_ms: 0,
        sandbox_configured: false,
        test_results: [],
        mode,
        ranAt: nowTime(),
      };
      setExecutionStore((prev) => ({ ...prev, [currentChallenge.id]: emptyRes }));
      setConsoleTab("output");
      if (isMobile) setMobileTab("console");
      return emptyRes;
    }

    setIsRunning(true);
    setConsoleTab(mode === "test" ? "testcases" : "output");
    if (isMobile) setMobileTab("console");

    try {
      let result;
      if (activeLangId === "javascript") {
        result = await runJavaScriptInSandbox({
          code: activeCode,
          stdin: activeStdin,
          mode,
          challenge: currentChallenge,
        });
      } else if (activeLangId === "sql") {
        result = await runSqlInSandbox({
          code: activeCode,
          customSetupSql: mode === "run" ? activeStdin : "",
          mode,
          challenge: currentChallenge,
        });
      } else {
        result = await codingApi.execute({
          challengeId: currentChallenge.id,
          language: activeLangId,
          code: activeCode,
          stdin: activeStdin,
          mode,
        });
      }

      setExecutionStore((prev) => ({
        ...prev,
        [currentChallenge.id]: {
          ...result,
          mode,
          ranAt: nowTime(),
        },
      }));
      return result;
    } catch (err) {
      const errorRes = {
        status: "runtime_error",
        language: activeLangId,
        stdout: "",
        stderr: err?.message || "Execution request failed.",
        execution_time_ms: 0,
        sandbox_configured: false,
        test_results: [],
        mode,
        ranAt: nowTime(),
      };
      setExecutionStore((prev) => ({
        ...prev,
        [currentChallenge.id]: errorRes,
      }));
      return errorRes;
    } finally {
      setIsRunning(false);
    }
  };

  const handleSubmitCurrent = async () => {
    if (isRunning || isSubmitting || isSubmittingChallenge) return;
    if (!activeCode || !activeCode.trim()) {
      setIsConsoleCollapsed(false);
      setConsoleTab("output");
      setExecutionStore((prev) => ({
        ...prev,
        [currentChallenge.id]: {
          status: "validation_error",
          language: activeLangId,
          stdout: "",
          stderr: "Cannot submit empty code. Write a solution or click Reset to restore the starter template.",
          execution_time_ms: 0,
          sandbox_configured: false,
          test_results: [],
          mode: "submit",
          ranAt: nowTime(),
        },
      }));
      setSubmitFeedbackByChallenge((prev) => ({
        ...prev,
        [currentChallenge.id]: {
          kind: "error",
          text: "Cannot submit empty code. Please write a solution first.",
        },
      }));
      return;
    }

    setIsSubmittingChallenge(true);
    try {
      let execResult = lastExec;
      const isBrowserSandbox = activeLangId === "javascript" || activeLangId === "sql";

      // Run sample verification locally for browser-sandboxed languages first
      if (isBrowserSandbox) {
        execResult = await runExecution("test");
      }

      const sampleResults = execResult?.test_results || [];
      const samplePassed = sampleResults.filter((t) => t.passed).length;
      const sampleTotal = sampleResults.length;

      let backendSub = null;
      let submitError = null;
      try {
        backendSub = await codingApi.submitChallenge({
          sessionId,
          challengeId: currentChallenge.id,
          language: activeLangId,
          code: activeCode,
          samplePassed: isBrowserSandbox ? samplePassed : null,
          sampleTotal: isBrowserSandbox ? sampleTotal : null,
        });
      } catch (err) {
        submitError = err?.message || "Could not submit solution to backend.";
      }

      if (submitError || !backendSub) {
        setIsConsoleCollapsed(false);
        setConsoleTab("output");
        setExecutionStore((prev) => ({
          ...prev,
          [currentChallenge.id]: {
            ...(prev[currentChallenge.id] || execResult || {}),
            status: "submission_error",
            stderr: submitError,
            ranAt: nowTime(),
          },
        }));
        setSubmitFeedbackByChallenge((prev) => ({
          ...prev,
          [currentChallenge.id]: {
            kind: "error",
            text: `Submission failed: ${submitError}`,
          },
        }));
        return;
      }

      const isRemoteVerified = backendSub.hidden_evaluation_mode === "external_sandbox";
      setExecutionStore((prev) => ({
        ...prev,
        [currentChallenge.id]: {
          ...(prev[currentChallenge.id] || execResult || {}),
          status: isRemoteVerified
            ? backendSub.status
            : (execResult?.status || backendSub.status),
          message: backendSub.message || execResult?.message || null,
          hidden_passed: backendSub.hidden_passed,
          hidden_total: backendSub.hidden_total,
          ranAt: nowTime(),
        },
      }));

      setSubmissions((prev) => ({
        ...prev,
        [currentChallenge.id]: {
          challengeId: currentChallenge.id,
          title: currentChallenge.title,
          problemType: currentChallenge.problem_type,
          language: activeLangId,
          languageName: langMeta.name,
          code: activeCode,
          passedTests: isBrowserSandbox ? samplePassed : null,
          totalTests: isBrowserSandbox ? sampleTotal : null,
          hiddenPassed: backendSub.hidden_passed ?? null,
          hiddenTotal: backendSub.hidden_total ?? (currentChallenge.hidden_test_count || 0),
          hiddenEvaluationMode: backendSub.hidden_evaluation_mode || "ai_and_reference_review",
          status: backendSub.status || execResult?.status || "submitted",
          submittedAt: nowTime(),
        },
      }));

      let feedbackText;
      let feedbackKind = "info";
      if (isRemoteVerified) {
        const allHiddenOk = backendSub.hidden_passed === backendSub.hidden_total;
        feedbackKind = allHiddenOk ? "success" : "info";
        feedbackText = `Submitted (${langMeta.name}) · Hidden tests: ${backendSub.hidden_passed}/${backendSub.hidden_total} passed in isolated sandbox.`;
      } else if (isBrowserSandbox) {
        const allSampleOk = sampleTotal > 0 && samplePassed === sampleTotal;
        feedbackKind = allSampleOk ? "success" : "info";
        feedbackText = `Saved (${langMeta.name}) · ${samplePassed}/${sampleTotal} sample case(s) passed locally. ${backendSub.hidden_total || 0} hidden case(s) will be reviewed by AI & reference rubric on End & Evaluate.`;
      } else {
        feedbackKind = "info";
        feedbackText = `Saved for AI & reference evaluation (${langMeta.name}). Code was NOT executed because no remote sandbox is configured.`;
      }

      setSubmitFeedbackByChallenge((prev) => ({
        ...prev,
        [currentChallenge.id]: { kind: feedbackKind, text: feedbackText },
      }));
    } finally {
      setIsSubmittingChallenge(false);
    }
  };

  const buildSessionTranscript = () => {
    const transcript = [];
    challenges.forEach((ch, idx) => {
      const sub = submissions[ch.id];
      const chosenLang = sub?.language || selectedLangByChallenge[ch.id] || ch.supported_languages?.[0] || "python";
      const code = sub?.code ?? codeStore[ch.id]?.[chosenLang] ?? "";
      const starter = ch.starter_code?.[chosenLang] || "";
      const wasEdited = code.trim() && code.trim() !== starter.trim();
      const exec = executionStore[ch.id];

      transcript.push({
        role: "interviewer",
        text: `Problem ${idx + 1}: ${ch.title} [${ch.problem_type.toUpperCase()} · ${ch.difficulty}]\n${ch.description}`,
        time: sub?.submittedAt || nowTime(),
      });

      let summaryLine;
      if (sub) {
        const parts = [`Language: ${sub.languageName}`];
        if (sub.totalTests > 0) {
          parts.push(`Sample Tests: ${sub.passedTests}/${sub.totalTests} passed`);
        }
        if (sub.hiddenPassed != null && sub.hiddenTotal > 0) {
          parts.push(`Hidden Tests: ${sub.hiddenPassed}/${sub.hiddenTotal} passed`);
        } else if (sub.totalTests == null && sub.hiddenEvaluationMode === "ai_and_reference_review") {
          parts.push(
            `Execution: Not executed (no remote sandbox configured); ${sub.hiddenTotal || 0} hidden case(s) queued for AI & reference review`
          );
        } else if (sub.hiddenTotal > 0) {
          parts.push(`Hidden Evaluation: ${sub.hiddenTotal} hidden cases queued for AI & reference review`);
        }
        summaryLine = parts.join(" | ");
      } else if (wasEdited) {
        const passed = exec?.test_results?.filter((t) => t.passed).length || 0;
        const total = exec?.test_results?.length || 0;
        summaryLine = total > 0
          ? `Language: ${LANGUAGE_META[chosenLang]?.name || chosenLang} | Draft with ${passed}/${total} sample tests passed`
          : `Language: ${LANGUAGE_META[chosenLang]?.name || chosenLang} | Draft code`;
      } else {
        summaryLine = `Language: ${LANGUAGE_META[chosenLang]?.name || chosenLang} | Not submitted`;
      }

      const answerText = (sub || wasEdited)
        ? `${summaryLine}\n\n\`\`\`${chosenLang}\n${code}\n\`\`\``
        : "Candidate skipped this problem without submitting a custom solution.";

      transcript.push({
        role: "candidate",
        text: answerText,
        time: sub?.submittedAt || nowTime(),
      });
    });

    transcript.push({
      role: "interviewer",
      text: "Thank you, that concludes our coding interview session. Great effort!",
      time: nowTime(),
    });
    return transcript;
  };

  const handleFinishSession = () => {
    if (isSubmitting) return;
    setShowFinishModal(false);
    const transcript = buildSessionTranscript();
    onEnd(transcript, tabSwitchCount, 0);
  };

  const diffColor =
    currentChallenge.difficulty === "easy"
      ? "#3a8f5e"
      : currentChallenge.difficulty === "medium"
      ? "#C17D2B"
      : "#B84040";

  const solvedCount = Object.keys(submissions).length;
  const progressPct = challenges.length > 0 ? Math.round((solvedCount / challenges.length) * 100) : 0;

  const displayCases = isSql
    ? (currentChallenge.sql_test_cases || [])
    : (currentChallenge.test_cases || []);
  const execResultsById = {};
  (lastExec?.test_results || []).forEach((r) => {
    execResultsById[r.id] = r;
  });

  const activeCase = displayCases[activeTestCaseIdx] || displayCases[0];
  const activeCaseResult = activeCase ? execResultsById[activeCase.id] : null;
  const statusMeta = lastExec ? (STATUS_BADGE[lastExec.status] || { label: lastExec.status, color: v("--accent"), bg: v("--accent-soft") }) : null;

  return (
    <div
      ref={containerRef}
      style={{
        height: "100vh",
        background: v("--bg-primary"),
        color: v("--text-primary"),
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* ── TOP HEADER (NATIVE MOCKSTAR SESSION BAR) ── */}
      <header
        className="ms-glass"
        style={{
          height: 60,
          borderBottom: `1px solid ${v("--border")}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 20px",
          flexShrink: 0,
          gap: 12,
          zIndex: 40,
        }}
      >
        {/* Left: Brand + Live + Integrity */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: "50%",
                background: "linear-gradient(135deg, var(--accent), var(--accent-light))",
                boxShadow: "0 0 8px var(--accent-glow)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                <path d="M6 1L7.8 4.2L11 4.8L8.6 7.2L9.2 10.5L6 8.8L2.8 10.5L3.4 7.2L1 4.8L4.2 4.2L6 1Z" fill="white" />
              </svg>
            </div>
            <span style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, fontSize: "1rem", color: v("--text-primary") }}>
              Mockstar
            </span>
            <span className="hide-mobile" style={{ color: v("--border-strong"), fontSize: 12 }}>/</span>
            <span className="hide-mobile" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.75rem", color: v("--text-muted") }}>
              coding &amp; sql
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "3px 10px",
              background: "#D33F3F18",
              border: "1px solid #D33F3F33",
              borderRadius: 999,
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "#D33F3F",
                display: "inline-block",
                animation: "cs-pulse 1.5s ease-in-out infinite",
              }}
            />
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.68rem", fontWeight: 700, color: "#D33F3F", letterSpacing: "0.06em" }}>
              LIVE
            </span>
          </div>

          {tabSwitchCount > 0 && (
            <div
              className="hide-mobile"
              title="Tab switches lower your integrity score"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                padding: "3px 10px",
                background: "#C17D2B18",
                border: "1px solid #C17D2B44",
                borderRadius: 999,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: "0.68rem",
                fontWeight: 600,
                color: "#C17D2B",
              }}
            >
              Tab switches: {tabSwitchCount}
            </div>
          )}
        </div>

        {/* Center: Progress (Desktop) or Tab Switcher (Mobile) */}
        {isMobile ? (
          <div style={{ display: "flex", gap: 3, background: v("--bg-subtle"), borderRadius: 10, padding: 3 }}>
            {[
              { id: "problem", label: "Problem" },
              { id: "editor", label: "Code" },
              { id: "console", label: "Output" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMobileTab(t.id);
                  if (t.id === "console") setIsConsoleCollapsed(false);
                }}
                style={{
                  padding: "4px 10px",
                  borderRadius: 7,
                  border: "none",
                  background: mobileTab === t.id ? v("--bg-card") : "transparent",
                  color: mobileTab === t.id ? v("--accent") : v("--text-muted"),
                  fontSize: 11,
                  fontFamily: "'JetBrains Mono', monospace",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, maxWidth: 300 }}>
            <div style={{ flex: 1, height: 5, background: v("--border"), borderRadius: 999, overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${progressPct}%`,
                  background: "linear-gradient(90deg, var(--accent), var(--accent-light))",
                  borderRadius: 999,
                  transition: "width 0.35s ease",
                }}
              />
            </div>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "0.72rem", color: v("--text-muted"), whiteSpace: "nowrap" }}>
              {solvedCount}/{challenges.length} submitted
            </span>
          </div>
        )}

        {/* Right: Timer, Theme Toggle, End & Evaluate */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            className="hide-mobile"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 10px",
              borderRadius: 999,
              background: v("--bg-card"),
              border: `1px solid ${v("--border")}`,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12,
              fontWeight: 600,
              color: v("--text-primary"),
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
            </svg>
            {formatTimer(elapsedSeconds)}
          </div>

          <button
            type="button"
            className="theme-toggle hide-mobile"
            onClick={toggleTheme}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-label="Toggle theme"
          >
            <span className="theme-toggle__thumb">{isDark ? "🌙" : "☀️"}</span>
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setShowFinishModal(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 16px",
              background: isSubmitting ? "rgba(211,63,63,0.06)" : "transparent",
              border: "1.5px solid var(--border-strong)",
              borderRadius: 999,
              color: isSubmitting ? v("--text-muted") : "#D33F3F",
              fontFamily: "'Inter', sans-serif",
              fontWeight: 600,
              fontSize: "0.82rem",
              cursor: isSubmitting ? "not-allowed" : "pointer",
              opacity: isSubmitting ? 0.7 : 1,
              transition: "all 0.2s",
              whiteSpace: "nowrap",
            }}
          >
            {isSubmitting ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ animation: "cs-spin 0.8s linear infinite" }}>
                  <path d="M12 2a10 10 0 0 1 10 10" />
                </svg>
                Evaluating…
              </>
            ) : (
              "End & Evaluate"
            )}
          </button>
        </div>
      </header>

      {/* ── SPLIT WORKSPACE BODY ── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden", position: "relative" }}>

        {/* ── LEFT PANEL: QUESTION, SCHEMA, CONSTRAINTS & SAMPLES ── */}
        <section
          aria-label="Problem description"
          className="cs-scroll"
          style={{
            width: isMobile ? "100%" : `${splitPercent}%`,
            height: "100%",
            overflowY: "auto",
            padding: "20px 24px 36px",
            background: v("--bg-card"),
            borderRight: isMobile ? "none" : `1px solid ${v("--border")}`,
            display: isMobile ? (mobileTab === "problem" ? "flex" : "none") : "flex",
            flexDirection: "column",
            gap: 18,
            flexShrink: 0,
          }}
        >
          {/* Problem Switcher Pills */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {challenges.map((ch, idx) => {
              const active = idx === currentIdx;
              const isSub = Boolean(submissions[ch.id]);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: active ? `1.5px solid ${v("--accent")}` : `1px solid ${v("--border")}`,
                    background: active ? v("--accent-soft") : v("--bg-subtle"),
                    color: active ? v("--accent") : v("--text-secondary"),
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 11,
                    fontWeight: active ? 700 : 500,
                    cursor: "pointer",
                  }}
                >
                  <span>{idx + 1}. {ch.problem_type === "sql" ? "SQL" : "Code"}</span>
                  {isSub && <span style={{ color: "#3a8f5e" }}>✓</span>}
                </button>
              );
            })}
          </div>

          {/* Badges + Title */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11,
                  fontWeight: 700,
                  color: diffColor,
                  background: `${diffColor}16`,
                  border: `1px solid ${diffColor}33`,
                  borderRadius: 999,
                  padding: "3px 10px",
                  textTransform: "capitalize",
                }}
              >
                {currentChallenge.difficulty}
              </span>
              <span
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11,
                  fontWeight: 600,
                  color: v("--accent"),
                  background: v("--accent-soft"),
                  borderRadius: 999,
                  padding: "3px 10px",
                }}
              >
                {currentChallenge.category}
              </span>
              {currentSubmission && (
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 11,
                    fontWeight: 600,
                    color: "#3a8f5e",
                    background: "rgba(58, 143, 94, 0.14)",
                    borderRadius: 999,
                    padding: "3px 10px",
                  }}
                >
                  ✓ Submitted ({currentSubmission.languageName})
                </span>
              )}
            </div>

            <h1
              style={{
                fontFamily: "'Fraunces', serif",
                fontSize: "1.55rem",
                fontWeight: 600,
                color: v("--text-primary"),
                letterSpacing: "-0.015em",
                margin: 0,
                lineHeight: 1.2,
              }}
            >
              {currentIdx + 1}. {currentChallenge.title}
            </h1>

            <div style={{ display: "flex", gap: 12, fontSize: 11, color: v("--text-muted"), fontFamily: "'JetBrains Mono', monospace", flexWrap: "wrap" }}>
              <span>Target Time: <strong style={{ color: v("--text-primary") }}>{currentChallenge.time_complexity}</strong></span>
              <span>·</span>
              <span>Target Space: <strong style={{ color: v("--text-primary") }}>{currentChallenge.space_complexity}</strong></span>
            </div>
          </div>

          <div style={{ height: 1, background: v("--border") }} />

          {/* Description */}
          <div style={{ fontSize: 14, lineHeight: 1.7, color: v("--text-secondary"), whiteSpace: "pre-line" }}>
            {renderInlineText(currentChallenge.description)}
          </div>

          {/* SQL Schema Preview Tables */}
          {isSql && Array.isArray(currentChallenge.sql_schema) && currentChallenge.sql_schema.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h2 style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: v("--text-muted"), margin: 0 }}>
                Database Schema &amp; Sample Rows
              </h2>
              {currentChallenge.sql_schema.map((tbl) => (
                <div
                  key={tbl.table_name}
                  style={{
                    background: v("--bg-subtle"),
                    border: `1px solid ${v("--border")}`,
                    borderRadius: 12,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      padding: "8px 14px",
                      borderBottom: `1px solid ${v("--border")}`,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 700, color: v("--accent") }}>
                      Table: {tbl.table_name}
                    </span>
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: v("--text-muted") }}>
                      {tbl.columns.map((c) => `${c.name} (${c.type})`).join(", ")}
                    </span>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>
                      <thead>
                        <tr style={{ background: v("--bg-card") }}>
                          {tbl.columns.map((col) => (
                            <th key={col.name} style={{ textAlign: "left", padding: "7px 12px", borderBottom: `1px solid ${v("--border")}`, color: v("--text-muted"), fontWeight: 600 }}>
                              {col.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tbl.sample_rows.map((row, rIdx) => (
                          <tr key={rIdx} style={{ borderBottom: rIdx < tbl.sample_rows.length - 1 ? `1px solid ${v("--border")}` : "none" }}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} style={{ padding: "6px 12px", color: v("--text-primary") }}>
                                {cell === null ? "NULL" : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sample Input / Output */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: v("--text-muted"), margin: 0 }}>
              Sample Input &amp; Output
            </h2>
            {(currentChallenge.examples || []).map((ex, i) => (
              <div
                key={i}
                style={{
                  background: v("--bg-subtle"),
                  border: `1px solid ${v("--border")}`,
                  borderRadius: 12,
                  padding: "12px 14px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fontWeight: 700, color: v("--accent"), textTransform: "uppercase" }}>
                  Example {i + 1}
                </span>
                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: v("--text-primary") }}>
                  <span style={{ color: v("--text-muted") }}>Input: </span>{ex.input}
                </div>
                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: v("--accent"), fontWeight: 600 }}>
                  <span style={{ color: v("--text-muted"), fontWeight: 400 }}>Output: </span>{ex.output}
                </div>
                {ex.explanation && (
                  <p style={{ margin: "2px 0 0", fontSize: 12, color: v("--text-muted"), lineHeight: 1.5 }}>
                    {ex.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Constraints */}
          {Array.isArray(currentChallenge.constraints) && currentChallenge.constraints.length > 0 && (
            <div>
              <h2 style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: v("--text-muted"), margin: "0 0 8px" }}>
                Constraints
              </h2>
              <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 5 }}>
                {currentChallenge.constraints.map((c, idx) => (
                  <li key={idx} style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: v("--text-secondary") }}>
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Hints */}
          {Array.isArray(currentChallenge.hints) && currentChallenge.hints.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: v("--accent") }}>
                Hints
              </span>
              {currentChallenge.hints.map((hint, hIdx) => {
                const key = `${currentChallenge.id}_${hIdx}`;
                const isOpen = Boolean(openHints[key]);
                return (
                  <div key={key} style={{ background: v("--bg-subtle"), border: `1px solid ${v("--border")}`, borderRadius: 10 }}>
                    <button
                      type="button"
                      onClick={() => setOpenHints((prev) => ({ ...prev, [key]: !prev[key] }))}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        background: "transparent",
                        border: "none",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        cursor: "pointer",
                        color: v("--text-primary"),
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      <span>Hint {hIdx + 1}</span>
                      <span style={{ fontSize: 11, color: v("--text-muted") }}>{isOpen ? "Hide" : "Show"}</span>
                    </button>
                    {isOpen && (
                      <div style={{ padding: "8px 12px 10px", borderTop: `1px solid ${v("--border")}`, fontSize: 12.5, color: v("--text-secondary"), lineHeight: 1.5 }}>
                        {hint}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Prev / Next Problem Footer */}
          <div style={{ marginTop: "auto", paddingTop: 14, borderTop: `1px solid ${v("--border")}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              style={{
                padding: "7px 14px",
                borderRadius: 999,
                border: `1px solid ${v("--border")}`,
                background: v("--bg-card"),
                color: currentIdx === 0 ? v("--text-faint") : v("--text-primary"),
                fontSize: 12,
                fontWeight: 600,
                cursor: currentIdx === 0 ? "not-allowed" : "pointer",
              }}
            >
              ← Previous
            </button>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: v("--text-muted") }}>
              {currentIdx + 1} / {challenges.length}
            </span>
            <button
              type="button"
              disabled={currentIdx === challenges.length - 1}
              onClick={() => setCurrentIdx((i) => Math.min(challenges.length - 1, i + 1))}
              style={{
                padding: "7px 14px",
                borderRadius: 999,
                border: `1px solid ${v("--border")}`,
                background: v("--bg-card"),
                color: currentIdx === challenges.length - 1 ? v("--text-faint") : v("--text-primary"),
                fontSize: 12,
                fontWeight: 600,
                cursor: currentIdx === challenges.length - 1 ? "not-allowed" : "pointer",
              }}
            >
              Next →
            </button>
          </div>
        </section>

        {/* ── HORIZONTAL SPLITTER ── */}
        {!isMobile && (
          <div
            className="cs-resizer-h"
            onMouseDown={startResizeH}
            title="Drag to resize panels"
            style={{ width: 5, cursor: "col-resize", background: v("--border"), flexShrink: 0, transition: "background 0.15s" }}
          />
        )}

        {/* ── RIGHT PANEL: EDITOR + CONSOLE + ACTIONS ── */}
        <section
          ref={rightPaneRef}
          aria-label="Code editor and output"
          style={{
            flex: 1,
            width: isMobile ? "100%" : "auto",
            height: "100%",
            display: isMobile ? (mobileTab !== "problem" ? "flex" : "none") : "flex",
            flexDirection: "column",
            overflow: "hidden",
            background: isDark ? "#131416" : "#FFFFFF",
          }}
        >
          {/* Editor Toolbar */}
          <div
            style={{
              height: 46,
              background: v("--bg-card"),
              borderBottom: `1px solid ${v("--border")}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 14px",
              gap: 10,
              flexShrink: 0,
            }}
          >
            {/* Language selector + sandbox badge */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <label htmlFor="cs-lang-select" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: v("--text-muted"), textTransform: "uppercase" }}>
                Lang
              </label>
              <select
                id="cs-lang-select"
                value={activeLangId}
                disabled={isSql}
                onChange={(e) => handleLanguageChange(e.target.value)}
                style={{
                  background: v("--bg-subtle"),
                  color: v("--text-primary"),
                  border: `1px solid ${v("--border")}`,
                  borderRadius: 8,
                  padding: "4px 10px",
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: isSql ? "default" : "pointer",
                  outline: "none",
                }}
              >
                {supportedLangIds.map((id) => {
                  const m = LANGUAGE_META[id];
                  return (
                    <option key={id} value={id}>
                      {m ? `${m.name} (${m.version})` : id}
                    </option>
                  );
                })}
              </select>

              <span
                className="hide-mobile"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 10.5,
                  color: langMeta.mode === "browser_sandbox" ? "#3a8f5e" : v("--text-muted"),
                  background: langMeta.mode === "browser_sandbox" ? "rgba(58, 143, 94, 0.12)" : v("--bg-subtle"),
                  borderRadius: 999,
                  padding: "3px 9px",
                  whiteSpace: "nowrap",
                }}
              >
                {langMeta.mode === "browser_sandbox" ? "● Isolated Browser Sandbox" : "○ External Sandbox"}
              </span>
            </div>

            {/* Editor utility buttons */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div className="hide-mobile" style={{ display: "flex", alignItems: "center", background: v("--bg-subtle"), borderRadius: 8, padding: "2px 4px" }}>
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.max(11, s - 1))}
                  style={{ border: "none", background: "none", cursor: "pointer", fontSize: 11, color: v("--text-muted"), padding: "2px 6px", fontFamily: "'JetBrains Mono', monospace" }}
                  title="Decrease font size"
                >
                  A-
                </button>
                <span style={{ fontSize: 10, color: v("--text-faint"), fontFamily: "'JetBrains Mono', monospace" }}>{fontSize}px</span>
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.min(20, s + 1))}
                  style={{ border: "none", background: "none", cursor: "pointer", fontSize: 11, color: v("--text-muted"), padding: "2px 6px", fontFamily: "'JetBrains Mono', monospace" }}
                  title="Increase font size"
                >
                  A+
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                style={{
                  padding: "4px 10px",
                  borderRadius: 8,
                  border: `1px solid ${v("--border")}`,
                  background: v("--bg-subtle"),
                  color: copiedId === currentChallenge.id ? "#3a8f5e" : v("--text-muted"),
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                {copiedId === currentChallenge.id ? "✓ Copied" : "Copy"}
              </button>

              <button
                type="button"
                onClick={handleResetCode}
                style={{
                  padding: "4px 10px",
                  borderRadius: 8,
                  border: `1px solid ${v("--border")}`,
                  background: v("--bg-subtle"),
                  color: v("--text-muted"),
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Reset
              </button>
            </div>
          </div>

          {/* CodeMirror Editor */}
          <div
            style={{
              flex: isMobile && mobileTab === "console" ? "0 0 0px" : 1,
              display: isMobile && mobileTab === "console" ? "none" : "block",
              minHeight: 160,
              overflow: "hidden",
            }}
          >
            <CodeEditorPane
              value={activeCode}
              onChange={handleCodeChange}
              language={activeLangId}
              isDark={isDark}
              fontSize={fontSize}
              readOnly={isSubmitting}
              onRunShortcut={() => runExecution("test")}
              ariaLabel={`${currentChallenge.title} ${langMeta.name} editor`}
            />
          </div>

          {/* Vertical Splitter */}
          {!isConsoleCollapsed && !isMobile && (
            <div
              className="cs-resizer-v"
              onMouseDown={startResizeV}
              title="Drag to resize output console"
              style={{ height: 5, cursor: "row-resize", background: v("--border"), flexShrink: 0, transition: "background 0.15s" }}
            />
          )}

          {/* Output & Test Cases Console */}
          <div
            style={{
              height: isMobile && mobileTab === "console" ? "calc(100% - 46px - 54px)" : isConsoleCollapsed ? 38 : consoleHeight,
              display: isMobile && mobileTab === "editor" ? "none" : "flex",
              flexDirection: "column",
              background: v("--bg-card"),
              borderTop: `1px solid ${v("--border")}`,
              flexShrink: 0,
            }}
          >
            {/* Console Tabs Header */}
            <div
              style={{
                height: 38,
                background: v("--bg-subtle"),
                borderBottom: isConsoleCollapsed ? "none" : `1px solid ${v("--border")}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 12px",
                flexShrink: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                {[
                  { id: "testcases", label: "Test Cases" },
                  { id: "input", label: isSql ? "Custom Schema / Seed" : "Custom Input" },
                  { id: "output", label: "Output" },
                ].map((tab) => {
                  const active = consoleTab === tab.id && !isConsoleCollapsed;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setIsConsoleCollapsed(false);
                        setConsoleTab(tab.id);
                      }}
                      style={{
                        padding: "4px 11px",
                        borderRadius: 7,
                        border: "none",
                        background: active ? v("--bg-card") : "transparent",
                        color: active ? v("--accent") : v("--text-muted"),
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 11,
                        fontWeight: active ? 700 : 500,
                        cursor: "pointer",
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {statusMeta && !isRunning && (
                  <span
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: statusMeta.color,
                      background: statusMeta.bg,
                      borderRadius: 999,
                      padding: "2px 9px",
                    }}
                  >
                    {statusMeta.label}{lastExec?.execution_time_ms ? ` · ${lastExec.execution_time_ms}ms` : ""}
                  </span>
                )}
                {!isMobile && (
                  <button
                    type="button"
                    onClick={() => setIsConsoleCollapsed((c) => !c)}
                    style={{ border: "none", background: "transparent", color: v("--text-muted"), cursor: "pointer", fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {isConsoleCollapsed ? "▲ Expand" : "▼ Collapse"}
                  </button>
                )}
              </div>
            </div>

            {/* Console Body */}
            {!isConsoleCollapsed && (
              <div className="cs-scroll" style={{ flex: 1, overflowY: "auto", padding: "12px 16px", background: isDark ? "#101114" : "#FAF8F5" }}>
                {isRunning ? (
                  <div style={{ height: "100%", minHeight: 90, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, color: v("--text-muted"), fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5 }}>
                    <div style={{ width: 16, height: 16, border: "2px solid var(--accent)", borderTopColor: "transparent", borderRadius: "50%", animation: "cs-spin 0.8s linear infinite" }} />
                    <span>Running in isolated {langMeta.name} sandbox…</span>
                  </div>
                ) : consoleTab === "testcases" ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {displayCases.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12.5, color: v("--text-muted") }}>No automated test cases attached to this problem.</p>
                    ) : (
                      <>
                        {/* Sample Run Summary / Error Banner */}
                        {lastExec?.test_results?.length > 0 && (() => {
                          const totalSample = lastExec.test_results.length;
                          const passedSample = lastExec.test_results.filter((r) => r.passed).length;
                          const allSamplePassed = passedSample === totalSample;
                          return (
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                padding: "8px 12px",
                                borderRadius: 9,
                                background: allSamplePassed ? "rgba(58, 143, 94, 0.1)" : "rgba(211, 63, 63, 0.08)",
                                border: `1px solid ${allSamplePassed ? "rgba(58, 143, 94, 0.28)" : "rgba(211, 63, 63, 0.26)"}`,
                                fontFamily: "'JetBrains Mono', monospace",
                                fontSize: 11.5,
                                fontWeight: 700,
                                color: allSamplePassed ? "#3a8f5e" : "#D33F3F",
                              }}
                            >
                              <span>
                                {allSamplePassed
                                  ? `✓ All ${totalSample} Sample Case(s) Passed`
                                  : `Sample Cases: ${passedSample}/${totalSample} Passed`}
                              </span>
                              {lastExec.ranAt && (
                                <span style={{ fontSize: 10.5, fontWeight: 500, color: v("--text-muted") }}>
                                  at {lastExec.ranAt}
                                </span>
                              )}
                            </div>
                          );
                        })()}

                        {lastExec && (lastExec.stderr || (lastExec.message && !lastExec.test_results?.length)) && (
                          <div
                            style={{
                              padding: "9px 12px",
                              borderRadius: 9,
                              background: lastExec.stderr ? "rgba(211, 63, 63, 0.08)" : v("--accent-soft"),
                              border: `1px solid ${lastExec.stderr ? "rgba(211, 63, 63, 0.3)" : "var(--accent-medium)"}`,
                              fontFamily: "'JetBrains Mono', monospace",
                              fontSize: 11.5,
                              color: lastExec.stderr ? "#D33F3F" : v("--text-secondary"),
                              whiteSpace: "pre-wrap",
                              lineHeight: 1.5,
                            }}
                          >
                            {lastExec.stderr || lastExec.message}
                          </div>
                        )}

                        {/* Test Case Selector Pills */}
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {displayCases.map((tc, i) => {
                            const res = execResultsById[tc.id];
                            const active = i === activeTestCaseIdx;
                            return (
                              <button
                                key={tc.id}
                                type="button"
                                onClick={() => setActiveTestCaseIdx(i)}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "5px 11px",
                                  borderRadius: 8,
                                  border: active ? `1.5px solid ${v("--accent")}` : `1px solid ${v("--border")}`,
                                  background: active ? v("--bg-card") : v("--bg-subtle"),
                                  color: active ? v("--text-primary") : v("--text-muted"),
                                  fontFamily: "'JetBrains Mono', monospace",
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                              >
                                {res && (
                                  <span style={{ color: res.passed ? "#3a8f5e" : "#D33F3F", fontWeight: 700 }}>
                                    {res.passed ? "✓" : "✕"}
                                  </span>
                                )}
                                <span>{tc.label || `Case ${i + 1}`}</span>
                              </button>
                            );
                          })}
                        </div>

                        {activeCase && (
                          <div className="cs-fade-up" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {!isSql && (
                              <div style={{ background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 10, padding: "9px 12px" }}>
                                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: v("--text-muted"), textTransform: "uppercase", marginBottom: 4 }}>Input</div>
                                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: v("--text-primary"), whiteSpace: "pre-wrap" }}>
                                  {activeCase.is_sample ? activeCase.input_display : "(Hidden edge test case input)"}
                                </div>
                              </div>
                            )}

                            <div style={{ background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 10, padding: "9px 12px" }}>
                              <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: v("--text-muted"), textTransform: "uppercase", marginBottom: 4 }}>Expected Output</div>
                              <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "#3a8f5e", whiteSpace: "pre-wrap" }}>
                                {isSql
                                  ? (activeCase.expected_rows?.length ? `${activeCase.expected_columns.join(" | ")}\n${activeCase.expected_rows.map((r) => r.join(" | ")).join("\n")}` : "—")
                                  : activeCase.expected_display}
                              </div>
                            </div>

                            {activeCaseResult && (
                              <div
                                style={{
                                  background: activeCaseResult.passed ? "rgba(58, 143, 94, 0.08)" : "rgba(211, 63, 63, 0.08)",
                                  border: `1px solid ${activeCaseResult.passed ? "rgba(58, 143, 94, 0.3)" : "rgba(211, 63, 63, 0.3)"}`,
                                  borderRadius: 10,
                                  padding: "9px 12px",
                                }}
                              >
                                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: activeCaseResult.passed ? "#3a8f5e" : "#D33F3F", textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>
                                  {activeCaseResult.error ? "Execution Error" : "Actual Output"}
                                </div>
                                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: activeCaseResult.error ? "#D33F3F" : v("--text-primary"), whiteSpace: "pre-wrap" }}>
                                  {activeCaseResult.error || activeCaseResult.actual_display || "(empty)"}
                                </div>
                              </div>
                            )}

                            {!lastExec && (
                              <p style={{ margin: 0, fontSize: 12, color: v("--text-muted") }}>
                                Click <strong>Run Sample Tests</strong> to verify all {displayCases.length} sample case(s).
                                {currentChallenge.hidden_test_count > 0 && (
                                  <span> ({currentChallenge.hidden_test_count} hidden grading case(s) are evaluated on the backend when you Submit.)</span>
                                )}
                              </p>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : consoleTab === "input" ? (
                  <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: v("--text-muted") }}>
                        {isSql
                          ? "Custom SQLite schema & seed SQL (used by Run Code):"
                          : "Custom input values (one argument per line, JSON or string):"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setStdinStore((prev) => ({
                            ...prev,
                            [currentChallenge.id]: isSql ? (currentChallenge.sql_setup || "") : (currentChallenge.default_stdin || ""),
                          }))
                        }
                        style={{ border: "none", background: "transparent", color: v("--accent"), fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 600, cursor: "pointer" }}
                      >
                        Reset Sample
                      </button>
                    </div>
                    <textarea
                      value={activeStdin}
                      onChange={(e) => setStdinStore((prev) => ({ ...prev, [currentChallenge.id]: e.target.value }))}
                      placeholder={isSql ? "CREATE TABLE ...; INSERT INTO ...;" : "[2, 7, 11, 15]\n9"}
                      style={{
                        flex: 1,
                        minHeight: 85,
                        resize: "none",
                        background: v("--bg-card"),
                        color: v("--text-primary"),
                        border: `1px solid ${v("--border")}`,
                        borderRadius: 10,
                        padding: "10px 12px",
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12,
                        outline: "none",
                      }}
                    />
                  </div>
                ) : (
                  /* Output Console Tab */
                  <div>
                    {!lastExec ? (
                      <div style={{ padding: "26px 12px", textAlign: "center", color: v("--text-muted"), display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                        <div style={{ width: 34, height: 34, borderRadius: "50%", background: v("--accent-soft"), color: v("--accent"), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>▶</div>
                        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15, color: v("--text-primary") }}>Execution Console Ready</div>
                        <p style={{ margin: 0, fontSize: 12, maxWidth: 380 }}>
                          Click <strong>Run Code</strong> to run against your custom input, or <strong>Run Sample Tests</strong> to verify sample cases.
                        </p>
                      </div>
                    ) : (
                      <div className="cs-fade-up" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {lastExec.message && (
                          <div
                            style={{
                              padding: "10px 14px",
                              borderRadius: 10,
                              background: v("--accent-soft"),
                              border: "1px solid var(--accent-medium)",
                              fontSize: 12.5,
                              color: v("--text-secondary"),
                              lineHeight: 1.5,
                            }}
                          >
                            {lastExec.message}
                          </div>
                        )}

                        {lastExec.stderr && (
                          <div style={{ background: "rgba(211, 63, 63, 0.08)", border: "1px solid rgba(211, 63, 63, 0.3)", borderRadius: 10, padding: "10px 12px" }}>
                            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fontWeight: 700, color: "#D33F3F", textTransform: "uppercase", marginBottom: 4 }}>
                              Error / stderr
                            </div>
                            <pre style={{ margin: 0, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "#D33F3F", whiteSpace: "pre-wrap" }}>
                              {lastExec.stderr}
                            </pre>
                          </div>
                        )}

                        {/* SQL Result Table */}
                        {isSql && lastExec.sql_result && lastExec.sql_result.columns?.length > 0 && (
                          <div style={{ background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 10, overflow: "hidden" }}>
                            <div style={{ padding: "7px 12px", borderBottom: `1px solid ${v("--border")}`, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: v("--text-muted") }}>
                              Query Result · {lastExec.sql_result.rows.length} row(s)
                            </div>
                            <div style={{ overflowX: "auto" }}>
                              <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                                <thead>
                                  <tr style={{ background: v("--bg-subtle") }}>
                                    {lastExec.sql_result.columns.map((col, idx) => (
                                      <th key={idx} style={{ textAlign: "left", padding: "7px 12px", borderBottom: `1px solid ${v("--border")}`, color: v("--text-primary"), fontWeight: 600 }}>
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {lastExec.sql_result.rows.length === 0 ? (
                                    <tr>
                                      <td
                                        colSpan={lastExec.sql_result.columns.length}
                                        style={{ padding: "10px 12px", color: v("--text-muted"), fontStyle: "italic" }}
                                      >
                                        (0 rows matched your query)
                                      </td>
                                    </tr>
                                  ) : (
                                    lastExec.sql_result.rows.map((row, rIdx) => (
                                      <tr key={rIdx} style={{ borderBottom: rIdx < lastExec.sql_result.rows.length - 1 ? `1px solid ${v("--border")}` : "none" }}>
                                        {row.map((cell, cIdx) => (
                                          <td key={cIdx} style={{ padding: "6px 12px", color: v("--text-secondary") }}>
                                            {cell === null ? "NULL" : String(cell)}
                                          </td>
                                        ))}
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {lastExec.stdout && (!isSql || !lastExec.sql_result?.columns?.length) && (
                          <div style={{ background: v("--bg-card"), border: `1px solid ${v("--border")}`, borderRadius: 10, padding: "10px 12px" }}>
                            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fontWeight: 700, color: v("--text-muted"), textTransform: "uppercase", marginBottom: 4 }}>
                              Standard Output
                            </div>
                            <pre style={{ margin: 0, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: v("--text-primary"), whiteSpace: "pre-wrap" }}>
                              {lastExec.stdout}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Inline Submit Feedback Banner */}
          {submitFeedbackByChallenge[currentChallenge.id] && (() => {
            const fb = submitFeedbackByChallenge[currentChallenge.id];
            const palette =
              fb.kind === "success"
                ? { bg: "rgba(58, 143, 94, 0.1)", border: "rgba(58, 143, 94, 0.3)", color: "#3a8f5e" }
                : fb.kind === "error"
                  ? { bg: "rgba(211, 63, 63, 0.1)", border: "rgba(211, 63, 63, 0.3)", color: "#D33F3F" }
                  : { bg: v("--accent-soft"), border: "var(--accent-medium)", color: v("--accent") };
            const hasNext = currentIdx < challenges.length - 1;
            return (
              <div
                className="cs-fade-up"
                style={{
                  padding: "8px 14px",
                  background: palette.bg,
                  borderTop: `1px solid ${palette.border}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                  flexShrink: 0,
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 500, color: v("--text-primary"), lineHeight: 1.4 }}>
                  <strong style={{ color: palette.color, marginRight: 6 }}>
                    {fb.kind === "success" ? "✓" : fb.kind === "error" ? "!" : "ℹ"}
                  </strong>
                  {fb.text}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {fb.kind !== "error" && (
                    hasNext ? (
                      <button
                        type="button"
                        onClick={() => setCurrentIdx((i) => Math.min(challenges.length - 1, i + 1))}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          border: `1px solid ${palette.border}`,
                          background: v("--bg-card"),
                          color: palette.color,
                          fontSize: 11.5,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Next Problem →
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowFinishModal(true)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          border: `1px solid ${palette.border}`,
                          background: v("--bg-card"),
                          color: palette.color,
                          fontSize: 11.5,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        End &amp; Evaluate →
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    aria-label="Dismiss submission status"
                    onClick={() =>
                      setSubmitFeedbackByChallenge((prev) => {
                        const next = { ...prev };
                        delete next[currentChallenge.id];
                        return next;
                      })
                    }
                    style={{
                      border: "none",
                      background: "transparent",
                      color: v("--text-muted"),
                      cursor: "pointer",
                      fontSize: 13,
                      lineHeight: 1,
                      padding: "2px 4px",
                    }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Bottom Action Bar */}
          <div
            style={{
              height: 54,
              background: v("--bg-card"),
              borderTop: `1px solid ${v("--border")}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 16px",
              flexShrink: 0,
              gap: 10,
            }}
          >
            <span className="hide-mobile" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: v("--text-muted") }}>
              Ctrl+Enter to run sample tests · State preserved per language
            </span>

            <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
              <button
                type="button"
                disabled={isRunning || isSubmitting}
                onClick={() => runExecution("run")}
                style={{
                  padding: "8px 14px",
                  borderRadius: 999,
                  border: `1.5px solid ${v("--border-strong")}`,
                  background: "transparent",
                  color: v("--text-primary"),
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: isRunning ? "wait" : "pointer",
                }}
              >
                Run Code
              </button>

              <button
                type="button"
                disabled={isRunning || isSubmitting || isSubmittingChallenge}
                onClick={() => runExecution("test")}
                style={{
                  padding: "8px 16px",
                  borderRadius: 999,
                  border: `1.5px solid ${v("--accent")}`,
                  background: v("--accent-soft"),
                  color: v("--accent"),
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: isRunning ? "wait" : "pointer",
                }}
              >
                Run Sample Tests
              </button>

              <button
                type="button"
                disabled={isRunning || isSubmitting || isSubmittingChallenge}
                onClick={handleSubmitCurrent}
                style={{
                  padding: "8px 18px",
                  borderRadius: 999,
                  border: "none",
                  background: v("--accent"),
                  color: "#F8F5F2",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: isRunning || isSubmittingChallenge ? "wait" : "pointer",
                  boxShadow: "0 3px 12px var(--accent-glow)",
                  opacity: isSubmittingChallenge ? 0.75 : 1,
                }}
              >
                {isSubmittingChallenge ? "Submitting…" : currentSubmission ? "Update Submission" : "Submit Solution"}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* ── FINISH & EVALUATE MODAL ── */}
      {showFinishModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 20,
          }}
        >
          <div
            className="cs-fade-up"
            style={{
              background: v("--bg-card"),
              border: `1px solid ${v("--border")}`,
              borderRadius: 20,
              padding: "26px 28px",
              maxWidth: 460,
              width: "100%",
              boxShadow: v("--shadow-lg"),
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <h3 style={{ fontFamily: "'Fraunces', serif", fontSize: 21, margin: 0, color: v("--text-primary") }}>
              Finish &amp; Evaluate Session?
            </h3>
            <p style={{ margin: 0, fontSize: 13.5, color: v("--text-secondary"), lineHeight: 1.55 }}>
              You have submitted solutions for <strong>{solvedCount}</strong> of <strong>{challenges.length}</strong> problem(s). Ending the session sends your code, SQL queries, and test results to MOCKSTAR&apos;s AI &amp; ML evaluator to generate your Performance Report.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 6 }}>
              <button
                type="button"
                onClick={() => setShowFinishModal(false)}
                style={{
                  padding: "9px 18px",
                  borderRadius: 999,
                  border: `1px solid ${v("--border-strong")}`,
                  background: "transparent",
                  color: v("--text-primary"),
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Continue Coding
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleFinishSession}
                style={{
                  padding: "9px 20px",
                  borderRadius: 999,
                  border: "none",
                  background: v("--accent"),
                  color: "#F8F5F2",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "0 4px 14px var(--accent-glow)",
                }}
              >
                Finish &amp; View Report →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CodingSession;
