import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  Circle,
  Info,
  Settings,
} from 'lucide-react';
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useSearchParams,
} from 'react-router-dom';
import PageTemplate from '../../components/PageTemplate';
import SectionTabs from '../../components/General/SectionTabs';
import InboxPreferencesModal from '../../components/InboxPreferencesModal';
import { useSession } from '../../context/SessionContext';
import { useInbox, useInboxAccess } from '../../hooks/useInbox';
import {
  formatInboxTime,
  isAllowedInboxActionUrl,
} from '../../utils/inboxUtils';
import {
  normalizeInboxActionUrl,
  notificationActionLabel,
  presentNotificationDetails,
  resolveInboxActionUrl,
} from '../../utils/notificationPresentation';
import '../../styles/Inbox.css';

const FILTERS = [
  { id: 'all', label: 'Todas', category: null },
  { id: 'unread', label: 'No leídas', unread: true },
  { id: 'operational', label: 'Operativas', category: 'OPERATIONAL' },
  { id: 'account', label: 'Cuenta', category: 'ACCOUNT' },
  { id: 'system', label: 'Sistema', category: 'SYSTEM' },
];

function SeverityIcon({ severity, size = 17 }) {
  if (severity === 'CRITICAL' || severity === 'WARNING') {
    return <AlertTriangle className={`inbox-severity-icon ${severity.toLowerCase()}`} size={size} />;
  }
  if (severity === 'SUCCESS') return <Check className="inbox-severity-icon success" size={size} />;
  return <Info className="inbox-severity-icon info" size={size} />;
}

