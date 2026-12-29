import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageTemplate from '../../components/PageTemplate';
import { useSession } from '../../context/SessionContext';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import { fetchWithAuth } from '../../config/api';
import Table from '../../components/General/Table';
import { IconTextButton } from '../../components/General/Button';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import SectionTabs from '../../components/General/SectionTabs';
import {
  FiRefreshCw,
  FiX,
  FiAlertCircle,
  FiSearch,
  FiLock,
  FiUnlock,
  FiUser,
  FiUsers
} from 'react-icons/fi';
import CierreDeCajaPage from './PosCashRegisterPage';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── Helpers ──────────────────────────────────────────────────────────────

const money = (val) => {
  const num = Number(val);
  return isNaN(num) ? '$0.00' : num.toLocaleString('es-EC', {
    style: 'currency',
    currency: 'USD',
  });
};

const cashPointLabel = (item) => {
  const name = item.emission_point_name || item.emission_point_description;
  if (!name) return `Caja ${item.emission_point_code || '—'}`;
  return item.emission_point_code ? `${name} (${item.emission_point_code})` : name;
};

const branchLabel = (item) =>
  [item.branch_code, item.branch_name].filter(Boolean).join(' · ') || 'Sucursal no disponible';

const journeyStatusLabel = (status) => ({
  pending: 'Pendiente',
  running: 'Consolidando',
  completed: 'Consolidada',
  failed: 'Fallida',
}[status] || status);

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDateOnly = (dateStr) => {
  if (!dateStr) return '-';
  const dateOnly = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const formatClosingDateTime = (item) => {
  const closing = item?.closing;
  const closedAt = closing?.closed_at || item?.closed_at;
  if (closedAt) return formatDate(closedAt);

  const date = closing?.closing_date;
  if (!date) return formatDate(closing?.created_at);
  const dateLabel = formatDateOnly(date);
  const timeMatch = String(closing?.closing_time || '').match(/^(\d{1,2}):(\d{2})/);
  if (!timeMatch) return dateLabel;

  const hour = Number(timeMatch[1]);
  if (hour < 0 || hour > 23) return dateLabel;
  const displayHour = String(hour % 12 || 12).padStart(2, '0');
  const meridiem = hour < 12 ? 'a. m.' : 'p. m.';
  return `${dateLabel}, ${displayHour}:${timeMatch[2]} ${meridiem}`;
};

// ─── Opciones de filtro por fecha ──────────────────────────────────────────

const dateFilterOptions = [
  { value: 'all', label: 'Todas' },
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'custom', label: 'Personalizado' },
];

