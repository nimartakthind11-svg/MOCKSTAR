import React, { useEffect, useRef } from "react";

const LegalModal = ({ type, onClose }) => {
  const modalRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleBackdropClick = (e) => {
    e.stopPropagation();
    if (modalRef.current && !modalRef.current.contains(e.target)) onClose();
  };

  if (!type) return null;

  const content = {
    terms: {
      title: "Terms of Service",
      body: (
        <div className="legal-content">
          <h3>1. Acceptance of Terms</h3>
          <p>By accessing or using Mockstar, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our services.</p>

          <h3>2. Description of Service</h3>
          <p>Mockstar provides an AI-powered interview preparation platform. We offer resume-matched interview questions, real-time AI feedback, and progress tracking.</p>

          <h3>3. User Accounts</h3>
          <p>You must provide accurate and complete information when creating an account. You are responsible for maintaining the security of your account and password.</p>

          <h3>4. Prohibited Conduct</h3>
          <p>You agree not to use the service for any unlawful purpose or in any way that interrupts, damages, or impairs the service.</p>

          <h3>5. Changes to Terms</h3>
          <p>We reserve the right to modify these terms at any time. We will notify users of any material changes by updating the terms on our website.</p>
        </div>
      ),
    },
    privacy: {
      title: "Privacy Policy",
      body: (
        <div className="legal-content">
          <h3>1. Information We Collect</h3>
          <p>We collect information you provide directly to us, such as when you create an account, upload a resume, or participate in mock interviews. This may include your name, email address, and professional background.</p>

          <h3>2. How We Use Your Information</h3>
          <p>We use the information we collect to provide, maintain, and improve our services, including generating personalized interview questions and AI feedback.</p>

          <h3>3. Data Security</h3>
          <p>We implement reasonable security measures to protect your personal information from unauthorized access, alteration, or disclosure.</p>

          <h3>4. Sharing of Information</h3>
          <p>We do not sell your personal information. We may share information with third-party vendors who need access to such information to carry out work on our behalf.</p>

          <h3>5. Contact Us</h3>
          <p>If you have any questions about this Privacy Policy, please contact us at mocktane@gmail.com.</p>
        </div>
      ),
    },
  };

  const { title, body } = content[type] || {};

  return (
    <div className="auth-backdrop animate-fadeIn" onClick={handleBackdropClick} style={{ zIndex: 300 }}>
      <div
        ref={modalRef}
        className="auth-modal animate-scaleIn"
        style={{ maxWidth: '600px', padding: '36px', maxHeight: '80vh', overflowY: 'auto' }}
      >
        <button onClick={onClose} className="auth-close" aria-label="Close modal">
          <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <h2 className="auth-form-title" style={{ marginBottom: '24px' }}>{title}</h2>
        <div style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: '1.6' }}>
          {body}
        </div>
      </div>
    </div>
  );
};

export default LegalModal;
