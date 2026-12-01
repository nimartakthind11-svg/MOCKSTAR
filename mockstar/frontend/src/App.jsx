import React, { useState, useCallback, useEffect } from "react";
import { getToken, clearToken, profileApi, sessionApi, wakeUpBackend } from "./utils/api";
import {
  buildFullReport,
  downloadReportAsHtml,
  downloadReportAsText,
  formatSessionSummary,
  scoreToColor,
} from "./utils/reportExport";
import Navbar from "./Components/Navbar";
import Hero from "./Components/Hero";
import Landing from "./Components/Landing";
import AuthModal from "./Components/AuthModal";
import Dashboard from "./Components/Dashboard";
import BuildProfile from "./Components/BuildProfile";
import ResumeUpload from "./Components/ResumeUpload";
import InterviewSetup from "./Components/InterviewSetup";
import InterviewSession from "./Components/InterviewSession";
import PerformanceReport from "./Components/PerformanceReport";
import ContactPage from "./Components/ContactPage";
import { ThemeProvider, useTheme } from "./context/ThemeContext";

function AppInner() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentView, setCurrentView] = useState("dashboard");
  const [signupName, setSignupName] = useState("");
  const [userProfile, setUserProfile] = useState({
    email: "",
    username: "",
    focusDomain: "",
    coreSkills: "",
    college: "",
    course: "",
    isBuilt: false
  });
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [showContact, setShowContact] = useState(false);
  const [interviewConfig, setInterviewConfig] = useState(null);
  const [interviewTranscript, setInterviewTranscript] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [currentSessionScore, setCurrentSessionScore] = useState(null);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [currentSessionIntegrity, setCurrentSessionIntegrity] = useState(100);
  const [currentSessionIntegrityDetail, setCurrentSessionIntegrityDetail] = useState({ tabSwitchCount: 0, pasteCount: 0 });
  const [aiReport, setAiReport] = useState(null);
  const [selectedHistoryReport, setSelectedHistoryReport] = useState(null);
  const [dashboardTab, setDashboardTab] = useState("overview");
  const [historyActionState, setHistoryActionState] = useState({ loadingId: null, action: null, error: null });
  const [sessionStartError, setSessionStartError] = useState(null);
  // Guards against duplicate /submit calls if "End Interview" fires more
  // than once (double-click, stray re-render, etc.) while a submission
  // for this session is already in flight.
  const [isSubmittingEnd, setIsSubmittingEnd] = useState(false);

  // ✅ All hooks at the top level — never inside conditionals
  const { theme, toggleTheme } = useTheme();

  // Auto-login: if a valid token exists in localStorage, fetch the profile;
  // otherwise ping the backend so cold-starting hosts (e.g. Render) wake early.
  useEffect(() => {
    const token = getToken();
    if (!token) {
      wakeUpBackend();
      return;
    }
    profileApi.get()
      .then((profile) => {
        setUserProfile({
          email: profile.email || "",
          username: profile.username || "",
          focusDomain: profile.focus_domain || "",
          coreSkills: profile.core_skills || "",
          college: profile.college || "",
          course: profile.course || "",
          isBuilt: profile.is_built || false,
        });
        setIsLoggedIn(true);
        // Load past sessions
        return sessionApi.list();
      })
      .then((pastSessions) => {
        if (pastSessions && pastSessions.length) {
          setSessions(pastSessions.map(formatSessionSummary));
        }
      })
      .catch((err) => {
        if (err.status === 401) {
          clearToken(); // Token expired or invalid — clear it
        } else {
          console.error("Failed to load user profile or sessions:", err);
        }
      });
  }, []);

  const openAuth = (mode = "login") => {
    setAuthMode(mode);
    setIsAuthOpen(true);
  };

  // Called after signup — saves name, modal slides to login tab automatically
  const handleSignupSuccess = (name) => {
    setSignupName(name);
  };

  // Called after login — receives real user object from API
  const handleLoginSuccess = (user) => {
    profileApi.get()
      .then((profile) => {
        setUserProfile({
          email: profile.email || user.email || "",
          username: profile.username || signupName || user.email?.split("@")[0] || "User",
          focusDomain: profile.focus_domain || "",
          coreSkills: profile.core_skills || "",
          college: profile.college || "",
          course: profile.course || "",
          isBuilt: profile.is_built || false,
        });
        setIsLoggedIn(true);
        setShowContact(false);
        return sessionApi.list();
      })
      .then((pastSessions) => {
        if (pastSessions && pastSessions.length) {
          setSessions(pastSessions.map(formatSessionSummary));
        }
      })
      .catch(console.error);
  };

  const fetchFullSessionReport = async (sessionId) => {
    const [sessionDetail, reportData] = await Promise.all([
      sessionApi.get(sessionId),
      sessionApi.getReport(sessionId),
    ]);
    return buildFullReport(sessionDetail, reportData);
  };

  const handleViewReport = async (session, fromTab = "sessions") => {
    setHistoryActionState({ loadingId: session.id, action: "view", error: null });
    try {
      const fullReport = await fetchFullSessionReport(session.id);
      setDashboardTab(fromTab);
      setSelectedHistoryReport(fullReport);
      setCurrentView("performance-report");
      setHistoryActionState({ loadingId: null, action: null, error: null });
    } catch (err) {
      setHistoryActionState({
        loadingId: null,
        action: null,
        error: err.message || "Could not load session report. Please try again.",
      });
    }
  };

  const handleDownloadReport = async (session, format = "html") => {
    setHistoryActionState({ loadingId: session.id, action: "download", error: null });
    try {
      const fullReport = await fetchFullSessionReport(session.id);
      if (format === "txt") {
        downloadReportAsText(fullReport);
      } else {
        downloadReportAsHtml(fullReport);
      }
      setHistoryActionState({ loadingId: null, action: null, error: null });
    } catch (err) {
      setHistoryActionState({
        loadingId: null,
        action: null,
        error: err.message || "Could not download session report. Please try again.",
      });
    }
  };

  const handleDeleteSession = async (session) => {
    setHistoryActionState({ loadingId: session.id, action: "delete", error: null });
    try {
      await sessionApi.delete(session.id);
      setSessions((prev) => prev.filter((item) => item.id !== session.id));
      if (selectedHistoryReport?.sessionId === session.id) {
        setSelectedHistoryReport(null);
      }
      setHistoryActionState({ loadingId: null, action: null, error: null });
    } catch (err) {
      setHistoryActionState({
        loadingId: null,
        action: null,
        error: err.message || "Could not delete session. Please try again.",
      });
    }
  };

  const handleLogout = () => {
    clearToken();
    setIsLoggedIn(false);
    setCurrentView("dashboard");
    setDashboardTab("overview");
    setSelectedHistoryReport(null);
    setHistoryActionState({ loadingId: null, action: null, error: null });
    setSignupName("");
    setSessions([]);
    setUserProfile({ username: "", focusDomain: "", coreSkills: "", isBuilt: false });
  };

  if (isLoggedIn) {
    if (currentView === "build-profile") {
      return (
        <BuildProfile
          initialProfile={userProfile}
          onSave={(profileData) => {
            setUserProfile(profileData);
            setCurrentView("dashboard");
          }}
          onCancel={() => setCurrentView("dashboard")}
        />
      );
    }

    if (currentView === "resume-upload") {
      return (
        <ResumeUpload
          onBack={() => setCurrentView("dashboard")}
          onContinue={() => setCurrentView("interview-setup")}
        />
      );
    }

    if (currentView === "interview-setup") {
      return (
        <InterviewSetup
          onBack={() => setCurrentView("resume-upload")}
          startError={sessionStartError}
          onStart={async (config) => {
            setSessionStartError(null);
            try {
              const res = await sessionApi.start(config);
              if (!res || !res.questions || res.questions.length === 0) {
                throw new Error("Server did not return any interview questions.");
              }
              setCurrentSessionId(res.session_id);
              setInterviewConfig({
                ...config,
                questions: res.questions
              });
              setCurrentView("interview-session");
            } catch (err) {
              console.error("Failed to start session:", err);
              setCurrentSessionId(null);
              setInterviewConfig(null);
              setSessionStartError(
                err.message && err.message !== "Internal Server Error"
                  ? err.message
                  : "Our AI service is a bit busy right now, please try again in a minute."
              );
              // Deliberately do NOT navigate to interview-session here —
              // there are no real backend questions to show.
            }
          }}
        />
      );
    }

    if (currentView === "interview-session") {
      return (
        <InterviewSession
          config={interviewConfig}
          isSubmitting={isSubmittingEnd}
          onEnd={async (transcript, tabSwitchCount = 0, pasteCount = 0) => {
            // Ignore any repeat invocation while a submission for this
            // session is already in progress (e.g. rapid double-click on
            // "End Interview" before the button visually disables).
            if (isSubmittingEnd) return;
            setIsSubmittingEnd(true);

            let evaluation = null;
            let finalScore = null;
            let evaluationFailed = false;

            try {
              if (currentSessionId) {
                try {
                  const formattedTranscript = transcript.map(m => ({
                    role: m.role,
                    text: m.text,
                    time: m.time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  }));
                  await sessionApi.submit(currentSessionId, formattedTranscript);
                  const report = await sessionApi.getReport(currentSessionId);
                  evaluation = report;
                  finalScore = report.score;
                } catch (err) {
                  console.error("Error submitting session:", err);
                  evaluationFailed = true;
                }
              }

              const score = finalScore ?? evaluation?.score ?? Math.min(65 + transcript.filter(m => m.role === "candidate").length * 5, 100);
              // Real integrity score based on detected tab switches and pasted
              // answers during the session, instead of a hardcoded 100%.
              // Tab switches cost 10 points each, pastes cost 15 each
              // (pasting a pre-written answer is a stronger integrity signal
              // than briefly switching tabs), floored at 0.
              const integrity = Math.max(0, 100 - tabSwitchCount * 10 - pasteCount * 15);
              setCurrentSessionScore(score);
              setCurrentSessionIntegrity(integrity);
              setCurrentSessionIntegrityDetail({ tabSwitchCount, pasteCount });
              setInterviewTranscript(transcript);
              setAiReport(
                evaluation ||
                (evaluationFailed
                  ? { feedback: "AI evaluation couldn't be generated for this session (the evaluation request failed). Showing an estimated score instead.", strengths: [], weaknesses: [] }
                  : null)
              );

              // Record the completed session in local state
              const newSession = {
                id: currentSessionId || Date.now(),
                role: interviewConfig?.customRole || interviewConfig?.interviewType || "Practice Session",
                date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }),
                interviewType: interviewConfig?.interviewType || "mixed",
                difficulty: interviewConfig?.difficulty || "medium",
                questionCount: interviewConfig?.questionCount ?? null,
                focusAreas: interviewConfig?.focusAreas || [],
                status: evaluationFailed ? "in_progress" : "completed",
                score,
                hasScore: true,
                scoreColor: scoreToColor(score),
              };
              setSessions(prev => [newSession, ...prev]);
              setSelectedHistoryReport(null);
              // Redirect to the report page as soon as submission resolves.
              setCurrentView("performance-report");
            } finally {
              // Reset regardless of outcome — safe even though this view is
              // about to unmount, and prevents a stuck disabled button in
              // any edge case where navigation doesn't happen.
              setIsSubmittingEnd(false);
            }
          }}
        />
      );
    }

    if (currentView === "performance-report") {
      const activeReport = selectedHistoryReport || {
        score: currentSessionScore,
        integrity: currentSessionIntegrity,
        integrityDetail: currentSessionIntegrityDetail,
        date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }),
        role: interviewConfig?.customRole || interviewConfig?.interviewType || "Practice Session",
        type: interviewConfig?.interviewType,
        difficulty: interviewConfig?.difficulty,
        questionsCount: interviewConfig?.questionCount,
        focusAreas: interviewConfig?.focusAreas || [],
        transcript: interviewTranscript,
        // AI evaluation data
        feedback: aiReport?.feedback || null,
        strengths: aiReport?.strengths || [],
        weaknesses: aiReport?.weaknesses || [],
        // ML performance tier (null when the AI evaluation failed)
        mlClassification: aiReport?.ml_classification || null,
        // Only a real backend report (has a score) allows an on-demand lookup;
        // after a failed evaluation nothing extra is fetched or shown.
        sessionId: aiReport && "score" in aiReport ? currentSessionId : null,
      };
      return (
        <PerformanceReport
          report={activeReport}
          onBackToDash={() => {
            setSelectedHistoryReport(null);
            setCurrentView("dashboard");
          }}
          onRetry={() => {
            setSelectedHistoryReport(null);
            setCurrentView("interview-setup");
          }}
        />
      );
    }

    if (currentView === "contact") {
      return (
        <ContactPage
          onBack={() => setCurrentView("dashboard")}
          isLoggedIn={true}
        />
      );
    }

    return (
      <Dashboard
        userProfile={userProfile}
        sessions={sessions}
        initialTab={dashboardTab}
        onLogout={handleLogout}
        onEditProfile={() => setCurrentView("build-profile")}
        onUploadResume={() => setCurrentView("resume-upload")}
        onStartSession={() => setCurrentView("resume-upload")}
        onViewReport={handleViewReport}
        onDownloadReport={handleDownloadReport}
        onDeleteSession={handleDeleteSession}
        historyState={historyActionState}
        onClearHistoryError={() => setHistoryActionState((prev) => ({ ...prev, error: null }))}
        theme={theme}
        onToggleTheme={toggleTheme}
        currentView={currentView}
        onNavigate={setCurrentView}
      />
    );
  }

  if (showContact) {
    return (
      <>
        <ContactPage
          onBack={() => setShowContact(false)}
          isLoggedIn={false}
          onAuthClick={openAuth}
        />
        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => setIsAuthOpen(false)}
          initialMode={authMode}
          onSignupSuccess={handleSignupSuccess}
          onLoginSuccess={handleLoginSuccess}
        />
      </>
    );
  }

  return (
    <main
      className="min-h-screen flex flex-col relative"
      style={{ background: "var(--bg-primary)" }}
    >
      <Navbar onAuthClick={openAuth} onContactClick={() => setShowContact(true)} onToggleTheme={toggleTheme} theme={theme} />
      <Hero onStartPractice={() => openAuth("signup")} />
      <Landing onStartPractice={() => openAuth("signup")} onContactClick={() => setShowContact(true)} />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        initialMode={authMode}
        onSignupSuccess={handleSignupSuccess}
        onLoginSuccess={handleLoginSuccess}
      />
    </main>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppInner />
    </ThemeProvider>
  );
}

export default App;