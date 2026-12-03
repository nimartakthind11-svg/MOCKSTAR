import React, { useState } from "react";
import { useTheme } from "../context/ThemeContext";

/* ── Logo component (reusable) ── */
const Logo = ({ size = "sm" }) => (
  <div style={{ display: "flex", alignItems: "center", gap: size === "sm" ? 8 : 10, userSelect: "none" }}>
    <div
      style={{
        width: size === "sm" ? 26 : 32,
        height: size === "sm" ? 26 : 32,
        borderRadius: "50%",
        background: "linear-gradient(135deg, var(--accent) 0%, var(--accent-light) 100%)",
        boxShadow: "0 0 12px var(--accent-glow)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg width={size === "sm" ? 10 : 13} height={size === "sm" ? 10 : 13} viewBox="0 0 12 12" fill="none">
        <path d="M6 1L7.8 4.2L11 4.8L8.6 7.2L9.2 10.5L6 8.8L2.8 10.5L3.4 7.2L1 4.8L4.2 4.2L6 1Z" fill="white" />
      </svg>
    </div>
    <div style={{ display: "flex", flexDirection: "column", lineHeight: 1 }}>
      <span style={{ fontFamily: "'Fraunces', serif", fontSize: size === "sm" ? 16 : 20, fontWeight: 600, color: "var(--text-primary)", letterSpacing: "-0.01em" }}>Mockstar</span>
      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, color: "var(--text-muted)", letterSpacing: "0.08em", textTransform: "uppercase" }}>by Mocktane</span>
    </div>
  </div>
);

/* ── Theme Toggle ── */
const ThemeToggle = () => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  return (
    <button className="theme-toggle" onClick={toggleTheme} title={isDark ? "Light mode" : "Dark mode"} aria-label="Toggle theme">
      <span className="theme-toggle__thumb">{isDark ? "🌙" : "☀️"}</span>
    </button>
  );
};

/* ── Dashboard Navbar ── */
const DashboardNav = ({ userProfile, onLogout, onEditProfile, activeTab, onTabChange, onContactClick }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navItems = [
    { id: "overview", label: "Overview", icon: (<svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>) },
    { id: "sessions", label: "Sessions", icon: (<svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>) },
    { id: "profile", label: "Profile", icon: (<svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>) },
  ];

  return (
    <nav className="ms-glass" style={{ position: "sticky", top: 0, zIndex: 100, boxShadow: "var(--shadow-xs)" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 32px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 64 }}>
        <Logo />

        {/* Center tabs */}
        <div style={{ display: "flex", alignItems: "center", gap: 4, background: "var(--bg-subtle)", borderRadius: 12, padding: 4 }} className="hide-mobile">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "7px 16px",
                  borderRadius: 9,
                  border: "none",
                  background: isActive ? "var(--bg-card)" : "transparent",
                  color: isActive ? "var(--accent)" : "var(--text-muted)",
                  fontFamily: "'Inter', sans-serif",
                  fontSize: 13,
                  fontWeight: isActive ? 600 : 500,
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                  boxShadow: isActive ? "var(--shadow-xs)" : "none",
                }}
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.color = "var(--text-primary)"; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.color = "var(--text-muted)"; }}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Right actions */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ThemeToggle />

          {/* Avatar chip */}
          <div
            className="hide-mobile"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px 6px 6px",
              borderRadius: 999,
              border: "1.5px solid var(--border)",
              background: "var(--bg-card)",
              cursor: "default",
            }}
          >
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: "50%",
                background: "linear-gradient(135deg, var(--accent), var(--accent-light))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#F8F5F2",
                fontSize: 11,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {(userProfile?.username || "U")[0].toUpperCase()}
            </div>
            <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)" }}>{userProfile?.username || "User"}</span>
          </div>

          {userProfile?.isBuilt && (
            <button
              onClick={onEditProfile}
              className="hide-mobile"
              style={{ fontSize: 13, fontWeight: 500, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", transition: "color 0.2s" }}
              onMouseEnter={e => e.target.style.color = "var(--accent)"}
              onMouseLeave={e => e.target.style.color = "var(--text-muted)"}
            >
              Edit Profile
            </button>
          )}

          {onContactClick && (
            <button
              onClick={onContactClick}
              className="hide-mobile"
              style={{ fontSize: 13, fontWeight: 500, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", transition: "color 0.2s" }}
              onMouseEnter={e => e.target.style.color = "var(--accent)"}
              onMouseLeave={e => e.target.style.color = "var(--text-muted)"}
            >
              Contact
            </button>
          )}

          <button
            onClick={onLogout}
            style={{ fontSize: 13, fontWeight: 500, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", transition: "color 0.2s" }}
            onMouseEnter={e => e.target.style.color = "var(--accent)"}
            onMouseLeave={e => e.target.style.color = "var(--text-muted)"}
          >
            Logout
          </button>

          <button
            onClick={() => setMobileOpen(o => !o)}
            style={{ display: "none", fontSize: 20, color: "var(--text-primary)", background: "none", border: "none", cursor: "pointer" }}
            className="mobile-menu-btn"
          >
            {mobileOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="animate-slideDown" style={{ background: "var(--bg-nav)", borderTop: "1px solid var(--border)", padding: "12px 20px", display: "flex", flexDirection: "column", gap: 4 }}>
          {navItems.map(item => (
            <button
              key={item.id}
              onClick={() => { onTabChange(item.id); setMobileOpen(false); }}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderRadius: 10, border: "none", background: activeTab === item.id ? "var(--nav-active-bg)" : "transparent", color: activeTab === item.id ? "var(--accent)" : "var(--text-muted)", fontSize: 14, fontWeight: 500, cursor: "pointer", textAlign: "left" }}
            >
              {item.icon} {item.label}
            </button>
          ))}
          {onContactClick && (
            <button
              onClick={() => { onContactClick(); setMobileOpen(false); }}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderRadius: 10, border: "none", background: "transparent", color: "var(--text-muted)", fontSize: 14, fontWeight: 500, cursor: "pointer", textAlign: "left" }}
            >
              Contact &amp; Feedback
            </button>
          )}
        </div>
      )}
    </nav>
  );
};

