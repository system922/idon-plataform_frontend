import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useInbox } from '../hooks/useInbox';
import { formatInboxTime, groupInboxPreview, sortInboxPreview } from '../utils/inboxUtils';

const QUICK_FILTERS = [
  { label: 'Todas', value: null },
  { label: 'Operativas', value: 'OPERATIONAL' },
  { label: 'Cuenta', value: 'ACCOUNT' },
  { label: 'Sistema', value: 'SYSTEM' },
];

function SeverityIcon({ severity }) {
  if (severity === 'CRITICAL') return <AlertTriangle className="inbox-severity-icon critical" size={17} />;
  if (severity === 'WARNING') return <AlertTriangle className="inbox-severity-icon warning" size={17} />;
  if (severity === 'SUCCESS') return <CheckCircle2 className="inbox-severity-icon success" size={17} />;
  return <Info className="inbox-severity-icon info" size={17} />;
}

function PreviewNotification({
  item,
  isRead = item.isRead,
  groupCount = 0,
  onClick,
}) {
  const severity = item.severity === 'CRITICAL'
    ? 'critical'
    : item.severity === 'WARNING'
      ? 'warning'
      : item.severity === 'SUCCESS'
        ? 'success'
        : 'info';

  return (
    <button
      type="button"
      className={`inbox-preview-item ${isRead ? 'read' : 'unread'} ${groupCount > 1 ? 'is-group-summary' : ''}`}
      onClick={onClick}
      aria-label={groupCount > 1 ? `Expandir ${groupCount} notificaciones similares` : undefined}
      aria-expanded={groupCount > 1 ? false : undefined}
    >
      <span className={`inbox-preview-icon ${severity}`}><SeverityIcon severity={item.severity} /></span>
      <span className="inbox-preview-copy">
        <span className="inbox-preview-title-row">
          {!isRead && <span className="inbox-unread-dot" aria-label="No leída" />}
          <strong>{item.title}</strong>
          {groupCount > 1 && <span className="inbox-preview-group-count">×{groupCount}</span>}
          <time className="inbox-preview-time" dateTime={item.createdAt}>
            {formatInboxTime(item.createdAt)}
          </time>
        </span>
        <span className={`inbox-preview-message ${severity}`}>{item.message}</span>
      </span>
      {groupCount > 1 && <ChevronDown className="inbox-preview-group-chevron" size={15} />}
    </button>
  );
}

