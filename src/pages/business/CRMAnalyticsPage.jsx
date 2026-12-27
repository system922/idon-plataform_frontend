// src/pages/business/CrmAnalytics.jsx
import { useState, useEffect, useCallback } from 'react';
import { useSession } from '../../context/SessionContext'; 
import PageTemplate from '../../components/PageTemplate';
import {
  TrendingUp, CheckCircle, AlertCircle, Info, X, Layout,
  Users as UsersIcon,
  PieChart as PieChartIcon,
  Award as AwardIcon
} from 'react-feather';
import { FiRefreshCw } from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api';
import CustomCombobox from '../../components/General/CustomCombobox';
import '../../styles/CrmAnalytics.css';

// ── IMPORTAR COMPONENTES DE TABS ──
import TabResumen from '../../components/General/Tabs/TabResumen';
import TabVentas from '../../components/General/Tabs/TabVentas';
import TabClientes from '../../components/General/Tabs/TabClientes';
import TabSegmentacion from '../../components/General/Tabs/TabSegmentacion';
import TabRanking from '../../components/General/Tabs/TabRanking';
import SectionTabs from '../../components/General/SectionTabs';

// ── CONFIGURACIÓN ──
const ECUADOR_TIMEZONE = 'America/Guayaquil';

const COLORS = {
  primary: 'var(--primary)',
  primaryLight: '#8b5cf6',
  primaryDark: '#4f2dbd',
  success: '#10b981',
  successLight: '#34d399',
  warning: '#f59e0b',
  danger: '#ef4444',
  info: '#3b82f6',
  purple: '#8b5cf6',
  pink: '#ec4899',
  gray: '#6b7280',
  grayLight: '#9ca3af',
  grayDark: '#4b5563'
};

// ── UTILIDADES ──
export const formatUtils = {
  currency: (value) => {
    const num = Number(value) || 0;
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  },

  number: (value) => {
    const num = Number(value) || 0;
    return num.toLocaleString('es-EC');
  },

  compactNumber: (value) => {
    const num = Number(value) || 0;
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
  },

  percentage: (value, total) => {
    if (!total || total === 0) return '0%';
    return ((Number(value) / total) * 100).toFixed(1) + '%';
  },

  date: (dateString) => {
    if (!dateString) return '-';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('es-EC', {
        timeZone: ECUADOR_TIMEZONE,
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return '-';
    }
  },

  monthName: (monthNumber) => {
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return months[parseInt(monthNumber) - 1] || monthNumber;
  },

  dayName: (dayName) => {
    const days = {
      Monday: 'Lun',
      Tuesday: 'Mar',
      Wednesday: 'Mié',
      Thursday: 'Jue',
      Friday: 'Vie',
      Saturday: 'Sáb',
      Sunday: 'Dom'
    };
    return days[dayName] || dayName?.substring(0, 3) || '-';
  }
};

// ─── SKELETON ──────────────────────────────────────────────────────────────────

const CrmAnalyticsSkeleton = () => (
  <div className="crm-analytics-container" aria-busy="true">
    {/* Skeleton para Tabs */}
    <div className="crm-tabs-skeleton">
      {[1, 2, 3, 4, 5].map(i => (
        <div key={i} className="skeleton-tab">
          <div className="skeleton-line" style={{ width: '16px', height: '16px', borderRadius: '50%'}} />
          <div className="skeleton-line" style={{ width: '60px' }} />
        </div>
      ))}
    </div>

    {/* Skeleton para contenido */}
    <div className="tab-content-skeleton">
      <section className="rd-kpi-strip crm-analytics-kpis crm-analytics-kpis-skeleton" aria-label="Resumen de clientes" aria-hidden="true">
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="rd-kpi">
            <div className="rd-kpi-label">
              <div className="skeleton-line" style={{ width: '60%' }} />
            </div>
            <div className="rd-kpi-value">
              <div className="skeleton-line skeleton-number" style={{ width: '70%' }} />
            </div>
            <div className="rd-kpi-meta">
              <div className="skeleton-line" style={{ width: '80%' }} />
            </div>
          </div>
        ))}
      </section>

      {/* Gráficos */}
      <div className="skeleton-charts-grid">
        <div className="skeleton-chart-card">
          <div className="skeleton-line" style={{ width: '40%', height: '20px', marginBottom: '16px' }} />
          <div className="skeleton-bars">
            {[1, 2, 3, 4, 5, 6, 7].map(i => (
              <div key={i} className="skeleton-bar" style={{ height: `${20 + Math.random() * 60}px` }} />
            ))}
          </div>
        </div>
        <div className="skeleton-chart-card">
          <div className="skeleton-line" style={{ width: '40%', height: '20px', marginBottom: '16px' }} />
          <div className="skeleton-donut">
            <div className="skeleton-circle" />
          </div>
        </div>
      </div>
    </div>

    <style>{`
      .crm-tabs-skeleton {
        display: flex;
        gap: 4px;
        margin-bottom: 24px;
        border-bottom: 1px solid var(--border-color);
        padding-bottom: 4px;
      }

      .skeleton-tab {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        border-radius: 6px;
      }

      .crm-analytics-kpis-skeleton {
        margin-bottom: 24px;
      }

      .skeleton-charts-grid {
        display: grid;
        grid-template-columns: 2fr 1fr;
        gap: 24px;
        margin-bottom: 24px;
      }

      .skeleton-chart-card {
        padding: 20px;
        background: var(--bg-card);
        border-radius: 6px;
        border: 1px solid var(--border-color);
      }

      .skeleton-bars {
        display: flex;
        align-items: flex-end;
        justify-content: space-around;
        height: 180px;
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
      }

      .skeleton-donut {
        display: flex;
        justify-content: center;
        align-items: center;
        height: 180px;
      }

      .skeleton-circle {
        width: 140px;
        height: 140px;
        border-radius: 50%;
        background: conic-gradient(#e2e8f0 0%, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%, #e2e8f0 100%);
        animation: shimmer 1.5s ease-in-out infinite;
        background-size: 200% 200%;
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
      }

      @keyframes shimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }

      @media (max-width: 768px) {
        .skeleton-charts-grid {
          grid-template-columns: 1fr;
          gap: 16px;
        }

        .skeleton-bars {
          height: 120px;
        }
      }

      @media (max-width: 480px) {
        .skeleton-tab {
          padding: 6px 10px;
        }
      }
    `}</style>
  </div>
);

