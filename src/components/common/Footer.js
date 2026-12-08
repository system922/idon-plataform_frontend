import React from 'react';
import { useNavigate } from 'react-router-dom';

const APP_VERSION = 'v2.1.2';

export default function Footer({ variant = 'dark' }) {
  const navigate = useNavigate();

  return (
    <footer className={`saas-footer saas-footer--${variant}`}>
      <div className="saas-footer__content">
        <div className="saas-footer__brand">
          <strong className="saas-footer__logo" aria-label="IDON Control">
            <span className="saas-footer__logo-id">ID</span>
            <span className="saas-footer__logo-on">ON</span>
            <span className="saas-footer__logo-name">  Control</span>
          </strong>
          <span className="saas-footer__version-separator" aria-hidden="true">|</span>
          <span className="saas-footer__version">{APP_VERSION}</span>
        </div>

        <small className="saas-footer__copy">
          © 2026 IDON CONTROL. Desarrollado por SYSTEM DESIGN.
        </small>

        <nav className="saas-footer__links" aria-label="Enlaces del pie de página">
          <button
            className="saas-footer__link"
            type="button"
            onClick={() => navigate('/privacy-policy')}
          >
            Política de privacidad
          </button>
          <span className="saas-footer__sep" aria-hidden="true">·</span>
          <button
            className="saas-footer__link"
            type="button"
            onClick={() => navigate('/terms-and-conditions')}
          >
            Términos y condiciones
          </button>
          <span className="saas-footer__sep" aria-hidden="true">·</span>
          <a
            href="https://wa.link/jhxo9m"
            target="_blank"
            rel="noopener noreferrer"
            className="saas-footer__link saas-footer__link--whatsapp"
          >
            <span className="saas-footer__wa-dot" aria-hidden="true" />
            Soporte
          </a>
        </nav>
      </div>
    </footer>
  );
}
