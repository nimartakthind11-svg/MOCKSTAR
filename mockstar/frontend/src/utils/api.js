/**
 * api.js — Central API client for Mockstar frontend.
 * All requests go through the Vite proxy to http://localhost:8000.
 * JWT token is stored in localStorage and attached automatically.
 */

const RAW_BASE_URL = import.meta.env.VITE_API_URL || "/api";
const BASE_URL = RAW_BASE_URL.replace(/\/+$/, "") || "/api";
const DEFAULT_TIMEOUT_MS = 30000;
const LONG_TIMEOUT_MS = 90000;

let wakeUpPromise = null;

// Fire-and-forget ping to wake a sleeping backend (e.g. Render free tier)
export function wakeUpBackend() {
  if (wakeUpPromise) return wakeUpPromise;
  const healthUrl = BASE_URL === "/api"
    ? "/api/health"
    : `${BASE_URL.replace(/\/api$/, "")}/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  wakeUpPromise = fetch(healthUrl, { method: "GET", signal: controller.signal })
    .catch(() => null)
    .finally(() => {
      clearTimeout(timer);
      // Allow future wake-ups if needed later
      setTimeout(() => { wakeUpPromise = null; }, 60000);
    });
  return wakeUpPromise;
}

// --- Token helpers ---
export const getToken = () => localStorage.getItem("mockstar_token");
export const setToken = (token) => localStorage.setItem("mockstar_token", token);
export const clearToken = () => localStorage.removeItem("mockstar_token");

// --- Base request helper ---
async function request(method, path, body = null, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const token = getToken();
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : null,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      const timeoutErr = new Error("Request timed out. The server may be waking up or unavailable — please try again.");
      timeoutErr.isTimeout = true;
      throw timeoutErr;
    }
    throw new Error("Unable to reach the server. Please check your connection or try again in a moment.");
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let errDetail = `HTTP ${res.status}`;
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      errDetail = `Server unavailable (HTTP ${res.status}). Make sure the backend server is running.`;
    }
    let errData = null;
    try {
      errData = await res.json();
      if (Array.isArray(errData.detail)) {
        // FastAPI/Pydantic validation error format: [{ loc, msg, type }, ...]
        errDetail = errData.detail.map((d) => d.msg).join(" ");
      } else {
        errDetail = errData.detail || JSON.stringify(errData);
      }
    } catch (_) {}
    const error = new Error(errDetail);
    error.status = res.status;
    error.detail = errData ? errData.detail : null;
    throw error;
  }

  // Some endpoints return 204 No Content
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// --- Auth ---
export const authApi = {
  signup: (email, password, username) =>
    request("POST", "/auth/signup", { email, password, username }),

  login: (email, password) =>
    request("POST", "/auth/login", { email, password }),

  me: () => request("GET", "/auth/me"),
};

// --- Profile ---
export const profileApi = {
  get: () => request("GET", "/profile"),

  update: (username, focus_domain, core_skills, college, course) =>
    request("PUT", "/profile", { username, focus_domain, core_skills, college, course }),
};

// --- Resumes ---
export const resumeApi = {
  upload: (file) => {
    const form = new FormData();
    form.append("file", file);
    return request("POST", "/resumes/upload", form, { timeoutMs: LONG_TIMEOUT_MS });
  },

  list: () => request("GET", "/resumes"),
};

// --- Interview Sessions ---
export const sessionApi = {
  start: (config) =>
    request("POST", "/sessions/start", {
      interview_type: config.interviewType,
      difficulty: config.difficulty,
      question_count: config.questionCount,
      focus_areas: config.focusAreas?.length ? config.focusAreas : null,
      custom_role: config.customRole || null,
    }, { timeoutMs: LONG_TIMEOUT_MS }),

  submit: (sessionId, transcript) =>
    request("POST", `/sessions/${sessionId}/submit`, transcript, { timeoutMs: LONG_TIMEOUT_MS }),

  list: () => request("GET", "/sessions"),

  get: (sessionId) =>
    request("GET", `/sessions/${sessionId}`),

  getReport: (sessionId) =>
    request("GET", `/sessions/${sessionId}/report`),

  delete: (sessionId) =>
    request("DELETE", `/sessions/${sessionId}`),
};


// --- Feedback ---
export const feedbackApi = {
  submit: ({ rating, category, message }) =>
    request("POST", "/feedback", { rating, category, message }),
};

// --- ML Performance Classification ---
export const performanceApi = {
  // Stored tier for a completed session (computed on demand for older sessions).
  getSessionClassification: (sessionId) =>
    request("GET", `/sessions/${sessionId}/classification`),

  classify: (transcript, { interviewType, difficulty, questionCount } = {}) =>
    request("POST", "/performance/classify", {
      transcript,
      interview_type: interviewType || null,
      difficulty: difficulty || null,
      question_count: questionCount || null,
    }),

  modelInfo: () => request("GET", "/performance/model-info"),
};

// --- Coding & SQL Workspace ---
export const codingApi = {
  getLanguages: () => request("GET", "/coding/languages"),

  getChallenges: ({ difficulty, problemType, count } = {}) => {
    const params = new URLSearchParams();
    if (difficulty) params.set("difficulty", difficulty);
    if (problemType) params.set("problem_type", problemType);
    if (count) params.set("count", String(count));
    const qs = params.toString();
    return request("GET", `/coding/challenges${qs ? `?${qs}` : ""}`);
  },

  execute: ({ challengeId, language, code, stdin = "", mode = "run" }) =>
    request("POST", "/coding/execute", {
      challenge_id: challengeId || null,
      language,
      code,
      stdin,
      mode,
    }),

  submitChallenge: ({ sessionId, challengeId, language, code, samplePassed, sampleTotal }) =>
    request("POST", "/coding/submit", {
      session_id: sessionId || null,
      challenge_id: challengeId,
      language,
      code,
      sample_passed: samplePassed ?? null,
      sample_total: sampleTotal ?? null,
    }),
};

