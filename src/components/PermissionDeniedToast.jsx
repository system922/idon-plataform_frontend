import React, { useEffect, useState } from 'react';
import { FiAlertCircle } from 'react-icons/fi';

export default function PermissionDeniedToast() {
  const [message, setMessage] = useState('');

  useEffect(() => {
    let timer;
    const handlePermissionDenied = event => {
      setMessage(
        event.detail?.message || 'No tienes permiso para realizar esta acción.'
      );
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(''), 4000);
    };

    window.addEventListener('idon:permission-denied', handlePermissionDenied);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('idon:permission-denied', handlePermissionDenied);
    };
  }, []);

  if (!message) return null;

  return (
    <div
      role="alert"
      style={{
        position: 'fixed',
        top: 16,
        right: 16,
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        maxWidth: 360,
        padding: '12px 16px',
        borderRadius: 8,
        background: '#b42318',
        color: '#fff',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)',
      }}
    >
      <FiAlertCircle aria-hidden="true" />
      {message}
    </div>
  );
}