const ecuadorDateKey = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = type => parts.find(item => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

const CashRegisterHistorySkeleton = () => (
  <div className="cash-audit-skeleton" aria-busy="true" aria-hidden="true">
    <div className="cash-audit-skeleton-tabs">
      {[1, 2, 3].map(item => (
        <span className="cash-audit-skeleton-tab" key={item} />
      ))}
    </div>
    <div className="cash-audit-skeleton-filters">
      {[1, 2, 3, 4].map(item => (
        <span className="cash-audit-skeleton-filter" key={item} />
      ))}
      <span className="cash-audit-skeleton-filter is-search" />
    </div>
    <div className="cash-audit-skeleton-table">
      <div className="cash-audit-skeleton-table-header">
        {[1, 2, 3, 4, 5, 6].map(item => (
          <span className="cash-audit-skeleton-line" key={item} />
        ))}
      </div>
      {[1, 2, 3, 4].map(row => (
        <div className="cash-audit-skeleton-row" key={row}>
          {[1, 2, 3, 4, 5, 6].map(column => (
            <div className="cash-audit-skeleton-cell" key={column}>
              <span className="cash-audit-skeleton-label" />
              <span className="cash-audit-skeleton-line" />
            </div>
          ))}
        </div>
      ))}
    </div>
  </div>
);

// ─── Componente principal ──────────────────────────────────────────────────

export default function CashRegisterAuditPage() {
  const { user } = useSession();
  const { hasAccess } = useBusinessNavigation();
  const canReadTreasuryMovements = hasAccess('accounting', 'treasury.movements', 'read');
  const [searchParams] = useSearchParams();
  const roleNames = [user?.roleCode, user?.roleName, user?.role, user?.userType]
    .filter(Boolean)
    .map(role => String(role).trim().toLowerCase());
  const canFilterBusiness = user?.isOwner === true ||
    user?.is_owner === true ||
    roleNames.some(role => ['owner', 'admin', 'administrator', 'administrador'].includes(role));
  
  // ── Obtener businessId de sessionStorage (igual que en BusinessLayout) ──
  const getBusinessId = useCallback(() => user?.businessId || null, [user?.businessId]);

  // ── Estados ──
  const [activeTab, setActiveTab] = useState(
    searchParams.get('mode') === 'summary' ? 'closings' : 'status'
  );
  const [openings, setOpenings] = useState([]);
  const [closings, setClosings] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [datosCierre, setDatosCierre] = useState(null);
  const [mostrarCierreForm, setMostrarCierreForm] = useState(false);
  const [auditBranches, setAuditBranches] = useState([]);
  const [auditEmissionPoints, setAuditEmissionPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  
  // Filtros compartidos entre las pestañas
  const [branchFilter, setBranchFilter] = useState('all');
  const [emissionPointFilter, setEmissionPointFilter] = useState('all');
  const [recordStatusFilter, setRecordStatusFilter] = useState(
    searchParams.get('status') === 'closed' ? 'closed' : 'all'
  );
  const selectedDate = searchParams.get('date');
  const normalizedSelectedDate = selectedDate ? ecuadorDateKey(selectedDate) : '';
  const [dateFilter, setDateFilter] = useState(
    normalizedSelectedDate ? 'custom' : 'today'
  );
  const [customStartDate, setCustomStartDate] = useState(
    normalizedSelectedDate
  );
  const [customEndDate, setCustomEndDate] = useState(
    normalizedSelectedDate
  );
  const [closingSessionId, setClosingSessionId] = useState(null);
  const [showCustomDate, setShowCustomDate] = useState(false);
  const targetSessionId = searchParams.get('session_id');
  const isSummaryMode = searchParams.get('mode') === 'summary';
  const [filterUser, setFilterUser] = useState('');
  
  // Paginación
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const loadRequestId = useRef(0);

  // ── Helper: Filtro por fecha ────────────────────────────────────────────

  const getDateFilter = (dateStr, filter, startDate, endDate) => {
    if (!dateStr) return false;
    const raw = String(dateStr);
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? raw
      : ecuadorDateKey(raw);
    const todayKey = ecuadorDateKey();
    if (!dateKey || !todayKey) return false;

    switch (filter) {
      case 'today':
        return dateKey === todayKey;
      case 'week': {
        const today = new Date(`${todayKey}T12:00:00Z`);
        const weekStart = new Date(today);
        weekStart.setUTCDate(today.getUTCDate() - today.getUTCDay());
        return dateKey >= weekStart.toISOString().slice(0, 10);
      }
      case 'month': {
        return dateKey.slice(0, 7) === todayKey.slice(0, 7);
      }
      case 'custom': {
        if (startDate && endDate) {
          return dateKey >= startDate && dateKey <= endDate;
        }
        return true;
      }
      default:
        return true;
    }
  };

  // ── Cargar datos ──────────────────────────────────────────────────────

  const loadData = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    const businessId = getBusinessId();
    if (!businessId) {
      setOpenings([]);
      setClosings([]);
      setSessions([]);
      setAuditBranches([]);
      setAuditEmissionPoints([]);
      setLoading(false);
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      const sessionQuery = targetSessionId
        ? `?session_id=${encodeURIComponent(targetSessionId)}`
        : '';
      const [filtersRes, openingsRes, closingsRes, sessionsRes] = await Promise.all([
        fetchWithAuth(`/pos/cash-register/audit/filters${sessionQuery}`),
        fetchWithAuth(`/pos/cash-register/audit/openings${sessionQuery}`),
        fetchWithAuth(`/pos/cash-register/audit/closings${sessionQuery}`),
        fetchWithAuth(`/pos/cash-register/audit/sessions${sessionQuery}`)
      ]);

      const failedResponse = [filtersRes, openingsRes, closingsRes, sessionsRes]
        .find(response => !response.ok);
      if (failedResponse) throw new Error(`HTTP ${failedResponse.status}`);

      const [filtersData, openingsData, closingsData, sessionsData] = await Promise.all([
        filtersRes.json(),
        openingsRes.json(),
        closingsRes.json(),
        sessionsRes.json(),
      ]);
      if (requestId !== loadRequestId.current) return;
      setAuditBranches(Array.isArray(filtersData.branches) ? filtersData.branches : []);
      setAuditEmissionPoints(
        Array.isArray(filtersData.emissionPoints) ? filtersData.emissionPoints : []
      );
      setOpenings(Array.isArray(openingsData) ? openingsData : []);
      setClosings(Array.isArray(closingsData) ? closingsData : []);
      setSessions(Array.isArray(sessionsData) ? sessionsData : []);

    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      console.error('Error cargando datos:', err);
      setError(`Error al cargar los datos de auditoría: ${err.message}`);
      setOpenings([]);
      setClosings([]);
      setSessions([]);
      setAuditBranches([]);
      setAuditEmissionPoints([]);
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [getBusinessId, targetSessionId]);

  useEffect(() => {
    setBranchFilter('all');
    setEmissionPointFilter('all');
    setOpenings([]);
    setClosings([]);
    setSessions([]);
    setAuditBranches([]);
    setAuditEmissionPoints([]);
  }, [getBusinessId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setEmissionPointFilter('all');
  }, [branchFilter]);

  const filteredOpenings = useMemo(() => {
    const term = filterUser.trim().toLowerCase();
    return openings.filter(opening => {
      const matchesTargetSession = !targetSessionId ||
        String(opening.session_id || '') === String(targetSessionId);
      const dateValue = opening.date || opening.opened_at || opening.created_at;
      const matchesDate = dateFilter === 'all' ||
        getDateFilter(dateValue, dateFilter, customStartDate, customEndDate);
      const matchesBranch = branchFilter === 'all' ||
        String(opening.branch_id) === branchFilter;
      const matchesPoint = emissionPointFilter === 'all' ||
        String(opening.emission_point_id) === emissionPointFilter;
      const matchesStatus = recordStatusFilter === 'all' ||
        opening.status === recordStatusFilter;
      const searchText = [
        opening.user_name, opening.opened_by_name, opening.user_email, opening.opened_by_email,
        opening.user_id, opening.observaciones, opening.branch_name, opening.branch_code,
        opening.emission_point_name, opening.emission_point_description, opening.emission_point_code
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesTargetSession && matchesDate && matchesBranch && matchesPoint && matchesStatus &&
        (!term || searchText.includes(term));
    }).sort((a, b) => new Date(b.created_at || b.opened_at) - new Date(a.created_at || a.opened_at));
  }, [
    openings, branchFilter, emissionPointFilter, recordStatusFilter, dateFilter,
    customStartDate, customEndDate, filterUser, targetSessionId
  ]);

  const filteredClosings = useMemo(() => {
    const term = filterUser.trim().toLowerCase();
    return closings.filter(closing => {
      const matchesTargetSession = !targetSessionId ||
        String(closing.session_id || '') === String(targetSessionId);
      const dateValue = closing.closing_date || closing.closed_at || closing.created_at;
      const matchesDate = dateFilter === 'all' ||
        getDateFilter(dateValue, dateFilter, customStartDate, customEndDate);
      const matchesBranch = branchFilter === 'all' ||
        String(closing.branch_id) === branchFilter;
      const matchesPoint = emissionPointFilter === 'all' ||
        String(closing.emission_point_id) === emissionPointFilter;
      const matchesStatus = recordStatusFilter === 'all' ||
        recordStatusFilter === 'closed';
      const searchText = [
        closing.user_name, closing.closing_user_name, closing.user_email, closing.closing_user_email,
        closing.closing_user_id, closing.remarks, closing.branch_name, closing.branch_code,
        closing.emission_point_name, closing.emission_point_description, closing.emission_point_code
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesTargetSession && matchesDate && matchesBranch && matchesPoint && matchesStatus &&
        (!term || searchText.includes(term));
    }).sort((a, b) => new Date(b.created_at || b.closed_at) - new Date(a.created_at || a.closed_at));
  }, [
    closings, branchFilter, emissionPointFilter, recordStatusFilter, dateFilter,
    customStartDate, customEndDate, filterUser, targetSessionId
  ]);

  const filteredStatus = useMemo(() => {
    const term = filterUser.trim().toLowerCase();
    const filteredSessions = sessions.filter(session => {
      const matchesTargetSession = !targetSessionId ||
        String(session.session_id || session.id) === String(targetSessionId);
      const matchesDate = dateFilter === 'all' ||
        getDateFilter(session.opened_at, dateFilter, customStartDate, customEndDate);
      const matchesBranch = branchFilter === 'all' ||
        String(session.branch_id) === branchFilter;
      const matchesPoint = emissionPointFilter === 'all' ||
        String(session.emission_point_id) === emissionPointFilter;
      const matchesStatus = recordStatusFilter === 'all' ||
        session.status === recordStatusFilter;
      const searchText = [
        session.user_name, session.opened_by_name, session.user_email, session.opened_by_email,
        session.opened_by, session.branch_name, session.branch_code, session.emission_point_name,
        session.emission_point_description, session.emission_point_code
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesTargetSession && matchesDate && matchesBranch && matchesPoint && matchesStatus &&
        (!term || searchText.includes(term));
    }).sort((a, b) => new Date(b.opened_at) - new Date(a.opened_at));

    return {
      openings: filteredOpenings,
      closings: filteredClosings,
      sessions: filteredSessions,
    };
  }, [
    sessions, filteredOpenings, filteredClosings, branchFilter, emissionPointFilter,
    recordStatusFilter, dateFilter, customStartDate, customEndDate, filterUser,
    targetSessionId
  ]);

  // ── Handlers ──────────────────────────────────────────────────────────

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleCloseSession = async (session) => {
    const sessionId = session?.session_id || session?.id;
    if (!sessionId) return;
    setClosingSessionId(sessionId);
    setError('');
    try {
      const sessionDate = ecuadorDateKey(session.opened_at) || ecuadorDateKey();
      const [summaryRes, openingRes] = await Promise.all([
        fetchWithAuth(`/pos/cash-register/summary?date=${sessionDate}&session_id=${encodeURIComponent(sessionId)}`),
        fetchWithAuth(`/pos/cash-register/opening?date=${sessionDate}&session_id=${encodeURIComponent(sessionId)}`)
      ]);
      const summary = summaryRes.ok ? await summaryRes.json() : {};
      const opening = openingRes.ok ? await openingRes.json() : {};
      const incomesRes = await fetchWithAuth(
        `/pos/cash-register/income-extra?date=${sessionDate}&session_id=${encodeURIComponent(sessionId)}`
      );
      const incomes = incomesRes.ok ? await incomesRes.json() : [];
      setDatosCierre({
        summary,
        opening,
        incomes: Array.isArray(incomes) ? incomes : [],
        cashSession: {
          session_id: sessionId,
          branch_id: session.branch_id,
          emission_point_id: session.emission_point_id,
          emission_point_code: session.emission_point_code,
          emission_point_description: session.emission_point_description,
          opened_by: session.opened_by,
          opened_at: session.opened_at
        },
        adminClose: true
      });
      setMostrarCierreForm(true);
    } catch (closeError) {
      setError(closeError.message || 'No se pudo cerrar la caja');
    } finally {
      setClosingSessionId(null);
    }
  };

  const clearFilters = () => {
    setBranchFilter('all');
    setEmissionPointFilter('all');
    setRecordStatusFilter('all');
    setDateFilter('today');
    setFilterUser('');
    setCustomStartDate('');
    setCustomEndDate('');
    setShowCustomDate(false);
  };

  // ── Botón de refrescar (headerAction) ─────────────────────────────────

  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  // ── Columnas ────────────────────────────────────────────────────────────

  const openingColumns = [
    {
      accessor: 'date',
      label: 'Fecha',
      render: (item) => (
        <span className="cash-audit-cell-date">{formatDateOnly(item.date || item.created_at)}</span>
      )
    },
    {
      accessor: 'emission_point_code',
      label: 'Caja / Sucursal',
      render: (item) => (
        <div>
          <strong>{cashPointLabel(item)}</strong>
          <div className="cash-audit-status-muted">{branchLabel(item)}</div>
        </div>
      )
    },
    {
      accessor: 'user_name',
      label: 'Usuario',
      render: (item) => (
        <div className="cash-audit-cell-user">
          <div className="cash-audit-cell-user-name">
            <FiUser size={12} style={{ marginRight: '4px', color: 'var(--text-muted)' }} />
            {item.user_name || 'Desconocido'}
          </div>
        </div>
      )
    },
    {
      accessor: 'total_efectivo',
      label: 'Efectivo Inicial',
      render: (item) => (
        <span>
          {money(item.total_efectivo)}
        </span>
      )
    },
    {
      accessor: 'monto_banca',
      label: 'Banca Inicial',
      render: (item) => (
        <span>
          {money(item.monto_banca)}
        </span>
      )
    },
    {
      accessor: 'total_inicial',
      label: 'Total Apertura',
      render: (item) => (
        <span>
          {money(item.total_inicial)}
        </span>
      )
    },
    {
      accessor: 'observaciones',
      label: 'Observaciones',
      render: (item) => (
        <span>
          {item.observaciones || '—'}
        </span>
      )
    },
    {
      accessor: 'created_at',
      label: 'Creado',
      render: (item) => (
        <span>
          {formatDate(item.created_at)}
        </span>
      )
    }
  ];

  const closingColumns = [
    {
      accessor: 'closing_date',
      label: 'Fecha',
      render: (item) => (
        <span className="cash-audit-cell-date">{formatDateOnly(item.closing_date || item.created_at)}</span>
      )
    },
    {
      accessor: 'central_post_status',
      label: 'Tesorería',
      render: item => {
        const status = item.central_post_status || item.centralPost?.status;
        return (
          <div>
            <span>{status || 'No informado por API'}</span>
            {canReadTreasuryMovements && (
              <div><Link to="/app/treasury/movements">Ver movimientos</Link></div>
            )}
          </div>
        );
      },
    },
    {
      accessor: 'emission_point_code',
      label: 'Caja / Sucursal',
      render: (item) => (
        <div>
          <strong>{cashPointLabel(item)}</strong>
          <div className="cash-audit-status-muted">{branchLabel(item)}</div>
        </div>
      )
    },
    {
      accessor: 'closing_user_name',
      label: 'Usuario',
      render: (item) => {
        const userName = item.closing_user_name || 'Desconocido';
        return (
          <div className="cash-audit-cell-user">
            <div className="cash-audit-cell-user-name">
              <FiUser size={12} style={{ marginRight: '4px', color: 'var(--text-muted)' }} />
              {userName}
            </div>
          </div>
        );
      }
    },
    {
      accessor: 'cash_counted',
      label: 'Efectivo Contado',
      render: (item) => (
        <span>
          {money(item.cash_counted)}
        </span>
      )
    },
    {
      accessor: 'cash_system',
      label: 'Efectivo Sistema',
      render: (item) => (
        <span>
          {money(item.cash_system)}
        </span>
      )
    },
    {
      accessor: 'diff_cash',
      label: 'Diferencia Efectivo',
      render: (item) => {
        const diff = Number(item.diff_cash) || 0;
        return (
          <span>
            {diff > 0 ? '+' : ''}{money(diff)}
          </span>
        );
      }
    },
    {
      accessor: 'total_counted',
      label: 'Total Contado',
      render: (item) => (
        <span>
          {money(item.total_counted)}
        </span>
      )
    },
    {
      accessor: 'total_system',
      label: 'Total Sistema',
      render: (item) => (
        <span>
          {money(item.total_system)}
        </span>
      )
    },
    {
      accessor: 'diff_total',
      label: 'Diferencia Total',
      render: (item) => {
        const diff = Number(item.diff_total) || 0;
        return (
          <span>
            {diff > 0 ? '+' : ''}{money(diff)}
          </span>
        );
      }
    },
    {
      accessor: 'remarks',
      label: 'Observaciones',
      render: (item) => (
        <span className="cash-audit-cell-observaciones">
          {item.remarks || '—'}
        </span>
      )
    },
    {
      accessor: 'created_at',
      label: 'Creado',
      render: (item) => (
        <span className="cash-audit-cell-created">
          {formatDate(item.created_at)}
        </span>
      )
    }
  ];

  const statusRows = useMemo(() => {
    const linkedOpeningIds = new Set(
      filteredStatus.sessions.map(session => session.opening_id).filter(Boolean)
    );
    const sessionRows = filteredStatus.sessions.map(session => ({
      ...session,
      id: session.session_id,
      created_at: session.opened_at,
      user_id: session.opened_by,
      user_name: session.opened_by_name,
      user_email: session.opened_by_email,
      date: session.opened_at,
      total_inicial: session.opening_total ?? session.opening_amount,
      closing: session.closing_id ? {
        id: session.closing_id,
        closing_date: session.closing_date,
        closing_time: session.closing_time,
      } : null,
    }));
    const legacyOpeningRows = filteredStatus.openings
      .filter(opening => !linkedOpeningIds.has(opening.id))
      .map(opening => {
        const closing = filteredStatus.closings.find(item =>
          opening.journey_id && item.journey_id === opening.journey_id &&
          item.emission_point_id === opening.emission_point_id
        ) || filteredStatus.closings.find(item =>
          !opening.emission_point_id &&
          item.closing_user_id === opening.user_id &&
          item.closing_date === opening.date
        );
        return {
          ...opening,
          emission_point_description: opening.emission_point_description,
          closing: closing || null,
          status: opening.status || (closing ? 'closed' : 'pending'),
        };
      });

    return [...sessionRows, ...legacyOpeningRows];
  }, [filteredStatus]);

  const journalSummaries = useMemo(() => {
    const groups = new Map();
    statusRows.forEach(row => {
      const sessionDate = row.journey_date ||
        ecuadorDateKey(row.opened_at || row.created_at || row.date);
      const key = row.journey_id || `${row.branch_id}:${sessionDate}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          branch_code: row.branch_code,
          branch_name: row.branch_name,
          journey_date: row.journey_date || sessionDate,
          journey_status: row.consolidation_status || row.journey_status,
          total: 0,
          open: 0,
          closed: 0,
          fallbackOpen: 0,
          fallbackClosed: 0,
          hasRosterMetrics: false,
          pointIds: new Set(),
        });
      }

      const summary = groups.get(key);
      if (row.emission_point_id != null) {
        summary.pointIds.add(String(row.emission_point_id));
      }
      if (Number(row.roster_total) > 0) {
        summary.total = Number(row.roster_total);
        summary.open = Number(row.roster_open) || 0;
        summary.closed = Number(row.roster_closed) || 0;
        summary.hasRosterMetrics = true;
      } else {
        if (row.status === 'open') summary.fallbackOpen += 1;
        if (row.status === 'closed') summary.fallbackClosed += 1;
      }
    });

    return [...groups.values()].map(summary => ({
      ...summary,
      total: summary.total || summary.pointIds.size,
      open: summary.hasRosterMetrics ? summary.open : summary.fallbackOpen,
      closed: summary.hasRosterMetrics ? summary.closed : summary.fallbackClosed,
    }));
  }, [statusRows]);

  const currentJournalSummary = journalSummaries[0];
  const journalHeading = currentJournalSummary
    ? [
      currentJournalSummary.branch_code,
      currentJournalSummary.branch_name || 'Sucursal',
      currentJournalSummary.journey_date &&
        `Jornada ${formatDateOnly(currentJournalSummary.journey_date)}`,
    ].filter(Boolean).join(' · ')
    : '';
  const summaryClosing = filteredClosings[0];
  const summaryHeading = summaryClosing
    ? `Cierre de caja: ${cashPointLabel(summaryClosing)}`
    : 'Cierre de caja';
  const summaryDescription = summaryClosing
    ? `Resumen individual · ${branchLabel(summaryClosing)} · ${formatDateOnly(summaryClosing.closing_date)}`
    : 'Resumen individual de tu cierre de caja';
  const journalDescription = currentJournalSummary
    ? `${currentJournalSummary.total} cajas · ${currentJournalSummary.open} abiertas · ${currentJournalSummary.closed} cerradas${
      currentJournalSummary.journey_status
        ? ` · ${journeyStatusLabel(currentJournalSummary.journey_status)}`
        : ''
    }`
    : '';

  const statusColumns = [
    {
      accessor: 'user_name',
      label: 'Usuario',
      render: (item) => (
        <div className="cash-audit-status-user">
          <strong>{item.user_name || 'Desconocido'}</strong>
          <span>{item.user_email || 'Sin correo'}</span>
        </div>
      )
    },
    {
      accessor: 'emission_point_description',
      label: 'Caja / Sucursal',
      render: (item) => (
        <div>
          <strong>{cashPointLabel(item)}</strong>
          <div className="cash-audit-status-muted">{branchLabel(item)}</div>
        </div>
      )
    },
    {
      accessor: 'created_at',
      label: 'Apertura',
      render: (item) => formatDate(item.opened_at || item.created_at || item.date)
    },
    {
      accessor: 'closing',
      label: 'Cierre',
      render: (item) => item.closing
        ? formatClosingDateTime(item)
        : <span className="cash-audit-status-muted">—</span>
    },
    {
      accessor: 'total_inicial',
      label: 'Monto inicial',
      align: 'right',
      render: (item) => <span className="cash-audit-status-amount">{money(item.total_inicial)}</span>
    },
    {
      accessor: 'status',
      label: 'Estado',
      render: (item) => (
        <span className={`cash-audit-status-label ${item.status === 'closed' || item.closing ? 'is-closed' : 'is-pending'}`}>
          <span className="cash-audit-status-dot" aria-hidden="true" />
          {item.status === 'open' ? 'Abierta' : item.closing || item.status === 'closed' ? 'Cerrada' : 'Pendiente'}
        </span>
      )
    },
    ...(canFilterBusiness ? [{
      accessor: 'actions',
      label: 'Acciones',
      align: 'right',
      render: (item) => !isSummaryMode &&
        item.status === 'open' && !item.closing
        ? (
          <IconTextButton
            size="sm"
            variant="danger"
            icon={<FiLock size={14} />}
            ariaLabel={closingSessionId === (item.session_id || item.id)
              ? 'Cerrando...'
              : 'Cerrar caja'}
            disabled={closingSessionId !== null}
            onClick={() => handleCloseSession(item)}
          >
            {closingSessionId === (item.session_id || item.id)
              ? 'Cerrando...'
              : 'Cerrar caja'}
          </IconTextButton>
        )
        : <span className="cash-audit-status-muted">—</span>
    }] : [])
  ];

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...auditBranches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
      searchText: branch.code,
    })),
  ], [auditBranches]);

  const pointOptions = useMemo(() => {
    const points = branchFilter === 'all'
      ? auditEmissionPoints
      : auditEmissionPoints.filter(point => String(point.branch_id) === branchFilter);
    return [
      { value: 'all', label: 'Todas las cajas' },
      ...points.map(point => ({
        value: String(point.id),
        label: `Caja ${point.code}${point.name ? ` · ${point.name}` : ''}`,
        searchText: point.name,
      })),
    ];
  }, [auditEmissionPoints, branchFilter]);

  const statusOptions = [
    { value: 'all', label: 'Todos los estados' },
    { value: 'open', label: 'Abierta' },
    { value: 'closed', label: 'Cerrada' },
  ];

  const filterToolbar = (
    <div className={`cash-audit-filter-bar${canFilterBusiness ? ' cash-audit-filter-bar-business' : ''}${isSummaryMode ? ' cash-audit-filter-bar-summary' : ''}`}>
      {!isSummaryMode && (
        <div className="cash-audit-filter-control cash-audit-filter-user filter-toolbar-control">
          <span className="filter-toolbar-control-label">Buscar usuario</span>
          <Input
            type="text"
            value={filterUser}
            onChange={setFilterUser}
            size="sm"
            icon={<FiSearch size={16} />}
            clearable
            className="cash-audit-compact-input"
            aria-label="Buscar por usuario"
            placeholder="Filtrar por usuario..."
          />
        </div>
      )}
      <span className="filter-toolbar-intro">Filtrar por:</span>
      {canFilterBusiness && (
        <>
          <div className="cash-audit-filter-control filter-toolbar-control">
            <span className="filter-toolbar-control-label">Sucursal</span>
            <CustomCombobox forceDropup={false}
              options={branchOptions}
              value={branchFilter}
              onChange={setBranchFilter}
              placeholder="Sucursal"
              ariaLabel="Sucursal"
              size="sm"
              className="cash-audit-compact-combobox"
            />
          </div>
          <div className="cash-audit-filter-control filter-toolbar-control">
            <span className="filter-toolbar-control-label">Caja / punto de emisión</span>
            <CustomCombobox forceDropup={false}
              options={pointOptions}
              value={emissionPointFilter}
              onChange={setEmissionPointFilter}
              placeholder="Caja / punto de emisión"
              ariaLabel="Caja o punto de emisión"
              size="sm"
              className="cash-audit-compact-combobox"
            />
          </div>
        </>
      )}
      <div className="cash-audit-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox forceDropup={false}
          options={statusOptions}
          value={recordStatusFilter}
          onChange={setRecordStatusFilter}
          placeholder="Estado"
          ariaLabel="Estado"
          filterable={false}
          size="sm"
          className="cash-audit-compact-combobox"
        />
      </div>
      <div className="cash-audit-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Fecha</span>
        <CustomCombobox forceDropup={false}
          options={dateFilterOptions}
          value={dateFilter}
          onChange={(value) => {
            setDateFilter(value);
            if (value === 'custom') {
              setShowCustomDate(true);
            } else {
              setShowCustomDate(false);
              setCustomStartDate('');
              setCustomEndDate('');
            }
          }}
          placeholder="Fecha"
          ariaLabel="Fecha"
          filterable={false}
          size="sm"
          className="cash-audit-compact-combobox"
        />
      </div>
      {(branchFilter !== 'all' || emissionPointFilter !== 'all' ||
        recordStatusFilter !== 'all' || dateFilter !== 'today' || filterUser.trim()) && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={clearFilters}
        >
          Limpiar filtros
        </IconTextButton>
      )}
    </div>
  );

  // ── Tabs ──────────────────────────────────────────────────────────────

  const tabs = (
    <SectionTabs
      items={[
        {
          id: 'status',
          label: (
            <span className="cash-audit-tab-label">
              <FiUsers size={14} aria-hidden="true" />
              <span>Estado de caja</span>
              <span className="cash-audit-tab-badge">{statusRows.length}</span>
            </span>
          ),
        },
        {
          id: 'openings',
          label: (
            <span className="cash-audit-tab-label">
              <FiUnlock size={14} aria-hidden="true" />
              <span>Aperturas</span>
              <span className="cash-audit-tab-badge">{filteredOpenings.length}</span>
            </span>
          ),
        },
        {
          id: 'closings',
          label: (
            <span className="cash-audit-tab-label">
              <FiLock size={14} aria-hidden="true" />
              <span>Cierres</span>
              <span className="cash-audit-tab-badge">{filteredClosings.length}</span>
            </span>
          ),
        },
      ]}
      activeKey={activeTab}
      onChange={setActiveTab}
      ariaLabel="Secciones de auditoría de caja"
      idPrefix="cash-register-audit"
      className="cash-audit-page-tabs"
    />
  );

  // ── Render ──────────────────────────────────────────────────────────────

  const tableTitle = activeTab === 'status'
    ? 'Estado de caja'
    : activeTab === 'openings'
      ? 'Lista de aperturas'
      : 'Lista de cierres';
  const tableRowCount = activeTab === 'status'
    ? statusRows.length
    : activeTab === 'openings'
      ? filteredOpenings.length
      : filteredClosings.length;
  const tableSubtitle = `${tableRowCount} ${tableRowCount === 1 ? 'registro' : 'registros'}`;

  const renderContent = () => {
    if (activeTab === 'status') {
      return (
        <>
          <Table
            title={tableTitle}
            subtitle={tableSubtitle}
            data={statusRows}
            columns={statusColumns}
            keyField="id"
            toolbar={filterToolbar}
            searchable={false}
            pagination={true}
            itemsPerPage={itemsPerPage}
            itemsPerPageOptions={[10, 15, 25, 50]}
            onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
            loading={loading}
            emptyMessage="No hay sesiones ni aperturas para el filtro seleccionado"
            striped={true}
            hoverable={true}
            bordered={false}
            compact={false}
            className="cash-audit-table cash-audit-status-table"
            tableClassName="cash-audit-data-table"
          />
        </>
      );
    }

    const currentData = activeTab === 'openings' ? filteredOpenings : filteredClosings;
    const currentColumns = activeTab === 'openings' ? openingColumns : closingColumns;
    const emptyMessage = activeTab === 'openings' 
      ? 'No hay aperturas de caja registradas'
      : 'No hay cierres de caja registrados';

    return (
      <Table
        title={tableTitle}
        subtitle={tableSubtitle}
        data={currentData}
        columns={currentColumns}
        keyField="id"
        toolbar={filterToolbar}
        searchable={false}
        pagination={true}
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 15, 25, 50]}
        onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
        loading={loading}
        emptyMessage={emptyMessage}
        striped={true}
        hoverable={true}
        bordered={false}
        compact={false}
        className="cash-audit-table"
      />
    );
  };

  return (
    <PageTemplate
      title={isSummaryMode
        ? summaryHeading
        : journalHeading ? `Cuadre de caja: ${journalHeading}` : 'Cuadre de caja'}
      subtitle={isSummaryMode
        ? summaryDescription
        : journalDescription || 'Historial completo de aperturas y cierres de caja'}
      theme="business"
      loading={loading}
      loadingContent={<CashRegisterHistorySkeleton />}
      headerAction={refreshButton}
      className="cash-audit-page compact-page-template"
    >
      {error && (
        <div className="cash-audit-alert cash-audit-alert-error">
          <FiAlertCircle size={16} />
          {error}
        </div>
      )}

      {tabs}

      {isSummaryMode && (
        <div className="cash-audit-alert" style={{ marginBottom: 12 }}>
          <FiLock size={16} />
          Modo consulta: caja cerrada de hoy. No puede volver a abrirse ni guardarse otro cierre.
        </div>
      )}

      <div className="cash-audit-content-wrapper">
        {renderContent()}
      </div>

      {/* Modal de fechas personalizadas para tablas */}
      {showCustomDate && (
        <div className="cash-audit-modal-overlay" onClick={() => setShowCustomDate(false)}>
          <div className="cash-audit-modal-box" onClick={e => e.stopPropagation()}>
            <div className="cash-audit-modal-header">
              <h2>Seleccionar fechas</h2>
              <button 
                type="button" 
                onClick={() => setShowCustomDate(false)} 
                className="cash-audit-modal-close"
              >
                ×
              </button>
            </div>
            <div className="cash-audit-modal-body">
              <div className="cash-audit-date-range-picker">
                <div className="cash-audit-date-range-inputs">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    placeholder="Fecha inicial"
                    className="cash-audit-date-input"
                  />
                  <span className="cash-audit-date-range-sep">a</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    placeholder="Fecha final"
                    className="cash-audit-date-input"
                  />
                </div>
                <div className="cash-audit-date-range-actions">
                  <button 
                    onClick={() => setShowCustomDate(false)} 
                    className="cash-audit-btn-cancel"
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={() => {
                      if (customStartDate && customEndDate) {
                        setDateFilter('custom');
                        setShowCustomDate(false);
                      }
                    }} 
                    className="cash-audit-btn-apply" 
                    disabled={!customStartDate || !customEndDate}
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {mostrarCierreForm && datosCierre && (
        <CierreDeCajaPage
          cajaData={datosCierre}
          onClose={(exitoso) => {
            setMostrarCierreForm(false);
            setDatosCierre(null);
            if (exitoso) {
              loadData();
            }
          }}
        />
      )}

    </PageTemplate>
  );
}