/* ── Stat Card ── */
const StatCard = ({ label, value, icon, color }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: "var(--bg-card)",
        border: `1px solid ${hovered ? "var(--accent)" : "var(--border)"}`,
        borderRadius: 20,
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: 16,
        transition: "all 0.25s ease",
        transform: hovered ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hovered ? "var(--shadow-md)" : "var(--shadow-sm)",
        cursor: "default",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", fontWeight: 600 }}>
          {label}
        </span>
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            background: "var(--accent-soft)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--accent)",
          }}
        >
          {icon}
        </div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 20,
          fontWeight: 600,
          color: color || "var(--text-primary)",
          lineHeight: 1,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </p>
    </div>
  );
};

/* ── Session List ── */
const SessionList = ({
  sessions,
  onViewReport,
  onDownloadReport,
  onDeleteSession,
  loadingSessionId,
  loadingAction,
  showEmptySearch,
  onClearFilters,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [downloadMenuId, setDownloadMenuId] = useState(null);

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 20, overflow: "visible", boxShadow: "var(--shadow-sm)" }}>
      {sessions.length > 0 ? (
        <div>
          {sessions.map((session, i) => {
            const isRowBusy = loadingSessionId === session.id;
            const isViewing = isRowBusy && loadingAction === "view";
            const isDownloading = isRowBusy && loadingAction === "download";
            const isDeleting = isRowBusy && loadingAction === "delete";
            const hasScore = session.hasScore !== undefined ? session.hasScore : session.score != null;
            const isConfirmingDelete = confirmDeleteId === session.id;
            const isMenuOpen = downloadMenuId === session.id;

            return (
              <div
                key={session.id}
                onClick={() => {
                  if (!isRowBusy && !isConfirmingDelete && onViewReport) {
                    setDownloadMenuId(null);
                    onViewReport(session);
                  }
                }}
                style={{
                  padding: "18px 24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  flexWrap: "wrap",
                  borderBottom: i < sessions.length - 1 ? "1px solid var(--border)" : "none",
                  borderTopLeftRadius: i === 0 ? 20 : 0,
                  borderTopRightRadius: i === 0 ? 20 : 0,
                  borderBottomLeftRadius: i === sessions.length - 1 ? 20 : 0,
                  borderBottomRightRadius: i === sessions.length - 1 ? 20 : 0,
                  transition: "background 0.15s ease",
                  cursor: onViewReport ? "pointer" : "default",
                }}
                onMouseEnter={e => e.currentTarget.style.background = "var(--bg-subtle)"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 220, flex: "1 1 260px" }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      background: "var(--accent-soft)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <svg width="16" height="16" fill="none" stroke="var(--accent)" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                    </svg>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 4px", textTransform: "capitalize" }}>
                      {session.role}
                    </p>
                    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: "var(--text-muted)" }}>
                      <span>{session.date}</span>
                      {session.interviewType && (
                        <>
                          <span>·</span>
                          <span style={{ textTransform: "capitalize" }}>{session.interviewType}</span>
                        </>
                      )}
                      {session.difficulty && (
                        <>
                          <span>·</span>
                          <span style={{ textTransform: "capitalize" }}>{session.difficulty}</span>
                        </>
                      )}
                      {session.questionCount != null && (
                        <>
                          <span>·</span>
                          <span>{session.questionCount}Q</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, flexWrap: "wrap" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {hasScore ? (
                    <div
                      style={{
                        padding: "4px 12px",
                        borderRadius: 999,
                        background: `${session.scoreColor}18`,
                        border: `1.5px solid ${session.scoreColor}40`,
                      }}
                    >
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, color: session.scoreColor }}>
                        {session.score}
                      </span>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: "var(--text-muted)", marginLeft: 2 }}>/100</span>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: "4px 12px",
                        borderRadius: 999,
                        background: "var(--bg-subtle)",
                        border: "1px solid var(--border-strong)",
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 11,
                        fontWeight: 600,
                        color: "var(--text-muted)",
                      }}
                    >
                      In Progress
                    </div>
                  )}

                  {onViewReport && (
                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => {
                        setDownloadMenuId(null);
                        onViewReport(session);
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "6px 12px",
                        borderRadius: 999,
                        border: "1px solid var(--border-strong)",
                        background: "var(--bg-card)",
                        color: "var(--text-primary)",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: isRowBusy ? "wait" : "pointer",
                        opacity: isRowBusy && !isViewing ? 0.6 : 1,
                        transition: "all 0.15s ease",
                      }}
                      onMouseEnter={e => { if (!isRowBusy) { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.color = "var(--accent)"; } }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border-strong)"; e.currentTarget.style.color = "var(--text-primary)"; }}
                    >
                      <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                      </svg>
                      {isViewing ? "Loading..." : "View"}
                    </button>
                  )}

                  {onDownloadReport && (
                    <div style={{ position: "relative" }}>
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => setDownloadMenuId(isMenuOpen ? null : session.id)}
                        title="Download report"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          padding: "6px 12px",
                          borderRadius: 999,
                          border: "1px solid var(--border-strong)",
                          background: "var(--bg-card)",
                          color: "var(--text-primary)",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: isRowBusy ? "wait" : "pointer",
                          opacity: isRowBusy && !isDownloading ? 0.6 : 1,
                          transition: "all 0.15s ease",
                        }}
                        onMouseEnter={e => { if (!isRowBusy) { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.color = "var(--accent)"; } }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border-strong)"; e.currentTarget.style.color = "var(--text-primary)"; }}
                      >
                        <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                        </svg>
                        {isDownloading ? "Saving..." : "Download"}
                      </button>

                      {isMenuOpen && (
                        <div
                          style={{
                            position: "absolute",
                            right: 0,
                            top: "calc(100% + 6px)",
                            minWidth: 165,
                            zIndex: 40,
                            background: "var(--bg-card)",
                            border: "1px solid var(--border)",
                            borderRadius: 12,
                            boxShadow: "var(--shadow-lg)",
                            padding: 4,
                            display: "flex",
                            flexDirection: "column",
                            gap: 2,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => { setDownloadMenuId(null); onDownloadReport(session, "html"); }}
                            style={{
                              display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%",
                              padding: "8px 10px", borderRadius: 8, border: "none", background: "transparent",
                              color: "var(--text-primary)", fontSize: 12, fontWeight: 500, cursor: "pointer", textAlign: "left",
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = "var(--bg-subtle)"}
                            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                          >
                            <span>HTML Report</span>
                            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: "var(--text-muted)" }}>.html</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDownloadMenuId(null); onDownloadReport(session, "txt"); }}
                            style={{
                              display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%",
                              padding: "8px 10px", borderRadius: 8, border: "none", background: "transparent",
                              color: "var(--text-primary)", fontSize: 12, fontWeight: 500, cursor: "pointer", textAlign: "left",
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = "var(--bg-subtle)"}
                            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                          >
                            <span>Plain Text</span>
                            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: "var(--text-muted)" }}>.txt</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {onDeleteSession && (
                    isConfirmingDelete ? (
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => { setConfirmDeleteId(null); onDeleteSession(session); }}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 999,
                            border: "1px solid #B84040",
                            background: "#B84040",
                            color: "#fff",
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: isRowBusy ? "wait" : "pointer",
                          }}
                        >
                          {isDeleting ? "Deleting..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 999,
                            border: "1px solid var(--border-strong)",
                            background: "transparent",
                            color: "var(--text-muted)",
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => { setDownloadMenuId(null); setConfirmDeleteId(session.id); }}
                        title="Delete session"
                        aria-label={`Delete ${session.role} session`}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 30,
                          height: 30,
                          borderRadius: "50%",
                          border: "1px solid transparent",
                          background: "transparent",
                          color: "var(--text-muted)",
                          cursor: isRowBusy ? "wait" : "pointer",
                          transition: "all 0.15s ease",
                        }}
                        onMouseEnter={e => { if (!isRowBusy) { e.currentTarget.style.color = "#B84040"; e.currentTarget.style.background = "rgba(184, 64, 64, 0.08)"; } }}
                        onMouseLeave={e => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.background = "transparent"; }}
                      >
                        <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
                        </svg>
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : showEmptySearch ? (
        <div style={{ padding: "48px 32px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>No matching sessions</p>
          <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "var(--text-muted)", margin: 0 }}>
            Try adjusting your search or filters.
          </p>
          {onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              style={{
                marginTop: 4,
                padding: "7px 16px",
                borderRadius: 999,
                border: "1px solid var(--border-strong)",
                background: "transparent",
                color: "var(--accent)",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div style={{ padding: "56px 32px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              border: "2px dashed var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="22" height="22" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
          </div>
          <div>
            <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 4px" }}>No sessions yet</p>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "var(--text-muted)", margin: 0 }}>Start practicing to see your history here.</p>
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Overview Tab ── */
const OverviewTab = ({
  userProfile,
  sessions,
  onUploadResume,
  onStartSession,
  onStartCodingSession,
  onEditProfile,
  onTabChange,
  onViewReport,
  onDownloadReport,
  loadingSessionId,
  loadingAction,
  historyError,
  onClearHistoryError,
}) => (
  <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: 32 }}>

    {/* Profile incomplete banner */}
    {!userProfile?.isBuilt && (
      <div
        style={{
          background: "var(--accent-soft)",
          border: "1px solid var(--accent-medium)",
          borderRadius: 16,
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 10, background: "var(--accent-medium)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="16" height="16" fill="none" stroke="var(--accent)" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </div>
          <span style={{ fontSize: 13.5, fontWeight: 500, color: "var(--text-primary)" }}>
            Your profile is incomplete. Build your profile to unlock domains and stats.
          </span>
        </div>
        <button
          onClick={onEditProfile}
          style={{ padding: "8px 18px", background: "var(--accent)", color: "#F8F5F2", border: "none", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", transition: "all 0.2s" }}
          onMouseEnter={e => e.currentTarget.style.background = "var(--accent-hover)"}
          onMouseLeave={e => e.currentTarget.style.background = "var(--accent)"}
        >
          Build Profile →
        </button>
      </div>
    )}

    {/* Welcome header */}
    <div>
      <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--accent)", marginBottom: 8 }}>
        Dashboard
      </p>
      <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 500, letterSpacing: "-0.02em", color: "var(--text-primary)", margin: 0, lineHeight: 1.15 }}>
        Welcome, {userProfile?.username || "there"} 
      </h1>
      <p style={{ marginTop: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
        {userProfile?.isBuilt ? `Domain: ${userProfile.focusDomain}` : "Domain: Not Set"}
      </p>
    </div>

    {/* Stat cards */}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
      <StatCard
        label="Focus Domain"
        value={userProfile?.isBuilt ? userProfile.focusDomain : "—"}
        icon={<svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M2 12h4M18 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/></svg>}
      />
      <StatCard
        label="Core Skills"
        value={userProfile?.isBuilt ? userProfile.coreSkills : "—"}
        icon={<svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>}
      />
      <StatCard
        label="Total Sessions"
        value={sessions.length > 0 ? `${sessions.length}` : "—"}
        icon={<svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>}
      />
    </div>

    {/* Action buttons */}
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
      {userProfile?.isBuilt ? (
        <button
          onClick={onUploadResume}
          style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 22px", background: "transparent", color: "var(--text-primary)", border: "1.5px solid var(--border-strong)", borderRadius: 999, fontSize: 14, fontWeight: 500, cursor: "pointer", transition: "all 0.2s" }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.color = "var(--accent)"; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border-strong)"; e.currentTarget.style.color = "var(--text-primary)"; }}
        >
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          Upload Resume
        </button>
      ) : (
        <button
          onClick={onEditProfile}
          style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 22px", background: "transparent", color: "var(--accent)", border: "1.5px solid var(--accent)", borderRadius: 999, fontSize: 14, fontWeight: 500, cursor: "pointer", transition: "all 0.2s" }}
          onMouseEnter={e => { e.currentTarget.style.background = "var(--accent-soft)"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
        >
          Build Profile
        </button>
      )}
      <button
        onClick={onStartSession}
        style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 28px", background: "var(--accent)", color: "#F8F5F2", border: "none", borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: "pointer", transition: "all 0.25s ease", boxShadow: "0 4px 16px var(--accent-glow)" }}
        onMouseEnter={e => { e.currentTarget.style.background = "var(--accent-hover)"; e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 28px var(--accent-glow)"; }}
        onMouseLeave={e => { e.currentTarget.style.background = "var(--accent)"; e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 4px 16px var(--accent-glow)"; }}
      >
        Start Practice Session
        <span>→</span>
      </button>
      {onStartCodingSession && (
        <button
          onClick={onStartCodingSession}
          style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 22px", background: "transparent", color: "var(--text-primary)", border: "1.5px solid var(--border-strong)", borderRadius: 999, fontSize: 14, fontWeight: 500, cursor: "pointer", transition: "all 0.2s" }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.color = "var(--accent)"; e.currentTarget.style.background = "var(--accent-soft)"; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border-strong)"; e.currentTarget.style.color = "var(--text-primary)"; e.currentTarget.style.background = "transparent"; }}
        >
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
          </svg>
          Coding &amp; SQL
        </button>
      )}
    </div>

    {/* Recent sessions */}
    <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingBottom: 48 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: 22, fontWeight: 500, color: "var(--text-primary)", margin: 0, letterSpacing: "-0.01em" }}>
          Recent Sessions
        </h2>
        {sessions.length > 0 && (
          <button
            onClick={() => onTabChange("sessions")}
            style={{ fontSize: 13, fontWeight: 500, color: "var(--accent)", background: "none", border: "none", cursor: "pointer" }}
          >
            View all →
          </button>
        )}
      </div>
      {historyError && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", borderRadius: 12, background: "rgba(184, 64, 64, 0.08)", border: "1px solid rgba(184, 64, 64, 0.3)", color: "#B84040", fontSize: 13 }}>
          <span>{historyError}</span>
          {onClearHistoryError && (
            <button type="button" onClick={onClearHistoryError} style={{ background: "none", border: "none", color: "#B84040", fontWeight: 700, cursor: "pointer" }}>✕</button>
          )}
        </div>
      )}
      <SessionList
        sessions={sessions.slice(0, 3)}
        onViewReport={onViewReport ? (s) => onViewReport(s, "overview") : undefined}
        onDownloadReport={onDownloadReport}
        loadingSessionId={loadingSessionId}
        loadingAction={loadingAction}
      />
    </div>
  </div>
);

/* ── Sessions Tab ── */
const SessionsTab = ({
  sessions,
  onViewReport,
  onDownloadReport,
  onDeleteSession,
  loadingSessionId,
  loadingAction,
  historyError,
  onClearHistoryError,
  onStartSession,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const scoredSessions = sessions.filter((s) => (s.hasScore !== undefined ? s.hasScore : s.score != null));
  const avgScore = scoredSessions.length > 0
    ? Math.round(scoredSessions.reduce((sum, s) => sum + (s.score || 0), 0) / scoredSessions.length)
    : null;
  const bestScore = scoredSessions.length > 0
    ? Math.max(...scoredSessions.map((s) => s.score || 0))
    : null;

  const query = searchQuery.trim().toLowerCase();
  const filteredSessions = sessions.filter((s) => {
    if (typeFilter !== "all" && (s.interviewType || "").toLowerCase() !== typeFilter) {
      return false;
    }
    const status = s.status || (s.score != null ? "completed" : "in_progress");
    if (statusFilter !== "all" && status !== statusFilter) {
      return false;
    }
    if (query) {
      const haystack = [
        s.role,
        s.interviewType,
        s.difficulty,
        s.date,
        ...(s.focusAreas || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const hasActiveFilters = Boolean(query || typeFilter !== "all" || statusFilter !== "all");

  return (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: 24, paddingBottom: 48 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
        <div>
          <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--accent)", marginBottom: 8 }}>History</p>
          <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: 30, fontWeight: 500, color: "var(--text-primary)", margin: 0, letterSpacing: "-0.02em" }}>
            Interview Reports &amp; History
          </h2>
          <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
            {sessions.length} session{sessions.length !== 1 ? "s" : ""} recorded · Click any session to view or download its report
          </p>
        </div>
        {onStartSession && (
          <button
            type="button"
            onClick={onStartSession}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 20px",
              background: "var(--accent)",
              color: "#F8F5F2",
              border: "none",
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "0 4px 14px var(--accent-glow)",
            }}
          >
            New Interview →
          </button>
        )}
      </div>

      {sessions.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 16, padding: "14px 18px" }}>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", margin: "0 0 4px" }}>Total Sessions</p>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>{sessions.length}</p>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 16, padding: "14px 18px" }}>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", margin: "0 0 4px" }}>Completed</p>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>{scoredSessions.length}</p>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 16, padding: "14px 18px" }}>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", margin: "0 0 4px" }}>Average Score</p>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: "var(--accent)", margin: 0 }}>{avgScore != null ? `${avgScore}/100` : "—"}</p>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 16, padding: "14px 18px" }}>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", margin: "0 0 4px" }}>Best Score</p>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: "#3a8f5e", margin: 0 }}>{bestScore != null ? `${bestScore}/100` : "—"}</p>
          </div>
        </div>
      )}

      {sessions.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div style={{ position: "relative", flex: "1 1 240px", maxWidth: 360 }}>
            <svg width="14" height="14" fill="none" stroke="var(--text-muted)" strokeWidth="2" viewBox="0 0 24 24" style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}>
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by role, type, or skill..."
              aria-label="Search interview history"
              style={{
                width: "100%",
                padding: "9px 14px 9px 36px",
                borderRadius: 999,
                border: "1px solid var(--border-strong)",
                background: "var(--bg-card)",
                color: "var(--text-primary)",
                fontSize: 13,
                outline: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {["all", "coding", "technical", "behavioral", "mixed"].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                style={{
                  padding: "7px 12px",
                  borderRadius: 999,
                  border: `1px solid ${typeFilter === t ? "var(--accent)" : "var(--border-strong)"}`,
                  background: typeFilter === t ? "var(--accent-soft)" : "var(--bg-card)",
                  color: typeFilter === t ? "var(--accent)" : "var(--text-muted)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  textTransform: "capitalize",
                }}
              >
                {t === "all" ? "All Types" : t}
              </button>
            ))}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              style={{
                padding: "7px 12px",
                borderRadius: 999,
                border: "1px solid var(--border-strong)",
                background: "var(--bg-card)",
                color: "var(--text-primary)",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="in_progress">In Progress</option>
            </select>
          </div>
        </div>
      )}

      {historyError && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", borderRadius: 12, background: "rgba(184, 64, 64, 0.08)", border: "1px solid rgba(184, 64, 64, 0.3)", color: "#B84040", fontSize: 13 }}>
          <span>{historyError}</span>
          {onClearHistoryError && (
            <button type="button" onClick={onClearHistoryError} style={{ background: "none", border: "none", color: "#B84040", fontWeight: 700, cursor: "pointer" }}>✕</button>
          )}
        </div>
      )}

      <SessionList
        sessions={filteredSessions}
        onViewReport={onViewReport ? (s) => onViewReport(s, "sessions") : undefined}
        onDownloadReport={onDownloadReport}
        onDeleteSession={onDeleteSession}
        loadingSessionId={loadingSessionId}
        loadingAction={loadingAction}
        showEmptySearch={sessions.length > 0 && hasActiveFilters && filteredSessions.length === 0}
        onClearFilters={() => {
          setSearchQuery("");
          setTypeFilter("all");
          setStatusFilter("all");
        }}
      />
    </div>
  );
};

