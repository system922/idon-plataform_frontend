import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Hammer,
  Package,
  PackageCheck,
  RefreshCw,
  ShoppingCart
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import PageTemplate from '../../../components/PageTemplate';
import CustomCombobox from '../../../components/General/CustomCombobox';
import { fetchWithAuth } from '../../../config/api';
import { useSession } from '../../../context/SessionContext';
import './RetornablesPages.css';

const PERIOD_OPTIONS = [
  { value: 'day', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'year', label: 'Este año' }
];

const NUMBER_FORMATTER = new Intl.NumberFormat('es-EC');

const formatNumber = value => NUMBER_FORMATTER.format(Number(value) || 0);

const SkeletonLine = ({ className = '' }) => (
  <span className={`rd-skeleton-line ${className}`} aria-hidden="true" />
);

function RetornablesDashboardSkeleton() {
  const barHeights = [32, 54, 42, 78, 61, 90, 48, 69, 38, 58, 82];

  return (
    <div
      className="retornables-page rd-page retornables-dashboard-skeleton"
      aria-label="Cargando panel de control"
      aria-busy="true"
    >
      <section className="retornables-kpi-grid" aria-hidden="true">
        {[1, 2, 3, 4].map(metric => (
          <article className="retornables-kpi" key={metric}>
            <SkeletonLine className="rd-skeleton-label" />
            <SkeletonLine className="rd-skeleton-value" />
            <SkeletonLine className="rd-skeleton-meta" />
          </article>
        ))}
      </section>

      <section className="retornables-dashboard-skeleton__grid" aria-hidden="true">
        <article className="retornables-card">
          <div className="retornables-card__header">
            <div className="retornables-dashboard-skeleton__heading">
              <SkeletonLine className="rd-skeleton-heading" />
              <SkeletonLine className="rd-skeleton-context" />
            </div>
            <SkeletonLine className="retornables-dashboard-skeleton__icon" />
          </div>
          <div className="retornables-dashboard-skeleton__chart">
            <div className="rd-chart-skeleton">
              <div className="rd-chart-skeleton-grid">
                {barHeights.map((height, index) => (
                  <span key={index} style={{ height: `${height}%` }} />
                ))}
              </div>
            </div>
          </div>
        </article>

        <article className="retornables-card">
          <div className="retornables-card__header">
            <div className="retornables-dashboard-skeleton__heading">
              <SkeletonLine className="rd-skeleton-heading" />
              <SkeletonLine className="rd-skeleton-context" />
            </div>
            <SkeletonLine className="retornables-dashboard-skeleton__icon" />
          </div>
          <div className="retornables-dashboard-skeleton__pie">
            <span />
          </div>
          <div className="retornables-dashboard-skeleton__legend">
            <SkeletonLine className="rd-skeleton-context" />
            <SkeletonLine className="rd-skeleton-context" />
          </div>
        </article>
      </section>

      <article className="retornables-card">
        <div className="retornables-card__header">
          <div className="retornables-dashboard-skeleton__heading">
            <SkeletonLine className="rd-skeleton-heading" />
            <SkeletonLine className="rd-skeleton-context" />
          </div>
          <SkeletonLine className="retornables-dashboard-skeleton__icon" />
        </div>
        <div className="retornables-dashboard-skeleton__chart retornables-dashboard-skeleton__chart--wide">
          <div className="rd-chart-skeleton">
            <div className="rd-chart-skeleton-grid">
              {barHeights.map((height, index) => (
                <span key={index} style={{ height: `${height}%` }} />
              ))}
            </div>
          </div>
        </div>
      </article>

    </div>
  );
}

function getEcuadorDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  return `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`;
}

function getPeriodRange(period) {
  const todayKey = getEcuadorDateKey();
  const [year, month, day] = todayKey.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, day));

  if (period === 'week') {
    const daysSinceMonday = (start.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  } else if (period === 'month') {
    start.setUTCDate(1);
  } else if (period === 'year') {
    start.setUTCMonth(0, 1);
  }

  return {
    from: start.toISOString().slice(0, 10),
    to: todayKey
  };
}