// ── COMPONENTE: CUSTOMER DETAIL MODAL ──
function CustomerDetailModal({ customer, formatUtils, onClose }) {
  if (!customer) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <div className="modal-avatar">
              {customer.name?.charAt(0)?.toUpperCase() || '?'}
            </div>
            <div>
              <h3>{customer.name || 'Cliente'}</h3>
              <span>{customer.document_number || 'Sin documento'}</span>
            </div>
          </div>
          <button className="modal-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="modal-stats">
            <div className="modal-stat">
              <span className="modal-stat-value">{formatUtils.currency(customer.total_spent)}</span>
              <span className="modal-stat-label">Total gastado</span>
            </div>
            <div className="modal-stat">
              <span className="modal-stat-value">{formatUtils.number(customer.total_orders)}</span>
              <span className="modal-stat-label">Órdenes</span>
            </div>
            <div className="modal-stat">
              <span className="modal-stat-value">{formatUtils.currency(customer.avg_ticket)}</span>
              <span className="modal-stat-label">Promedio</span>
            </div>
            <div className="modal-stat">
              <span className="modal-stat-value">{formatUtils.date(customer.last_order)}</span>
              <span className="modal-stat-label">Última compra</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── COMPONENTE PRINCIPAL ──
export default function CrmAnalytics() {
  const { selectedBusiness } = useSession();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('resumen');
  const [data, setData] = useState({
    summary: null,
    segments: [],
    topCustomers: [],
    salesByHour: [],
    salesByDay: [],
    monthlyTrend: [],
    clv: null,
    invoiceSource: null
  });
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [error, setError] = useState('');
  const [notification, setNotification] = useState(null);
  const [timeRange, setTimeRange] = useState('month');
  const [branchFilter, setBranchFilter] = useState('all');
  const [emissionPointFilter, setEmissionPointFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterOptions, setFilterOptions] = useState({
    branches: [],
    emissionPoints: [],
  });

  const showNotification = useCallback((msg, type = 'info') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  }, []);

  useEffect(() => {
    let active = true;
    setBranchFilter('all');
    setEmissionPointFilter('all');
    setFilterOptions({ branches: [], emissionPoints: [] });
    const loadFilterOptions = async () => {
      try {
        const response = await fetchWithAuth('/crm/analytics/filter-options');
        if (!response.ok) {
          throw new Error(`Error HTTP: ${response.status}`);
        }
        const result = await response.json();
        if (!Array.isArray(result.branches) ||
            !Array.isArray(result.emissionPoints)) {
          throw new Error('Respuesta inválida al cargar los filtros de analítica');
        }
        if (active) {
          setFilterOptions({
            branches: result.branches,
            emissionPoints: result.emissionPoints,
          });
        }
      } catch (err) {
        if (active) {
          showNotification(`No se pudieron cargar los filtros: ${err.message}`, 'error');
        }
      }
    };
    void loadFilterOptions();
    return () => {
      active = false;
    };
  }, [selectedBusiness?.id, showNotification]);

  const loadAllData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ branch_id: branchFilter });
      if (emissionPointFilter !== 'all') {
        params.set('emission_point_id', emissionPointFilter);
      }
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const filterQuery = params.toString();
      const query = `?${filterQuery}`;

      const [
        summaryRes,
        segmentsRes,
        topCustomersRes,
        salesByHourRes,
        salesByDayRes,
        monthlyTrendRes,
        clvRes
      ] = await Promise.all([
        fetchWithAuth(`/crm/analytics/summary${query}`),
        fetchWithAuth(`/crm/analytics/customer-segments${query}`),
        fetchWithAuth(`/crm/analytics/top-customers?limit=10&period=${startDate || endDate ? 'all' : timeRange}&${filterQuery}`),
        fetchWithAuth(`/crm/analytics/sales-by-hour${query}`),
        fetchWithAuth(`/crm/analytics/sales-by-day${query}`),
        fetchWithAuth(`/crm/analytics/monthly-trend?months=6&${filterQuery}`),
        fetchWithAuth(`/crm/analytics/customer-lifetime-value${query}`)
      ]);

      const failedResponse = [
        summaryRes,
        segmentsRes,
        topCustomersRes,
        salesByHourRes,
        salesByDayRes,
        monthlyTrendRes,
        clvRes,
      ].find(response => !response.ok);
      if (failedResponse) throw new Error(`Error HTTP: ${failedResponse.status}`);

      const summaryData = await summaryRes.json();
      const segmentsData = await segmentsRes.json();
      const topCustomersData = await topCustomersRes.json();
      const salesByHourData = await salesByHourRes.json();
      const salesByDayData = await salesByDayRes.json();
      const monthlyTrendData = await monthlyTrendRes.json();
      const clvData = await clvRes.json();

      setData({
        summary: summaryData.success ? summaryData.data : null,
        segments: segmentsData.success && Array.isArray(segmentsData.data) ? segmentsData.data : [],
        topCustomers: topCustomersData.success && Array.isArray(topCustomersData.data) ? topCustomersData.data : [],
        salesByHour: salesByHourData.success && Array.isArray(salesByHourData.data) ? salesByHourData.data : [],
        salesByDay: salesByDayData.success && Array.isArray(salesByDayData.data) ? salesByDayData.data : [],
        monthlyTrend: monthlyTrendData.success && Array.isArray(monthlyTrendData.data) ? monthlyTrendData.data : [],
        clv: clvData.success ? clvData.data : null,
        invoiceSource: summaryData.metadata?.invoiceSource || null
      });

    } catch (err) {
      setError(err.message);
      showNotification('Error al cargar datos', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [
    timeRange,
    branchFilter,
    emissionPointFilter,
    startDate,
    endDate,
    selectedBusiness?.id,
    showNotification,
  ]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadAllData();
  };

  const tabs = [
    { id: 'resumen', label: 'Resumen', icon: Layout, badge: null },
    { id: 'ventas', label: 'Ventas', icon: TrendingUp, badge: null },
    { id: 'clientes', label: 'Clientes', icon: UsersIcon, badge: data.summary?.total_customers || 0 },
    { id: 'segmentacion', label: 'Segmentación', icon: PieChartIcon, badge: null },
    { id: 'ranking', label: 'Ranking', icon: AwardIcon, badge: null },
  ];
  const branchOptions = [
    { value: 'all', label: 'Todas las sucursales' },
    ...filterOptions.branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ];
  const emissionPointOptions = [
    { value: 'all', label: 'Todos los puntos de emisión' },
    ...filterOptions.emissionPoints
      .filter(point => branchFilter === 'all' ||
        String(point.branch_id) === branchFilter)
      .map(point => {
        const branch = filterOptions.branches.find(
          item => String(item.id) === String(point.branch_id)
        );
        return {
          value: String(point.id),
          label: `${branchFilter === 'all' && branch ? `${branch.name} · ` : ''}Punto ${point.code}${point.name ? ` · ${point.name}` : ''}`,
        };
      }),
  ];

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

  // SI ESTÁ CARGANDO, MOSTRAR SKELETON
  if (loading) {
    return (
      <PageTemplate
        title="Analítica de clientes"
        subtitle="Dashboard completo de comportamiento y tendencias"
        loading={false}
        className="compact-page-template"
        headerAction={refreshButton}
      >
        <CrmAnalyticsSkeleton />
      </PageTemplate>
    );
  }

  if (error) {
    return (
      <PageTemplate
        title="Analítica de clientes"
        subtitle="Error al cargar los datos"
        error={error}
        onRetry={loadAllData}
        className="compact-page-template"
      />
    );
  }

  return (
    <PageTemplate
      title="Analítica de clientes"
      subtitle="Dashboard completo de comportamiento y tendencias"
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="crm-analytics-filters">
        <span className="filter-toolbar-intro">Filtrar por:</span>
        {filterOptions.branches.length > 1 && (
          <div className="crm-analytics-filter-control">
            <span className="filter-toolbar-control-label">Sucursal</span>
            <CustomCombobox
              options={branchOptions}
              value={branchFilter}
              onChange={value => {
                setBranchFilter(value);
                setEmissionPointFilter('all');
              }}
              placeholder="Todas las sucursales"
              ariaLabel="Filtrar por sucursal"
              filterable={filterOptions.branches.length > 5}
              size="sm"
            />
          </div>
        )}
        <div className="crm-analytics-filter-control">
          <span className="filter-toolbar-control-label">Punto de emisión</span>
          <CustomCombobox
            options={emissionPointOptions}
            value={emissionPointFilter}
            onChange={setEmissionPointFilter}
            placeholder="Todos los puntos de emisión"
            ariaLabel="Filtrar por punto de emisión"
            filterable={emissionPointOptions.length > 5}
            disabled={emissionPointOptions.length <= 1}
            size="sm"
          />
        </div>
        <label className="crm-analytics-filter-control">
          <span className="filter-toolbar-control-label">Desde</span>
          <input
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={event => setStartDate(event.target.value)}
            aria-label="Fecha inicial"
          />
        </label>
        <label className="crm-analytics-filter-control">
          <span className="filter-toolbar-control-label">Hasta</span>
          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={event => setEndDate(event.target.value)}
            aria-label="Fecha final"
          />
        </label>
        {(branchFilter !== 'all' || emissionPointFilter !== 'all' || startDate || endDate) && (
          <button
            type="button"
            className="crm-analytics-clear-filters"
            onClick={() => {
              setBranchFilter('all');
              setEmissionPointFilter('all');
              setStartDate('');
              setEndDate('');
            }}
          >
            Limpiar filtros
          </button>
        )}
      </div>
      <div className="crm-analytics-container">
        {/* ── NOTIFICACIONES ── */}
        {notification && (
          <div className={`crm-analytics-notification ${notification.type}`}>
            {notification.type === 'error' && <AlertCircle size={16} style={{ marginRight: '8px' }} />}
            {notification.type === 'success' && <CheckCircle size={16} style={{ marginRight: '8px' }} />}
            {notification.type === 'info' && <Info size={16} style={{ marginRight: '8px' }} />}
            {notification.msg}
          </div>
        )}

        {/* ── TABS ── */}
        <SectionTabs
          items={tabs.map(tab => ({
            id: tab.id,
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <tab.icon size={14} aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.badge !== null && tab.badge > 0 && <span>{tab.badge}</span>}
              </span>
            ),
          }))}
          activeKey={activeTab}
          onChange={setActiveTab}
          ariaLabel="Secciones de analítica de clientes"
          idPrefix="crm-analytics"
        />

        {/* ── CONTENIDO DE TABS ── */}
        <div
          id="crm-analytics-panel"
          role="tabpanel"
          aria-labelledby={`crm-analytics-tab-${activeTab}`}
          tabIndex={0}
          className="tab-content"
        >
          {activeTab === 'resumen' && (
            <TabResumen
              data={data}
              formatUtils={formatUtils}
              COLORS={COLORS}
              timeRange={timeRange}
              setTimeRange={setTimeRange}
              onSelectCustomer={setSelectedCustomer}
            />
          )}

          {activeTab === 'ventas' && (
            <TabVentas
              data={data}
              formatUtils={formatUtils}
              COLORS={COLORS}
              timeRange={timeRange}
              setTimeRange={setTimeRange}
            />
          )}

          {activeTab === 'clientes' && (
            <TabClientes
              data={data}
              formatUtils={formatUtils}
              COLORS={COLORS}
              onSelectCustomer={setSelectedCustomer}
            />
          )}

          {activeTab === 'segmentacion' && (
            <TabSegmentacion
              data={data}
              formatUtils={formatUtils}
              COLORS={COLORS}
            />
          )}

          {activeTab === 'ranking' && (
            <TabRanking
              data={data}
              formatUtils={formatUtils}
              COLORS={COLORS}
              onSelectCustomer={setSelectedCustomer}
            />
          )}
        </div>

        {/* ── MODAL DE CLIENTE ── */}
        {selectedCustomer && (
          <CustomerDetailModal
            customer={selectedCustomer}
            formatUtils={formatUtils}
            onClose={() => setSelectedCustomer(null)}
          />
        )}
      </div>
    </PageTemplate>
  );
}