/* ── Profile Tab ── */
const ProfileTab = ({ userProfile, onEditProfile }) => {
  const isBuilt = userProfile?.isBuilt;
  return (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: 32, paddingBottom: 48 }}>
      {/* Header Section */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, textTransform: "uppercase", letterSpacing: "0.15em", color: "var(--accent)", fontWeight: 600 }}>Account</p>
        <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: "clamp(2rem, 4vw, 2.5rem)", fontWeight: 500, color: "var(--text-primary)", margin: 0, letterSpacing: "-0.02em", lineHeight: 1.2 }}>My Profile</h2>
      </div>

      {/* Profile Card */}
      <div style={{
        position: "relative",
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: 32,
        padding: "48px",
        overflow: "hidden",
        boxShadow: "var(--shadow-lg)",
        display: "flex",
        flexDirection: "column",
        gap: 40
      }}>
        {/* Decorative Background Blob */}
        <div style={{
          position: "absolute",
          top: -100,
          right: -100,
          width: 300,
          height: 300,
          background: "radial-gradient(circle, var(--accent-alpha-12) 0%, transparent 70%)",
          borderRadius: "50%",
          pointerEvents: "none",
        }} />

        {/* Top Profile Info Section */}
        <div style={{ display: "flex", alignItems: "center", gap: 28, zIndex: 1 }}>
          {/* Avatar with Glow */}
          <div style={{ position: "relative" }}>
            <div style={{
              position: "absolute",
              inset: -8,
              background: "linear-gradient(135deg, var(--accent-alpha-40), transparent)",
              borderRadius: "50%",
              filter: "blur(12px)",
              opacity: 0.8,
            }} />
            <div style={{
              width: 100,
              height: 100,
              borderRadius: "50%",
              background: "linear-gradient(135deg, var(--accent) 0%, var(--accent-light) 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#FFF",
              fontSize: 36,
              fontWeight: 700,
              fontFamily: "'Fraunces', serif",
              border: "4px solid var(--bg-card)",
              position: "relative",
              boxShadow: "var(--shadow-md)"
            }}>
              {(userProfile?.username || "U")[0].toUpperCase()}
            </div>
          </div>
          
          {/* User Meta */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h3 style={{ fontSize: 28, fontWeight: 600, color: "var(--text-primary)", margin: 0, fontFamily: "'Fraunces', serif", letterSpacing: "-0.01em" }}>
              {userProfile?.username || "User"}
            </h3>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "var(--bg-subtle)", padding: "6px 12px", borderRadius: 999, width: "fit-content", border: "1px solid var(--border-strong)" }}>
              <span style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: isBuilt ? "#10b981" : "var(--accent)",
                boxShadow: `0 0 8px ${isBuilt ? "rgba(16, 185, 129, 0.4)" : "var(--accent-glow)"}`,
              }} />
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: "var(--text-primary)", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 600 }}>
                {isBuilt ? "Profile complete" : "Profile incomplete"}
              </span>
            </div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: "linear-gradient(90deg, transparent, var(--border), transparent)", opacity: 0.8 }} />

        {/* Detailed Stats / Info */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 32, zIndex: 1 }}>
          {[
            { 
              label: "Email", 
              value: userProfile?.email || "Not set",
              icon: <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
            },
            { 
              label: "Focus Domain", 
              value: userProfile?.focusDomain || "Not set",
              icon: <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M2 12h4M18 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/></svg>
            },
            { 
              label: "Core Skills", 
              value: userProfile?.coreSkills || "Not set",
              icon: <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>
            },
            { 
              label: "College / University", 
              value: userProfile?.college || "Not set",
              icon: <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
            },
            { 
              label: "Course", 
              value: userProfile?.course || "Not set",
              icon: <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            },
          ].map(({ label, value, icon }) => (
            <div key={label} style={{ 
              display: "flex", 
              flexDirection: "column", 
              gap: 12, 
              background: "var(--bg-subtle)", 
              padding: "24px", 
              borderRadius: 20,
              border: "1px solid var(--border-strong)",
              transition: "transform 0.2s ease, box-shadow 0.2s ease",
            }}
            onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "var(--shadow-md)"; e.currentTarget.style.borderColor = "var(--accent-alpha-50)"; }}
            onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "none"; e.currentTarget.style.borderColor = "var(--border-strong)"; }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--accent)" }}>
                {icon}
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>
                  {label}
                </span>
              </div>
              <span style={{ fontSize: 16, fontWeight: 500, color: "var(--text-primary)", lineHeight: 1.5 }}>{value}</span>
            </div>
          ))}
        </div>

        {/* Call to Action */}
        <div style={{ zIndex: 1, marginTop: 8 }}>
          <button
            onClick={onEditProfile}
            style={{ 
              display: "inline-flex", 
              alignItems: "center", 
              justifyContent: "center",
              gap: 10, 
              padding: "16px 36px", 
              background: "linear-gradient(135deg, var(--accent) 0%, var(--accent-hover) 100%)", 
              color: "#FFF", 
              border: "none", 
              borderRadius: 999, 
              fontSize: 16, 
              fontWeight: 600, 
              cursor: "pointer", 
              transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)", 
              boxShadow: "0 8px 24px var(--accent-glow)" 
            }}
            onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px) scale(1.02)"; e.currentTarget.style.boxShadow = "0 12px 32px var(--accent-glow)"; }}
            onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0) scale(1)"; e.currentTarget.style.boxShadow = "0 8px 24px var(--accent-glow)"; }}
          >
            {isBuilt ? "Edit Profile" : "Build Profile"}
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── Dashboard Root ── */
const Dashboard = ({
  onLogout,
  userProfile,
  onEditProfile,
  onUploadResume,
  onStartSession,
  onStartCodingSession,
  sessions = [],
  onNavigate,
  initialTab = "overview",
  onViewReport,
  onDownloadReport,
  onDeleteSession,
  historyState = {},
  onClearHistoryError,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);

  return (
    <div className="animate-fadeIn" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--bg-primary)", transition: "background 0.3s ease" }}>
      <DashboardNav
        userProfile={userProfile}
        onLogout={onLogout}
        onEditProfile={onEditProfile}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onContactClick={onNavigate ? () => onNavigate("contact") : undefined}
      />
      <main style={{ maxWidth: 1100, margin: "0 auto", width: "100%", padding: "40px 32px", flex: 1 }}>
        {activeTab === "overview" && (
          <OverviewTab
            userProfile={userProfile}
            sessions={sessions}
            onUploadResume={onUploadResume}
            onStartSession={onStartSession}
            onStartCodingSession={onStartCodingSession}
            onEditProfile={onEditProfile}
            onTabChange={setActiveTab}
            onViewReport={onViewReport}
            onDownloadReport={onDownloadReport}
            loadingSessionId={historyState.loadingId}
            loadingAction={historyState.action}
            historyError={historyState.error}
            onClearHistoryError={onClearHistoryError}
          />
        )}
        {activeTab === "sessions" && (
          <SessionsTab
            sessions={sessions}
            onViewReport={onViewReport}
            onDownloadReport={onDownloadReport}
            onDeleteSession={onDeleteSession}
            loadingSessionId={historyState.loadingId}
            loadingAction={historyState.action}
            historyError={historyState.error}
            onClearHistoryError={onClearHistoryError}
            onStartSession={onStartSession}
          />
        )}
        {activeTab === "profile" && <ProfileTab userProfile={userProfile} onEditProfile={onEditProfile} />}
      </main>
    </div>
  );
};

export default Dashboard;
