import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FiAlertTriangle } from 'react-icons/fi';
import CustomCombobox from '../../components/General/CustomCombobox';
import PageTemplate from '../../components/PageTemplate';
import { api, getOwnerBusinessHeaders } from '../../config/api';
import './OwnerDashboardPage.css';

function getEcuadorDate() {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getDaysAgo(date, days) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() - days);
  return result.toISOString().slice(0, 10);
}

function getPeriodStart(period, today) {
  const date = new Date(`${today}T00:00:00.000Z`);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();

  if (period === 'day') return today;
  if (period === 'week') {
    const daysSinceMonday = (date.getUTCDay() + 6) % 7;
    return getDaysAgo(today, daysSinceMonday);
  }
  if (period === 'quarter') {
    const firstQuarterMonth = Math.floor(month / 3) * 3;
    return `${year}-${String(firstQuarterMonth + 1).padStart(2, '0')}-01`;
  }
  if (period === 'year') return `${year}-01-01`;
  if (period === 'month') return `${today.slice(0, 7)}-01`;
  return getDaysAgo(today, 29);
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  });
}

function formatDate(value) {
  if (!value) return '';
  return new Date(`${value}T00:00:00`).toLocaleDateString('es-EC', {
    day: '2-digit',
    month: 'short',
  });
}

function getErrorMessage(error) {
  return error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    'No se pudieron cargar los datos de esta empresa.';
}

function mergeDailySeries(rows, groupBy) {
  const days = new Map();
  const groupDay = day => {
    if (groupBy === 'year') return day.slice(0, 4);
    if (groupBy === 'month') return day.slice(0, 7);
    return day;
  };
  rows.forEach(({ data }) => {
    data.sales.byDay.forEach(item => {
      const key = groupDay(item.day);
      const current = days.get(key) || { day: key, sales: 0, expenses: 0 };
      current.sales += item.total;
      days.set(key, current);
    });
    data.expenses.byDay.forEach(item => {
      const key = groupDay(item.day);
      const current = days.get(key) || { day: key, sales: 0, expenses: 0 };
      current.expenses += item.total;
      days.set(key, current);
    });
  });
  return [...days.values()].sort((left, right) => left.day.localeCompare(right.day));
}

function SummaryMetric({ label, value, detail, loading }) {
  return (
    <div className="owner-dashboard-kpi" aria-busy={loading}>
      <span className="owner-dashboard-kpi-label">{label}</span>
      <strong>
        {loading
          ? <span className="owner-dashboard-skeleton owner-dashboard-skeleton-value" aria-hidden="true" />
          : value}
      </strong>
      <small>{detail}</small>
    </div>
  );
}