function DisplayDetails({ details }) {
  const rows = presentNotificationDetails({ details });
  if (!rows.length) return null;
  return (
    <section className="inbox-detail-details">
      <h3>Detalles</h3>
      <table className="inbox-detail-fields">
        <tbody>
          {rows.map(row => (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              <td>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function AlertasNotificaciones() {
  const { selectedBusiness } = useSession();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const targetBusinessId = searchParams.get('businessId') || selectedBusiness?.id || null;
  const access = useInboxAccess(targetBusinessId);
  const loading = access.loading;
  if (loading) {
    return <main className="inbox-feature-gate" role="status">Verificando disponibilidad del módulo...</main>;
  }
  if (!access.canView) {
    return (
      <main className="inbox-feature-gate" role="status">
        <h1>Sin acceso a notificaciones</h1>
        <p>No tienes permiso para ver las notificaciones de esta empresa.</p>
      </main>
    );
  }
  return <EnabledAlertasNotificaciones access={access} businessId={targetBusinessId} />;
}

function EnabledAlertasNotificaciones({ access, businessId }) {
  const {
    unreadCount,
    fetchInbox,
    fetchDetail,
    markAsRead,
    markAllAsRead,
  } = useInbox();
  const { selectedBusiness, selectBusiness } = useSession();
  const { ownerBusinesses = [], ownerBusinessNavigation = {} } = useOutletContext() || {};
  const activeBusinessId = selectedBusiness?.id ? String(selectedBusiness.id) : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [activeFilter, setActiveFilter] = useState(FILTERS[0]);
  const [selected, setSelected] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const currentBusinessId = useRef(activeBusinessId);
  const queryBusinessId = useRef(activeBusinessId);
  const targetBusinessId = businessId || activeBusinessId;

  useEffect(() => {
    if (searchParams.get('config') === '1' &&
        access.canConfigure === true) {
      setPreferencesOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('config');
      setSearchParams(nextParams, { replace: true });
    }
  }, [access.canConfigure, searchParams, setSearchParams]);

  const listParams = useMemo(() => ({
    limit: 20,
    ...(activeFilter.category ? { category: activeFilter.category } : {}),
    ...(activeFilter.unread ? { isRead: false } : {}),
  }), [activeFilter]);

  const loadFirstPage = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoadingList(true);
    setItems([]);
    setNextCursor(null);
    setError('');
    try {
      const result = await fetchInbox(listParams, targetBusinessId);
      if (currentRequestId !== requestId.current) return;
      setItems(Array.isArray(result.data) ? result.data : []);
      setNextCursor(result.nextCursor || null);
    } catch (requestError) {
      if (currentRequestId === requestId.current) {
        setError(requestError.response?.status === 403
          ? ''
          : requestError.response?.data?.message || requestError.message);
      }
    } finally {
      if (currentRequestId === requestId.current) setLoadingList(false);
    }
  }, [activeBusinessId, fetchInbox, listParams, targetBusinessId]);

  useEffect(() => {
    loadFirstPage();
    setSelected(null);
  }, [loadFirstPage]);

  useEffect(() => {
    if (currentBusinessId.current === activeBusinessId) return;
    currentBusinessId.current = activeBusinessId;
    queryBusinessId.current = null;
    setSelected(null);
    setItems([]);
    setSearchParams({}, { replace: true });
  }, [activeBusinessId, setSearchParams]);

  const loadDetail = useCallback(item => {
    if (!item) return;
    setSelected(item);
    setLoadingDetail(true);
    setError('');
    queryBusinessId.current = activeBusinessId;
    setSearchParams({
      source: item.source,
      detalle: item.id,
      ...(item.businessId ? { businessId: item.businessId } : {}),
    }, { replace: false });
  }, [activeBusinessId, setSearchParams]);

  useEffect(() => {
    const source = searchParams.get('source');
    const id = searchParams.get('detalle');
    const targetBusinessId = searchParams.get('businessId');
    if (!source || !id || queryBusinessId.current !== activeBusinessId) return;
    let active = true;
    setLoadingDetail(true);
    setError('');
    fetchDetail(source, id, targetBusinessId || activeBusinessId)
      .then(async detail => {
        if (!active) return;
        let current = {
          ...detail,
          businessId: targetBusinessId || activeBusinessId || detail.businessId,
        };
        if (!current.isRead) {
          await markAsRead(current);
          current = { ...current, isRead: true, readAt: new Date().toISOString() };
        }
        if (active) {
          setSelected(current);
          setItems(rows => {
            const exists = rows.some(row =>
              (row.businessId || activeBusinessId) === (current.businessId || activeBusinessId) &&
              row.source === current.source &&
              row.id === current.id
            );
            return exists
              ? rows.map(row =>
                (row.businessId || activeBusinessId) === (current.businessId || activeBusinessId) &&
                row.source === current.source &&
                row.id === current.id
                  ? current
                  : row
              )
              : [current, ...rows];
          });
        }
      })
      .catch(requestError => {
        if (active) {
          setError(requestError.response?.status === 403
            ? ''
            : requestError.response?.data?.message || requestError.message);
        }
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => { active = false; };
  }, [activeBusinessId, searchParams, fetchDetail, markAsRead]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    const currentRequestId = requestId.current;
    setLoadingMore(true);
    setError('');
    try {
      const result = await fetchInbox(
        { ...listParams, cursor: nextCursor },
        targetBusinessId
      );
      if (currentRequestId === requestId.current) {
        setItems(rows => [...rows, ...(Array.isArray(result.data) ? result.data : [])]);
        setNextCursor(result.nextCursor || null);
      }
    } catch (requestError) {
      if (currentRequestId === requestId.current) {
        setError(requestError.response?.status === 403
          ? ''
          : requestError.response?.data?.message || requestError.message);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    setError('');
    try {
      await markAllAsRead(targetBusinessId);
      setItems(rows => rows.map(item => ({
        ...item,
        isRead: true,
        readAt: item.readAt || new Date().toISOString(),
      })));
      if (selected) setSelected(item => item ? {
        ...item,
        isRead: true,
        readAt: item.readAt || new Date().toISOString(),
      } : item);
    } catch (requestError) {
      setError(requestError.response?.status === 403
        ? ''
        : requestError.response?.data?.message || requestError.message);
    } finally {
      setMarkingAll(false);
    }
  };

  const isOwnerLayout = location.pathname.startsWith('/owner/');
  const actionBusinessId = selected?.businessId || targetBusinessId;
  const normalizedActionUrl = normalizeInboxActionUrl(selected?.actionUrl);
  const resolvedActionUrl = isAllowedInboxActionUrl(normalizedActionUrl)
    ? resolveInboxActionUrl(normalizedActionUrl, {
      ownerLayout: isOwnerLayout,
      businessId: actionBusinessId,
      ownerBusinessNavigation,
    })
    : null;

  const runAction = async () => {
    if (!resolvedActionUrl) return;
    if (normalizedActionUrl === '/account/billing') {
      navigate(isOwnerLayout
        ? `/owner/profile?section=billing&businessId=${encodeURIComponent(actionBusinessId || '')}`
        : '/app/profile');
      return;
    }
    if (isOwnerLayout && actionBusinessId) {
      const business = ownerBusinesses.find(
        item => String(item.id) === String(actionBusinessId)
      );
      if (business && String(selectedBusiness?.id) !== String(actionBusinessId)) {
        const result = await selectBusiness(business.id);
        if (!result.success) {
          setError(result.error || 'No se pudo cambiar a la empresa seleccionada');
          return;
        }
      }
    }
    navigate(resolvedActionUrl);
  };

  const chooseFilter = filter => {
    setActiveFilter(filter);
    setSearchParams({}, { replace: false });
  };
  const chooseFilterById = filterId => {
    const filter = FILTERS.find(option => option.id === filterId);
    if (!filter) throw new Error(`Filtro de notificaciones desconocido: ${filterId}`);
    chooseFilter(filter);
  };
  const selectedActionUrl = resolvedActionUrl;

  return (
    <PageTemplate
      title="Alertas y Notificaciones"
      subtitle="Consulta tus alertas y el historial de actividad de esta empresa."
      theme="business"
      className="inbox-page-template"
    >
      <main className="inbox-page">
        <div className="inbox-page-toolbar">
          {access.canConfigure === true && (
            <button type="button" className="inbox-page-button" onClick={() => setPreferencesOpen(true)}>
              <Settings size={16} /> Configuración de notificaciones
            </button>
          )}
          <button
            type="button"
            className="inbox-page-button primary"
            onClick={handleMarkAll}
            disabled={markingAll || unreadCount === 0}
          >
            <CheckCheck size={16} /> {markingAll ? 'Marcando...' : 'Marcar todas como leídas'}
          </button>
        </div>

        <SectionTabs
          items={FILTERS.map(filter => ({
            id: filter.id,
            label: (
              <span className="inbox-filter-tab-label">
                <span>{filter.label}</span>
                {filter.unread && unreadCount > 0 && (
                  <span className="inbox-unread-count">{unreadCount}</span>
                )}
              </span>
            ),
          }))}
          activeKey={activeFilter.id}
          onChange={chooseFilterById}
          ariaLabel="Filtros de notificaciones"
          idPrefix="inbox-filter"
        />

        {error && <div className="inbox-page-error" role="alert">{error}</div>}

        <div className="inbox-content-grid">
          <section
            id="inbox-filter-panel"
            role="tabpanel"
            aria-labelledby={`inbox-filter-tab-${activeFilter.id}`}
            tabIndex={0}
            className="inbox-list-panel"
          >
            <header className="inbox-list-heading">
              <h2>{activeFilter.label}</h2>
            </header>
            <div className="inbox-list-items" aria-busy={loadingList}>
              {loadingList ? (
                <div className="inbox-page-empty" role="status">Cargando notificaciones...</div>
              ) : items.length === 0 ? (
                <div className="inbox-page-empty">
                  <Bell size={25} />
                  <span>No hay notificaciones para este filtro.</span>
                </div>
              ) : items.map(item => (
                <button
                  type="button"
                  key={`${item.businessId || activeBusinessId || 'tenant'}:${item.source}:${item.id}`}
                  className={`inbox-list-item ${item.isRead ? 'read' : 'unread'} ${selected?.source === item.source && selected?.id === item.id ? 'active' : ''}`}
                  onClick={() => loadDetail(item)}
                >
                  <span className="inbox-list-icon"><SeverityIcon severity={item.severity} /></span>
                  <span className="inbox-list-item-copy">
                    <strong>{item.title}</strong>
                    <span>{item.message}</span>
                    <time dateTime={item.createdAt}>{formatInboxTime(item.createdAt)}</time>
                  </span>
                  <span className="inbox-list-item-state">
                    {item.isRead ? <ChevronRight size={17} /> : <Circle className="inbox-unread-dot" size={9} fill="currentColor" />}
                  </span>
                </button>
              ))}
            </div>
            {nextCursor && (
              <button type="button" className="inbox-load-more" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Cargando...' : 'Cargar más'}
              </button>
            )}
          </section>

          <article className="inbox-detail-panel" aria-label="Detalle de notificación">
            {loadingDetail ? (
              <div className="inbox-detail-empty" role="status">Cargando detalle...</div>
            ) : !selected ? (
              <div className="inbox-detail-empty">
                <Bell size={30} />
                <strong>Selecciona una notificación</strong>
                <span>El detalle aparecerá aquí.</span>
              </div>
            ) : (
              <>
                <header className="inbox-detail-head">
                  <span className="inbox-detail-severity"><SeverityIcon severity={selected.severity} size={25} /></span>
                  <div>
                    <h2>{selected.title}</h2>
                    <p>{formatInboxTime(selected.createdAt)} · {selected.category}</p>
                  </div>
                </header>
                <p className="inbox-detail-message">{selected.message}</p>
                {selected.imageUrl && (
                  <img className="inbox-detail-image" src={selected.imageUrl} alt="" />
                )}
                <DisplayDetails details={selected.details} />
                {selectedActionUrl && isAllowedInboxActionUrl(selectedActionUrl) && (
                  <button type="button" className="inbox-page-button primary inbox-detail-action" onClick={runAction}>
                    {notificationActionLabel(selected)} <ChevronRight size={16} />
                  </button>
                )}
              </>
            )}
          </article>
        </div>
      </main>
      {preferencesOpen && access.canConfigure === true && (
        <InboxPreferencesModal
          capabilities={access}
          businessId={targetBusinessId}
          onClose={() => setPreferencesOpen(false)}
        />
      )}
    </PageTemplate>
  );
}
