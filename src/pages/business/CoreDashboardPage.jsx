// pages/manager/ManagerDashboard.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../context/SessionContext.js';
import { fetchWithAuth } from '../../config/api.js';
import PageTemplate from '../../components/PageTemplate.jsx';
import StatsCardsSection from '../../components/StatsCardsSection.js';
import SalesChartSection from '../../components/SalesChartSection.js';
import GraphsRowSection from '../../components/GraphsRowSection.js';
import CustomCombobox from '../../components/General/CustomCombobox';
import { FiRefreshCw } from 'react-icons/fi';

const DASHBOARD_PERIOD_OPTIONS = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'day', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Este trimestre' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
];

function getEcuadorToday() {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(dateParts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getDashboardDateRange(period, customStartDate, customEndDate) {
  if (period === 'all') return { dateFrom: null, dateTo: null };
  if (period === 'custom') {
    return { dateFrom: customStartDate || null, dateTo: customEndDate || null };
  }

  const [year, month, day] = getEcuadorToday().split('-').map(Number);
  const todayDate = new Date(Date.UTC(year, month - 1, day));
  let startDate = new Date(todayDate);
  let endDate = new Date(todayDate);

  if (period === 'week') {
    const daysFromMonday = (todayDate.getUTCDay() + 6) % 7;
    startDate.setUTCDate(startDate.getUTCDate() - daysFromMonday);
    endDate = new Date(startDate);
    endDate.setUTCDate(endDate.getUTCDate() + 6);
  } else if (period === 'month') {
    startDate = new Date(Date.UTC(year, month - 1, 1));
    endDate = new Date(Date.UTC(year, month, 0));
  } else if (period === 'quarter') {
    const quarterStartMonth = Math.floor((month - 1) / 3) * 3;
    startDate = new Date(Date.UTC(year, quarterStartMonth, 1));
    endDate = new Date(Date.UTC(year, quarterStartMonth + 3, 0));
  } else if (period === 'year') {
    startDate = new Date(Date.UTC(year, 0, 1));
    endDate = new Date(Date.UTC(year, 11, 31));
  }

  return {
    dateFrom: startDate.toISOString().slice(0, 10),
    dateTo: endDate.toISOString().slice(0, 10),
  };
}

function hasBusinessWideDashboardAccess(user) {
  const roleCodes = [user?.roleCode, user?.role]
    .filter(role => typeof role === 'string')
    .map(role => role.trim().toLowerCase());
  return user?.isOwner === true ||
    user?.is_owner === true ||
    String(user?.userType || '').toLowerCase() === 'owner' ||
    roleCodes.some(role => [
      'admin',
      'administrator',
      'administrador',
      'business_admin',
      'business-administrator',
      'admin_business',
    ].includes(role));
}

// ─── SKELETON COMPONENT ──────────────────────────────────────────────────────

const DashboardSkeleton = () => (
  <div className="dashboard-skeleton">
    {/* Skeleton para Stats Cards */}
    <div className="stats-skeleton-grid">
      {[1, 2, 3, 4].map(i => (
        <div key={i} className="stats-skeleton-card">
          <div className="stats-skeleton-header">
            <div className="skeleton-line skeleton-icon" style={{ width: '24px', height: '24px', borderRadius: '50%'}} />
            <div className="skeleton-line" style={{ width: '40%' }} />
          </div>
          <div className="skeleton-line skeleton-number" style={{ width: '60%', height: '32px' }} />
          <div className="skeleton-line" style={{ width: '30%' }} />
        </div>
      ))}
    </div>

    {/* Skeleton para Gráfico de Ventas */}
    <div className="skeleton-chart-card">
      <div className="skeleton-chart-header">
        <div className="skeleton-line" style={{ width: '30%', height: '20px' }} />
        <div className="skeleton-line" style={{ width: '20%' }} />
      </div>
      <div className="skeleton-chart-body">
        {[1, 2, 3, 4, 5, 6, 7].map(i => (
          <div key={i} className="skeleton-bar" style={{ height: `${20 + Math.random() * 60}px` }} />
        ))}
      </div>
    </div>

    {/* Skeleton para Gráficos de Compras y Horas */}
    <div className="skeleton-row-grid">
      <div className="skeleton-chart-card">
        <div className="skeleton-chart-header">
          <div className="skeleton-line" style={{ width: '40%', height: '20px' }} />
        </div>
        <div className="skeleton-chart-body">
          {[1, 2, 3, 4, 5, 6, 7].map(i => (
            <div key={i} className="skeleton-bar" style={{ height: `${20 + Math.random() * 40}px` }} />
          ))}
        </div>
      </div>
      <div className="skeleton-chart-card">
        <div className="skeleton-chart-header">
          <div className="skeleton-line" style={{ width: '40%', height: '20px' }} />
        </div>
        <div className="skeleton-chart-body">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="skeleton-bar" style={{ height: `${20 + Math.random() * 50}px` }} />
          ))}
        </div>
      </div>
    </div>

    <style>{`
      .dashboard-skeleton {
        animation: fadeIn 0.3s ease;
        padding: 4px;
      }

      .stats-skeleton-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }

      .stats-skeleton-card {
        background: var(--bg-card);
        padding: 20px 24px;
        border-radius: 6px;
        border: 1px solid var(--border-color);
        box-shadow: 0 1px 3px rgba(0,0,0,0.04);
      }

      .stats-skeleton-header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 8px;
      }

      .skeleton-line {
        height: 14px;
        background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
        background-size: 200% 100%;
        border-radius: 6px;
        animation: shimmer 1.5s ease-in-out infinite;
      }

      .skeleton-number {
        height: 32px;
        border-radius: 6px;
        margin: 4px 0;
      }

      .skeleton-icon {
        border-radius: 50%;
        width: 24px;
        height: 24px;
      }

      .skeleton-chart-card {
        background: var(--bg-card);
        border-radius: 6px;
        border: 1px solid var(--border-color);
        padding: 20px;
        margin-bottom: 24px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.04);
      }

      .skeleton-chart-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
      }

      .skeleton-chart-body {
        display: flex;
        align-items: flex-end;
        justify-content: space-around;
        height: 160px;
        gap: 8px;
        padding-top: 8px;
      }

      .skeleton-bar {
        flex: 1;
        min-width: 20px;
        background: linear-gradient(180deg, #e2e8f0 0%, #f1f5f9 100%);
        border-radius: 6px 6px 0 0;
        animation: shimmer 1.5s ease-in-out infinite;
        background-size: 200% 100%;
        transition: height 0.3s ease;
      }

      .skeleton-row-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 24px;
      }

      @keyframes shimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }

      @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      @media (max-width: 768px) {
        .skeleton-row-grid {
          grid-template-columns: 1fr;
          gap: 16px;
        }

        .stats-skeleton-grid {
          grid-template-columns: 1fr 1fr;
        }

        .skeleton-chart-body {
          height: 120px;
        }
      }

      @media (max-width: 480px) {
        .stats-skeleton-grid {
          grid-template-columns: 1fr;
        }
      }
    `}</style>
  </div>
);

