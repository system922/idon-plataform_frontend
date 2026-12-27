import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './CookieConsentBanner.css';

const COOKIE_CONSENT_KEY = 'idon_cookie_consent';
const LEGACY_CONSENT_KEY = 'idon_cookies_accepted';

const getSavedConsent = () => {
  const consent = localStorage.getItem(COOKIE_CONSENT_KEY);
  if (consent === 'accepted' || consent === 'rejected') return consent;

  return localStorage.getItem(LEGACY_CONSENT_KEY) === 'true' ? 'accepted' : null;
};

export default function CookieConsentBanner() {
  const [consent, setConsent] = useState(getSavedConsent);
  const [isOpen, setIsOpen] = useState(() => getSavedConsent() === null);
  const bannerRef = useRef(null);

  useEffect(() => {
    if (isOpen) bannerRef.current?.focus();
  }, [isOpen]);

  const saveConsent = (value) => {
    localStorage.setItem(COOKIE_CONSENT_KEY, value);
    localStorage.setItem(LEGACY_CONSENT_KEY, value === 'accepted' ? 'true' : 'false');
    setConsent(value);
    setIsOpen(false);
  };

  const openPreferences = () => {
    setIsOpen(true);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        className="cookie-consent-settings"
        onClick={openPreferences}
        aria-label={`Configurar cookies. Preferencia actual: ${consent === 'accepted' ? 'aceptadas' : 'rechazadas'}`}
      >
        Configurar cookies
      </button>
    );
  }

  return (
    <aside
      ref={bannerRef}
      className="cookie-consent-banner"
      aria-labelledby="cookie-consent-title"
      tabIndex="-1"
    >
      <div className="cookie-consent-copy">
        <span className="cookie-consent-icon" aria-hidden="true">🍪</span>
        <div>
          <h2 id="cookie-consent-title">Preferencias de cookies</h2>
          <p className="cookie-consent-message">
            Usamos cookies de sesión y analíticas.{' '}
            <Link to="/privacy-policy">
              Más información
            </Link>
          </p>
        </div>
      </div>

      <div className="cookie-consent-actions" aria-label="Opciones de consentimiento">
        <button
          type="button"
          className="cookie-consent-button cookie-consent-button--reject"
          onClick={() => saveConsent('rejected')}
        >
          Rechazar
        </button>
        <button
          type="button"
          className="cookie-consent-button cookie-consent-button--accept"
          onClick={() => saveConsent('accepted')}
        >
          Aceptar
        </button>
      </div>
    </aside>
  );
}
