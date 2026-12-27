import { useEffect, useState } from 'react';
import { FiAlertCircle, FiCheckCircle } from 'react-icons/fi';
import '../styles/General/Components/NetworkStatusBanner.css';

export default function NetworkStatusBanner() {
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [isReconnected, setIsReconnected] = useState(false);

  useEffect(() => {
    let reconnectTimeout;

    const handleOffline = () => {
      window.clearTimeout(reconnectTimeout);
      setIsOffline(true);
      setIsReconnected(false);
    };

    const handleOnline = () => {
      setIsOffline(false);
      setIsReconnected(true);
      window.dispatchEvent(new CustomEvent('idon:network-online'));
      window.clearTimeout(reconnectTimeout);
      reconnectTimeout = window.setTimeout(() => setIsReconnected(false), 4000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.clearTimeout(reconnectTimeout);
    };
  }, []);

  if (!isOffline && !isReconnected) return null;

  return (
    <div
      className={`network-status-banner ${isOffline ? 'is-offline' : 'is-reconnected'}`}
      role="status"
      aria-live="polite"
    >
      {isOffline ? <FiAlertCircle aria-hidden="true" /> : <FiCheckCircle aria-hidden="true" />}
      <span>
        {isOffline
          ? 'Sin conexión a internet. Revisa tu red e intenta nuevamente.'
          : 'Conexión restablecida. Actualizando información…'}
      </span>
    </div>
  );
}
