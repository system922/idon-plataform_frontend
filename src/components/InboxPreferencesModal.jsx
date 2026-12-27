import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useInbox } from '../hooks/useInbox';

const SUBTYPE_LABELS = {
  UNAUTHORIZED_ACCESS: 'Acceso no autorizado',
  LOGIN_FAILURE: 'Intentos de inicio de sesión fallidos',
  ROLE_OR_PERMISSION_CHANGED: 'Cambio de rol o permisos',
  CASH_VARIANCE: 'Diferencia en cierre de caja',
};

function formatType(type) {
  if (SUBTYPE_LABELS[type]) return SUBTYPE_LABELS[type];
  return String(type || '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, character => character.toUpperCase());
}

export default function InboxPreferencesModal({ onClose, capabilities, businessId }) {
  const { loadPreferences, savePreference } = useInbox();
  const canConfigure = capabilities?.canConfigure === true;
  const channels = [
    ...(capabilities?.channels?.inApp
      ? [{ key: 'inAppEnabled', label: 'En la app', permission: 'inbox' }]
      : []),
    ...(capabilities?.channels?.push
      ? [{ key: 'pushEnabled', label: 'Push', permission: 'push' }]
      : []),
    ...(capabilities?.channels?.email
      ? [{ key: 'emailEnabled', label: 'Correo', permission: 'email' }]
      : []),
  ];
  const [preferences, setPreferences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const saveQueuesRef = useRef(new Map());

  useEffect(() => {
    if (!canConfigure) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    loadPreferences(businessId)
      .then(rows => {
        if (active) setPreferences(rows);
      })
      .catch(requestError => {
        if (active && requestError.response?.status === 403) {
          onClose();
        } else if (active) {
          setError(requestError.response?.data?.message || requestError.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [businessId, canConfigure, loadPreferences]);

  const updateChannel = (preference, channel, enabled) => {
    setError('');
    const targetBusinessId = preference.businessId || businessId;
    const queueKey = JSON.stringify([targetBusinessId || '', preference.type]);
    let queue = saveQueuesRef.current.get(queueKey);
    if (!queue) {
      queue = {
        confirmed: preference,
        pending: {},
        running: false,
      };
      saveQueuesRef.current.set(queueKey, queue);
    }

    queue.pending[channel] = enabled;
    setPreferences(rows => rows.map(row =>
      row.type === preference.type &&
      String(row.businessId || '') === String(preference.businessId || '')
        ? { ...row, [channel]: enabled }
        : row
    ));

    if (queue.running) return;
    queue.running = true;
    const persistChanges = async () => {
      try {
        while (Object.keys(queue.pending).length > 0) {
          const changes = queue.pending;
          queue.pending = {};
          try {
            await savePreference({
              type: preference.type,
              ...(targetBusinessId ? { businessId: targetBusinessId } : {}),
              ...changes,
            });
            queue.confirmed = { ...queue.confirmed, ...changes };
          } catch (requestError) {
            if (requestError.response?.status === 403) {
              queue.pending = {};
              onClose();
              return;
            }
            if (Object.keys(queue.pending).length > 0) continue;

            setPreferences(rows => rows.map(row => {
              if (
                row.type !== preference.type ||
                String(row.businessId || '') !== String(preference.businessId || '')
              ) return row;
              const restored = { ...row };
              Object.entries(changes).forEach(([key, attemptedValue]) => {
                if (restored[key] === attemptedValue) {
                  restored[key] = queue.confirmed[key];
                }
              });
              return restored;
            }));
            setError(
              requestError.response?.data?.message ||
              requestError.message ||
              'No se pudieron guardar las preferencias'
            );
          }
        }
      } finally {
        queue.running = false;
        if (saveQueuesRef.current.get(queueKey) === queue) {
          saveQueuesRef.current.delete(queueKey);
        }
      }
    };
    persistChanges();
  };

  if (!canConfigure) return null;

  return (
    <div className="inbox-preferences-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="inbox-preferences-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inbox-preferences-title"
      >
        <header className="inbox-preferences-header">
          <h2 id="inbox-preferences-title">Configuración de notificaciones</h2>
          <button type="button" className="inbox-icon-button" onClick={onClose} aria-label="Cerrar configuración">
            <X size={18} />
          </button>
        </header>
        {error && <p className="inbox-inline-error" role="alert">{error}</p>}
        <div className="inbox-preferences-list">
          {loading ? (
            <p role="status">Cargando preferencias...</p>
          ) : preferences.length === 0 ? (
            <p>No hay preferencias disponibles.</p>
          ) : (
            <>
              <div
                className="inbox-preferences-labels"
                style={{ '--inbox-channel-count': String(channels.length) }}
                aria-hidden="true"
              >
                <span>Tipo</span>
                {channels.map(channel => <span key={channel.key}>{channel.label}</span>)}
              </div>
              {preferences.map(preference => (
                <div
                  className="inbox-preference-row"
                  key={`${preference.businessId || ''}:${preference.type}`}
                  style={{ '--inbox-channel-count': String(channels.length) }}
                >
                  <strong>{formatType(preference.type)}</strong>
                  {channels.map(channel => (
                    <label key={channel.key}>
                      <span className="sr-only">{channel.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(preference[channel.key])}
                        disabled={capabilities?.canEdit?.[channel.permission] !== true}
                        aria-label={`${channel.label}: ${formatType(preference.type)}`}
                        onChange={event => updateChannel(preference, channel.key, event.target.checked)}
                      />
                    </label>
                  ))}
                </div>
              ))}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
