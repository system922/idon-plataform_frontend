import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiAlertCircle, FiLock, FiArrowLeft, FiInfo, FiUser, FiGlobe, FiMonitor } from 'react-icons/fi';
import { useSession } from '../../context/SessionContext';
import { getRoleDashboardPath } from '../../utils/roleNavigation';

export default function AccessDeniedPage({ moduleCode, pageCode, attemptedPath }) {
  const navigate = useNavigate();
  const { user } = useSession();
  const [userIP] = useState('No disponible');
  const [userAgent, setUserAgent] = useState('');
  const [browserInfo, setBrowserInfo] = useState({});

  // ─── OBTENER INFORMACIÓN DEL NAVEGADOR ──────────────────────────────
  const getBrowserInfo = () => {
    const ua = navigator.userAgent;
    setUserAgent(ua);
    
    let browserName = 'Desconocido';
    let osName = 'Desconocido';
    let deviceType = 'Desktop';
    
    // Detectar navegador
    if (ua.indexOf('Chrome') > -1 && ua.indexOf('Edg') === -1) browserName = 'Chrome';
    else if (ua.indexOf('Firefox') > -1) browserName = 'Firefox';
    else if (ua.indexOf('Safari') > -1 && ua.indexOf('Chrome') === -1) browserName = 'Safari';
    else if (ua.indexOf('Edg') > -1) browserName = 'Edge';
    else if (ua.indexOf('Opera') > -1 || ua.indexOf('OPR') > -1) browserName = 'Opera';
    else if (ua.indexOf('MSIE') > -1 || ua.indexOf('Trident') > -1) browserName = 'Internet Explorer';
    
    // Detectar sistema operativo
    if (ua.indexOf('Windows') > -1) osName = 'Windows';
    else if (ua.indexOf('Mac OS') > -1) osName = 'macOS';
    else if (ua.indexOf('Linux') > -1) osName = 'Linux';
    else if (ua.indexOf('Android') > -1) osName = 'Android';
    else if (ua.indexOf('iOS') > -1 || ua.indexOf('iPhone') > -1 || ua.indexOf('iPad') > -1) osName = 'iOS';
    
    // Detectar dispositivo
    if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
      deviceType = 'Tablet';
    } else if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua)) {
      deviceType = 'Mobile';
    }
    
    setBrowserInfo({ browserName, osName, deviceType });
  };

  useEffect(() => {
    getBrowserInfo();
  }, []);

  const handleGoBack = () => {
    navigate(-1);
  };

  const handleGoDashboard = () => {
    navigate(getRoleDashboardPath(user));
  };

  return (
    <div className="access-denied-page">
      <div className="access-denied-container">
        <div className="access-denied-icon">
          <FiLock size={64} color="#ef4444" />
        </div>
        
        <h1 className="access-denied-title">Acceso Denegado</h1>
        
        <p className="access-denied-message">
          No tienes permisos suficientes para acceder a esta página.
        </p>
        
        <div className="access-denied-details">
          <div className="access-denied-detail-item">
            <span className="access-denied-detail-label">
              <FiUser size={14} /> Usuario
            </span>
            <span className="access-denied-detail-value">
              {user?.firstName || user?.first_name || 'Usuario'} {user?.lastName || user?.last_name || ''}
            </span>
          </div>
          <div className="access-denied-detail-item">
            <span className="access-denied-detail-label">Email</span>
            <span className="access-denied-detail-value">{user?.email || 'No autenticado'}</span>
          </div>
          <div className="access-denied-detail-item">
            <span className="access-denied-detail-label">
              <FiGlobe size={14} /> IP
            </span>
            <span className="access-denied-detail-value">{userIP}</span>
          </div>
          <div className="access-denied-detail-item">
            <span className="access-denied-detail-label">
              <FiMonitor size={14} /> Navegador
            </span>
            <span className="access-denied-detail-value">
              {browserInfo.browserName} / {browserInfo.osName}
            </span>
          </div>
          <div className="access-denied-detail-item">
            <span className="access-denied-detail-label">
              <FiInfo size={14} /> Dispositivo
            </span>
            <span className="access-denied-detail-value">{browserInfo.deviceType}</span>
          </div>
          <div className="access-denied-detail-item">
            <span className="access-denied-detail-label">Módulo</span>
            <span className="access-denied-detail-value">{moduleCode || 'Desconocido'}</span>
          </div>
          <div className="access-denied-detail-item">
            <span className="access-denied-detail-label">Página</span>
            <span className="access-denied-detail-value">{pageCode || 'Desconocida'}</span>
          </div>
        </div>
        <div className="access-denied-audit-note">
          <FiAlertCircle size={14} />
          <span>Este intento de acceso ha sido registrado en la auditoría del sistema.</span>
        </div>
      </div>
    </div>
  );
}