export default function OwnerDashboardPage() {
  const {
    ownerBusinesses = [],
    ownerTreeLoading = false,
    ownerTreeError = '',
  } = useOutletContext() || {};
  const today = useMemo(getEcuadorDate, []);
  const [businessFilter, setBusinessFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [groupBy, setGroupBy] = useState('day');
  const [period, setPeriod] = useState('month');
  const [fromDate, setFromDate] = useState(() => getPeriodStart('month', today));
  const [toDate, setToDate] = useState(today);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const selectedBusinesses = useMemo(
    () => businessFilter === 'all'
      ? ownerBusinesses
      : ownerBusinesses.filter(business => String(business.id) === businessFilter),
    [businessFilter, ownerBusinesses]
  );
  const isSingleBusiness = selectedBusinesses.length === 1;
  const selectedBusiness = isSingleBusiness ? selectedBusinesses[0] : null;
  const businessOptions = useMemo(() => [
    { value: 'all', label: 'Todas mis empresas' },
    ...ownerBusinesses.map(business => ({
      value: String(business.id),
      label: business.name,
    })),
  ], [ownerBusinesses]);
  const groupByOptions = useMemo(() => [
    { value: 'day', label: 'Día' },
    { value: 'month', label: 'Mes' },
    { value: 'year', label: 'Año' },
  ], []);
  const periodOptions = useMemo(() => [
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'last30', label: 'Últimos 30 días' },
    { value: 'custom', label: 'Personalizado' },
  ], []);
  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...(selectedBusiness?.branches || []).map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [selectedBusiness]);
  const dateRangeValid = Boolean(
    fromDate &&
    toDate &&
    fromDate <= toDate &&
    Math.floor(
      (new Date(`${toDate}T00:00:00.000Z`) - new Date(`${fromDate}T00:00:00.000Z`)) /
        (24 * 60 * 60 * 1000)
    ) < 366
  );

  useEffect(() => {
    let active = true;

    if (ownerTreeLoading) {
      setLoading(true);
      return () => { active = false; };
    }

    if (!selectedBusinesses.length || !dateRangeValid) {
      setRows([]);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    const loadSummaries = async () => {
      const nextRows = await Promise.all(selectedBusinesses.map(async business => {
        try {
          const response = await api.get('/dashboard/owner-summary', {
            headers: getOwnerBusinessHeaders(business.id),
            params: {
              from: fromDate,
              to: toDate,
              ...(isSingleBusiness && branchFilter !== 'all' ? { branchId: branchFilter } : {}),
            },
          });
          const data = response.data?.data;
          if (
            response.data?.ok !== true ||
            !data?.sales ||
            !data?.expenses ||
            !Array.isArray(data.sales.byDay) ||
            !Array.isArray(data.expenses.byDay)
          ) {
            throw new Error('El servidor devolvió un resumen inválido.');
          }
          return { business, data, error: '' };
        } catch (error) {
          return { business, data: null, error: getErrorMessage(error) };
        }
      }));

      if (active) {
        setRows(nextRows);
        setLoading(false);
      }
    };

    loadSummaries();
    return () => { active = false; };
  }, [
    branchFilter,
    dateRangeValid,
    fromDate,
    isSingleBusiness,
    ownerTreeLoading,
    selectedBusinesses,
    toDate,
  ]);

  const successfulRows = rows.filter(row => row.data);
  const isComplete = selectedBusinesses.length > 0 &&
    rows.length === selectedBusinesses.length &&
    successfulRows.length === selectedBusinesses.length;
  const totals = isComplete
    ? successfulRows.reduce((result, row) => ({
        sales: result.sales + row.data.sales.total,
        expenses: result.expenses + row.data.expenses.total,
        salesCount: result.salesCount + row.data.sales.count,
      }), { sales: 0, expenses: 0, salesCount: 0 })
    : null;
  const dailyData = useMemo(
    () => mergeDailySeries(successfulRows, groupBy),
    [groupBy, successfulRows]
  );

  const handleBusinessChange = value => {
    setBusinessFilter(value);
    setBranchFilter('all');
  };

  const handlePeriodChange = nextPeriod => {
    setPeriod(nextPeriod);
    if (nextPeriod !== 'custom') {
      setFromDate(getPeriodStart(nextPeriod, today));
      setToDate(today);
    }
  };

  return (
    <PageTemplate
      title="Dashboard General"
      subtitle="Resumen consolidado y comparación de tus empresas"
      className="owner-dashboard-template"
      theme="business"
    >
      <section
        className="filters-bar reports-advanced-primary-filters owner-dashboard-filters"
        aria-label="Filtros del dashboard"
      >
        <div className="filter-group">
          <label>Empresa</label>
          <CustomCombobox
            forceDropup={false}
            options={businessOptions}
            value={businessFilter}
            onChange={handleBusinessChange}
            placeholder="Todas mis empresas"
            filterable={ownerBusinesses.length > 5}
            size="sm"
            className="owner-dashboard-filter-combobox"
          />
        </div>
        <div className="filter-group">
          <label>Sucursal</label>
          <CustomCombobox
            forceDropup={false}
            options={branchOptions}
            value={branchFilter}
            onChange={setBranchFilter}
            placeholder={isSingleBusiness ? 'Todas las sucursales' : 'Elige una empresa'}
            filterable={branchOptions.length > 5}
            disabled={!isSingleBusiness || branchOptions.length <= 1}
            size="sm"
            className="owner-dashboard-filter-combobox"
          />
        </div>
        <div className="filter-group">
          <label>Agrupar por</label>
          <CustomCombobox
            forceDropup={false}
            options={groupByOptions}
            value={groupBy}
            onChange={setGroupBy}
            placeholder="Día"
            filterable={false}
            size="sm"
            className="owner-dashboard-filter-combobox"
          />
        </div>
        <div className="filter-group">
          <label>Período</label>
          <CustomCombobox
            forceDropup={false}
            options={periodOptions}
            value={period}
            onChange={handlePeriodChange}
            placeholder="Este mes"
            filterable={false}
            size="sm"
            className="owner-dashboard-filter-combobox"
          />
        </div>

        {period === 'custom' && (
          <div className="owner-dashboard-date-range">
            <label>
              <span>Desde</span>
              <input
                type="date"
                value={fromDate}
                max={toDate || today}
                onChange={event => setFromDate(event.target.value)}
              />
            </label>
            <label>
              <span>Hasta</span>
              <input
                type="date"
                value={toDate}
                min={fromDate}
                max={today}
                onChange={event => setToDate(event.target.value)}
              />
            </label>
          </div>
        )}
      </section>

      {ownerTreeError && (
        <div className="owner-dashboard-alert" role="alert">
          <FiAlertTriangle size={18} />
          <span>{ownerTreeError}</span>
        </div>
      )}
      {!dateRangeValid && (
        <div className="owner-dashboard-alert" role="alert">
          <FiAlertTriangle size={18} />
          <span>El rango de fechas no es válido. Revisa las fechas seleccionadas.</span>
        </div>
      )}
      {!ownerTreeLoading && !ownerTreeError && ownerBusinesses.length === 0 && (
        <div className="owner-dashboard-empty">
          No encontramos empresas activas asociadas a tu cuenta.
        </div>
      )}

      {rows.some(row => row.error) && (
        <div className="owner-dashboard-alert" role="alert">
          <FiAlertTriangle size={18} />
          <span>
            No se pudieron cargar todas las empresas. Los totales consolidados se ocultaron
            para evitar mostrar información incompleta.
          </span>
        </div>
      )}

      <section
        className="owner-dashboard-kpi-strip"
        aria-label="Indicadores del período"
        aria-busy={loading}
      >
        <SummaryMetric
          label="Ventas del período"
          value={totals ? formatCurrency(totals.sales) : '—'}
          detail="Todas las empresas y sucursales seleccionadas"
          loading={loading}
        />
        <SummaryMetric
          label="Gastos operativos"
          value={totals ? formatCurrency(totals.expenses) : '—'}
          detail="Dentro del período seleccionado"
          loading={loading}
        />
        <SummaryMetric
          label="Diferencia ventas − gastos"
          value={totals ? formatCurrency(totals.sales - totals.expenses) : '—'}
          detail="No representa utilidad contable"
          loading={loading}
        />
        <SummaryMetric
          label="Ventas registradas"
          value={totals ? totals.salesCount.toLocaleString('es-EC') : '—'}
          detail="En el período seleccionado"
          loading={loading}
        />
        <SummaryMetric
          label="Empresas cargadas"
          value={`${successfulRows.length} / ${selectedBusinesses.length}`}
          detail={isComplete ? 'Datos completos' : 'Empresas con respuesta correcta'}
          loading={loading}
        />
      </section>

      <section className="owner-dashboard-panel">
        <div className="owner-dashboard-panel-heading">
          <div>
            <h2>Ventas y gastos por {groupByOptions.find(option => option.value === groupBy)?.label.toLowerCase()}</h2>
            <p>
              {loading
                ? <span className="owner-dashboard-skeleton owner-dashboard-skeleton-subtitle" aria-hidden="true" />
                : `${successfulRows.length} de ${selectedBusinesses.length} empresas cargadas`}
            </p>
          </div>
        </div>
        {loading ? (
          <div className="owner-dashboard-chart-skeleton" role="status" aria-label="Cargando gráfico del período">
            {[42, 68, 51, 82, 58, 73, 47, 64, 88, 55, 76, 48].map((height, index) => (
              <span
                className="owner-dashboard-skeleton owner-dashboard-chart-skeleton-bar"
                key={index}
                style={{ height: `${height}%` }}
              />
            ))}
          </div>
        ) : dailyData.length === 0 ? (
          <div className="owner-dashboard-chart-message">No hay movimientos para el período seleccionado.</div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={dailyData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <defs>
                <linearGradient id="ownerSalesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="ownerExpensesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#64748b" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#64748b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
              <XAxis
                dataKey="day"
                tickFormatter={groupBy === 'day' ? formatDate : value => value}
                minTickGap={24}
              />
              <YAxis tickFormatter={value => `$${Number(value).toLocaleString('es-EC')}`} />
              <Tooltip
                labelFormatter={groupBy === 'day' ? formatDate : value => value}
                formatter={(value, name) => [formatCurrency(value), name]}
              />
              <Area
                type="monotone"
                dataKey="sales"
                name="Ventas"
                stroke="#f97316"
                fill="url(#ownerSalesFill)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="expenses"
                name="Gastos"
                stroke="#64748b"
                fill="url(#ownerExpensesFill)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </section>

      <section className="owner-dashboard-panel">
        <div className="owner-dashboard-panel-heading">
          <div>
            <h2>Comparativo por empresa</h2>
            <p>Selecciona una empresa para revisar sus sucursales.</p>
          </div>
        </div>
        {successfulRows.length > 1 && (
          <div className="owner-dashboard-business-chart">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={successfulRows.map(row => ({
                name: row.business.name,
                sales: row.data.sales.total,
                expenses: row.data.expenses.total,
              }))} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={value => `$${Number(value).toLocaleString('es-EC')}`} />
                <Tooltip formatter={value => formatCurrency(value)} />
                <Bar dataKey="sales" name="Ventas" fill="#f97316" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Gastos" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="owner-dashboard-table-wrap">
          <table className="owner-dashboard-table" aria-busy={loading}>
            <thead>
              <tr>
                <th>Empresa</th>
                <th>Ventas</th>
                <th>Gastos</th>
                <th>Ventas registradas</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? [0, 1, 2].map(row => (
                <tr key={`skeleton-${row}`} aria-hidden="true">
                  {[0, 1, 2, 3, 4].map(cell => (
                    <td key={cell}>
                      <span className="owner-dashboard-skeleton owner-dashboard-table-skeleton-cell" />
                    </td>
                  ))}
                </tr>
              )) : rows.map(row => (
                <tr key={row.business.id}>
                  <td>
                    <button
                      type="button"
                      className="owner-dashboard-business-link"
                      onClick={() => {
                        setBusinessFilter(String(row.business.id));
                        setBranchFilter('');
                      }}
                    >
                      {row.business.name}
                    </button>
                  </td>
                  <td>{row.data ? formatCurrency(row.data.sales.total) : '—'}</td>
                  <td>{row.data ? formatCurrency(row.data.expenses.total) : '—'}</td>
                  <td>{row.data ? row.data.sales.count : '—'}</td>
                  <td>
                    {row.error ? (
                      <span className="owner-dashboard-status is-error" title={row.error}>
                        {row.error}
                      </span>
                    ) : (
                      <span className="owner-dashboard-status is-ok">Actualizado</span>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr><td colSpan="5">No hay resultados para mostrar.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </PageTemplate>
  );
}