function formatRouteDate(value, options = { day: '2-digit', month: 'short' }) {
  const dateKey = String(value || '').slice(0, 10);
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return '—';

  return new Intl.DateTimeFormat('es-EC', {
    ...options,
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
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
      'admin_business'
    ].includes(role));
}

export default function RetornablesDashboardPage() {
  const { user } = useSession();
  const [overview, setOverview] = useState(null);
  const [movementPeriod, setMovementPeriod] = useState('day');
  const [branchFilter, setBranchFilter] = useState('all');
  const [distributorFilter, setDistributorFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);
  const businessWideAccess = hasBusinessWideDashboardAccess(user);

  const periodRange = useMemo(
    () => getPeriodRange(movementPeriod),
    [movementPeriod]
  );

  const loadOverview = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams(periodRange);
      if (businessWideAccess) params.set('branch_id', branchFilter);
      if (distributorFilter !== 'all') {
        params.set('distributor_id', distributorFilter);
      }
      const overviewResponse = await fetchWithAuth(
        `/water-distribution/overview?${params.toString()}`
      );
      const data = await overviewResponse.json();

      if (!overviewResponse.ok) {
        throw new Error(data.message || data.error || 'No se pudo cargar el panel');
      }

      if (requestId === requestIdRef.current) {
        setOverview(data.data || {});
      }
    } catch (loadError) {
      if (requestId === requestIdRef.current) {
        setError(loadError.message);
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [businessWideAccess, branchFilter, distributorFilter, periodRange]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const containers = overview?.containers || [];
  const inventory = useMemo(() => {
    return {
      assigned: containers.reduce(
        (sum, item) => sum + (Number(item.assigned_quantity) || 0),
        0
      ),
      available: containers.reduce(
        (sum, item) => sum + (Number(item.available_quantity) || 0),
        0
      )
    };
  }, [containers]);
  const openRoutes = Number(overview?.openRoutes) || 0;
  const movementData = Array.isArray(overview?.movementData)
    ? overview.movementData
    : [];

  const movementTotals = useMemo(
    () => movementData.reduce((totals, row) => ({
      sent: totals.sent + row.sent,
      returned: totals.returned + row.returned,
      sold: totals.sold + row.sold,
      lost: totals.lost + row.lost,
      broken: totals.broken + row.broken,
      decommissioned: totals.decommissioned + row.decommissioned
    }), {
      sent: 0,
      returned: 0,
      sold: 0,
      lost: 0,
      broken: 0,
      decommissioned: 0
    }),
    [movementData]
  );

  const periodLabel = {
    day: 'hoy',
    week: 'esta semana',
    month: 'este mes',
    year: 'este año'
  }[movementPeriod] || 'en el período';
  const branchOptions = [
    { value: 'all', label: 'Todas las sucursales' },
    ...(overview?.filters?.sucursales || []).map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`
    }))
  ];
  const distributorOptions = [
    { value: 'all', label: 'Todos los distribuidores' },
    ...(overview?.filters?.distribuidores || []).map(distributor => ({
      value: String(distributor.id),
      label: distributor.name
    }))
  ];
  const movementDataAvailable = movementData.length > 0;
  const dashboardMetrics = [
    {
      key: 'open-routes',
      title: 'Rutas abiertas',
      value: formatNumber(openRoutes),
      description: 'Pendientes de liquidación'
    },
    {
      key: 'sold',
      title: `Unidades vendidas ${periodLabel}`,
      value: movementDataAvailable ? formatNumber(movementTotals.sold) : '—',
      description: movementDataAvailable
        ? 'Ventas registradas en rutas'
        : 'Sin movimientos registrados en el período'
    },
    {
      key: 'returned',
      title: `Envases retornados ${periodLabel}`,
      value: movementDataAvailable ? formatNumber(movementTotals.returned) : '—',
      description: movementDataAvailable
        ? 'Unidades recuperadas en rutas'
        : 'Sin movimientos registrados en el período'
    },
    {
      key: 'incidents',
      title: `Incidencias ${periodLabel}`,
      value: movementDataAvailable
        ? formatNumber(movementTotals.lost + movementTotals.broken + movementTotals.decommissioned)
        : '—',
      description: movementDataAvailable
        ? 'Pérdidas, roturas y bajas'
        : 'Sin movimientos registrados en el período'
    }
  ];

  const locationData = [
    { name: 'Disponibles en sucursal', value: inventory.available },
    { name: 'En poder de distribuidores', value: inventory.assigned }
  ];
  const locationTotal = locationData.reduce((sum, item) => sum + item.value, 0);
  const inventoryChartHeight = Math.min(360, Math.max(220, containers.length * 42));

  return (
    <PageTemplate
      title="Panel de Control"
      subtitle="Indicadores operativos, inventario activo y movimientos de envases"
      theme="business"
      loading={loading}
      loadingContent={<RetornablesDashboardSkeleton />}
      error={error}
      onRetry={loadOverview}
    >
      <div className="retornables-page">
        <section className="retornables-dashboard-filters" aria-label="Filtros de activos retornables">
          {businessWideAccess && (
            <label className="retornables-dashboard-filter">
              <span>Sucursal</span>
              <CustomCombobox
                forceDropup={false}
                options={branchOptions}
                value={branchFilter}
                onChange={value => {
                  setBranchFilter(value);
                  setDistributorFilter('all');
                }}
                ariaLabel="Filtrar por sucursal"
                filterable={branchOptions.length > 6}
                size="sm"
              />
            </label>
          )}
          <label className="retornables-dashboard-filter">
            <span>Distribuidor</span>
            <CustomCombobox
              forceDropup={false}
              options={distributorOptions}
              value={distributorFilter}
              onChange={setDistributorFilter}
              ariaLabel="Filtrar por distribuidor"
              filterable={distributorOptions.length > 6}
              disabled={distributorOptions.length <= 1}
              size="sm"
            />
          </label>
          <label className="retornables-dashboard-filter">
            <span>Período</span>
            <CustomCombobox
              forceDropup={false}
              options={PERIOD_OPTIONS}
              value={movementPeriod}
              onChange={setMovementPeriod}
              ariaLabel="Filtrar por período"
              filterable={false}
              size="sm"
            />
          </label>
        </section>

        <section className="retornables-kpi-grid" aria-label="Indicadores operativos">
          {dashboardMetrics.map(metric => (
            <article className="retornables-kpi" key={metric.key}>
              <div className="retornables-kpi__title">{metric.title}</div>
              <div className="retornables-kpi__value">
                {metric.value}
              </div>
              <div className="retornables-kpi__detail">{metric.description}</div>
            </article>
          ))}
        </section>

        <section
          aria-label="Distribución de envases"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
            gap: 16,
            marginBottom: 16
          }}
        >
          <article className="retornables-card retornables-chart-card">
            <div className="retornables-card__header">
              <div>
                <h2>Existencias por tipo de envase</h2>
                <p>Unidades disponibles en sucursal y distribuidores</p>
              </div>
              <BarChart3 size={20} aria-hidden="true" />
            </div>
            {containers.length > 0 ? (
              <div style={{ width: '100%', height: inventoryChartHeight, padding: '12px 12px 4px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={containers}
                    layout="vertical"
                    margin={{ top: 4, right: 18, bottom: 4, left: 8 }}
                    barSize={16}
                  >
                    <CartesianGrid stroke="var(--border-color)" strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={112}
                      tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(value, name) => [
                        formatNumber(value),
                        name === 'available_quantity' ? 'Sucursal' : 'Distribuidores'
                      ]}
                      contentStyle={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-standard)'
                      }}
                    />
                    <Legend
                      formatter={value => value === 'available_quantity' ? 'Sucursal' : 'Distribuidores'}
                    />
                    <Bar dataKey="available_quantity" name="available_quantity" stackId="stock" fill="var(--success)" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="assigned_quantity" name="assigned_quantity" stackId="stock" fill="var(--primary)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p style={{ padding: '20px 18px', color: 'var(--text-secondary)' }}>
                No hay tipos de envase registrados para esta sucursal.
              </p>
            )}
            <div className="retornables-chart__footer">
              <PackageCheck size={16} aria-hidden="true" />
              Saldos actuales del resumen de inventario; no incluye unidades en rutas abiertas.
            </div>
          </article>

          <article className="retornables-card retornables-chart-card">
            <div className="retornables-card__header">
              <div>
                <h2>Estado actual de los envases</h2>
                <p>Distribución del inventario activo por ubicación</p>
              </div>
              <Package size={20} aria-hidden="true" />
            </div>
            {locationTotal > 0 ? (
              <>
                <div style={{ width: '100%', height: 230, padding: '10px 12px 0' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={locationData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        <Cell fill="var(--success)" />
                        <Cell fill="var(--primary)" />
                      </Pie>
                      <Tooltip formatter={value => formatNumber(value)} />
                      <Legend verticalAlign="bottom" height={34} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: 24,
                    padding: '2px 12px 16px',
                    color: 'var(--text-secondary)',
                    fontSize: 13
                  }}
                >
                  <span>Sucursal <strong style={{ color: 'var(--text-primary)' }}>{formatNumber(inventory.available)}</strong></span>
                  <span>Distribuidores <strong style={{ color: 'var(--text-primary)' }}>{formatNumber(inventory.assigned)}</strong></span>
                </div>
              </>
            ) : (
              <div style={{ padding: 22, color: 'var(--text-secondary)' }}>
                No hay saldos de envases disponibles para graficar.
              </div>
            )}
          </article>
        </section>

        <section className="retornables-card retornables-chart-card" style={{ marginBottom: 16 }}>
          <div
            className="retornables-card__header"
            style={{ flexWrap: 'wrap' }}
          >
            <div>
              <h2>Análisis de movimientos</h2>
              <p>Movimientos registrados en rutas por fecha</p>
            </div>
          </div>

          {movementData.length > 0 ? (
            <>
              <div style={{ width: '100%', height: 280, padding: '14px 14px 4px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={movementData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid stroke="var(--border-color)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={value => formatRouteDate(value)}
                      tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                      width={42}
                    />
                    <Tooltip
                      labelFormatter={value => formatRouteDate(value, { day: 'numeric', month: 'long', year: 'numeric' })}
                      formatter={(value, name) => [formatNumber(value), name]}
                      contentStyle={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-standard)'
                      }}
                    />
                    <Legend />
                    <Area type="monotone" dataKey="sent" name="Salidas a ruta" stroke="var(--primary)" fill="var(--primary-bg)" strokeWidth={2} />
                    <Area type="monotone" dataKey="returned" name="Retornos" stroke="var(--success)" fill="var(--success-bg)" strokeWidth={2} />
                    <Area type="monotone" dataKey="sold" name="Ventas" stroke="var(--info)" fill="var(--info-bg)" strokeWidth={2} />
                    <Area type="monotone" dataKey="lost" name="Pérdidas" stroke="var(--danger)" fill="var(--danger-bg)" strokeWidth={2} />
                    <Area type="monotone" dataKey="broken" name="Roturas" stroke="var(--warning)" fill="var(--warning-bg)" strokeWidth={2} />
                    <Area type="monotone" dataKey="decommissioned" name="Bajas" stroke="var(--text-muted)" fill="var(--bg-tertiary)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  padding: '0 18px 14px',
                  color: 'var(--text-secondary)',
                  fontSize: 12
                }}
              >
                <span><ArrowUpFromLine size={14} /> Salidas: {formatNumber(movementTotals.sent)}</span>
                <span><ArrowDownToLine size={14} /> Retornos: {formatNumber(movementTotals.returned)}</span>
                <span><ShoppingCart size={14} /> Ventas: {formatNumber(movementTotals.sold)}</span>
                <span><AlertTriangle size={14} /> Pérdidas: {formatNumber(movementTotals.lost)}</span>
                <span><Hammer size={14} /> Roturas: {formatNumber(movementTotals.broken)}</span>
                <span><Archive size={14} /> Bajas: {formatNumber(movementTotals.decommissioned)}</span>
              </div>
              <div className="retornables-chart__footer">
                <RefreshCw size={15} aria-hidden="true" />
                Datos de rutas del período {periodLabel}, limitados a la sucursal seleccionada.
              </div>
            </>
          ) : (
            <p style={{ padding: '18px', color: 'var(--text-secondary)' }}>
              No hay movimientos de ruta en el periodo seleccionado.
            </p>
          )}
        </section>

      </div>
    </PageTemplate>
  );
}
