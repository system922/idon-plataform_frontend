import React, { useCallback, useEffect, useState } from 'react';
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
import { fetchWithAuth } from '../../config/api';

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

const SkeletonLine = ({ className = '' }) => (
  <span className={`rd-skeleton-line ${className}`} aria-hidden="true" />
);

function RetailDashboardSkeleton() {
  return (
    <div className="rd-page rd-skeleton" aria-label="Cargando ventas" aria-busy="true">
      <section className="rd-kpi-strip" aria-hidden="true">
        {[1, 2, 3, 4].map(item => (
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
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const response = await fetchWithAuth('/retail/stats');
      if (!response.ok) throw new Error('Error al cargar estadísticas');
      const json = await response.json();
      setData(json.data);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const paymentRows = data?.pagos ?? [];
  const productRows = data?.top_productos ?? [];
  const nTx = data?.transacciones ?? 0;
  const nCtas = data?.cuentas_por_cobrar ?? 0;
  const porHoraFilled = HOURS.map(hour => {
    const label = `${hour}:00`;
    const found = data?.por_hora?.find(item => item.label === label);
    return found ?? { label, total: 0 };
  });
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
        subtitle="Ventas del día"
        theme="business"
        className="rd-retail-dashboard-template"
        loading={false}
        headerAction={refreshButton}
        error={error}
      >
        <RetailDashboardSkeleton />
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Dashboard Retail"
      subtitle="Ventas del día"
      theme="business"
      className="rd-retail-dashboard-template"
      loading={false}
      headerAction={refreshButton}
      error={error}
      onRetry={() => load(false)}
    >
      <div className="rd-page">
        <section className="rd-kpi-strip" aria-label="Resumen de ventas de hoy">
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
            <div className="rd-kpi-meta">Pagos completados hoy</div>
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
                <div className="rd-empty">Sin ventas registradas hoy</div>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={porHoraFilled}
                    barSize={14}
                    margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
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
                <div className="rd-empty">Sin pagos registrados hoy</div>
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
              <div className="rd-empty">Sin productos vendidos hoy</div>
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
