import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FiAlertCircle, FiRefreshCw, FiSearch, FiUsers, FiX } from 'react-icons/fi';
import { useSession } from '../../context/SessionContext';
import PageTemplate from '../../components/PageTemplate';
import ReportLoadingSkeleton from '../../components/General/ReportLoadingSkeleton';
import Table from '../../components/General/Table';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import Modal from '../../components/General/Modal';
import { ButtonGroup } from '../../components/General/Button';
import ReportPdfButton from '../../components/ReportPdfGenerator';
import ReportExcelButton from '../../components/ReportExcelGenerator';
import { fetchWithAuth } from '../../config/api';
import '../../styles/General/Components/FilterToolbarLabels.css';

const EMPTY_SUMMARY = {
  registered_customers: 0,
  customers_with_purchases: 0,
  repeat_customers: 0,
  total_orders: 0,
  total_sales: 0,
  average_ticket: 0,
};

const SPANISH_MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const formatCurrency = value => `$${Number(value || 0).toFixed(2)}`;
const formatNumber = value => Number(value || 0).toLocaleString('es-EC');

function formatDate(value) {
  if (!value) return '—';
  const dateOnly = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
      .toLocaleDateString('es-EC', { timeZone: 'UTC' });
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' });
}

function getDateRangeFromPeriod(period, customStart, customEnd) {
  if (period === 'custom') {
    return {
      from: customStart || '',
      to: customEnd || '',
    };
  }

  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const to = new Date(from);

  if (period === 'all') {
    from.setFullYear(2000, 0, 1);
  } else if (period === 'week') {
    from.setDate(from.getDate() - 6);
  } else if (period === 'month') {
    from.setDate(1);
  } else if (period === 'quarter') {
    from.setMonth(Math.floor(from.getMonth() / 3) * 3, 1);
  } else if (period === 'year') {
    from.setMonth(0, 1);
  }

  const toISODate = date => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

  return { from: toISODate(from), to: toISODate(to) };
}

function DateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');
  const isValidRange = localStart && localEnd && localStart <= localEnd;

  return (
    <div className="report-date-range-picker">
      <div className="report-date-range-inputs">
        <input
          type="date"
          value={localStart}
          onChange={event => setLocalStart(event.target.value)}
          aria-label="Fecha inicial"
        />
        <span>a</span>
        <input
          type="date"
          value={localEnd}
          onChange={event => setLocalEnd(event.target.value)}
          aria-label="Fecha final"
        />
      </div>
      <div className="report-date-range-actions">
        <button type="button" onClick={onClose} className="report-btn-cancel">Cancelar</button>
        <button
          type="button"
          onClick={() => isValidRange && onApply(localStart, localEnd)}
          className="report-btn-apply"
          disabled={!isValidRange}
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

function SummaryCard({ title, value, loading, subtitle }) {
  return (
    <div className="rd-kpi" aria-busy={loading}>
      <div className="rd-kpi-label">{title}</div>
      <div className={`rd-kpi-value${loading ? ' skeleton-loading' : ''}`}>
        {loading ? 'Cargando...' : value}
      </div>
      {subtitle && <div className="rd-kpi-meta">{subtitle}</div>}
    </div>
  );
}

export default function ReportsCustomersPage({ ownerBusinessFilter = null } = {}) {
  const { branches = [] } = useSession();
  const requestIdRef = useRef(0);
  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [branchFilter, setBranchFilter] = useState('all');
  const [purchaseFilter, setPurchaseFilter] = useState('all');
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const dateOptions = useMemo(() => [
    { value: 'all', label: 'Todas las fechas' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' },
  ], []);

  const resolvedRange = useMemo(
    () => getDateRangeFromPeriod(dateRange, customStartDate, customEndDate),
    [dateRange, customStartDate, customEndDate]
  );
  const periodSpanish = useMemo(() => {
    const { from, to } = resolvedRange;
    if (!from || !to) return '';

    const [fromYear, fromMonth] = from.split('-');
    const [toYear, toMonth] = to.split('-');
    const formatDate = date => {
      const [year, month, day] = date.split('-');
      return `${day}/${month}/${year}`;
    };

    if (fromYear === toYear && fromMonth === toMonth) {
      const monthName = SPANISH_MONTHS[Number(fromMonth) - 1];
      if (monthName) {
        return `${monthName.toLocaleLowerCase('es-EC')} ${fromYear} al ${formatDate(to)}`;
      }
    }

    return `${formatDate(from)} al ${formatDate(to)}`;
  }, [resolvedRange]);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);

  const selectedBranchLabel = branchOptions.find(
    option => option.value === branchFilter
  )?.label || 'Todas las sucursales';

  const loadReport = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    const { from, to } = getDateRangeFromPeriod(dateRange, customStartDate, customEndDate);
    if (!from || !to) {
      if (requestId === requestIdRef.current) setLoading(false);
      return;
    }

    const params = new URLSearchParams({ from, to });
    if (branchFilter !== 'all') params.set('branch_id', branchFilter);

    setLoading(true);
    setError('');
    try {
      const response = await fetchWithAuth(`/reports/customers?${params.toString()}`);
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Error HTTP: ${response.status}`);
      }
      if (requestId !== requestIdRef.current) return;

      setCustomers(Array.isArray(result.data?.customers) ? result.data.customers : []);
      setSummary({ ...EMPTY_SUMMARY, ...(result.data?.summary || {}) });
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setCustomers([]);
      setSummary(EMPTY_SUMMARY);
      setError(loadError.message || 'No se pudo cargar el reporte de clientes.');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [branchFilter, dateRange, customStartDate, customEndDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (
      branchFilter !== 'all' &&
      !branches.some(branch => String(branch.id) === branchFilter)
    ) {
      setBranchFilter('all');
    }
  }, [branches, branchFilter]);

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return customers.filter(customer => {
      const matchesSearch = !term || [
        customer.name,
        customer.document_number,
        customer.phone,
        customer.email,
      ].some(value => String(value || '').toLocaleLowerCase().includes(term));
      const hasPurchases = Number(customer.total_orders) > 0;
      const matchesPurchaseFilter = purchaseFilter === 'all' ||
        (purchaseFilter === 'buyers' && hasPurchases) ||
        (purchaseFilter === 'no-purchases' && !hasPurchases);
      return matchesSearch && matchesPurchaseFilter;
    });
  }, [customers, purchaseFilter, search]);

  const chartData = useMemo(() => filteredCustomers
    .filter(customer => Number(customer.total_spent) > 0)
    .slice(0, 8)
    .map(customer => ({
      name: customer.name,
      chartName: customer.name.length > 22
        ? `${customer.name.slice(0, 19)}...`
        : customer.name,
      total_spent: Number(customer.total_spent),
    }))
    .reverse(), [filteredCustomers]);

  const periodLabel = dateOptions.find(option => option.value === dateRange)?.label || dateRange;
  const { from, to } = resolvedRange;

  const excelConfig = useMemo(() => {
    const columns = [
      { label: 'Cliente', key: 'name', align: 'left', width: 28 },
      { label: 'Documento', key: 'document_number', align: 'left', width: 18 },
      { label: 'Teléfono', key: 'phone', align: 'left', width: 16 },
      { label: 'Correo', key: 'email', align: 'left', width: 28 },
      { label: 'Compras', key: 'total_orders', align: 'right', width: 12, total: true },
      { label: 'Total comprado', key: 'total_spent', align: 'right', width: 18, numFmt: '"$"#,##0.00', total: true },
      { label: 'Ticket promedio', key: 'average_ticket', align: 'right', width: 18, numFmt: '"$"#,##0.00' },
      { label: 'Última compra', key: 'last_purchase', align: 'left', width: 16 },
      { label: 'Registro', key: 'created_at', align: 'left', width: 16 },
      { label: 'Estado', key: 'status', align: 'left', width: 12 },
    ];
    const rows = filteredCustomers.map(customer => ({
      name: customer.name || 'Cliente sin nombre',
      document_number: customer.document_number || '—',
      phone: customer.phone || '—',
      email: customer.email || '—',
      total_orders: Number(customer.total_orders || 0),
      total_spent: Number(customer.total_spent || 0),
      average_ticket: Number(customer.average_ticket || 0),
      last_purchase: formatDate(customer.last_purchase),
      created_at: formatDate(customer.created_at),
      status: customer.is_active ? 'Activo' : 'Inactivo',
    }));

    return {
      title: 'REPORTE DE CLIENTES',
      subtitle: 'Compras y recurrencia de clientes registrados',
      period: `${periodLabel} · ${selectedBranchLabel}`,
      filename: `reporte_clientes_${dateRange}_${branchFilter === 'all' ? 'todas_las_sucursales' : `sucursal_${branchFilter}`}`,
      confidential: true,
      kpis: [
        { label: 'Clientes registrados', value: summary.registered_customers, formatter: formatNumber },
        { label: 'Compradores del período', value: summary.customers_with_purchases, formatter: formatNumber },
        { label: 'Clientes recurrentes', value: summary.repeat_customers, formatter: formatNumber },
        { label: 'Ventas identificadas', value: summary.total_sales, formatter: formatCurrency, bold: true },
      ],
      sections: [{
        title: `CLIENTES (${rows.length})`,
        columns,
        rows,
        showTotals: true,
      }],
      observations: [
        `Período: ${periodLabel} (${from} al ${to}).`,
        `Sucursal: ${selectedBranchLabel}.`,
        'Las ventas se atribuyen a clientes vinculados a una orden o factura autorizada.',
      ],
    };
  }, [
    branchFilter,
    dateRange,
    filteredCustomers,
    from,
    periodLabel,
    selectedBranchLabel,
    summary,
    to,
  ]);

  const reportConfig = useMemo(() => ({
    ...excelConfig,
    period: `Período: ${periodSpanish}`,
    landscape: true,
    sections: excelConfig.sections.map(section => ({
      ...section,
      columns: section.columns.map(column => ({
        label: column.label,
        key: column.key,
        align: column.align,
        formatter: column.numFmt ? formatCurrency : undefined,
        total: column.total,
      })),
    })),
  }), [excelConfig, periodSpanish]);

  const columns = useMemo(() => [
    {
      accessor: 'name',
      label: 'Cliente',
      render: customer => (
        <div className="reports-customers-name">
          <strong>{customer.name || 'Cliente sin nombre'}</strong>
          <span>{customer.email || 'Sin correo'}</span>
        </div>
      ),
    },
    {
      accessor: 'document_number',
      label: 'Documento',
      render: customer => <span>{customer.document_number || '—'}</span>,
    },
    {
      accessor: 'phone',
      label: 'Teléfono',
      render: customer => <span>{customer.phone || '—'}</span>,
    },
    {
      accessor: 'total_orders',
      label: 'Compras',
      align: 'right',
      render: customer => <span>{formatNumber(customer.total_orders)}</span>,
    },
    {
      accessor: 'total_spent',
      label: 'Total comprado',
      align: 'right',
      render: customer => <strong>{formatCurrency(customer.total_spent)}</strong>,
    },
    {
      accessor: 'average_ticket',
      label: 'Ticket promedio',
      align: 'right',
      render: customer => <span>{formatCurrency(customer.average_ticket)}</span>,
    },
    {
      accessor: 'last_purchase',
      label: 'Última compra',
      render: customer => (
        <span>{customer.last_purchase ? formatDate(customer.last_purchase) : 'Sin compras'}</span>
      ),
    },
    {
      accessor: 'created_at',
      label: 'Registro',
      render: customer => <span>{formatDate(customer.created_at)}</span>,
    },
  ], []);

  const handleClearFilters = useCallback(() => {
    setSearch('');
    setDateRange('month');
    setCustomStartDate('');
    setCustomEndDate('');
    setShowCustomDate(false);
    setBranchFilter('all');
    setPurchaseFilter('all');
  }, []);
  const hasActiveFilters = Boolean(
    search.trim() ||
    dateRange !== 'month' ||
    customStartDate ||
    customEndDate ||
    branchFilter !== 'all' ||
    purchaseFilter !== 'all'
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadReport();
    } finally {
      setRefreshing(false);
    }
  }, [loadReport]);

  const toolbar = (
    <div className="reports-customers-toolbar">
      <div className="reports-customers-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar clientes</span>
        <Input
          type="text"
          value={search}
          onChange={setSearch}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="reports-customers-search"
          aria-label="Buscar clientes por nombre, documento, teléfono o correo"
          placeholder="Buscar cliente, documento o teléfono"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <OwnerBusinessFilter
        filter={ownerBusinessFilter}
        className="reports-customers-filter-control"
        comboboxClassName="reports-customers-filter-combobox"
      />
      <div className="reports-customers-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Sucursal</span>
        <CustomCombobox
          forceDropup={false}
          options={branchOptions}
          value={branchFilter}
          onChange={setBranchFilter}
          placeholder="Todas las sucursales"
          ariaLabel="Sucursal"
          filterable={branches.length > 5}
          size="sm"
          className="reports-customers-filter-combobox"
        />
      </div>
      <div className="reports-customers-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Fecha</span>
        <CustomCombobox
          forceDropup={false}
          options={dateOptions}
          value={dateRange}
          onChange={value => {
            if (value === 'custom') {
              setShowCustomDate(true);
              return;
            }
            setDateRange(value);
            setCustomStartDate('');
            setCustomEndDate('');
          }}
          placeholder="Este mes"
          ariaLabel="Fecha"
          filterable={false}
          size="sm"
          className="reports-customers-filter-combobox"
        />
      </div>
      <div className="reports-customers-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Clientes</span>
        <CustomCombobox
          forceDropup={false}
          options={[
            { value: 'all', label: 'Todos los clientes' },
            { value: 'buyers', label: 'Con compras' },
            { value: 'no-purchases', label: 'Sin compras' },
          ]}
          value={purchaseFilter}
          onChange={setPurchaseFilter}
          placeholder="Todos los clientes"
          ariaLabel="Clientes"
          filterable={false}
          size="sm"
          className="reports-customers-filter-combobox"
        />
      </div>
      <div className="reports-customers-actions">
        <ButtonGroup>
          <ReportExcelButton config={excelConfig} />
          <ReportPdfButton
            customConfig={reportConfig}
            dateRange={{ from: resolvedRange.from, to: resolvedRange.to }}
            groupBy={null}
          />
        </ButtonGroup>
      </div>
      {hasActiveFilters && (
        <button onClick={handleClearFilters} className="report-btn-cancel-sm">
          <FiX size={14} /> Limpiar
        </button>
      )}
    </div>
  );

  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={16} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  return (
    <PageTemplate
      title="Reporte de clientes"
      subtitle="Compras, recurrencia y ventas por cliente"
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton kpiCount={4} variant="chart" />}
      showLoadingContentOnRefresh={Boolean(ownerBusinessFilter)}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="reports-customers-container">
        {error && (
          <div className="alert alert-error">
            <FiAlertCircle size={16} /> {error}
          </div>
        )}

        <section className="rd-kpi-strip reports-customers-summary" aria-label="Resumen de clientes">
          <SummaryCard
            title="Clientes registrados"
            value={formatNumber(summary.registered_customers)}
            loading={loading}
            subtitle="En la empresa"
          />
          <SummaryCard
            title="Compradores del período"
            value={formatNumber(summary.customers_with_purchases)}
            loading={loading}
            subtitle="Con compras en el rango"
          />
          <SummaryCard
            title="Clientes recurrentes"
            value={formatNumber(summary.repeat_customers)}
            loading={loading}
            subtitle="Dos o más compras"
          />
          <SummaryCard
            title="Ventas identificadas"
            value={formatCurrency(summary.total_sales)}
            loading={loading}
            subtitle="Vinculadas a clientes"
          />
        </section>

        <section className="reports-customers-chart-card" aria-label="Clientes principales">
          <div className="reports-customers-chart-header">
            <div>
              <h2><FiUsers size={17} /> Clientes principales</h2>
              <p>Ventas del período · {selectedBranchLabel}</p>
            </div>
          </div>
          {chartData.length ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={value => `$${Number(value).toLocaleString('es-EC')}`}
                  fontSize={11}
                />
                <YAxis
                  type="category"
                  dataKey="chartName"
                  width={150}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={value => [formatCurrency(value), 'Ventas']}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.name || label}
                />
                <Bar
                  dataKey="total_spent"
                  name="Ventas"
                  fill="var(--primary)"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="reports-customers-chart-empty">
              No hay compras de clientes en el período seleccionado.
            </div>
          )}
        </section>

        <div className="reports-customers-table-container">
          <Table
            className="reports-customers-table"
            data={filteredCustomers}
            columns={columns}
            keyField="id"
            title="Listado de clientes"
            subtitle={`${filteredCustomers.length} ${filteredCustomers.length === 1 ? 'cliente' : 'clientes'} encontrados`}
            toolbar={toolbar}
            searchable={false}
            pagination={true}
            itemsPerPage={itemsPerPage}
            itemsPerPageOptions={[10, 15, 30, 50]}
            onItemsPerPageChange={setItemsPerPage}
            loading={loading}
            emptyMessage={search || purchaseFilter !== 'all'
              ? 'No hay clientes que coincidan con los filtros.'
              : 'No hay clientes registrados.'}
            striped={true}
            hoverable={true}
            bordered={false}
            compact={true}
          />
        </div>
      </div>

      {showCustomDate && (
        <Modal
          closeOnOverlayClick={false}
          isOpen={true}
          onClose={() => setShowCustomDate(false)}
          title="Seleccionar fechas"
          size="sm"
        >
          <DateRangePicker
            startDate={customStartDate}
            endDate={customEndDate}
            onApply={(start, end) => {
              setCustomStartDate(start);
              setCustomEndDate(end);
              setDateRange('custom');
              setShowCustomDate(false);
            }}
            onClose={() => setShowCustomDate(false)}
          />
        </Modal>
      )}
    </PageTemplate>
  );
}