// ─── Helpers ────────────────────────────────────────────────────────────────

function getEcuadorDate() {
  const now = new Date();
  const ecuadorDate = new Date(now.getTime() - (5 * 60 * 60 * 1000));
  
  const year = ecuadorDate.getUTCFullYear();
  const month = String(ecuadorDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ecuadorDate.getUTCDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

const fmt = n =>
  typeof n !== 'number'
    ? '$0,00'
    : n.toLocaleString('es-EC', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

function calcHours(emp) {
  const ahora = new Date();
  const checkIn  = emp.entrada          ? new Date(emp.entrada)          : null;
  const lunchOut = emp.salida_almuerzo  ? new Date(emp.salida_almuerzo)  : null;
  const lunchIn  = emp.entrada_almuerzo ? new Date(emp.entrada_almuerzo) : null;
  const checkOut = emp.salida           ? new Date(emp.salida)           : null;

  let totalMs = 0;
  if (!checkIn) return 0;

  if (checkIn && !lunchOut && !checkOut) {
    totalMs = ahora - checkIn;
    const hours = Math.round((totalMs / 3_600_000) * 100) / 100;
    return hours > 0 ? hours : 0;
  }

  if (checkIn && lunchOut && !lunchIn && !checkOut) {
    totalMs = lunchOut - checkIn;
    const hours = Math.round((totalMs / 3_600_000) * 100) / 100;
    return hours > 0 ? hours : 0;
  }

  if (checkIn && lunchOut && lunchIn && !checkOut) {
    totalMs = (lunchOut - checkIn) + (ahora - lunchIn);
    const hours = Math.round((totalMs / 3_600_000) * 100) / 100;
    return hours > 0 ? hours : 0;
  }

  if (checkIn && lunchOut && lunchIn && checkOut) {
    totalMs = (lunchOut - checkIn) + (checkOut - lunchIn);
    const hours = Math.round((totalMs / 3_600_000) * 100) / 100;
    return hours > 0 ? hours : 0;
  }

  if (checkIn && checkOut && !lunchOut && !lunchIn) {
    totalMs = checkOut - checkIn;
    const hours = Math.round((totalMs / 3_600_000) * 100) / 100;
    return hours > 0 ? hours : 0;
  }

  return 0;
}

function toArray(data) {
  return Array.isArray(data) ? data : data?.data ?? [];
}

// ─── Componente Principal ────────────────────────────────────────────────────

export default function ManagerDashboard() {
  const { logout, user } = useSession();
  const navigate = useNavigate();
  
  const today = getEcuadorDate();
  const businessWideAccess = hasBusinessWideDashboardAccess(user);

  const [stats, setStats] = useState({});
  const [graphData, setGraphData] = useState({ sales: [], purchases: [], hours: [] });
  const [loading, setLoading] = useState(true);
  const [graphLoading, setGraphLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [branchFilter, setBranchFilter] = useState('all');
  const [emissionPointFilter, setEmissionPointFilter] = useState('all');
  const [period, setPeriod] = useState('day');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  useEffect(() => {
    if (businessWideAccess && period === 'custom' &&
        (!customStartDate || !customEndDate || customStartDate > customEndDate)) {
      setStats({});
      setGraphData(current => ({ ...current, sales: [], purchases: [] }));
      setLoading(false);
      setGraphLoading(false);
      setError('Selecciona un rango de fechas personalizado válido.');
      return undefined;
    }

    setError('');
    fetchStats();
    let idleId;
    let timeoutId;
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(
        () => fetchGraphs(),
        { timeout: 1200 }
      );
    } else {
      timeoutId = window.setTimeout(fetchGraphs, 300);
    }
    return () => {
      if (idleId != null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId != null) window.clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    businessWideAccess,
    branchFilter,
    emissionPointFilter,
    period,
    customStartDate,
    customEndDate,
  ]);

  async function fetchStats() {
    try {
      setLoading(true);
      const params = new URLSearchParams({ date: today });
      if (businessWideAccess) {
        params.set('period', period);
        if (branchFilter !== 'all') params.set('branch_id', branchFilter);
        if (emissionPointFilter !== 'all') {
          params.set('emission_point_id', emissionPointFilter);
        }
        const range = getDashboardDateRange(period, customStartDate, customEndDate);
        if (range.dateFrom) params.set('date_from', range.dateFrom);
        if (range.dateTo) params.set('date_to', range.dateTo);
      }
      const res = await fetchWithAuth(`/dashboard/stats?${params.toString()}`);
      if (!res.ok) {
        throw new Error('Error al cargar estadísticas');
      }
      const json = await res.json();
      const data = json.data ?? json;
      setStats(data);
      setGraphData(current => ({
        ...current,
        sales: toArray(data.sales_by_day),
        purchases: toArray(data.purchases_by_day),
      }));
    } catch (err) {
      setError('Error al cargar estadísticas');
      setStats({});
      setGraphData(current => ({ ...current, sales: [], purchases: [] }));
    } finally {
      setLoading(false);
    }
  }

  async function fetchGraphs() {
    if (!businessWideAccess) {
      setGraphLoading(false);
      return;
    }

    try {
      setGraphLoading(true);
      const attendanceRes = await fetchWithAuth('/attendance/today');
      const attendanceData = attendanceRes.ok
        ? await attendanceRes.json()
        : [];

      const hours = toArray(attendanceData)
        .map(emp => {
          const h = calcHours(emp);
          return { day: emp.full_name?.split(' ')[0] ?? `Emp ${emp.employee_id}`, hours: h };
        });

      setGraphData(current => ({ ...current, hours }));
    } catch (err) {
      setGraphData(current => ({ ...current, hours: [] }));
    } finally {
      setGraphLoading(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    setError('');
    try {
      await Promise.all([fetchStats(), fetchGraphs()]);
    } catch {
      setError('Error al actualizar los datos');
    } finally {
      setRefreshing(false);
    }
  }

  const salesTotal     = Number(stats?.total_cobrado)  || 0;
  const ticketsCount   = Number(stats?.tickets_count)  || 0;
  const purchasesTotal = Math.abs(Number(stats?.expenses_total) || 0);
  const salesMonth     = Number(stats?.sales_month)    || 0;
  const balance        = salesTotal - purchasesTotal;

  const statsData = {
    sales:     { total: salesTotal, tickets: ticketsCount, month: salesMonth },
    purchases: { total: purchasesTotal },
    balance,
    receivable: {
      balance: Number(stats?.receivable_balance) || 0,
      count: Number(stats?.receivable_count) || 0,
      createdToday: Number(stats?.credit_sales_today) || 0,
    },
  };
  const cashSession = stats?.cash_session;
  const filterOptions = stats?.filters || { sucursales: [], puntos_emision: [] };
  const branchOptions = [
    { value: 'all', label: 'Todas las sucursales' },
    ...(filterOptions.sucursales || []).map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ];
  const emissionPointOptions = [
    { value: 'all', label: 'Todos los puntos de emisión' },
    ...(filterOptions.puntos_emision || [])
      .filter(point => branchFilter === 'all' ||
        String(point.branch_id) === String(branchFilter))
      .map(point => ({
        value: String(point.id),
        label: `${point.code ? `${point.code} · ` : ''}${point.name || `Punto ${point.id}`}`,
      })),
  ];
  const periodLabel = DASHBOARD_PERIOD_OPTIONS.find(option => option.value === period)?.label || 'Hoy';
  const dashboardSubtitle = businessWideAccess
    ? 'Resumen general de ventas y operación'
    : cashSession
    ? `Caja ${cashSession.emission_point_code || ''} · ${cashSession.branch_name || 'Sucursal'} · ${cashSession.cashier_name || 'Usuario'}`
    : stats?._debug?.empty_session_scope
      ? 'Sin sesión de caja disponible'
      : 'Resumen ejecutivo';
  const dashboardFilters = businessWideAccess && (
    <section className="rd-dashboard-filters" aria-label="Filtros del dashboard">
      <label className="rd-dashboard-filter">
        <span className="rd-dashboard-filter-label">Sucursal</span>
        <CustomCombobox
          forceDropup={false}
          options={branchOptions}
          value={branchFilter}
          onChange={value => {
            setEmissionPointFilter('all');
            setBranchFilter(value);
          }}
          ariaLabel="Filtrar dashboard por sucursal"
          filterable={branchOptions.length > 6}
          size="sm"
        />
      </label>
      <label className="rd-dashboard-filter">
        <span className="rd-dashboard-filter-label">Punto de emisión</span>
        <CustomCombobox
          forceDropup={false}
          options={emissionPointOptions}
          value={emissionPointFilter}
          onChange={setEmissionPointFilter}
          ariaLabel="Filtrar dashboard por punto de emisión"
          filterable={emissionPointOptions.length > 6}
          disabled={emissionPointOptions.length <= 1}
          size="sm"
        />
      </label>
      <label className="rd-dashboard-filter">
        <span className="rd-dashboard-filter-label">Período</span>
        <CustomCombobox
          forceDropup={false}
          options={DASHBOARD_PERIOD_OPTIONS}
          value={period}
          onChange={setPeriod}
          ariaLabel="Filtrar dashboard por período"
          filterable={false}
          size="sm"
        />
      </label>
      {businessWideAccess && period === 'custom' && (
        <div className="rd-dashboard-date-range">
          <label className="rd-dashboard-filter">
            <span className="rd-dashboard-filter-label">Desde</span>
            <input
              className="rd-dashboard-date-input"
              type="date"
              value={customStartDate}
              onChange={event => setCustomStartDate(event.target.value)}
              aria-label="Fecha inicial del período"
            />
          </label>
          <label className="rd-dashboard-filter">
            <span className="rd-dashboard-filter-label">Hasta</span>
            <input
              className="rd-dashboard-date-input"
              type="date"
              value={customEndDate}
              onChange={event => setCustomEndDate(event.target.value)}
              aria-label="Fecha final del período"
            />
          </label>
        </div>
      )}
    </section>
  );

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
  const dashboardControls = (
    <div className={`core-dashboard-controls${businessWideAccess ? '' : ' core-dashboard-controls--no-filters'}`}>
      {dashboardFilters}
      {refreshButton}
    </div>
  );

  // ✅ SI ESTÁ CARGANDO, MOSTRAR SKELETON
  if (loading) {
    return (
      <PageTemplate 
        title="Panel de control"
        subtitle={dashboardSubtitle}
        className="rd-retail-dashboard-template"
        loading={false}
        error={error}
        onRetry={handleRefresh}
      >
        <div className="custom-dashboard">
          <div className="core-dashboard-controls core-dashboard-controls--no-filters">
            {refreshButton}
          </div>
          <DashboardSkeleton />
        </div>
      </PageTemplate>
    );
  }

  return (
    <PageTemplate 
      title="Panel de control"
      subtitle={dashboardSubtitle}
      className="rd-retail-dashboard-template"
      loading={loading}
      error={error}
      onRetry={handleRefresh}
    >
      <div className="custom-dashboard">
        {dashboardControls}
        <StatsCardsSection stats={statsData} periodLabel={periodLabel} />
        <SalesChartSection salesData={graphData.sales} periodLabel={periodLabel} />
        <GraphsRowSection 
          purchasesData={graphData.purchases}
          hoursData={graphData.hours}
          graphLoading={graphLoading}
          businessWideAccess={businessWideAccess}
          sessionSalesData={toArray(stats?.sales_by_hour)}
          cashSessionActive={Boolean(cashSession)}
        />
      </div>
    </PageTemplate>
  );
}