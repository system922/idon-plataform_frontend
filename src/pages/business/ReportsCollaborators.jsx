// src/pages/business/ReportsCollaborators.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSession } from '../../context/SessionContext';
import PageTemplate from '../../components/PageTemplate';
import ReportLoadingSkeleton from '../../components/General/ReportLoadingSkeleton';
import Table from '../../components/General/Table';
import Modal from '../../components/General/Modal';
import { ButtonGroup } from '../../components/General/Button';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import {
  Award,
  AlertCircle, Check
} from 'react-feather';
import { FiRefreshCw } from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';

import ReportPdfButton from '../../components/ReportPdfGenerator';
import ReportExcelButton from '../../components/ReportExcelGenerator';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── Helpers ────────────────────────────────────────────────────────────────
const ECUADOR_TIME_ZONE = 'America/Guayaquil';
const ECUADOR_DATE_FORMATTER = new Intl.DateTimeFormat('es-EC', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: ECUADOR_TIME_ZONE,
});

const formatDate = (dateValue) => {
  if (!dateValue) return '';
  const date = typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
    ? new Date(`${dateValue}T12:00:00.000Z`)
    : dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (isNaN(date.getTime())) return String(dateValue);
  return ECUADOR_DATE_FORMATTER.format(date);
};

const formatDateSpanish = (dateValue) => {
  if (!dateValue) return '';
  const date = typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
    ? new Date(`${dateValue}T12:00:00.000Z`)
    : dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(date.getTime())) return String(dateValue);
  return date.toLocaleDateString('es-EC', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const getFiniteNumber = (...values) => {
  for (const value of values) {
    if (value == null || value === '') continue;
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
};

const fmtCurrency = value => `$${Number(value ?? 0).toFixed(2)}`;
const fmtPercent = value => `${Number(value ?? 0).toFixed(1)}%`;
const fmtNumber = value => Number(value ?? 0).toLocaleString('es-EC');

const COLLABORATOR_SUMMARY_EXCEL_COLUMNS = [
  { label: 'Colaborador', key: 'name', align: 'left', width: 24 },
  { label: 'Ventas ($)', key: 'ventas', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  { label: 'Costo FIFO ($)', key: 'costo', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  { label: 'Ganancia ($)', key: 'ganancia', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  { label: 'Margen (%)', key: 'margen', align: 'right', width: 12, numFmt: '0.0"%"' },
];

const COLLABORATOR_DETAIL_EXCEL_COLUMNS = [
  { label: 'Colaborador', key: 'name', align: 'left', width: 24 },
  { label: 'Email', key: 'email', align: 'left', width: 22 },
  { label: 'Órdenes', key: 'orders', align: 'right', width: 8, numFmt: '#,##0', total: true },
  { label: 'Items', key: 'itemsSold', align: 'right', width: 8, numFmt: '#,##0', total: true },
  { label: 'Ventas ($)', key: 'ventas', align: 'right', width: 12, numFmt: '"$"#,##0.00', total: true },
  { label: 'Costo FIFO ($)', key: 'costo', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  { label: 'Ganancia ($)', key: 'ganancia', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  { label: 'Margen (%)', key: 'margen', align: 'right', width: 10, numFmt: '0.0"%"' },
  { label: 'Ticket Prom. ($)', key: 'ticketPromedio', align: 'right', width: 14, numFmt: '"$"#,##0.00' },
];

const COLLABORATOR_SUMMARY_PDF_COLUMNS = [
  { label: 'Colaborador', key: 'name', align: 'left' },
  { label: 'Ventas ($)', key: 'ventas', align: 'right', formatter: fmtCurrency, total: true },
  { label: 'Costo FIFO ($)', key: 'costo', align: 'right', formatter: fmtCurrency, total: true },
  { label: 'Ganancia ($)', key: 'ganancia', align: 'right', formatter: fmtCurrency, total: true },
  { label: 'Margen (%)', key: 'margen', align: 'right', formatter: fmtPercent },
];

const COLLABORATOR_DETAIL_PDF_COLUMNS = [
  { label: 'Colaborador', key: 'name', align: 'left' },
  { label: 'Órdenes', key: 'orders', align: 'right', formatter: fmtNumber, total: true },
  { label: 'Ventas ($)', key: 'ventas', align: 'right', formatter: fmtCurrency, total: true },
  { label: 'Costo FIFO ($)', key: 'costo', align: 'right', formatter: fmtCurrency, total: true },
  { label: 'Ganancia ($)', key: 'ganancia', align: 'right', formatter: fmtCurrency, total: true },
  { label: 'Margen (%)', key: 'margen', align: 'right', formatter: fmtPercent },
];

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

// ─── Rango de fechas por período ───────────────────────────────────────
const getDateRangeFromPeriod = (period, customStart, customEnd) => {
  const todayParts = Object.fromEntries(
    new Intl.DateTimeFormat('en', {
      timeZone: ECUADOR_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
      .filter(({ type }) => type !== 'literal')
      .map(({ type, value }) => [type, Number(value)])
  );
  const today = new Date(Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day));
  let from = new Date(today);
  let to = new Date(today);

  if (period === 'all') {
    from = new Date(Date.UTC(2020, 0, 1));
  } else if (period === 'day') {
    // hoy
  } else if (period === 'week') {
    from.setUTCDate(from.getUTCDate() - 6);
  } else if (period === 'month') {
    from = new Date(Date.UTC(todayParts.year, todayParts.month - 1, 1));
    to = new Date(Date.UTC(todayParts.year, todayParts.month, 0));
  } else if (period === 'quarter') {
    const quarterStartMonth = Math.floor((todayParts.month - 1) / 3) * 3;
    from = new Date(Date.UTC(todayParts.year, quarterStartMonth, 1));
    to = new Date(Date.UTC(todayParts.year, quarterStartMonth + 3, 0));
  } else if (period === 'year') {
    from = new Date(Date.UTC(todayParts.year, 0, 1));
    to = new Date(Date.UTC(todayParts.year, 11, 31));
  } else if (period === 'custom') {
    if (customStart && customEnd) {
      return { from: customStart, to: customEnd };
    } else return { from: null, to: null };
  }

  const fmtISO = (d) => {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  };
  return { from: fmtISO(from), to: fmtISO(to) };
};

// ─── Position Badge (sin emojis) ───────────────────────────────────────
const PositionBadge = ({ index }) => {
  const colors = [
    { bg: '#fef3c7', fg: '#b45309' }, // 1° oro
    { bg: '#e5e7eb', fg: '#374151' }, // 2° plata
    { bg: '#fde68a', fg: '#92400e' }, // 3° bronce
  ];
  const color = colors[index] || { bg: 'var(--bg-tertiary, #f1f5f9)', fg: 'var(--text-secondary, #475569)' };
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 32,
      height: 32,
      padding: '0 8px',
      borderRadius: 'var(--radius-standard)',
      background: color.bg,
      color: color.fg,
      fontWeight: 700,
      fontSize: 13,
    }}>
      {index + 1}
    </span>
  );
};

// ─── Componente principal ───────────────────────────────────────────────
export default function ReportsCollaborators({ ownerBusinessFilter = null } = {}) {
  const { user, branches = [] } = useSession();

  const [dateRange, setDateRange] = useState('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [branchFilter, setBranchFilter] = useState('all');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const chartBarRef = useRef(null);
  const requestIdRef = useRef(0);

  const dateOptions = useMemo(() => ([
    { value: 'all',     label: 'Todas las fechas' },
    { value: 'day',     label: 'Hoy' },
    { value: 'week',    label: 'Esta semana' },
    { value: 'month',   label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year',    label: 'Este año' },
    { value: 'custom',  label: 'Personalizado' }
  ]), []);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.flatMap(branch => {
      const branchId = branch.id ?? branch.branch_id;
      if (branchId == null) return [];
      const branchName = branch.name || branch.branch_name || `Sucursal ${branchId}`;
      return [{
        value: String(branchId),
        label: `${branch.code || branch.branch_code ? `${branch.code || branch.branch_code} · ` : ''}${branchName}`,
      }];
    }),
  ], [branches]);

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

  // ─── Cargar reporte ────────────────────────────────────────────────
  const loadReport = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true); setError('');
    try {
      if (!from || !to) { setLoading(false); return; }

      const params = new URLSearchParams({ from, to });
      if (branchFilter !== 'all') params.set('branch_id', String(branchFilter));
      const url = `/reports/collaborators?${params.toString()}`;
      const res = await fetchWithAuth(url);
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || `HTTP ${res.status}`);
      if (requestId !== requestIdRef.current) return;
      setData(result);
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(err.message || 'Error desconocido al cargar reporte');
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [branchFilter, from, to]);

  useEffect(() => {
    loadReport();
    return () => { requestIdRef.current += 1; };
  }, [loadReport]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadReport();
    setRefreshing(false);
  }, [loadReport]);

  const collaboratorSourceRows = useMemo(() => {
    const sources = [
      data?.collaborators,
      data?.summary?.by_collaborator,
      data?.totals?.by_collaborator,
    ];
    return sources.find(source => Array.isArray(source) && source.length)
      || sources.find(Array.isArray)
      || [];
  }, [data]);

  // ─── Datos de tabla por colaborador ────────────────────────────────
  const collaboratorsData = useMemo(() => collaboratorSourceRows.map((c, index) => {
    const name = c.full_name
      || c.collaborator_name
      || c.name
      || `${c.first_name || ''} ${c.last_name || ''}`.trim()
      || c.email
      || 'Sin nombre';
    const ventas = getFiniteNumber(c.total_sales, c.ventas, c.sales_total, c.sales) ?? 0;
    const costo = getFiniteNumber(c.total_cost, c.costo, c.cost) ?? 0;
    const ganancia = getFiniteNumber(c.total_profit, c.ganancia, c.profit) ?? (ventas - costo);
    const margen = getFiniteNumber(c.margin, c.margen)
      ?? (ventas > 0 ? (ganancia / ventas) * 100 : 0);
    const id = c.collaborator_id ?? c.id ?? c.employee_id ?? `collaborator-${index}`;

    return {
      id,
      collaborator_id: c.collaborator_id ?? id,
      name,
      email: c.email || '',
      position: c.position || '',
      orders: getFiniteNumber(c.orders, c.total_orders) ?? 0,
      itemsSold: getFiniteNumber(c.items_sold, c.itemsSold, c.items) ?? 0,
      ventas,
      costo,
      ganancia,
      margen,
      ticketPromedio: getFiniteNumber(c.ticket_promedio, c.average_ticket) ?? (
        getFiniteNumber(c.orders, c.total_orders) > 0
          ? ventas / getFiniteNumber(c.orders, c.total_orders)
          : 0
      ),
      iva: getFiniteNumber(c.total_iva, c.iva) ?? 0,
      discounts: getFiniteNumber(c.total_discounts, c.discounts) ?? 0,
      firstSale: c.first_sale ?? c.firstSale ?? null,
      lastSale: c.last_sale ?? c.lastSale ?? null,
    };
  }), [collaboratorSourceRows]);

  // ─── Totales ──────────────────────────────────────────────────────
  const totals = useMemo(() => {
    const summarySources = [data?.summary, data?.totals]
      .filter(source => source && typeof source === 'object');
    const fromSummary = (...keys) => {
      for (const source of summarySources) {
        const value = getFiniteNumber(...keys.map(key => source[key]));
        if (value !== null) return value;
      }
      return null;
    };
    const sumRows = key => collaboratorsData.reduce((sum, collaborator) => sum + collaborator[key], 0);

    const totalVentas = fromSummary('total_ventas', 'total_sales', 'totalVentas') ?? sumRows('ventas');
    const totalCosto = fromSummary('total_costo', 'total_cost', 'totalCosto') ?? sumRows('costo');
    const gananciaNeta = fromSummary('total_ganancia', 'total_profit', 'gananciaNeta')
      ?? sumRows('ganancia');
    const margen = fromSummary('margen', 'margin')
      ?? (totalVentas > 0 ? (gananciaNeta / totalVentas) * 100 : 0);
    const totalOrdenes = fromSummary('total_ordenes', 'total_orders', 'totalOrdenes')
      ?? sumRows('orders');
    const totalColaboradores = fromSummary('total_colaboradores', 'total_collaborators')
      ?? collaboratorsData.length;
    const totalItems = fromSummary('total_items', 'totalItems') ?? sumRows('itemsSold');
    const ticketPromedio = fromSummary('ticket_promedio', 'average_ticket')
      ?? (totalOrdenes > 0 ? totalVentas / totalOrdenes : 0);
    const topColaborador = summarySources
      .map(source => source.top_colaborador ?? source.top_collaborator)
      .find(Boolean)
      || collaboratorsData[0]?.name
      || '—';

    return {
      totalVentas,
      totalCosto,
      gananciaNeta,
      margen,
      totalOrdenes,
      totalColaboradores,
      totalItems,
      ticketPromedio,
      topColaborador,
    };
  }, [collaboratorsData, data]);

  const collaboratorSummaryRows = useMemo(() => collaboratorsData.map(collaborator => ({
    name: collaborator.name,
    ventas: collaborator.ventas,
    costo: collaborator.costo,
    ganancia: collaborator.ganancia,
    margen: collaborator.margen,
  })), [collaboratorsData]);

  // ─── Datos de tabla por día ────────────────────────────────────────
  const sortedTableRows = useMemo(() => {
    if (!data?.timeline || !Array.isArray(data.timeline)) return [];
    return data.timeline.map((d) => ({
      id: d.date,
      date: d.date,
      dateKey: d.date,
      dateFormatted: formatDateSpanish(d.date),
      orders: Number(d.orders) || 0,
      ventas: Number(d.total_sales) || 0,
      costo: Number(d.total_cost) || 0,
      ganancia: Number(d.total_profit) || 0,
      margen: Number(d.margin) || 0,
      ticketPromedio: Number(d.ticket_promedio) || 0,
      collaborators: Number(d.distinct_collaborators) || 0,
    })).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [data]);
  const dailyData = sortedTableRows;

  // ─── Datos para chart horizontal apilado ────────────────────────
  const chartData = useMemo(() => {
    if (!collaboratorsData.length) return [];
    return collaboratorsData.slice(0, 15).map((c) => ({
      fullName: c.name,
      Ventas: c.ventas,
      CostoFIFO: c.costo,
      Ganancia: c.ganancia,
    }));
  }, [collaboratorsData]);

  // ─── Filtro ──────────────────────────────────────────────────────
  const filteredData = useMemo(() => {
    if (!searchTerm) return collaboratorsData;
    const term = searchTerm.toLowerCase();
    return collaboratorsData.filter(row =>
      row.name.toLowerCase().includes(term) ||
      row.email.toLowerCase().includes(term)
    );
  }, [collaboratorsData, searchTerm]);

  // ─── Período como texto ──────────────────────────────────────────
  const getPeriodText = useCallback(() => {
    if (!from || !to) return 'Sin fecha';
    const fromFormatted = formatDate(from);
    const toFormatted = formatDate(to);
    if (dateRange === 'day') return fromFormatted;
    if (dateRange === 'month') {
      const [year, month] = from.split('-');
      return `${MONTHS[parseInt(month) - 1]} ${year}`;
    }
    if (dateRange === 'year') return from.split('-')[0];
    if (dateRange === 'quarter') {
      const [year, month] = from.split('-');
      const q = Math.floor((parseInt(month) - 1) / 3) + 1;
      return `Q${q} ${year}`;
    }
    return `${fromFormatted} al ${toFormatted}`;
  }, [dateRange, from, to]);

  const getFilename = useCallback(() => {
    const fromShort = from ? from.split('-').reverse().join('/') : 'all';
    const toShort = to ? to.split('-').reverse().join('/') : 'all';
    return `reporte_colaboradores_${fromShort}--${toShort}`;
  }, [from, to]);

  const reportKpis = useMemo(() => [
    { label: 'Ventas Totales', value: totals.totalVentas, formatter: fmtCurrency },
    { label: 'Costo de Ventas (FIFO)', value: totals.totalCosto, formatter: fmtCurrency },
    { label: 'Ganancia Neta', value: totals.gananciaNeta, formatter: fmtCurrency, bold: true },
    { label: 'Margen de Ganancia', value: totals.margen, formatter: fmtPercent, bold: true },
  ], [totals]);

  // ─── EXCEL ──────────────────────────────────────────────────────
  const excelConfig = useMemo(() => {
    if (!data) return null;
    const periodText = getPeriodText();
    const filename = getFilename();

    return {
      columns: COLLABORATOR_DETAIL_EXCEL_COLUMNS,
      title: 'REPORTE DE VENTAS POR COLABORADOR',
      subtitle: 'Desempeño individual del equipo de ventas',
      period: periodSpanish ? 'Período: ' + periodSpanish : periodText,
      filename,
      confidential: true,
      sections: [
        {
          title: 'RESUMEN GENERAL POR COLABORADOR',
          columns: COLLABORATOR_SUMMARY_EXCEL_COLUMNS,
          rows: collaboratorSummaryRows,
          showTotals: true,
        },
        {
          title: 'DETALLE DE VENTAS POR COLABORADOR',
          columns: COLLABORATOR_DETAIL_EXCEL_COLUMNS,
          rows: collaboratorsData,
          showTotals: true,
        },
      ],
      kpis: reportKpis,
    };
  }, [data, collaboratorsData, collaboratorSummaryRows, getPeriodText, getFilename, periodSpanish, reportKpis]);

  // ─── PDF ─────────────────────────────────────────────────────────
  const reportConfig = useMemo(() => {
    if (!data) return null;
    const periodText = getPeriodText();
    const filename = getFilename();

    return {
      title: 'REPORTE DE VENTAS POR COLABORADOR',
      subtitle: 'Desempeño individual del equipo de ventas',
      period: periodSpanish ? 'Período: ' + periodSpanish : periodText,
      filename,
      confidential: true,
      landscape: false,
      kpis: reportKpis,
      sections: [
        {
          title: 'RESUMEN GENERAL POR COLABORADOR',
          columns: COLLABORATOR_SUMMARY_PDF_COLUMNS,
          rows: collaboratorSummaryRows,
          showTotals: true,
        },
        {
          title: 'DETALLE DE VENTAS POR COLABORADOR',
          columns: COLLABORATOR_DETAIL_PDF_COLUMNS,
          rows: collaboratorsData,
          showTotals: true,
        },
      ],

      chartRefs: [chartBarRef],

      observations: [
        `Reporte generado para el período ${periodText}.`,
        `Total de colaboradores con ventas: ${totals.totalColaboradores}.`,
        `Margen general: ${totals.margen.toFixed(1)}%.`,
        `Colaborador destacado: ${totals.topColaborador}.`,
      ],

      signatures: [
        { name: user?.firstName || user?.nombre || 'Usuario', role: 'Responsable del Reporte', date: new Date().toISOString() },
        { name: 'Gerencia', role: 'Aprobación', date: new Date().toISOString() },
      ],
    };
  }, [data, collaboratorsData, collaboratorSummaryRows, reportKpis, periodSpanish, user, getPeriodText, getFilename, chartBarRef, totals]);

  // ─── Toolbar ──────────────────────────────────────────────────────
  const toolbar = useMemo(() => (
    <div className="reports-collaborators-toolbar">
      <div className="reports-collaborators-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar colaboradores</span>
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Buscar colaborador..."
          size="sm"
          variant="bordered"
          ariaLabel="Buscar colaborador"
          className="reports-collaborators-search"
          onClear={() => setSearchTerm('')}
          autoFocus={false}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <OwnerBusinessFilter
        filter={ownerBusinessFilter}
        comboboxClassName="reports-collaborators-period"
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
          className="reports-collaborators-period"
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
            setShowCustomDate(false);
            setCustomStartDate('');
            setCustomEndDate('');
          }}
          placeholder="Este mes"
          ariaLabel="Fecha"
          filterable={false}
          size="sm"
          className="reports-collaborators-period"
        />
      </div>
      <ButtonGroup>
        <ReportExcelButton
          config={excelConfig}
          onSuccess={() => { setSuccess('Excel generado correctamente'); setTimeout(() => setSuccess(''), 3000); }}
          onError={(err) => { setError('Error al generar Excel: ' + err.message); setTimeout(() => setError(''), 5000); }}
        />
        <ReportPdfButton
          customConfig={reportConfig}
          dateRange={{ from: resolvedRange.from, to: resolvedRange.to }}
          onSuccess={() => { setSuccess('PDF generado correctamente'); setTimeout(() => setSuccess(''), 3000); }}
          onError={(err) => { setError('Error al generar PDF: ' + err.message); setTimeout(() => setError(''), 5000); }}
        />
      </ButtonGroup>
    </div>
  ), [searchTerm, excelConfig, reportConfig, resolvedRange, dateOptions, branchFilter, branchOptions, branches, ownerBusinessFilter]);

  const refreshButton = useMemo(() => (
    <button onClick={handleRefresh} className="dashboard-refresh-btn-header" disabled={refreshing} title="Actualizar datos">
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  ), [handleRefresh, refreshing]);

  // ─── Columnas tabla colaboradores ─────────────────────────────────
  const columns = useMemo(() => [
    { accessor: 'name', label: 'Colaborador', render: (item) => (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontWeight: 500 }}>{item.name}</span>
          {item.email && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.email}</span>}
        </div>
      ) },
    { accessor: 'orders', label: 'Órdenes', align: 'right', render: (item) => <span>{item.orders}</span> },
    { accessor: 'ventas', label: 'Ventas ($)', align: 'right', render: (item) => (
        <span style={{ fontWeight: 600, color: 'var(--success)' }}>${item.ventas.toFixed(2)}</span>
      ) },
    { accessor: 'costo', label: 'Costo FIFO ($)', align: 'right', render: (item) => (
        <span>${item.costo.toFixed(2)}</span>
      ) },
    { accessor: 'ganancia', label: 'Ganancia ($)', align: 'right', render: (item) => (
        <span style={{ fontWeight: 600, color: item.ganancia >= 0 ? 'var(--success)' : 'var(--danger)' }}>
          ${item.ganancia.toFixed(2)}
        </span>
      ) },
    { accessor: 'margen', label: 'Margen (%)', align: 'right', render: (item) => (
        <span style={{ fontWeight: 600, color: item.margen >= 0 ? 'var(--success)' : 'var(--danger)' }}>
          {item.margen.toFixed(1)}%
        </span>
      ) },
    { accessor: 'ticketPromedio', label: 'Ticket Prom.', align: 'right', render: (item) => (
        <span>${item.ticketPromedio.toFixed(2)}</span>
      ) },
    { accessor: 'lastSale', label: 'Última venta', align: 'right', render: (item) => (
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.lastSale ? formatDate(item.lastSale) : '—'}</span>
      ) },
  ], []);

  // ─── Columnas tabla timeline ──────────────────────────────────────
  const timelineColumns = useMemo(() => [
    { accessor: 'dateFormatted', label: 'Fecha', render: (item) => <span>{item.dateFormatted}</span> },
    { accessor: 'collaborators', label: 'Colaboradores', align: 'right', render: (item) => <span>{item.collaborators}</span> },
    { accessor: 'orders', label: 'Órdenes', align: 'right', render: (item) => <span>{item.orders}</span> },
    { accessor: 'ventas', label: 'Ventas ($)', align: 'right', render: (item) => (
        <span style={{ fontWeight: 600, color: 'var(--success)' }}>${item.ventas.toFixed(2)}</span>
      ) },
    { accessor: 'costo', label: 'Costo FIFO ($)', align: 'right', render: (item) => (
        <span>${item.costo.toFixed(2)}</span>
      ) },
    { accessor: 'ganancia', label: 'Ganancia ($)', align: 'right', render: (item) => (
        <span style={{ fontWeight: 600, color: item.ganancia >= 0 ? 'var(--success)' : 'var(--danger)' }}>
          ${item.ganancia.toFixed(2)}
        </span>
      ) },
    { accessor: 'margen', label: 'Margen (%)', align: 'right', render: (item) => (
        <span style={{ fontWeight: 600, color: item.margen >= 0 ? 'var(--success)' : 'var(--danger)' }}>
          {item.margen.toFixed(1)}%
        </span>
      ) },
  ], []);

  const collaboratorsFooter = useMemo(() => {
    if (!collaboratorsData.length) return null;
    return (
      <tr className="table-footer-totals">
        <td><strong>TOTALES</strong></td>
        <td className="text-right"><strong>{totals.totalOrdenes}</strong></td>
        <td className="text-right"><strong style={{ color: 'var(--success)' }}>${totals.totalVentas.toFixed(2)}</strong></td>
        <td className="text-right"><strong>${totals.totalCosto.toFixed(2)}</strong></td>
        <td className={`text-right ${totals.gananciaNeta >= 0 ? 'text-success' : 'text-danger'}`}>
          <strong>${totals.gananciaNeta.toFixed(2)}</strong>
        </td>
        <td className={`text-right ${totals.margen >= 0 ? 'text-success' : 'text-danger'}`}>
          <strong>{totals.margen.toFixed(1)}%</strong>
        </td>
        <td className="text-right"><strong>${totals.ticketPromedio.toFixed(2)}</strong></td>
        <td></td>
      </tr>
    );
  }, [collaboratorsData, totals]);

  const dailyFooter = useMemo(() => {
    if (!dailyData.length) return null;
    const sumVentas = dailyData.reduce((s, d) => s + d.ventas, 0);
    const sumCosto = dailyData.reduce((s, d) => s + d.costo, 0);
    const sumGanancia = dailyData.reduce((s, d) => s + d.ganancia, 0);
    const sumOrdenes = dailyData.reduce((s, d) => s + d.orders, 0);
    const margenGlobal = sumVentas > 0 ? (sumGanancia / sumVentas) * 100 : 0;
    return (
      <tr className="table-footer-totals">
        <td><strong>TOTALES</strong></td>
        <td></td>
        <td className="text-right"><strong>{sumOrdenes}</strong></td>
        <td className="text-right"><strong style={{ color: 'var(--success)' }}>${sumVentas.toFixed(2)}</strong></td>
        <td className="text-right"><strong>${sumCosto.toFixed(2)}</strong></td>
        <td className={`text-right ${sumGanancia >= 0 ? 'text-success' : 'text-danger'}`}>
          <strong>${sumGanancia.toFixed(2)}</strong>
        </td>
        <td className={`text-right ${margenGlobal >= 0 ? 'text-success' : 'text-danger'}`}>
          <strong>{margenGlobal.toFixed(1)}%</strong>
        </td>
      </tr>
    );
  }, [dailyData]);

  // ─── DateRangePicker ─────────────────────────────────────────────
  function DateRangePicker({ startDate, endDate, onApply, onClose }) {
    const [localStart, setLocalStart] = useState(startDate || '');
    const [localEnd, setLocalEnd] = useState(endDate || '');
    const isValidRange = localStart && localEnd && localStart <= localEnd;
    const handleApply = () => { if (isValidRange) onApply(localStart, localEnd); };
    return (
      <div className="report-date-range-picker">
        <div className="report-date-range-inputs">
          <input type="date" value={localStart} onChange={(e) => setLocalStart(e.target.value)} placeholder="Fecha inicial" />
          <span>a</span>
          <input type="date" value={localEnd} onChange={(e) => setLocalEnd(e.target.value)} placeholder="Fecha final" />
        </div>
        <div className="report-date-range-actions">
          <button onClick={onClose} className="report-btn-cancel">Cancelar</button>
          <button onClick={handleApply} className="report-btn-apply" disabled={!isValidRange}>Aplicar</button>
        </div>
      </div>
    );
  }

  // ─── Altura dinámica del chart ────────────────────────────────────
  const chartHeight = useMemo(() => {
    return Math.max(280, chartData.length * 70 + 80);
  }, [chartData.length]);

  // ─── Render ──────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Reportes por colaborador"
      subtitle="Desempeño individual del equipo de ventas"
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton variant="ranking" />}
      showLoadingContentOnRefresh={Boolean(ownerBusinessFilter)}
      headerAction={refreshButton}
    >
      <div className="reports-advanced-container custom-dashboard">
        {error && <div className="alert-error"><AlertCircle size={16} /> {error}</div>}
        {success && <div className="alert-success"><Check size={16} /> {success}</div>}

        {/* KPIs */}
        {data && (
          <section className="rd-kpi-strip" aria-label="Resumen por colaborador">
            <div className="rd-kpi">
              <div className="rd-kpi-label">Ventas Totales</div>
              <div className="rd-kpi-value">${totals.totalVentas.toFixed(2)}</div>
            </div>

            <div className="rd-kpi">
              <div className="rd-kpi-label">Costo de Ventas (FIFO)</div>
              <div className="rd-kpi-value">${totals.totalCosto.toFixed(2)}</div>
            </div>

            <div className="rd-kpi">
              <div className="rd-kpi-label">Ganancia Neta</div>
              <div className="rd-kpi-value">${totals.gananciaNeta.toFixed(2)}</div>
            </div>

            <div className="rd-kpi">
              <div className="rd-kpi-label">Margen de Ganancia</div>
              <div className="rd-kpi-value">{totals.margen.toFixed(1)}%</div>
            </div>
          </section>
        )}

        {!loading && data && (
          <>
            {/* RANKING */}
            {collaboratorsData.length > 0 && (
              <div className="dashboard-graph-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <Award size={18} color="var(--primary)" />
                  <h3 className="dashboard-graph-title" style={{ margin: 0 }}>Ranking de colaboradores</h3>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
                  {collaboratorsData.slice(0, 10).map((c, i) => {
                    const maxVenta = collaboratorsData[0]?.ventas || 1;
                    const pct = (c.ventas / maxVenta) * 100;
                    return (
                      <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <PositionBadge index={i} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, gap: 12 }}>
                            <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {c.name}
                            </span>
                            <span style={{ fontWeight: 700, color: 'var(--success)', whiteSpace: 'nowrap' }}>
                              ${c.ventas.toFixed(2)}
                            </span>
                          </div>
                          <div style={{
                            height: 10,
                            background: 'var(--bg-tertiary, #f1f5f9)',
                            borderRadius: 'var(--radius-standard)',
                            overflow: 'hidden',
                          }}>
                            <div style={{
                              width: `${pct}%`,
                              height: '100%',
                              background: 'linear-gradient(90deg, #22c55e, #16a34a)',
                              borderRadius: 'var(--radius-standard)',
                              transition: 'width 0.4s ease',
                            }} />
                          </div>
                          <div style={{ display: 'flex', gap: 10, fontSize: 11, color: 'var(--text-muted)', marginTop: 4, flexWrap: 'wrap' }}>
                            <span>{c.orders} órdenes</span>
                            <span>•</span>
                            <span>{c.itemsSold} items</span>
                            <span>•</span>
                            <span style={{ color: c.margen >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                              Margen {c.margen.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* GRÁFICO HORIZONTAL APILADO */}
            {chartData.length > 0 && (
              <div className="dashboard-graph-card" ref={chartBarRef} style={{ marginTop: 24 }}>
                <h3 className="dashboard-graph-title">Ventas desglosadas: Costo FIFO + Ganancia</h3>
                <ResponsiveContainer width="100%" height={chartHeight}>
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 10, right: 60, left: 180, bottom: 10 }}
                    barCategoryGap={18}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" horizontal={false} />
                    <XAxis type="number" stroke="var(--text-muted)" tickFormatter={(v) => `$${v}`} />
                    <YAxis
                      type="category"
                      dataKey="fullName"
                      stroke="var(--text-muted)"
                      width={170}
                      tick={{ fontSize: 12 }}
                      interval={0}
                    />
                    <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
                    <Legend />
                    <Bar dataKey="CostoFIFO" stackId="a" fill="#ef4444" name="Costo FIFO" radius={[6, 0, 0, 6]} />
                    <Bar dataKey="Ganancia" stackId="a" fill="#3b82f6" name="Ganancia" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* TABLA COLABORADORES */}
            <div className="roles-table-container" style={{ marginTop: 24 }}>
              <Table
                className="reports-collaborators-table"
                data={filteredData}
                columns={columns}
                keyField="id"
                title="Desempeño por Colaborador"
                subtitle={`${filteredData.length} ${filteredData.length === 1 ? 'colaborador' : 'colaboradores'}`}
                toolbar={toolbar}
                searchable={false}
                pagination={true}
                itemsPerPage={itemsPerPage}
                itemsPerPageOptions={[10, 15, 20, 50]}
                onItemsPerPageChange={(n) => setItemsPerPage(n)}
                loading={loading}
                emptyMessage={searchTerm ? 'No hay colaboradores que coincidan' : 'Sin datos en el período'}
                striped={true}
                hoverable={true}
                bordered={false}
                compact={true}
                footer={collaboratorsFooter}
              />
            </div>

            {/* TIMELINE DIARIO */}
            {dailyData.length > 0 && (
              <div className="roles-table-container" style={{ marginTop: 24 }}>
                <Table
                  className="reports-collaborators-table"
                  data={dailyData}
                  columns={timelineColumns}
                  keyField="id"
                  title="Detalle diario"
                  subtitle={`${dailyData.length} ${dailyData.length === 1 ? 'día' : 'días'} con actividad`}
                  searchable={false}
                  pagination={false}
                  striped={true}
                  hoverable={true}
                  bordered={false}
                  compact={true}
                  footer={dailyFooter}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal fechas */}
      {showCustomDate && (
        <Modal closeOnOverlayClick={false} isOpen={true} onClose={() => setShowCustomDate(false)} title="Seleccionar fechas" size="sm">
          <DateRangePicker
            startDate={customStartDate}
            endDate={customEndDate}
            onApply={(start, end) => {
              setCustomStartDate(start); setCustomEndDate(end);
              setDateRange('custom'); setShowCustomDate(false);
            }}
            onClose={() => setShowCustomDate(false)}
          />
        </Modal>
      )}
    </PageTemplate>
  );
}