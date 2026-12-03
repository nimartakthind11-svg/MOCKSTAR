# MOCKSTAR — Presentation & Viva Master Guide

Use this document to prepare for your project presentation and viva. It covers the **entire MOCKSTAR project**, **your specific role and feature**, **Postman API testing**, and **all libraries used**.

> For 20 detailed viva Q&As on the Feedback & Contact Us feature, also see [`FEEDBACK_CONTACT_VIVA.md`](./FEEDBACK_CONTACT_VIVA.md).

---

## 1. 60-Second Project Pitch (How to Introduce MOCKSTAR)

> *"MOCKSTAR is a full-stack AI-powered mock interview platform built with React, FastAPI, PostgreSQL/SQLite, and Google Gemini. It helps students and job seekers practice realistic interviews tailored to their resume. A user uploads their PDF resume, our ML classifier predicts their domain and extracts skills, Gemini generates custom technical or behavioral questions, and after the chat interview, Gemini grades their performance with strengths, weaknesses, and an overall score. My contribution was building the full-stack Feedback Section and Contact Us Page—including the React UI, FastAPI endpoint, Pydantic validation, optional JWT authentication, database persistence, and Postman API verification."*

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    User["User / Browser\n(React 19 + Vite)"] -- "REST API (/api/*)\nJSON + Bearer JWT" --> API["FastAPI Backend\n(Python + Uvicorn)"]
    API -- "SQLAlchemy ORM" --> DB["PostgreSQL (Prod)\nSQLite (Local Dev)"]
    API -- "google-genai SDK" --> Gemini["Google Gemini API\n(Questions & Scoring)"]
    API -- "pdfplumber + scikit-learn" --> ML["Resume Parser &\nDomain Classifier"]