export default function NotificationPopover({ onClose }) {
  const { previewItems, unreadCount, error, refreshPreview, markAsRead, markAllAsRead } = useInbox();
  const location = useLocation();
  const navigate = useNavigate();
  const [category, setCategory] = useState(null);
  const [filterLoading, setFilterLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const items = useMemo(() => sortInboxPreview(previewItems), [previewItems]);
  const groupedItems = useMemo(() => groupInboxPreview(items), [items]);
  const didMount = useRef(false);
  const filterRefs = useRef([]);
  const [expandedGroupKey, setExpandedGroupKey] = useState(null);
  const notificationsPath = location.pathname.startsWith('/owner/')
    ? '/owner/alertas-notificaciones'
    : '/app/alertas-notificaciones';

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    let active = true;
    setFilterLoading(true);
    setActionError('');
    refreshPreview(category).finally(() => {
      if (active) setFilterLoading(false);
    });
    return () => { active = false; };
  }, [category, refreshPreview]);

  const openNotification = async item => {
    setActionError('');
    try {
      if (!item.isRead) await markAsRead(item);
      const params = new URLSearchParams({
        source: item.source,
        detalle: item.id,
        ...(item.businessId ? { businessId: item.businessId } : {}),
      });
      navigate(`${notificationsPath}?${params.toString()}`);
      onClose();
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || requestError.message);
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    setActionError('');
    try {
      await markAllAsRead();
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || requestError.message);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleFilterKeyDown = (event, currentIndex) => {
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % QUICK_FILTERS.length;
    else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + QUICK_FILTERS.length) % QUICK_FILTERS.length;
    } else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = QUICK_FILTERS.length - 1;
    else return;

    event.preventDefault();
    setCategory(QUICK_FILTERS[nextIndex].value);
    filterRefs.current[nextIndex]?.focus();
  };

  return (
    <section className="inbox-popover" role="dialog" aria-label="Notificaciones recientes">
      <header className="inbox-popover-header">
        <div className="inbox-popover-title">
          <h2>Notificaciones</h2>
          <span className={unreadCount ? 'has-unread' : ''}>
            {unreadCount ? `${unreadCount} sin leer` : 'Todo al día'}
          </span>
        </div>
        <div className="inbox-popover-actions">
          {unreadCount > 0 && (
            <button
              type="button"
              className="inbox-mark-all"
              onClick={handleMarkAll}
              disabled={markingAll}
              aria-label={markingAll ? 'Marcando todas como leídas' : 'Marcar todas como leídas'}
            >
              <CheckCheck size={14} />
              <span className="inbox-mark-all-label">
                {markingAll ? 'Marcando...' : 'Marcar leídas'}
              </span>
            </button>
          )}
          <button type="button" className="inbox-icon-button" onClick={onClose} aria-label="Cerrar notificaciones">
            <X size={17} />
          </button>
        </div>
      </header>

      <div className="inbox-quick-filters" role="tablist" aria-label="Filtrar notificaciones">
        {QUICK_FILTERS.map((filter, index) => (
          <button
            type="button"
            role="tab"
            aria-selected={category === filter.value}
            className={category === filter.value ? 'active' : ''}
            key={filter.label}
            ref={element => { filterRefs.current[index] = element; }}
            onClick={() => setCategory(filter.value)}
            onKeyDown={event => handleFilterKeyDown(event, index)}
            tabIndex={category === filter.value ? 0 : -1}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {(error || actionError) && (
        <p className="inbox-inline-error" role="status">{actionError || error}</p>
      )}

      <div
        className={`inbox-popover-list ${filterLoading ? 'is-refreshing' : ''}`}
        aria-label="Lista de notificaciones"
        aria-busy={filterLoading}
      >
        {filterLoading ? (
          <div className="inbox-skeleton-list" role="status" aria-label="Actualizando resultados">
            {Array.from({ length: 3 }, (_, index) => (
              <div className="inbox-preview-skeleton" aria-hidden="true" key={index}>
                <span className="inbox-skeleton-avatar" />
                <span className="inbox-skeleton-copy">
                  <span className="inbox-skeleton-line title" />
                  <span className="inbox-skeleton-line message" />
                </span>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="inbox-empty">
            <Bell size={24} />
            <span>No hay notificaciones</span>
          </div>
        ) : groupedItems.map(group => {
          const representative = group.items[0];
          const isGrouped = group.items.length > 1;
          const expanded = expandedGroupKey === group.key;

          return (
            <div className="inbox-preview-group" key={group.key}>
              {isGrouped && expanded ? (
                <button
                  type="button"
                  className="inbox-preview-group-toggle"
                  onClick={() => setExpandedGroupKey(null)}
                  aria-expanded="true"
                >
                  <span>Notificaciones similares ({group.items.length})</span>
                  <ChevronUp size={15} />
                </button>
              ) : (
                <PreviewNotification
                  item={representative}
                  isRead={group.items.every(item => item.isRead)}
                  groupCount={isGrouped ? group.items.length : 0}
                  onClick={() => {
                    if (isGrouped) setExpandedGroupKey(group.key);
                    else openNotification(representative);
                  }}
                />
              )}
              {isGrouped && expanded && (
                <div className="inbox-preview-group-items">
                  {group.items.map(item => (
                    <PreviewNotification
                      item={item}
                      key={`${item.source}:${item.id}`}
                      onClick={() => openNotification(item)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <footer className="inbox-popover-footer">
        <button type="button" onClick={() => { navigate(notificationsPath); onClose(); }}>
          Ver todas las notificaciones <ArrowRight size={15} />
        </button>
      </footer>
    </section>
  );
}
