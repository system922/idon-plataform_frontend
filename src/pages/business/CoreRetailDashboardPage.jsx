import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FiRefreshCw } from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import CustomCombobox from '../../components/General/CustomCombobox';
import { fetchWithAuth } from '../../config/api';
import { useSession } from '../../context/SessionContext';

const fmt = value =>
  typeof value !== 'number'
    ? '$0.00'
    : value.toLocaleString('es-EC', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
      });

const METHOD_LABELS = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
  mixto: 'Mixto',
};
const HOURS = ['08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
const RETAIL_PERIOD_OPTIONS = [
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

function getRetailDateRange(period, customStartDate, customEndDate) {
  if (period === 'all') return { dateFrom: null, dateTo: null };
  if (period === 'custom') {
    return { dateFrom: customStartDate || null, dateTo: customEndDate || null };
  }

  const [year, month, day] = getEcuadorToday().split('-').map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  let startDate = new Date(today);
  let endDate = new Date(today);

  if (period === 'week') {
    const daysFromMonday = (today.getUTCDay() + 6) % 7;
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

const SkeletonLine = ({ className = '' }) => (
  <span className={`rd-skeleton-line ${className}`} aria-hidden="true" />
);

function RetailDashboardSkeleton() {
  return (
    <div className="rd-page rd-skeleton" aria-label="Cargando ventas" aria-busy="true">
      <section className="rd-kpi-strip rd-kpi-strip-5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map(item => (
          <div className="rd-kpi" key={item}>
            <SkeletonLine className="rd-skeleton-label" />
            <SkeletonLine className="rd-skeleton-value" />
            <SkeletonLine className="rd-skeleton-meta" />
          </div>
        ))}
      </section>

      <div className="rd-charts">
        <section className="rd-panel">
          <header className="rd-panel-header">
            <SkeletonLine className="rd-skeleton-heading" />
          </header>
          <div className="rd-panel-body rd-chart-body">
            <div className="rd-chart-skeleton" aria-hidden="true">
              <div className="rd-chart-skeleton-grid">
                {[32, 54, 42, 78, 61, 90, 48, 69, 38, 58, 82].map((height, index) => (
                  <span key={index} style={{ height: `${height}%` }} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="rd-panel">
          <header className="rd-panel-header rd-panel-header-context">
            <SkeletonLine className="rd-skeleton-heading" />
            <SkeletonLine className="rd-skeleton-context" />
          </header>
          <div className="rd-panel-body rd-payment-body">
            <table className="rd-table rd-payment-table" aria-hidden="true">
              <colgroup>
                <col />
                <col style={{ width: 100 }} />
                <col style={{ width: 90 }} />
                <col style={{ width: 48 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Método</th>
                  <th>Participación</th>
                  <th className="rd-number">Monto</th>
                  <th className="rd-number">Txns</th>
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4].map(item => (
                  <tr key={item}>
                    <td>
                      <span className="rd-skeleton-dot" aria-hidden="true" />
                      <SkeletonLine className="rd-skeleton-cell" />
                    </td>
                    <td><SkeletonLine className="rd-skeleton-cell rd-skeleton-share" /></td>
                    <td className="rd-number"><SkeletonLine className="rd-skeleton-cell rd-skeleton-short" /></td>
                    <td className="rd-number"><SkeletonLine className="rd-skeleton-cell rd-skeleton-short" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rd-payment-footer" aria-hidden="true">
            <span>Total cobrado</span>
            <SkeletonLine className="rd-skeleton-total" />
          </div>
        </section>
      </div>

      <section className="rd-panel">
        <header className="rd-panel-header">
          <SkeletonLine className="rd-skeleton-heading" />
        </header>
        <div className="rd-panel-body rd-table-wrap">
          <table className="rd-table rd-products-table" aria-hidden="true">
            <thead>
              <tr>
                <th className="rd-rank-column">#</th>
                <th>Producto</th>
                <th className="rd-number">Unidades</th>
                <th>Participación</th>
                <th className="rd-number">Venta total</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5].map(item => (
                <tr key={item}>
                  <td className="rd-rank-column"><SkeletonLine className="rd-skeleton-cell rd-skeleton-rank" /></td>
                  <td><SkeletonLine className="rd-skeleton-cell" /></td>
                  <td className="rd-number"><SkeletonLine className="rd-skeleton-cell rd-skeleton-short" /></td>
                  <td><SkeletonLine className="rd-skeleton-cell rd-skeleton-share" /></td>
                  <td className="rd-number"><SkeletonLine className="rd-skeleton-cell rd-skeleton-short" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ShareCell({ percentage }) {
  const width = Math.max(0, Math.min(100, percentage));

  return (
    <div className="rd-share-cell">
      <span className="rd-share-value">{percentage.toFixed(1)}%</span>
      <span className="rd-share-track" aria-hidden="true">
        <span className="rd-share-fill" style={{ width: `${width}%` }} />
      </span>
    </div>
  );
}

export default function RetailDashboardPage() {
  const { user } = useSession();
  const [data, setData] = useState(null);
  const [filterOptions, setFilterOptions] = useState({
    sucursales: [],
    puntos_emision: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [emissionPointFilter, setEmissionPointFilter] = useState('all');
  const [period, setPeriod] = useState('day');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const requestIdRef = useRef(0);
  const businessWideAccess = hasBusinessWideDashboardAccess(user);

  const load = useCallback(async (isRefresh = false) => {
    const requestId = ++requestIdRef.current;
    if (businessWideAccess && period === 'custom' &&
        (!customStartDate || !customEndDate)) {
      setData(null);
      setLoading(false);
      setRefreshing(false);
      setError('Selecciona una fecha inicial y una fecha final para aplicar el período.');
      return;
    }
    if (businessWideAccess && period === 'custom' &&
        customStartDate > customEndDate) {
      setData(null);
      setLoading(false);
      setRefreshing(false);
      setError('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }

    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams();
      if (businessWideAccess) {
        params.set('period', period);
        if (branchFilter !== 'all') params.set('branch_id', branchFilter);
        if (emissionPointFilter !== 'all') {
          params.set('emission_point_id', emissionPointFilter);
        }
        const range = getRetailDateRange(period, customStartDate, customEndDate);
        if (range.dateFrom) params.set('date_from', range.dateFrom);
        if (range.dateTo) params.set('date_to', range.dateTo);
      }
      const query = params.toString();
      const response = await fetchWithAuth(`/retail/stats${query ? `?${query}` : ''}`);
      if (!response.ok) {
        const responseError = await response.json().catch(() => ({}));
        throw new Error(responseError.error || 'Error al cargar estadísticas');
      }
      const json = await response.json();
      if (!json.data) throw new Error('Respuesta inválida al cargar estadísticas');
      if (requestId === requestIdRef.current) {
        setData(json.data);
        if (json.data.filtros) setFilterOptions(json.data.filtros);
      }
    } catch (loadError) {
      if (requestId === requestIdRef.current) {
        setData(null);
        setError(loadError.message);
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [
    businessWideAccess,
    branchFilter,
    emissionPointFilter,
    period,
    customStartDate,
    customEndDate,
  ]);

  useEffect(() => {
    load();
  }, [load]);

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

  const paymentRows = data?.pagos ?? [];
  const productRows = data?.top_productos ?? [];
  const nTx = data?.transacciones ?? 0;
  const nCtas = data?.cuentas_por_cobrar ?? 0;
  const porHoraFilled = HOURS.map(hour => {
    const label = `${hour}:00`;
    const found = data?.por_hora?.find(item => item.label === label);
    return found ?? { label, total: 0 };
  });
  const maxHourlySales = porHoraFilled.reduce(
    (max, item) => Math.max(max, Number(item.total) || 0),
    0,
  );
  const hourlyAxisMax = Math.max(1, maxHourlySales * 1.2);
  const totalTopProductUnits = productRows.reduce(
    (total, product) => total + (Number(product.cantidad) || 0),
    0,
  );
  const bestPayment = paymentRows.length
    ? paymentRows.reduce(
        (best, payment) => (payment.monto > best.monto ? payment : best),
        paymentRows[0],
      )
    : null;
  const session = data?.sesion_caja;
  const periodLabel = RETAIL_PERIOD_OPTIONS.find(option => option.value === period)?.label ||
    'Hoy';
  const selectedBranch = (filterOptions.sucursales || []).find(
    branch => String(branch.id) === String(branchFilter)
  );
  const selectedEmissionPoint = (filterOptions.puntos_emision || []).find(
    point => String(point.id) === String(emissionPointFilter)
  );
  const subtitle = businessWideAccess
    ? `${selectedBranch
      ? `${selectedBranch.code ? `${selectedBranch.code} · ` : ''}${selectedBranch.name}`
      : 'Todas las sucursales'} · ${selectedEmissionPoint
        ? `${selectedEmissionPoint.code ? `${selectedEmissionPoint.code} · ` : ''}${selectedEmissionPoint.name}`
        : 'Todos los puntos de emisión'} · ${periodLabel}`
    : session
    ? `${session.status === 'closed' ? 'Caja cerrada' : 'Caja activa'} ${session.emission_point_code || ''} · ${session.branch_name || 'Sucursal'} · ${session.cashier_name || 'Usuario'}`
    : data
      ? 'Sin sesión de caja disponible'
      : 'Ventas del día';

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
          options={RETAIL_PERIOD_OPTIONS}
          value={period}
          onChange={setPeriod}
          ariaLabel="Filtrar dashboard por período"
          filterable={false}
          size="sm"
        />
      </label>
      {period === 'custom' && (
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
      type="button"
      onClick={() => load(true)}
      className="dashboard-refresh-btn-header rd-refresh-btn"
      disabled={refreshing}
      title="Actualizar datos"
      aria-label={refreshing ? 'Actualizando datos' : 'Actualizar datos'}
    >
      <FiRefreshCw size={16} className={refreshing ? 'rd-refresh-spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  if (loading) {
    return (
      <PageTemplate
        title="Dashboard Retail"
        subtitle={subtitle}
        theme="business"
        className="rd-retail-dashboard-template compact-page-template"
        loading={false}
        headerAction={refreshButton}
        error={error}
      >
        <RetailDashboardSkeleton />
      </PageTemplate>
    );
  }

  if (!data) {
    return (
      <PageTemplate
        title="Dashboard Retail"
        subtitle={subtitle}
        theme="business"
        className="rd-retail-dashboard-template compact-page-template"
        loading={false}
        headerAction={refreshButton}
        error={error}
        onRetry={() => load(false)}
      >
        <div className="rd-page">
          {dashboardFilters}
          <section className="rd-panel">
            <div className="rd-empty">
              No fue posible cargar las estadísticas con los filtros seleccionados.
            </div>
          </section>
        </div>
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Dashboard Retail"
      subtitle={subtitle}
      theme="business"
      className="rd-retail-dashboard-template compact-page-template"
      loading={false}
      headerAction={refreshButton}
      error={error}
      onRetry={() => load(false)}
    >
      <div className="rd-page">
        {dashboardFilters}
        <section
          className="rd-kpi-strip rd-kpi-strip-5"
          aria-label={businessWideAccess
            ? 'Resumen general de ventas'
            : 'Resumen de ventas de la sesión'}
        >
          <div className="rd-kpi">
            <div className="rd-kpi-label">Ventas registradas</div>
            <div className="rd-kpi-value">{fmt(data?.total_ventas ?? 0)}</div>
            <div className="rd-kpi-meta">
              {nTx} {nTx === 1 ? 'transacción' : 'transacciones'}
            </div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Cobrado</div>
            <div className="rd-kpi-value">{fmt(data?.ventas_cobradas ?? 0)}</div>
            <div className="rd-kpi-meta">
              {businessWideAccess
                ? 'Pagos completados en el período'
                : 'Pagos completados en caja'}
            </div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">
              {businessWideAccess ? 'Gastos del período' : 'Gastos del día'}
            </div>
            <div className="rd-kpi-value">{fmt(data?.gastos_del_dia ?? 0)}</div>
            <div className="rd-kpi-meta">
              {businessWideAccess ? 'Según los filtros aplicados' : 'Registrados en esta caja'}
            </div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Saldo por cobrar</div>
            <div className="rd-kpi-value">{fmt(data?.saldo_cuentas_por_cobrar ?? 0)}</div>
            <div className="rd-kpi-meta">
              {nCtas} {nCtas === 1 ? 'cuenta abierta' : 'cuentas abiertas'}
            </div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Ticket promedio</div>
            <div className="rd-kpi-value">{fmt(data?.ticket_promedio ?? 0)}</div>
            <div className="rd-kpi-meta">Por venta</div>
          </div>
        </section>

        <div className="rd-charts">
          <section className="rd-panel">
            <header className="rd-panel-header">
              <h2 className="rd-panel-title">Ventas por hora</h2>
            </header>
            <div className="rd-panel-body rd-chart-body">
              {!data?.por_hora?.length ? (
                <div className="rd-empty">
                  {businessWideAccess
                    ? 'Sin ventas registradas en el período'
                    : 'Sin ventas registradas hoy'}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={porHoraFilled}
                    barSize={14}
                    margin={{ top: 18, right: 4, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid
                      stroke="var(--border-color)"
                      strokeDasharray="2 4"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      tickFormatter={label => label.slice(0, 2)}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                    />
                    <YAxis
                      domain={[0, hourlyAxisMax]}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={value => `$${value}`}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      width={48}
                    />
                    <Tooltip
                      cursor={false}
                      contentStyle={{
                        background: '#111827',
                        border: '1px solid #374151',
                        borderRadius: 'var(--radius-standard)',
                        color: '#f9fafb',
                        fontSize: 12,
                        padding: '7px 10px',
                        boxShadow: 'none',
                      }}
                      formatter={value => [fmt(value), 'Total']}
                      labelFormatter={label => `Hora: ${label}`}
                    />
                    <Bar dataKey="total" fill="var(--primary)" radius={[2, 2, 0, 0]}>
                      <LabelList
                        dataKey="total"
                        position="top"
                        formatter={value => (value > 0 ? fmt(value) : '')}
                        style={{
                          fontSize: 11,
                          fill: 'var(--text-secondary)',
                          fontWeight: 600,
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          <section className="rd-panel">
            <header className="rd-panel-header rd-panel-header-context">
              <h2 className="rd-panel-title">Métodos de pago</h2>
              <div className="rd-panel-context">
                <span>
                  Principal: {METHOD_LABELS[bestPayment?.method] ?? '—'}
                </span>
                <span>
                  {paymentRows.length} {paymentRows.length === 1 ? 'método' : 'métodos'}
                </span>
              </div>
            </header>
            <div className="rd-panel-body rd-payment-body">
              {!paymentRows.length ? (
                <div className="rd-empty">
                  {businessWideAccess
                    ? 'Sin pagos registrados en el período'
                    : 'Sin pagos registrados hoy'}
                </div>
              ) : (
                <table className="rd-table rd-payment-table">
                  <colgroup>
                    <col />
                    <col style={{ width: 100 }} />
                    <col style={{ width: 90 }} />
                    <col style={{ width: 48 }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Método</th>
                      <th scope="col">Participación</th>
                      <th scope="col" className="rd-number">Monto</th>
                      <th scope="col" className="rd-number">Txns</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentRows.map(payment => {
                      const amount = Number(payment.monto) || 0;
                      const percentage = data?.ventas_cobradas > 0
                        ? (amount / data.ventas_cobradas) * 100
                        : 0;

                      return (
                        <tr key={payment.method}>
                          <td>
                            <span className="rd-dot" aria-hidden="true" />
                            {METHOD_LABELS[payment.method] ?? payment.method}
                          </td>
                          <td>
                            <div
                              className="rd-minibar"
                              role="img"
                              aria-label={`${percentage.toFixed(1)}%`}
                            >
                              <span style={{ width: `${percentage}%` }} />
                            </div>
                          </td>
                          <td className="rd-number">{fmt(amount)}</td>
                          <td className="rd-number rd-muted">{payment.cantidad}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            <div className="rd-payment-footer">
              <span>Total cobrado</span>
              <span className="rd-payment-footer-value">
                {fmt(data?.ventas_cobradas ?? 0)}
              </span>
            </div>
          </section>
        </div>

        <section className="rd-panel">
          <header className="rd-panel-header">
            <h2 className="rd-panel-title">Top 5 productos</h2>
          </header>
          <div className="rd-panel-body rd-table-wrap">
            {!productRows.length ? (
              <div className="rd-empty">
                {businessWideAccess
                  ? 'Sin productos vendidos en el período'
                  : 'Sin productos vendidos hoy'}
              </div>
            ) : (
              <table className="rd-table rd-products-table">
                <thead>
                  <tr>
                    <th scope="col" className="rd-rank-column">#</th>
                    <th scope="col">Producto</th>
                    <th scope="col" className="rd-number">Unidades</th>
                    <th scope="col">Participación</th>
                    <th scope="col" className="rd-number">Venta total</th>
                  </tr>
                </thead>
                <tbody>
                  {productRows.map((product, index) => {
                    const quantity = Number(product.cantidad) || 0;
                    const percentage = totalTopProductUnits > 0
                      ? (quantity / totalTopProductUnits) * 100
                      : 0;

                    return (
                      <tr key={`${product.name}-${index}`}>
                        <td className="rd-rank-column">{index + 1}</td>
                        <th scope="row" className="rd-product-name">{product.name}</th>
                        <td className="rd-number">{quantity}</td>
                        <td>
                          <ShareCell percentage={percentage} />
                        </td>
                        <td className="rd-number">{fmt(Number(product.total) || 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </PageTemplate>
  );
}