```

### How the Frontend Talks to the Backend
- **Dev mode**: Vite (`frontend/vite.config.js`) proxies all `/api/*` requests to `http://localhost:8000` so there are no CORS issues.
- **API client**: `frontend/src/utils/api.js` wraps `fetch()`, automatically attaches `Authorization: Bearer <token>` from `localStorage`, and parses FastAPI/Pydantic errors.
- **Navigation**: Managed via React state (`currentView` and `showContact`) in `frontend/src/App.jsx` rather than React Router.

---

## 3. Entire Project Walkthrough (All Existing Features)

| # | Feature | Frontend | Backend | Database / AI |
|---|---|---|---|---|
| 1 | **Landing & Theme** | `Navbar.jsx`, `Hero.jsx`, `Landing.jsx`, `ThemeContext.jsx` | — | Light/Dark mode saved in `localStorage` |
| 2 | **Authentication** | `AuthModal.jsx` | `routers/auth.py`, `auth.py` | `users` table; bcrypt + HS256 JWT |
| 3 | **Profile Builder** | `BuildProfile.jsx` | `routers/profile.py` | `profiles` table (1:1 with `users`) |
| 4 | **Resume Parsing & ML** | `ResumeUpload.jsx` | `routers/resumes.py`, `services/parser.py`, `ml/classifier.py` | `resumes` table; `pdfplumber` + TF-IDF Logistic Regression |
| 5 | **AI Interview** | `InterviewSetup.jsx`, `InterviewSession.jsx` | `routers/sessions.py`, `services/gemini.py` | `interview_sessions` table; Gemini generates questions & grades transcript; client tracks tab switches & pastes |
| 6 | **Dashboard & Report** | `Dashboard.jsx`, `PerformanceReport.jsx` | `routers/sessions.py` | Displays score, feedback, strengths, weaknesses, and integrity score |
| 7 | **Contact Us & Feedback (Yours)** | `ContactPage.jsx`, `FeedbackForm.jsx` | `routers/feedback.py`, `schemas.py`, `auth.py` | `feedback` table (`user_id` nullable FK) |

---

## 4. Your Role & Your Feature (Deep Dive)

### What You Built

#### A. Frontend (`frontend/src/`)
1. **`Components/FeedbackForm.jsx`**
   - **1–5 Star Rating**: Interactive star buttons (`role="radiogroup"`) with hover preview (`hoverRating`), selected highlight, and descriptive labels (*Poor* to *Excellent*).
   - **Category Dropdown**: Controlled `<select>` restricted to 6 valid categories:
     - `General Feedback`
     - `Interview Experience`
     - `Technical Issue`
     - `Feature Request`
     - `UI/UX Suggestion`
     - `Other`
   - **Message Textarea**: Controlled `<textarea>` with a live character counter (`10` min, `2000` max).
   - **Validation & UX**:
     - Client-side `validate()` runs before any network call and shows inline errors (`role="alert"`).
     - Double-submit protection via `isSubmitting` state + synchronous `useRef` lock (`submitLockRef`).
     - On success: resets all fields and shows a **"Thank you for your feedback!"** confirmation card.
     - On failure: displays an error banner and **preserves** the user's entered rating, category, and message.

2. **`Components/ContactPage.jsx`**
   - Displays a welcoming introduction and three support cards (**General Enquiries**, **Technical Support**, **Feedback & Suggestions**).
   - Uses the verified project email `mocktane@gmail.com` with:
     - `mailto:` link
     - **Copy email** button (clipboard API + `"Copied!"` indicator)
     - **Open in Gmail** button (reliable fallback when no desktop mail client is configured)
   - Embeds `<FeedbackForm />` in a responsive grid that adapts to desktop and mobile, supporting both Light and Dark themes.

3. **Navigation Integration**
   - `Navbar.jsx`: Made the **Contact** item clickable (`onContactClick`).
   - `Landing.jsx`: Added a **Contact** button in the footer.
   - `Dashboard.jsx`: Added **Contact** in `DashboardNav` (desktop + mobile) so logged-in users can also reach the page.
   - `App.jsx`: Connected `ContactPage` for both logged-out (`showContact`) and logged-in (`currentView === "contact"`) states.
   - `utils/api.js`: Added `feedbackApi.submit({ rating, category, message })` and clear `502/503/504` error messaging.

#### B. Backend (`backend/app/`)
1. **`models.py` & `schema.sql`** — Added `Feedback` table:
   - `id` (`UUID`, Primary Key)
   - `user_id` (`UUID`, Foreign Key → `users.id`, `ON DELETE SET NULL`, **nullable**)
   - `rating` (`Integer`, 1–5)
   - `category` (`String(100)`)
   - `message` (`Text`)
   - `created_at` (`DateTime`)
2. **`schemas.py`** — Added `FEEDBACK_CATEGORIES`, `FeedbackCreate` (with `@field_validator` for category and trimmed message length), and `FeedbackOut`.
3. **`auth.py`** — Added `get_current_user_optional`:
   - If a valid `Bearer` JWT is sent, it links `feedback.user_id` to the logged-in user.
   - If no token (or an invalid token) is sent, it returns `None` so guest visitors can still submit feedback.
   - Also added `uuid.UUID(...)` conversion so UUID queries work cleanly on both SQLite and PostgreSQL.
4. **`routers/feedback.py` & `main.py`** — Implemented `POST /api/feedback` returning `201 Created` and registered `feedback.router` in `main.py`.

---

## 5. Database Schema Overview

```mermaid
erDiagram
    users ||--o| profiles : "1:1"
    users ||--o{ resumes : "1:N"
    users ||--o{ interview_sessions : "1:N"
    users ||--o{ feedback : "1:N (nullable)"

    feedback {
        UUID id PK
        UUID user_id FK "nullable, SET NULL"
        INTEGER rating "1 to 5"
        VARCHAR category
        TEXT message
        TIMESTAMP created_at
    }
```

---

## 6. API Testing on Postman (Step-by-Step)

Make sure the backend is running first:
```bash
cd MOCKSTAR/mockstar/backend
python run.py
# Running on http://localhost:8000 (Swagger docs at http://localhost:8000/docs)
```

### Test Case 1: Submit Guest Feedback (Happy Path)
- **Method**: `POST`
- **URL**: `http://localhost:8000/api/feedback`
- **Headers**: `Content-Type: application/json`
- **Body (raw → JSON)**:
  ```json
  {
    "rating": 5,
    "category": "Interview Experience",
    "message": "The AI interview questions matched my resume skills very well."
  }
  ```
- **Expected Response**: `201 Created`
  ```json
  {
    "id": "generated-uuid",
    "user_id": null,
    "rating": 5,
    "category": "Interview Experience",
    "message": "The AI interview questions matched my resume skills very well.",
    "created_at": "2026-12-03T..."
  }
  ```

### Test Case 2: Backend Validation Check (Invalid Input)
- **Method**: `POST`
- **URL**: `http://localhost:8000/api/feedback`
- **Body (raw → JSON)**:
  ```json
  {
    "rating": 6,
    "category": "Invalid Category",
    "message": "Too short"
  }
  ```
- **Expected Response**: `422 Unprocessable Entity` (Pydantic rejects rating `> 5`, invalid category, and message `< 10` chars).

### Test Case 3: Submit Authenticated Feedback (Links `user_id`)
1. **Login**: `POST http://localhost:8000/api/auth/login`
   ```json
   {
     "email": "your_email@example.com",
     "password": "your_password"
   }
   ```
   Copy `access_token` from the response.
2. **Submit Feedback**: `POST http://localhost:8000/api/feedback`
   - **Headers**:
     - `Content-Type: application/json`
     - `Authorization: Bearer <paste_access_token>`
   - **Body**: Same valid JSON as Test Case 1.
   - **Expected Response**: `201 Created` with `"user_id"` populated with your user's UUID.

### Other Endpoints You Can Show in Postman
| Method | Endpoint | Auth Required | Purpose |
|---|---|---|---|
| `GET` | `/` | No | Health/welcome check |
| `POST` | `/api/auth/signup` | No | Register user + create default profile + return JWT |
| `POST` | `/api/auth/login` | No | Verify credentials + return JWT |
| `GET` | `/api/auth/me` | Yes (Bearer) | Get current user |
| `GET` / `PUT` | `/api/profile` | Yes (Bearer) | Read or update user profile |
| `POST` | `/api/resumes/upload` | Yes (Bearer) | Upload PDF resume (form-data `file`) |
| `GET` | `/api/resumes` | Yes (Bearer) | List uploaded resumes |
| `POST` | `/api/sessions/start` | Yes (Bearer) | Generate Gemini interview questions |
| `POST` | `/api/sessions/{id}/submit` | Yes (Bearer) | Submit transcript for Gemini evaluation |
| `GET` | `/api/sessions/{id}/report` | Yes (Bearer) | Fetch performance report |
| `POST` | `/api/feedback` | Optional | Submit rating, category, and message |

---

## 7. Libraries & Dependencies (Viva Reference)

### Frontend (`frontend/package.json`)
| Library | Role in Project |
|---|---|
| `react` (v19) & `react-dom` | Builds the component-based UI using hooks (`useState`, `useEffect`, `useRef`, `useContext`) |
| `vite` & `@vitejs/plugin-react` | Fast dev server, hot reload, production bundler, and `/api` proxy to port 8000 |
| `tailwindcss` & `@tailwindcss/vite` | Utility CSS support alongside CSS custom properties in `index.css` |
| `eslint` | Linting and React hooks code quality checks |

### Backend (`backend/requirements.txt`)
| Library | Role in Project |
|---|---|
| `fastapi` | Python REST API framework with automatic Pydantic validation, dependency injection (`Depends`), and `/docs` Swagger UI |
| `uvicorn` | High-performance ASGI server running the FastAPI app |
| `pydantic` & `pydantic-settings` | Request/response schemas (`FeedbackCreate`, `FeedbackOut`) and `.env` configuration |
| `SQLAlchemy` (v2.0) | ORM mapping Python model classes (`User`, `Profile`, `Resume`, `InterviewSession`, `Feedback`) to SQL tables |
| `psycopg2-binary` | PostgreSQL database driver for production |
| `python-jose` | Encodes and verifies HS256 JWT tokens |
| `passlib` & `bcrypt` | Secure password hashing and verification |
| `google-genai` | Official Google Gemini SDK for question generation and answer evaluation |
| `pdfplumber` | Extracts plain text from uploaded PDF resumes |
| `scikit-learn` & `joblib` | TF-IDF Vectorizer + Logistic Regression model for predicting candidate domain |
| `python-multipart` | Enables `UploadFile` PDF uploads in FastAPI |

---

## 8. Live Demo Checklist for Tomorrow

1. **Terminal 1 (Backend)**:
   ```bash
   cd MOCKSTAR/mockstar/backend
   python run.py
   ```
   Verify `http://localhost:8000/docs` loads.
2. **Terminal 2 (Frontend)**:
   ```bash
   cd MOCKSTAR/mockstar/frontend
   npm run dev
   ```
   Open `http://localhost:5173`.
3. **Demo Flow**:
   - Show the **Landing Page** and toggle **Light/Dark mode**.
   - Click **Contact** in the navbar → show `mocktane@gmail.com` (**Copy email** & **Open in Gmail**).
   - Submit empty feedback → show **frontend validation errors**.
   - Submit valid feedback → show **confirmation card**.
   - Open **Postman** (or Swagger `/docs`) → show `POST /api/feedback` returning `201 Created` and `422` on bad input.
   - Log in → show **Dashboard**, **Resume Upload**, **Interview Setup/Session**, and **Contact** link inside Dashboard.
