import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import CustomCombobox from '../../../components/General/CustomCombobox';
import TreasuryPeriodFilter from './TreasuryPeriodFilter';
import {
  formatTreasuryMoney,
  treasuryErrorMessage,
  treasuryRequest,
} from './treasuryApi';

function FifoMetric({ label, value, unavailable = false }) {
  return (
    <div className="rd-kpi">
      <div className="rd-kpi-label">{label}</div>
      <div className="rd-kpi-value">
        {unavailable || value == null ? 'No disponible' : formatTreasuryMoney(value)}
      </div>
    </div>
  );
}

function FifoQuantityMetric({ label, value }) {
  const formatted = value == null
    ? 'No disponible'
    : new Intl.NumberFormat('es-EC', { maximumFractionDigits: 3 }).format(Number(value) || 0);
  return (
    <div className="rd-kpi">
      <div className="rd-kpi-label">{label}</div>
      <div className="rd-kpi-value">{formatted}</div>
    </div>
  );
}

export function formatFifoChartDate(value) {
  const rawValue = String(value ?? '');
  const dateOnly = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;

  const date = new Date(rawValue);
  if (Number.isNaN(date.getTime())) return rawValue;
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Guayaquil',
  }).format(date);
}

export function wrapFifoProductName(value, maxCharacters = 24, maxLines = 2) {
  const words = String(value ?? '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  let truncated = false;

  words.forEach(word => {
    if (truncated) return;
    const chunks = word.length > maxCharacters
      ? word.match(new RegExp(`.{1,${maxCharacters}}`, 'g'))
      : [word];
    chunks.forEach(chunk => {
      if (truncated) return;
      const nextLine = line ? `${line} ${chunk}` : chunk;
      if (nextLine.length <= maxCharacters) {
        line = nextLine;
      } else {
        if (line) lines.push(line);
        line = chunk;
      }
      if (lines.length === maxLines) {
        truncated = true;
        const lastLine = lines[maxLines - 1];
        lines[maxLines - 1] = `${lastLine.slice(0, maxCharacters - 1)}…`;
      }
    });
  });

  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

function ProductAxisTick({ x, y, payload }) {
  const name = String(payload?.value ?? '');
  const lines = wrapFifoProductName(name);
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{name}</title>
      <text
        x={-8}
        dy={lines.length > 1 ? -4 : 4}
        textAnchor="end"
        fill="var(--text-secondary)"
        fontSize={11}
      >
        {lines.map((line, index) => (
          <tspan key={`${line}-${index}`} x={-8} dy={index === 0 ? 0 : 14}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function FifoChartCard({ title, children, emptyMessage, hasData }) {
  return (
    <section className="treasury-fifo-dashboard__chart-card">
      <h3 className="treasury-fifo-dashboard__chart-title">{title}</h3>
      {hasData ? children : (
        <p className="treasury-fifo-dashboard__empty">{emptyMessage}</p>
      )}
    </section>
  );
}

function FifoDashboardSkeleton() {
  return (
    <div
      className="treasury-fifo-dashboard__skeleton"
      role="status"
      aria-label="Cargando análisis FIFO"
      aria-busy="true"
    >
      <section
        className="rd-kpi-strip treasury-fifo-dashboard__kpis"
        aria-hidden="true"
      >
        {Array.from({ length: 8 }, (_, index) => (
          <div className="rd-kpi" key={index}>
            <span className="treasury-fifo-dashboard__skeleton-block treasury-fifo-dashboard__skeleton-label" />
            <span className="treasury-fifo-dashboard__skeleton-block treasury-fifo-dashboard__skeleton-value" />
          </div>
        ))}
      </section>
      <div className="treasury-fifo-dashboard__charts" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <section
            className="treasury-fifo-dashboard__chart-card treasury-fifo-dashboard__skeleton-chart-card"
            key={index}
          >
            <span className="treasury-fifo-dashboard__skeleton-block treasury-fifo-dashboard__skeleton-heading" />
            <div className="treasury-fifo-dashboard__skeleton-chart">
              {[42, 68, 51, 82, 57, 73, 46, 88, 61, 76].map((height, barIndex) => (
                <span
                  className="treasury-fifo-dashboard__skeleton-block"
                  key={barIndex}
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function TreasuryFifoDashboard({
  branches,
  branchId,
  onBranchChange,
  period,
  onPeriodChange,
}) {
  const [productId, setProductId] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!period?.from || !period?.to) {
      setDashboard(null);
      setLoading(false);
      return undefined;
    }

    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({
      from: period.from,
      to: period.to,
    });
    if (branchId) params.set('branchId', String(branchId));
    if (productId) params.set('productId', productId);

    setLoading(true);
    setError('');
    treasuryRequest(`/reconciliation/business/fifo-dashboard?${params.toString()}`)
      .then(data => {
        if (requestId === requestIdRef.current) setDashboard(data);
      })
      .catch(loadError => {
        if (requestId === requestIdRef.current) {
          setDashboard(null);
          setError(treasuryErrorMessage(loadError));
        }
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false);
      });

    return () => {
      requestIdRef.current += 1;
    };
  }, [branchId, period?.from, period?.to, productId]);

  const mergedDaily = useMemo(() => {
    const daily = new Map();
    (dashboard?.sales?.byDate || []).forEach(row => {
      daily.set(row.date, {
        date: row.date,
        sales: Number(row.sales) || 0,
        fifoCost: Number(row.fifoCost) || 0,
        wasteCost: 0,
      });
    });
    (dashboard?.waste?.byDate || []).forEach(row => {
      const current = daily.get(row.date) || {
        date: row.date,
        sales: 0,
        fifoCost: 0,
        wasteCost: 0,
      };
      current.wasteCost = Number(row.fifoCost) || 0;
      daily.set(row.date, current);
    });
    return [...daily.values()].sort((left, right) => left.date.localeCompare(right.date));
  }, [dashboard]);

  const salesAndWasteByProduct = useMemo(() => {
    const byProduct = new Map();
    (dashboard?.sales?.byProduct || []).forEach(row => {
      byProduct.set(String(row.productId), {
        productId: row.productId,
        productName: row.productName,
        sales: Number(row.sales) || 0,
        wasteCost: 0,
      });
    });
    (dashboard?.waste?.byProduct || []).forEach(row => {
      const key = String(row.productId);
      const current = byProduct.get(key) || {
        productId: row.productId,
        productName: row.productName,
        sales: 0,
        wasteCost: 0,
      };
      current.wasteCost = Number(row.fifoCost) || 0;
      byProduct.set(key, current);
    });
    return [...byProduct.values()].sort((left, right) =>
      right.sales + right.wasteCost - (left.sales + left.wasteCost)
    );
  }, [dashboard]);

  const inventoryChart = useMemo(() => (dashboard?.inventory?.products || [])
    .filter(product => product.available && product.potentialProfit != null)
    .sort((left, right) => right.potentialProfit - left.potentialProfit)
    .slice(0, 12)
    .map(product => ({
      productName: product.productName,
      potentialProfit: Number(product.potentialProfit) || 0,
    })), [dashboard]);

  const utility = dashboard?.utility;
  const utilityUnavailable = !utility || utility.available === false;
  const potentialUnavailable = Boolean(
    dashboard?.inventory?.products?.length &&
    !dashboard.inventory.products.some(product => product.available)
  );
  const productOptions = [
    { value: '', label: 'Todos los productos' },
    ...(dashboard?.productOptions || []),
  ];
  const chartTitleSuffix = branchId
    ? ` · ${branches.find(branch => String(branch.id) === String(branchId))?.name || 'Sucursal'}`
    : ' · Todas las sucursales';
  const productTitleSuffix = productId
    ? ` · ${productOptions.find(option => option.value === productId)?.label || 'Producto'}`
    : '';

  return (
    <section
      className="treasury-fifo-dashboard reports-advanced-container"
      aria-label="Análisis de utilidad FIFO"
      aria-busy={loading}
    >
      <header className="treasury-fifo-dashboard__header">
        <div className="compact-page-toolbar reports-products-style-toolbar treasury-business-reconciliation-toolbar treasury-business-reconciliation-toolbar--right treasury-fifo-dashboard__filters">
          <div className="filter-toolbar-control reports-products-style-filter-control">
            <span className="filter-toolbar-control-label">Sucursal</span>
            <CustomCombobox
              forceDropup={false}
              options={[
                { value: '', label: 'Todas las sucursales' },
                ...branches.map(branch => ({
                  value: String(branch.id),
                  label: branch.name,
                })),
              ]}
              value={branchId}
              ariaLabel="Sucursal"
              onChange={onBranchChange}
              filterable={branches.length > 5}
              size="sm"
              className="compact-page-filter"
            />
          </div>
          <div className="filter-toolbar-control reports-products-style-filter-control treasury-business-reconciliation-period-control">
            <span className="filter-toolbar-control-label">Período</span>
            <TreasuryPeriodFilter
              value={period.period}
              from={period.from}
              to={period.to}
              onChange={onPeriodChange}
            />
          </div>
          <div className="filter-toolbar-control reports-products-style-filter-control treasury-fifo-dashboard__product-filter">
            <span className="filter-toolbar-control-label">Producto</span>
            <CustomCombobox
              forceDropup={false}
              options={productOptions}
              value={productId}
              ariaLabel="Producto"
              onChange={setProductId}
              filterable
              size="sm"
              className="compact-page-filter"
            />
          </div>
        </div>
      </header>

      {loading && !dashboard && (
        <FifoDashboardSkeleton />
      )}
      {loading && dashboard && (
        <div className="treasury-fifo-dashboard__status" role="status">
          Actualizando análisis FIFO…
        </div>
      )}
      {error && (
        <div className="treasury-fifo-dashboard__alert" role="alert">
          <strong>No se pudo cargar el análisis FIFO.</strong>
          <span>{error}</span>
        </div>
      )}
      {dashboard && (
        <>
          <section
            className="rd-kpi-strip treasury-fifo-dashboard__kpis"
            aria-label="Indicadores de utilidad FIFO"
          >
            <FifoMetric
              label="Ventas netas"
              value={utility?.salesNet}
              unavailable={utilityUnavailable}
            />
            <FifoMetric
              label="Costo FIFO"
              value={utility?.fifoCost}
              unavailable={utilityUnavailable}
            />
            <FifoMetric
              label="Gastos"
              value={utility?.expenses}
              unavailable={utilityUnavailable}
            />
            <FifoMetric
              label="Utilidad neta"
              value={utility?.netProfit}
              unavailable={utilityUnavailable}
            />
            <FifoMetric
              label="Costo de merma FIFO"
              value={dashboard.waste?.fifoCost}
              unavailable={false}
            />
            <FifoQuantityMetric
              label="Unidades de merma"
              value={dashboard.waste?.quantity}
            />
            <FifoQuantityMetric
              label="Stock FIFO restante"
              value={dashboard.inventory?.remainingQuantity}
            />
            <FifoMetric
              label="Utilidad potencial en stock"
              value={dashboard.inventory?.potentialProfit}
              unavailable={potentialUnavailable}
            />
          </section>

          {utilityUnavailable && (
            <div className="treasury-fifo-dashboard__alert" role="status">
              <strong>Rentabilidad del período no disponible.</strong>
              <span>{utility?.note || 'No hay evidencia suficiente para calcular la utilidad FIFO.'}</span>
            </div>
          )}
          {dashboard.inventory?.unavailableProducts > 0 && (
            <div className="treasury-fifo-dashboard__alert treasury-fifo-dashboard__alert--partial" role="status">
              <strong>Utilidad potencial parcial.</strong>
              <span>
                {dashboard.inventory.unavailableProducts} producto(s) con stock seleccionado(s)
                no tienen precio o costo FIFO suficiente para estimar la utilidad.
              </span>
            </div>
          )}

          <div className="treasury-fifo-dashboard__charts">
            <FifoChartCard
              title={`Ventas vs costo FIFO y merma${chartTitleSuffix}${productTitleSuffix}`}
              emptyMessage="No hay ventas ni mermas registradas para estos filtros."
              hasData={mergedDaily.length > 0}
            >
              <div className="treasury-fifo-dashboard__chart" role="img" aria-label="Gráfico de ventas, costo FIFO y merma por fecha">
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={mergedDaily} margin={{ top: 8, right: 20, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                    <XAxis
                      dataKey="date"
                      stroke="var(--text-muted)"
                      tickFormatter={formatFifoChartDate}
                    />
                    <YAxis stroke="var(--text-muted)" tickFormatter={value => `$${value}`} />
                    <Tooltip
                      formatter={value => formatTreasuryMoney(value)}
                      labelFormatter={formatFifoChartDate}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="sales" name="Ventas" stroke="#22c55e" strokeWidth={2} />
                    <Line type="monotone" dataKey="fifoCost" name="Costo FIFO" stroke="#ef4444" strokeWidth={2} />
                    <Line type="monotone" dataKey="wasteCost" name="Costo merma FIFO" stroke="#f59e0b" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </FifoChartCard>

            <FifoChartCard
              title={`Ventas y costo de merma por producto${productTitleSuffix}`}
              emptyMessage="No hay productos vendidos ni con movimientos de merma para estos filtros."
              hasData={salesAndWasteByProduct.length > 0}
            >
              <div className="treasury-fifo-dashboard__product-chart" role="img" aria-label="Gráfico horizontal de ventas y merma por producto">
                <ResponsiveContainer
                  width="100%"
                  height={Math.max(320, salesAndWasteByProduct.length * 56 + 48)}
                >
                  <BarChart
                    layout="vertical"
                    data={salesAndWasteByProduct}
                    margin={{ top: 8, right: 20, left: 8, bottom: 28 }}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" horizontal={false} />
                    <XAxis
                      type="number"
                      stroke="var(--text-muted)"
                      tickFormatter={value => `$${Number(value).toFixed(0)}`}
                    />
                    <YAxis
                      type="category"
                      dataKey="productName"
                      width={176}
                      interval={0}
                      tick={<ProductAxisTick />}
                    />
                    <Tooltip formatter={value => formatTreasuryMoney(value)} />
                    <Legend />
                    <Bar dataKey="sales" name="Ventas" fill="#22c55e" barSize={12} />
                    <Bar dataKey="wasteCost" name="Costo merma FIFO" fill="#f59e0b" barSize={12} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </FifoChartCard>

            <FifoChartCard
              title={`Top 12: utilidad potencial del inventario FIFO actual${productTitleSuffix}`}
              emptyMessage="No hay lotes FIFO con stock restante y precio disponible para estimar utilidad."
              hasData={inventoryChart.length > 0}
            >
              <div className="treasury-fifo-dashboard__product-chart treasury-fifo-dashboard__product-chart--inventory" role="img" aria-label="Gráfico horizontal de utilidad potencial por producto con stock FIFO">
                <ResponsiveContainer
                  width="100%"
                  height={Math.max(320, inventoryChart.length * 40 + 64)}
                >
                  <BarChart
                    layout="vertical"
                    data={inventoryChart}
                    margin={{ top: 8, right: 40, left: 8, bottom: 28 }}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" horizontal={false} />
                    <XAxis
                      type="number"
                      stroke="var(--text-muted)"
                      tickFormatter={value => `$${Number(value).toFixed(0)}`}
                    />
                    <YAxis
                      type="category"
                      dataKey="productName"
                      width={176}
                      interval={0}
                      tick={<ProductAxisTick />}
                    />
                    <Tooltip formatter={value => formatTreasuryMoney(value)} />
                    <Bar dataKey="potentialProfit" name="Utilidad potencial" fill="#3b82f6" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </FifoChartCard>
          </div>

          {(dashboard.inventory?.unavailableProducts > 0) && (
            <details className="treasury-fifo-dashboard__unavailable">
              <summary>
                Productos sin estimación FIFO disponible ({dashboard.inventory.unavailableProducts})
              </summary>
              <ul>
                {(dashboard.inventory.products || [])
                  .filter(product => !product.available)
                  .map(product => (
                    <li key={product.productId}>
                      <strong>{product.productName}</strong>
                      <span>{product.reason}</span>
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
