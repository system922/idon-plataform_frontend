import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { FiLock, FiCheckCircle, FiAlertCircle, FiArrowLeft } from 'react-icons/fi';
import { api } from '../config/api';
import Input from '../components/General/Input';
import { IconTextButton } from '../components/General/Button';
import { useAlert } from '../components/ConfirmContext';
import CookieConsentBanner from '../components/General/CookieConsentBanner';
import Logo from '../components/Logo';

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const alert = useAlert();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [email, setEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  const renderVisualPanel = () => (
    <section className="login-left image-panel-left">
      <div className="login-visual-content">
        <h1>IDON CONTROL</h1>
        <p className="login-visual-tagline">SIMPLEMENTE EFICIENTE</p>
        <p className="login-visual-description">
          Crea una nueva contraseña segura y vuelve a acceder a tu panel de control para gestionar tu empresa.
        </p>
        <button
          type="button"
          className="login-switch-button"
          onClick={() => navigate('/login')}
        >
          INICIAR SESIÓN
        </button>
      </div>
      <svg
        className="curve-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M 100 0 L 85 0 C 60 20, 60 80, 85 100 L 100 100 Z" fill="#ffffff" />
      </svg>
    </section>
  );

  useEffect(() => {
    if (!token) {
      setValidating(false);
      setTokenValid(false);
      return;
    }

    const validateToken = async () => {
      try {
        const response = await api.post('/auth/validate-reset-token', { token });
        const isValid =
          (response.data?.ok === true && response.data?.data?.valid === true) ||
          response.data?.data?.valid === true;

        if (isValid) {
          setTokenValid(true);
          setEmail(response.data?.data?.email || response.data?.email || '');
        } else {
          setTokenValid(false);
        }
      } catch (error) {
        setTokenValid(false);
      } finally {
        setValidating(false);
      }
    };

    validateToken();
  }, [token]);

  const handleSubmit = async (e) => {
    e?.preventDefault();

    if (password.length < 6) {
      await alert.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    if (password !== confirmPassword) {
      await alert.error('Las contraseñas no coinciden');
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/auth/reset-password', {
        token,
        password,
        confirmPassword
      });

      const isSuccess =
        response.data?.ok === true ||
        response.data?.success === true;

      if (isSuccess) {
        setResetSuccess(true);
        await alert.success(
          'Tu contraseña ha sido actualizada exitosamente. Ahora puedes iniciar sesión con tu nueva contraseña.',
          '¡Contraseña actualizada!'
        );
        setTimeout(() => navigate('/login'), 3000);
      } else {
        await alert.error(response.data?.message || 'Error al restablecer la contraseña');
      }
    } catch (error) {
      const message = error?.response?.data?.message || 'Error al restablecer la contraseña';
      await alert.error(message);
    } finally {
      setLoading(false);
    }
  };

  const renderPage = (content) => (
    <div className="login-page login-mode forgot-password-page" style={{ position: 'relative' }}>
      <div className="login-container">
        {renderVisualPanel()}
        <main className="login-right">
          <div className="login-right-inner">
            <div className="login-form-brand">
              <Logo size="lg" />
            </div>
            <div className="form-container">
              {content}
            </div>
          </div>
        </main>
      </div>
      <CookieConsentBanner />
    </div>
  );

  if (validating) {
    return renderPage(
      <div className="auth-form">
        <div className="spinner-brand" style={{ padding: '40px 0', textAlign: 'center' }}>
          <div className="spinner-loader spinner-loader-lg spinner-primary" />
          <p style={{ color: '#666', marginTop: 16 }}>Validando enlace...</p>
        </div>
      </div>
    );
  }

  if (!tokenValid) {
    return renderPage(
      <div className="auth-form">
        <div className="auth-icon error forgot-password-success-icon">
          <FiAlertCircle size={40} color="#dc3545" />
        </div>
        <h3 className="form-title forgot-password-title">Enlace inválido o expirado</h3>
        <p className="forgot-password-description">
          El enlace de recuperación no es válido o ya ha expirado. Solicita uno nuevo para continuar.
        </p>
        <IconTextButton
          variant="primary"
          size="md"
          inline={false}
          icon={<FiLock size={17} />}
          onClick={() => navigate('/forgot-password')}
          title="solicitar nuevo enlace"
          block={true}
          className="forgot-password-submit"
        >
          Solicitar nuevo enlace
        </IconTextButton>
      </div>
    );
  }

  if (resetSuccess) {
    return renderPage(
      <div className="auth-form">
        <div className="auth-icon success forgot-password-success-icon">
          <FiCheckCircle size={40} color="#28a745" />
        </div>
        <h3 className="form-title forgot-password-title">¡Contraseña actualizada!</h3>
        <p className="forgot-password-description">
          Tu contraseña ha sido actualizada exitosamente.
          Serás redirigido al inicio de sesión en unos segundos.
        </p>
        <IconTextButton
          variant="primary"
          size="md"
          inline={false}
          icon={<FiArrowLeft size={17} />}
          onClick={() => navigate('/login')}
          title="ir al login"
          block={true}
          className="forgot-password-submit"
        >
          Ir al inicio de sesión
        </IconTextButton>
      </div>
    );
  }

  return renderPage(
    <div className="auth-form">
      <div className="forgot-back-row">
        <Link to="/login" className="forgot-back-link">
          <FiArrowLeft size={16} /> Volver al inicio de sesión
        </Link>
      </div>

      <h3 className="form-title forgot-password-title">Restablecer contraseña</h3>

      {email && (
        <p className="forgot-password-description">
          Cuenta: <strong>{email}</strong>
        </p>
      )}

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label><FiLock size={14} /> NUEVA CONTRASEÑA</label>
          <Input
            type="password"
            value={password}
            onChange={setPassword}
            placeholder="Mínimo 6 caracteres"
            size="md"
            disabled={loading}
            required
          />
        </div>

        <div className="form-group">
          <label><FiLock size={14} /> CONFIRMAR CONTRASEÑA</label>
          <Input
            type="password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Repite tu nueva contraseña"
            size="md"
            disabled={loading}
            required
          />
          {password && confirmPassword && password !== confirmPassword && (
            <small className="hint-error">Las contraseñas no coinciden</small>
          )}
        </div>

        <IconTextButton
          variant="primary"
          size="md"
          inline={false}
          icon={<FiCheckCircle size={17} />}
          onClick={handleSubmit}
          disabled={loading || !password || !confirmPassword || password !== confirmPassword}
          title="restablecer contraseña"
          block={true}
          className="forgot-password-submit"
        >
          {loading ? (
            <>
              <span className="spinner" /> Actualizando...
            </>
          ) : (
            'Restablecer contraseña'
          )}
        </IconTextButton>
      </form>
    </div>
  );
}
