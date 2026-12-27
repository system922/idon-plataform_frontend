import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiRefreshCw, FiSearch, FiX } from 'react-icons/fi';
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

const ECUADOR_TIME_ZONE = 'America/Guayaquil';

function getDateRangeFromPeriod(period, customStart, customEnd) {
  if (period === 'custom') return { from: customStart || '', to: customEnd || '' };

  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat('en', {
      timeZone: ECUADOR_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
      .filter(part => part.type !== 'literal')
      .map(part => [part.type, Number(part.value)])
  );
  const today = new Date(Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day));
  const from = new Date(today);
  const to = new Date(today);

  if (period === 'all') {
    from.setUTCFullYear(2020, 0, 1);
  } else if (period === 'week') {
    from.setUTCDate(from.getUTCDate() - 6);
  } else if (period === 'month') {
    from.setUTCDate(1);
  } else if (period === 'quarter') {
    from.setUTCMonth(Math.floor((dateParts.month - 1) / 3) * 3, 1);
  } else if (period === 'year') {
    from.setUTCMonth(0, 1);
  }

  const toISODate = date => [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');

  return { from: toISODate(from), to: toISODate(to) };
}

function formatCurrency(value) {
  return `$${Number(value || 0).toLocaleString('es-EC', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCurrencyOrDash(value) {
  return value == null ? '—' : formatCurrency(value);
}

function formatReportNumber(value) {
  if (value == null || value === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('es-EC') : '';
}

function formatReportCurrency(value) {
  return value == null || value === '' ? '' : formatCurrency(value);
}

function formatReportPercent(value) {
  if (value == null || value === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toLocaleString('es-EC')}%` : '';
}

function getPdfColumnFormatter(column) {
  if (column.numFmt?.includes('$')) return formatReportCurrency;
  if (column.numFmt?.includes('%')) return formatReportPercent;
  if (column.numFmt) return formatReportNumber;
  return undefined;
}

function formatDate(value) {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (match) {
    const [, year, month, day] = match;
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
      .toLocaleDateString('es-EC', { timeZone: 'UTC' });
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('es-EC', { timeZone: ECUADOR_TIME_ZONE });
}

function formatDateSpanish(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-EC', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function sanitizeSheetName(name) {
  const sanitized = Array.from(String(name || 'Jornada'))
    .filter(character => !'\\/?*[]:'.includes(character))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  return sanitized || 'Jornada';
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

export default function CashRegisterReportsPage({ reportType, ownerBusinessFilter = null }) {
  const isShiftReport = reportType === 'shifts';
  const { branches = [] } = useSession();
  const requestIdRef = useRef(0);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [dateRange, setDateRange] = useState('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const hasActiveFilters = Boolean(
    search.trim() ||
    branchFilter !== 'all' ||
    dateRange !== 'month' ||
    customStartDate ||
    customEndDate
  );

  const dateOptions = useMemo(() => [
    { value: 'all', label: 'Todas las fechas' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' },
  ], []);
  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);
  const selectedBranchLabel = branchOptions.find(option => option.value === branchFilter)?.label
    || 'Todas las sucursales';
  const resolvedRange = useMemo(
    () => getDateRangeFromPeriod(dateRange, customStartDate, customEndDate),
    [dateRange, customStartDate, customEndDate]
  );
  const { from, to } = resolvedRange;
  const periodSpanish = useMemo(() => {
    if (!from || !to) return '';
    const [fromYear, fromMonth] = from.split('-');
    const [toYear, toMonth] = to.split('-');
    const formatDateOnly = date => {
      const [year, month, day] = date.split('-');
      return `${day}/${month}/${year}`;
    };

    if (fromYear === toYear && fromMonth === toMonth) {
      const monthName = new Intl.DateTimeFormat('es-EC', {
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(Number(fromYear), Number(fromMonth) - 1, 1)));
      return `${monthName} ${fromYear} al ${formatDateOnly(to)}`;
    }

    return `${formatDateOnly(from)} al ${formatDateOnly(to)}`;
  }, [from, to]);

  const loadReport = useCallback(async () => {
    if (!from || !to) return;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ from, to });
      if (branchFilter !== 'all') params.set('branch_id', branchFilter);
      const response = await fetchWithAuth(`/reports/${reportType}?${params.toString()}`);
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Error HTTP: ${response.status}`);
      }
      if (requestId !== requestIdRef.current) return;

      const data = result.data || {};
      setRows(Array.isArray(data[reportType]) ? data[reportType] : []);
      setSummary(data.summary || {});
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setRows([]);
      setSummary({});
      setError(loadError.message || 'No se pudo cargar el reporte.');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [branchFilter, from, reportType, to]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await loadReport();
    } finally {
      setRefreshing(false);
    }
  }, [loadReport, refreshing]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return rows;
    return rows.filter(row => [
      row.work_date,
      row.branch_name,
      row.cashier_name,
      ...(Array.isArray(row.sessions)
        ? row.sessions.flatMap(session => [
          session.emission_point_code,
          session.emission_point_name,
          session.cashier_name,
        ])
        : []),
    ].some(value => String(value || '').toLocaleLowerCase().includes(query)));
  }, [rows, search]);
  const sortedRows = useMemo(() => [...filteredRows]
    .map(row => {
      const date = row.date ?? row.fecha ?? row.work_date;
      return {
        ...row,
        dateFormatted: formatDateSpanish(date),
        transfer_annulled: row.transfer_annulled ?? null,
      };
    })
    .sort((a, b) => {
      const dateA = String(a.date ?? a.fecha ?? a.work_date ?? '');
      const dateB = String(b.date ?? b.fecha ?? b.work_date ?? '');
      return dateA.localeCompare(dateB);
    }), [filteredRows]);
  const sortedShifts = useMemo(() => [...filteredRows].sort((a, b) =>
    String(a.work_date || '').localeCompare(String(b.work_date || ''))
      || String(a.branch_name || '').localeCompare(String(b.branch_name || ''))
  ), [filteredRows]);

  const cashierKpis = useMemo(() => [
    { label: 'Cajeros', value: Number(summary.total_cashiers || 0), formatter: formatReportNumber },
    { label: 'Sesiones', value: Number(summary.total_sessions || 0), formatter: formatReportNumber },
    { label: 'Ventas', value: Number(summary.total_sales || 0), formatter: formatCurrency },
    { label: 'Órdenes', value: Number(summary.total_orders || 0), formatter: formatReportNumber },
  ], [summary]);

  const cashierColumns = useMemo(() => [
    { label: 'Fecha', key: 'dateFormatted', align: 'left', width: 18 },
    { label: 'Sucursal', key: 'branch_name', align: 'left', width: 20 },
    { label: 'Cajero', key: 'cashier_name', align: 'left', width: 22 },
    { label: 'Sesiones', key: 'session_count', align: 'right', width: 10, numFmt: '#,##0', total: true },
    { label: 'Ventas', key: 'sales_total', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Órdenes', key: 'order_count', align: 'right', width: 10, numFmt: '#,##0', total: true },
    { label: 'Ticket promedio', key: 'average_ticket', align: 'right', width: 14, numFmt: '"$"#,##0.00' },
    { label: 'Efectivo', key: 'cash_sales', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Transferencia', key: 'transfer_sales', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Tarjeta', key: 'card_sales', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Transferencia contada', key: 'transfer_counted', align: 'right', width: 16, numFmt: '"$"#,##0.00', total: true },
    { label: 'Efectivo contado', key: 'cash_counted', align: 'right', width: 16, numFmt: '"$"#,##0.00', total: true },
    { label: 'Dif. efectivo', key: 'diff_cash', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Dif. transferencia', key: 'diff_transfer', align: 'right', width: 16, numFmt: '"$"#,##0.00', total: true },
    { label: 'Transferencia anulada', key: 'transfer_annulled', align: 'right', width: 16, numFmt: '"$"#,##0.00' },
    { label: 'Tarjeta contada', key: 'card_counted', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Tarjeta esperada', key: 'card_system', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Dif. tarjeta', key: 'diff_card', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Total contado', key: 'total_counted', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Total esperado', key: 'total_system', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Diferencia total', key: 'diff_total', align: 'right', width: 16, numFmt: '"$"#,##0.00', total: true },
  ], []);
  const cashierPdfColumns = useMemo(() => cashierColumns.map(column => ({
    ...column,
    formatter: getPdfColumnFormatter(column),
  })), [cashierColumns]);

  const periodLabel = dateOptions.find(option => option.value === dateRange)?.label || dateRange;
  const title = isShiftReport ? 'Reporte de turnos' : 'Reporte por cajero';
  const tableTitle = isShiftReport ? 'Jornadas de sucursal' : 'Desempeño por cajero';
  const refreshButton = (
    <button
      type="button"
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  const exportRows = useMemo(() => {
    if (!isShiftReport) return sortedRows;
    return sortedShifts.map(row => ({
      work_date: row.work_date,
      branch_name: row.branch_name,
      session_count: row.session_count,
      closed_sessions: row.closed_sessions,
      open_sessions: row.open_sessions,
      sales_total: Number(row.sales_total || 0),
      order_count: Number(row.order_count || 0),
      diff_total: Number(row.diff_total || 0),
      status: row.is_complete ? 'Jornada cerrada' : 'Cajas pendientes',
    }));
  }, [isShiftReport, sortedRows, sortedShifts]);

  const exportColumns = useMemo(() => isShiftReport ? [
    { label: 'Fecha', key: 'work_date', align: 'left', width: 18, formatter: formatDateSpanish },
    { label: 'Sucursal', key: 'branch_name', align: 'left', width: 24 },
    { label: 'Cajas', key: 'session_count', align: 'right', width: 10 },
    { label: 'Cerradas', key: 'closed_sessions', align: 'right', width: 10 },
    { label: 'Pendientes', key: 'open_sessions', align: 'right', width: 12 },
    { label: 'Ventas', key: 'sales_total', align: 'right', width: 16, numFmt: '"$"#,##0.00' },
    { label: 'Órdenes', key: 'order_count', align: 'right', width: 10 },
    { label: 'Diferencia', key: 'diff_total', align: 'right', width: 16, numFmt: '"$"#,##0.00' },
    { label: 'Estado', key: 'status', align: 'left', width: 20 },
  ] : cashierColumns, [cashierColumns, isShiftReport]);

  const shiftDetailColumns = useMemo(() => [
    { label: 'Caja', key: 'cash_register', align: 'left', width: 24 },
    { label: 'Apertura', key: 'opening_amount', align: 'right', width: 14, numFmt: '"$"#,##0.00' },
    { label: 'Cierre', key: 'closing_amount', align: 'right', width: 14, numFmt: '"$"#,##0.00' },
    { label: 'Ventas', key: 'sales_total', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Órdenes', key: 'order_count', align: 'right', width: 10, numFmt: '#,##0', total: true },
    { label: 'Efectivo', key: 'cash_counted', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Diferencia', key: 'diff_total', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Estado', key: 'status', align: 'left', width: 16 },
  ], []);

  const shiftSections = useMemo(() => {
    if (!isShiftReport) return [];
    return sortedShifts.map(shift => {
      const shiftDate = formatDateSpanish(shift.work_date);
      const sectionTitle = `JORNADA ${shiftDate} · ${shift.branch_name || 'Sucursal'}`;
      const sessionRows = (Array.isArray(shift.sessions) ? shift.sessions : []).map(session => ({
        cash_register: session.emission_point_code || session.emission_point_name || 'Caja',
        opening_amount: Number(session.opening_amount || 0),
        closing_amount: session.closing_amount == null ? null : Number(session.closing_amount),
        sales_total: Number(session.sales_total || 0),
        order_count: Number(session.order_count || 0),
        cash_counted: session.cash_counted == null ? null : Number(session.cash_counted),
        diff_total: Number(session.diff_total || 0),
        status: session.status === 'closed' ? 'Cerrada' : 'Abierta',
      }));

      return {
        title: sectionTitle,
        period: shiftDate,
        columns: shiftDetailColumns,
        rows: sessionRows,
        showTotals: true,
      };
    });
  }, [isShiftReport, shiftDetailColumns, sortedShifts]);

  const periodText = `${periodLabel} · ${selectedBranchLabel}`;
  const baseConfig = useMemo(() => ({
    title: title.toUpperCase(),
    subtitle: isShiftReport
      ? 'Cierre diario de sesiones de caja por sucursal'
      : 'Ventas, medios de pago y conciliación por cajero',
    filename: `${isShiftReport ? 'reporte_turnos' : 'reporte_cajeros'}_${from}_${to}`,
    confidential: true,
    kpis: isShiftReport ? [] : cashierKpis,
    sections: isShiftReport ? [
      {
        title: tableTitle.toUpperCase(),
        columns: exportColumns,
        rows: exportRows,
        showTotals: false,
      },
      ...shiftSections,
    ] : [{
      title: 'DESEMPEÑO POR CAJERO',
      columns: cashierColumns,
      rows: sortedRows,
      showTotals: true,
    }],
    observations: [
      `Período: ${from} al ${to}.`,
      `Sucursal: ${selectedBranchLabel}.`,
    ],
  }), [
    exportColumns,
    exportRows,
    from,
    isShiftReport,
    cashierColumns,
    cashierKpis,
    shiftSections,
    selectedBranchLabel,
    sortedRows,
    tableTitle,
    title,
    to,
  ]);

  const reportConfig = useMemo(() => ({
    ...baseConfig,
    ...(!isShiftReport ? { landscape: true } : {}),
    period: periodSpanish ? 'Período: ' + periodSpanish : periodText,
    sections: isShiftReport ? baseConfig.sections.map(section => ({
      ...section,
      columns: section.columns.map(column => ({
        ...column,
        formatter: column.formatter || (column.numFmt?.includes('$') ? formatCurrencyOrDash : undefined),
      })),
    })) : [{
      ...baseConfig.sections[0],
      columns: cashierPdfColumns,
      rows: sortedRows,
      showTotals: false,
    }],
  }), [baseConfig, cashierPdfColumns, isShiftReport, periodSpanish, periodText, sortedRows]);

  const excelConfig = useMemo(() => {
    const usedSheetNames = new Set();
    const extraSheets = isShiftReport ? shiftSections.map(section => {
      let sheetName = sanitizeSheetName(`Jornada ${section.period}`);
      let suffix = 2;
      while (usedSheetNames.has(sheetName.toLocaleLowerCase())) {
        const suffixText = ` (${suffix++})`;
        sheetName = `${sanitizeSheetName(`Jornada ${section.period}`).slice(0, 31 - suffixText.length)}${suffixText}`;
      }
      usedSheetNames.add(sheetName.toLocaleLowerCase());
      return {
        name: sheetName,
        title: section.title,
        period: section.period,
        columns: section.columns,
        sections: [section],
        kpis: [],
      };
    }) : [];

    return {
      ...baseConfig,
      ...(!isShiftReport ? { columns: cashierColumns, sheetName: 'Cajeros' } : {}),
      kpis: isShiftReport ? baseConfig.kpis : cashierKpis,
      sections: isShiftReport ? baseConfig.sections : [{
        title: 'DESEMPEÑO POR CAJERO',
        columns: cashierColumns,
        rows: sortedRows,
        showTotals: true,
      }],
      period: periodSpanish ? 'Período: ' + periodSpanish : periodText,
      extraSheets,
    };
  }, [baseConfig, cashierColumns, cashierKpis, isShiftReport, periodSpanish, periodText, shiftSections, sortedRows]);

  const columns = useMemo(() => isShiftReport ? [
    { accessor: 'work_date', label: 'Fecha', render: row => <span>{formatDateSpanish(row.work_date)}</span> },
    { accessor: 'branch_name', label: 'Sucursal' },
    {
      accessor: 'session_count',
      label: 'Cajas cerradas',
      align: 'center',
      render: row => <span>{row.closed_sessions}/{row.session_count}</span>,
    },
    {
      accessor: 'sessions',
      label: 'Cajas / cajeros',
      render: row => (
        <div className="cash-register-report-session-list">
          {row.sessions.map(session => (
            <span key={session.session_id} className={`cash-register-report-session ${session.status}`}>
              {session.emission_point_code || session.emission_point_name || 'Caja'} · {session.cashier_name}
            </span>
          ))}
        </div>
      ),
    },
    {
      accessor: 'sales_total',
      label: 'Ventas',
      align: 'right',
      render: row => <span>{formatCurrency(row.sales_total)}</span>,
    },
    { accessor: 'order_count', label: 'Órdenes', align: 'right' },
    {
      accessor: 'diff_total',
      label: 'Diferencia de cierre',
      align: 'right',
      render: row => <span>{formatCurrency(row.diff_total)}</span>,
    },
    {
      accessor: 'is_complete',
      label: 'Estado',
      render: row => (
        <span className={`cash-register-report-status ${row.is_complete ? 'complete' : 'pending'}`}>
          {row.is_complete ? 'Jornada cerrada' : `${row.open_sessions} caja(s) pendiente(s)`}
        </span>
      ),
    },
  ] : [
    { accessor: 'work_date', label: 'Fecha', render: row => <span>{formatDate(row.work_date)}</span> },
    { accessor: 'branch_name', label: 'Sucursal' },
    { accessor: 'rank', label: 'Puesto', align: 'center' },
    { accessor: 'cashier_name', label: 'Cajero' },
    {
      accessor: 'session_count',
      label: 'Sesiones',
      align: 'center',
      render: row => <span>{row.closed_sessions}/{row.session_count} cerradas</span>,
    },
    {
      accessor: 'sales_total',
      label: 'Ventas',
      align: 'right',
      render: row => <span>{formatCurrency(row.sales_total)}</span>,
    },
    { accessor: 'order_count', label: 'Órdenes', align: 'right' },
    {
      accessor: 'average_ticket',
      label: 'Ticket promedio',
      align: 'right',
      render: row => <span>{formatCurrency(row.average_ticket)}</span>,
    },
    {
      accessor: 'payment_methods',
      label: 'Medios de pago',
      render: row => (
        <div className="cash-register-report-payment-list">
          <span>Efectivo {formatCurrency(row.cash_sales)}</span>
          <span>Transfer. {formatCurrency(row.transfer_sales)}</span>
          <span>Tarjeta {formatCurrency(row.card_sales)}</span>
          {Number(row.other_sales) > 0 && <span>Otros {formatCurrency(row.other_sales)}</span>}
        </div>
      ),
    },
    {
      accessor: 'cash_reconciliation',
      label: 'Conciliación',
      render: row => (
        <div className="cash-register-report-payment-list">
            {row.open_sessions > 0 && (
              <strong>{row.open_sessions} sesión(es) pendiente(s); conciliación parcial</strong>
            )}
          <span>
            Efectivo: {formatCurrency(row.cash_system)} esperado · {formatCurrency(row.cash_counted)} contado
          </span>
          <span>
            Transfer.: {formatCurrency(row.transfer_system)} esperado · {formatCurrency(row.transfer_counted)} contado
          </span>
          <span>
            Tarjeta: {formatCurrency(row.card_system)} esperado · {formatCurrency(row.card_counted)} contado
          </span>
          <strong>Diferencia: {formatCurrency(row.diff_total)}</strong>
        </div>
      ),
    },
  ], [isShiftReport]);

  const toolbar = (
    <div className="cash-register-report-toolbar">
      <div className="cash-register-report-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">
          {isShiftReport ? 'Buscar jornadas' : 'Buscar cajeros'}
        </span>
        <Input
          type="text"
          value={search}
          onChange={setSearch}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="cash-register-report-search"
          aria-label={isShiftReport ? 'Buscar jornadas' : 'Buscar cajeros'}
          placeholder={isShiftReport ? 'Buscar caja, cajero o sucursal...' : 'Buscar cajero o sucursal...'}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <OwnerBusinessFilter
        filter={ownerBusinessFilter}
        comboboxClassName="cash-register-report-filter"
      />
      <div className="filter-toolbar-control">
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
          className="cash-register-report-filter"
        />
      </div>
      <div className="filter-toolbar-control">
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
          className="cash-register-report-filter"
        />
      </div>
      {hasActiveFilters && <button
        type="button"
        onClick={() => {
          setSearch('');
          setBranchFilter('all');
          setDateRange('month');
          setCustomStartDate('');
          setCustomEndDate('');
          setShowCustomDate(false);
        }}
        className="report-btn-cancel-sm"
      >
        <FiX size={14} /> Limpiar
      </button>}
      <ButtonGroup>
        <ReportExcelButton config={excelConfig} />
        <ReportPdfButton
          customConfig={reportConfig}
          dateRange={{ from: resolvedRange.from, to: resolvedRange.to }}
          groupBy={null}
        />
      </ButtonGroup>
    </div>
  );

  return (
    <PageTemplate
      title={title}
      subtitle={isShiftReport
        ? 'Cierre de las cajas abiertas durante la jornada de la sucursal'
        : 'Ventas, métodos de pago y diferencias de cierre por cajero'}
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton variant="table" />}
      showLoadingContentOnRefresh={Boolean(ownerBusinessFilter)}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      {error && <div className="alert alert-error">{error}</div>}
      {summary.open_sessions > 0 && (
        <div className="cash-register-report-notice" role="status">
          {isShiftReport
            ? `La jornada aún no está completa: hay ${summary.open_sessions} sesión(es) de caja abierta(s).`
            : `La conciliación de cajeros es parcial: hay ${summary.open_sessions} sesión(es) de caja abierta(s).`}
        </div>
      )}
      <section className="rd-kpi-strip cash-register-report-kpis" aria-label="Resumen del reporte">
        {isShiftReport ? (
          <>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Jornadas</div>
              <div className="rd-kpi-value">{summary.total_shifts || 0}</div>
            </div>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Jornadas cerradas</div>
              <div className="rd-kpi-value">{summary.completed_shifts || 0}</div>
            </div>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Cajas pendientes</div>
              <div className="rd-kpi-value">{summary.open_sessions || 0}</div>
            </div>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Ventas</div>
              <div className="rd-kpi-value">{formatCurrency(summary.total_sales)}</div>
            </div>
          </>
        ) : (
          <>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Cajeros</div>
              <div className="rd-kpi-value">{summary.total_cashiers || 0}</div>
            </div>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Sesiones</div>
              <div className="rd-kpi-value">{summary.total_sessions || 0}</div>
            </div>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Ventas</div>
              <div className="rd-kpi-value">{formatCurrency(summary.total_sales)}</div>
            </div>
            <div className="rd-kpi">
              <div className="rd-kpi-label">Órdenes</div>
              <div className="rd-kpi-value">{summary.total_orders || 0}</div>
            </div>
          </>
        )}
      </section>

      <div className="cash-register-report-table-container">
        <Table
          className="cash-register-report-table"
          data={isShiftReport ? sortedShifts : filteredRows}
          columns={columns}
          keyField="id"
          title={tableTitle}
          subtitle={`${filteredRows.length} ${isShiftReport ? 'jornadas' : 'cajeros'} encontrados`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 15, 30, 50]}
          onItemsPerPageChange={setItemsPerPage}
          loading={loading}
          emptyMessage={error || (isShiftReport
            ? 'No hay cajas abiertas en la sucursal durante este período.'
            : 'No hay sesiones de cajeros en este período.')}
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
        />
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
