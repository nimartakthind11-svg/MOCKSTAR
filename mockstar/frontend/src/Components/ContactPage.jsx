import React, { useState } from "react";
import { useTheme } from "../context/ThemeContext";
import FeedbackForm from "./FeedbackForm";

// Verified contact email from the existing MOCKSTAR codebase (Navbar.jsx).
// Additional support channels below are marked as configurable placeholders
// so no fake contact details are invented.
const CONTACT_EMAIL = "mocktane@gmail.com";

const EmailAction = ({ subject }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      // Clipboard API may be blocked in non-HTTPS contexts
    }
  };

  const encodedSubject = encodeURIComponent(subject);
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${CONTACT_EMAIL}&su=${encodedSubject}`;

  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
      <a
        href={`mailto:${CONTACT_EMAIL}?subject=${encodedSubject}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: 14,
          fontWeight: 600,
          color: "var(--accent)",
          textDecoration: "none",
          fontFamily: "'Inter', sans-serif",
        }}
      >
        {CONTACT_EMAIL}
        <span aria-hidden="true">→</span>
      </a>

      <button
        type="button"
        onClick={handleCopy}
        style={{
          padding: "4px 10px",
          borderRadius: 8,
          border: "1px solid var(--border-strong)",
          background: copied ? "rgba(58, 143, 94, 0.14)" : "var(--bg-subtle)",
          color: copied ? "#3a8f5e" : "var(--text-secondary)",
          fontSize: 11.5,
          fontWeight: 600,
          fontFamily: "'Inter', sans-serif",
          cursor: "pointer",
          transition: "all 0.15s ease",
        }}
      >
        {copied ? "Copied!" : "Copy email"}
      </button>

      <a
        href={gmailUrl}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          padding: "4px 10px",
          borderRadius: 8,
          border: "1px solid var(--border-strong)",
          background: "var(--bg-subtle)",
          color: "var(--text-secondary)",
          fontSize: 11.5,
          fontWeight: 600,
          fontFamily: "'Inter', sans-serif",
          textDecoration: "none",
        }}
      >
        Open in Gmail
      </a>
    </div>
  );
};

const ContactCard = ({ icon, label, title, description, action }) => (
  <div
    style={{
      background: "var(--bg-card)",
      border: "1px solid var(--border)",
      borderRadius: 16,
      padding: "20px 22px",
      boxShadow: "var(--shadow-xs)",
      display: "flex",
      flexDirection: "column",
      gap: 8,
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          background: "var(--accent-soft)",
          color: "var(--accent)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <span
        style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 10,
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: "var(--text-muted)",
        }}
      >
        {label}
      </span>
    </div>
    <h3
      style={{
        fontFamily: "'Fraunces', serif",
        fontSize: 18,
        fontWeight: 600,
        color: "var(--text-primary)",
        margin: "4px 0 0",
      }}
    >
      {title}
    </h3>
    <p
      style={{
        fontSize: 13.5,
        color: "var(--text-secondary)",
        lineHeight: 1.55,
        margin: 0,
      }}
    >
      {description}
    </p>
    {action && <div style={{ marginTop: 4 }}>{action}</div>}
  </div>
);

const ContactPage = ({ onBack, isLoggedIn, onAuthClick }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg-primary)",
        color: "var(--text-primary)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Navigation */}
      <header
        className="ms-glass"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 100,
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth: 1100,
            margin: "0 auto",
            padding: "0 24px",
            height: 64,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <button
            type="button"
            onClick={onBack}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 14px",
              borderRadius: 10,
              border: "1px solid var(--border-strong)",
              background: "var(--bg-card)",
              color: "var(--text-primary)",
              fontSize: 13,
              fontWeight: 600,
              fontFamily: "'Inter', sans-serif",
              cursor: "pointer",
            }}
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            {isLoggedIn ? "Back to Dashboard" : "Back to Home"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              style={{
                background: "var(--accent-soft)",
                border: "1px solid var(--border)",
                borderRadius: 999,
                width: 34,
                height: 34,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                fontSize: 15,
              }}
            >
              {isDark ? "☀️" : "🌙"}
            </button>

            {!isLoggedIn && onAuthClick && (
              <button
                type="button"
                onClick={() => onAuthClick("login")}
                style={{
                  padding: "8px 16px",
                  borderRadius: 8,
                  border: "none",
                  background: "var(--accent)",
                  color: "#F8F5F2",
                  fontSize: 13,
                  fontWeight: 600,
                  fontFamily: "'Inter', sans-serif",
                  cursor: "pointer",
                }}
              >
                Log in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        style={{
          maxWidth: 1100,
          width: "100%",
          margin: "0 auto",
          padding: "48px 24px 72px",
          flex: 1,
          boxSizing: "border-box",
        }}
      >
        {/* Page Introduction */}
        <section style={{ maxWidth: 680, marginBottom: 40 }}>
          <span
            style={{
              display: "inline-block",
              padding: "5px 12px",
              borderRadius: 999,
              background: "var(--accent-soft)",
              border: "1px solid var(--border)",
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "var(--accent)",
              marginBottom: 14,
            }}
          >
            Contact &amp; Support
          </span>
          <h1
            style={{
              fontFamily: "'Fraunces', serif",
              fontSize: "clamp(2rem, 4vw, 2.8rem)",
              fontWeight: 600,
              color: "var(--text-primary)",
              margin: "0 0 12px",
              letterSpacing: "-0.02em",
              lineHeight: 1.15,
            }}
          >
            Contact Us
          </h1>
          <p
            style={{
              fontSize: 16,
              color: "var(--text-secondary)",
              lineHeight: 1.65,
              margin: 0,
            }}
          >
            Have a question about Mockstar, need technical help with your mock interview session, or want to share suggestions? Reach our team directly by email or send structured feedback below.
          </p>
        </section>

        {/* Responsive Grid: Contact Details + Feedback Form */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
            gap: 28,
            alignItems: "start",
          }}
        >
          {/* Left Column: Email & Support Info */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <ContactCard
              label="Primary Email"
              title="General Enquiries"
              description="For general questions about Mockstar by Mocktane, partnerships, or account assistance, email us directly."
              icon={
                <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              }
              action={<EmailAction subject="Mockstar General Enquiry" />}
            />

            <ContactCard
              label="Technical Support"
              title="Troubleshooting &amp; Bug Reports"
              description="Experiencing issues with PDF resume parsing, interview generation, or performance reports? Send details to our support inbox or use the Technical Issue category in the feedback form."
              icon={
                <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              }
              action={<EmailAction subject="Mockstar Technical Support" />}
            />

            <ContactCard
              label="Feedback &amp; Suggestions"
              title="Product &amp; Feature Ideas"
              description="Use the feedback form on this page to rate Mockstar and tell us which interview types, domains, or UX improvements you want next."
              icon={
                <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
              }
              action={
                <span
                  style={{
                    display: "inline-block",
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 11,
                    color: "var(--text-muted)",
                    background: "var(--bg-subtle)",
                    padding: "4px 10px",
                    borderRadius: 8,
                    border: "1px dashed var(--border-strong)",
                  }}
                >
                  Support hours / SLA: [Configure before production]
                </span>
              }
            />
          </div>

          {/* Right Column: Feedback Form */}
          <div>
            <FeedbackForm />
          </div>
        </div>
      </main>
    </div>
  );
};

export default ContactPage;
