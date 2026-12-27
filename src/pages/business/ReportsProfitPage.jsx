import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSession } from '../../context/SessionContext';
import PageTemplate from '../../components/PageTemplate';
import ReportLoadingSkeleton from '../../components/General/ReportLoadingSkeleton';
import Table from '../../components/General/Table';
import { ButtonGroup } from '../../components/General/Button';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import {
  AlertCircle, Check
} from 'react-feather';
import { FiRefreshCw, FiPackage } from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';

import ReportPdfButton from '../../components/ReportPdfGenerator';
import ReportExcelButton from '../../components/ReportExcelGenerator';
import Modal from '../../components/General/Modal';
import '../../styles/General/Components/FilterToolbarLabels.css';
import '../../styles/General/Pages/ReportsAdvancedPage.css';

// ─── Helpers ────────────────────────────────────────────────────────────────
const formatDate = (isoDate) => {
  if (!isoDate) return '';
  if (typeof isoDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [year, month, day] = isoDate.split('-');
    return `${day}/${month}/${year}`;
  }
  const date = new Date(isoDate);
  if (isNaN(date.getTime())) return String(isoDate);
  return date.toLocaleDateString('es-EC', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'America/Guayaquil'
  });
};

const normalizeDate = (dateValue) => {
  if (!dateValue) return '';
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return dateValue;
  }
  if (typeof dateValue === 'string' && dateValue.includes('T')) {
    return dateValue.split('T')[0];
  }
  const date = new Date(dateValue);
  if (isNaN(date.getTime())) return String(dateValue);
  return date.toISOString().split('T')[0];
};

const money = (val) => {
  const num = Number(val) || 0;
  return `$${num.toFixed(2)}`;
};

const fmtCurrency = (n) => `$${Number(n || 0).toFixed(2)}`;

// ─── Nombres de meses ──────────────────────────────────────────────────────
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const getDateRangeFromPeriod = (period, customStart, customEnd) => {
  const now = new Date();
  let from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let to = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (period === 'all') {
    from = new Date(2020, 0, 1);
  } else if (period === 'week') {
    from.setDate(from.getDate() - 6);
  } else if (period === 'month') {
    from = new Date(now.getFullYear(), now.getMonth(), 1);
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  } else if (period === 'quarter') {
    const quarter = Math.floor(now.getMonth() / 3);
    from = new Date(now.getFullYear(), quarter * 3, 1);
    to = new Date(now.getFullYear(), quarter * 3 + 3, 0);
  } else if (period === 'year') {
    from = new Date(now.getFullYear(), 0, 1);
    to = new Date(now.getFullYear(), 11, 31);
  } else if (period === 'custom') {
    if (!customStart || !customEnd) return { from: null, to: null };
    const [startYear, startMonth, startDay] = customStart.split('-').map(Number);
    const [endYear, endMonth, endDay] = customEnd.split('-').map(Number);
    from = new Date(startYear, startMonth - 1, startDay);
    to = new Date(endYear, endMonth - 1, endDay);
  }

  const formatDateISO = date => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  return { from: formatDateISO(from), to: formatDateISO(to) };
};

// ─── Componente de selector de fechas personalizadas ──────────────────────
function DateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');

  const handleApply = () => {
    if (localStart && localEnd && localStart <= localEnd) onApply(localStart, localEnd);
  };

  return (
    <div className="report-date-range-picker">
      <div className="report-date-range-inputs">
        <input type="date" value={localStart} onChange={(e) => setLocalStart(e.target.value)} placeholder="Fecha inicial" />
        <span>a</span>
        <input type="date" value={localEnd} onChange={(e) => setLocalEnd(e.target.value)} placeholder="Fecha final" />
      </div>
      <div className="report-date-range-actions">
        <button onClick={onClose} className="report-btn-cancel">Cancelar</button>
        <button onClick={handleApply} className="report-btn-apply" disabled={!localStart || !localEnd || localStart > localEnd}>Aplicar</button>
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function ReportsProfit({ ownerBusinessFilter = null } = {}) {
  const { user, branches = [] } = useSession();

  // ─── Estados de filtros ──────────────────────────────────────────────────
  const [groupBy, setGroupBy] = useState('day');
  const [datePeriod, setDatePeriod] = useState('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [filterCategory, setFilterCategory] = useState(null);
  const [branchFilter, setBranchFilter] = useState('all');
  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(false);

  // ─── Estados de datos ────────────────────────────────────────────────────
  const [data, setData] = useState(null);
  const [profitDetail, setProfitDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const chartLineRef = useRef(null);
  const reportRequestRef = useRef(0);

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
    () => getDateRangeFromPeriod(datePeriod, customStartDate, customEndDate),
    [datePeriod, customStartDate, customEndDate]
  );
  const periodSpanish = useMemo(() => {
    const { from, to } = resolvedRange;
    if (!from || !to) return '';

    const [fromYear, fromMonth] = from.split('-');
    const [toYear, toMonth] = to.split('-');
    if (fromYear === toYear && fromMonth === toMonth) {
      const monthName = MONTHS[Number(fromMonth) - 1];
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

  // ─── Cargar categorías ──────────────────────────────────────────────────
  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    if (loadingCategories) return;
    try {
      setLoadingCategories(true);
      const res = await fetchWithAuth('/reports/products/categories');
      if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
      const data = await res.json();
      if (data.success) {
        setCategories(Array.isArray(data.data) ? data.data : []);
      } else {
        setCategories([]);
      }
    } catch (err) {
      setCategories([]);
    } finally {
      setLoadingCategories(false);
    }
  };

  // ─── Cargar reporte ──────────────────────────────────────────────────────
  const loadReport = useCallback(async () => {
    const requestId = ++reportRequestRef.current;
    setLoading(true);
    setError('');

    try {
      // 1. Cargar datos avanzados (ventas, gastos)
      const { from: fromDate, to: toDate } = resolvedRange;
      if (!fromDate || !toDate) return;

      const params = new URLSearchParams({ groupBy, from: fromDate, to: toDate });
      if (branchFilter !== 'all') params.set('branch_id', branchFilter);

      const res = await fetchWithAuth(`/reports/advanced?${params.toString()}`);
      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || `HTTP ${res.status}: Error al cargar reporte`);
      }
      if (requestId !== reportRequestRef.current) return;

      setData(result);

      // 2. Cargar detalle de ganancias por producto (con filtro de categoría)
      if (fromDate && toDate) {
        try {
          const profitParams = new URLSearchParams({ from: fromDate, to: toDate });
          if (branchFilter !== 'all') profitParams.set('branch_id', branchFilter);
          if (filterCategory) {
            profitParams.set('category', filterCategory);
          }
          const profitRes = await fetchWithAuth(`/reports/profit-detail?${profitParams.toString()}`);
          if (profitRes.ok) {
            const profitData = await profitRes.json();
            if (requestId === reportRequestRef.current) {
              setProfitDetail(profitData.data);
            }
          }
        } catch (err) {
          console.warn('Error cargando detalle de ganancias:', err);
          if (requestId === reportRequestRef.current) setProfitDetail(null);
        }
      }
    } catch (err) {
      if (requestId === reportRequestRef.current) {
        setError(err.message || 'Error desconocido al cargar reporte');
      }
    } finally {
      if (requestId === reportRequestRef.current) setLoading(false);
    }
  }, [groupBy, resolvedRange, filterCategory, branchFilter]);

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

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadReport();
    setRefreshing(false);
  }, [loadReport]);

  // ─── Totales ──────────────────────────────────────────────────────────────
  const totals = useMemo(() => {
    if (!data || !data.totals) {
      return {
        totalVentas: 0,
        totalCosto: 0,
        gananciaBruta: 0,
        totalGastos: 0,
        gananciaNeta: 0,
        margen: 0,
        margenBruto: 0,
        totalIva: 0,
        totalOrdenes: 0,
      };
    }
    const t = data.totals;
    const costoAbs = Math.abs(t.total_costo_fifo || 0);
    const ventas = t.total_ventas || 0;
    const gananciaBruta = ventas - costoAbs;
    const gastos = t.total_gastos || 0;
    const gananciaNeta = gananciaBruta - gastos;
    const margen = ventas > 0 ? (gananciaNeta / ventas) * 100 : 0;

    return {
      totalVentas: ventas,
      totalCosto: costoAbs,
      gananciaBruta: gananciaBruta,
      totalGastos: gastos,
      gananciaNeta: gananciaNeta,
      margen: margen,
      margenBruto: ventas > 0 ? (gananciaBruta / ventas) * 100 : 0,
      totalIva: t.total_iva || 0,
      totalOrdenes: t.total_ordenes || 0,
    };
  }, [data]);

  // ─── Datos de ventas (salesData) ────────────────────────────────────────
  const salesData = useMemo(() => {
    if (!data?.sales || !Array.isArray(data.sales)) return [];
    return data.sales.map((s) => ({
      date: s.date || '',
      total_sales: Number(s.total_sales) || 0,
      total_cost: Math.abs(Number(s.total_cost) || 0),
      profit: Number(s.profit) || 0,
      orders: Number(s.orders) || 0,
      iva: Number(s.iva) || 0,
    }));
  }, [data]);

  // ─── Datos para gráfico ──────────────────────────────────────────────────
  const chartData = useMemo(() => {
    if (!salesData.length) return [];

    const expensesMap = new Map(
      (data?.expenses || []).map((expense) => [
        normalizeDate(expense.date),
        Number(expense.total_expenses) || 0,
      ])
    );

    return salesData.map((s) => {
      const dateKey = normalizeDate(s.date);
      const gasto = expensesMap.get(dateKey) || 0;

      let dateFormatted;
      if (groupBy === 'year') {
        const [year, month] = dateKey.split('-');
        dateFormatted = MONTHS[parseInt(month) - 1];
      } else {
        dateFormatted = formatDate(dateKey);
      }

      return {
        date: s.date,
        dateKey,
        dateFormatted,
        Ventas: s.total_sales,
        CostoFIFO: s.total_cost,
        Ganancia: s.profit,
        Gastos: gasto,
        GananciaNeta: s.profit - gasto,
      };
    });
  }, [salesData, data, groupBy]);

  // ─── Datos para tabla de ventas ──────────────────────────────────────────
  const tableData = useMemo(() => {
    return salesData.map((s) => {
      const dateKey = normalizeDate(s.date);
      const gasto = data?.expenses?.find(e => normalizeDate(e.date) === dateKey)?.total_expenses || 0;
      const gananciaNeta = s.profit - Number(gasto);

      let dateFormatted;
      if (groupBy === 'year') {
        const [year, month] = dateKey.split('-');
        dateFormatted = MONTHS[parseInt(month) - 1];
      } else {
        dateFormatted = dateKey ? dateKey.slice(8, 10) + '/' + dateKey.slice(5, 7) : formatDate(dateKey);
      }

      return {
        id: dateKey,
        date: s.date,
        dateFormatted: dateFormatted,
        ventas: s.total_sales,
        costo: s.total_cost,
        gananciaBruta: s.profit,
        gastos: Number(gasto),
        gananciaNeta: gananciaNeta,
        margenPorcentaje: s.total_sales > 0 ? +((gananciaNeta / s.total_sales) * 100).toFixed(1) : 0,
        empty: '',
      };
    });
  }, [salesData, data, groupBy]);

  // ─── Datos para tabla de ganancias por producto ──────────────────────────
  const profitTableData = useMemo(() => {
    if (!profitDetail?.products) return [];
    return profitDetail.products.map(p => ({
      id: p.product_id,
      product_name: p.product_name,
      barcode: p.barcode || '-',
      category: p.category_name || 'Sin categoría',
      quantity: p.total_quantity,
      precio_promedio: p.precio_promedio || 0,
      costo_promedio: p.costo_promedio || 0,
      total_ventas: p.total_ventas || 0,
      total_costo: p.total_costo || 0,
      total_ganancia: p.total_ganancia || 0,
      margen: p.margen || 0,
    }));
  }, [profitDetail]);

  // ─── Datos filtrados ──────────────────────────────────────────────────────
  const filteredData = useMemo(() => {
    if (!searchTerm) return tableData;
    const term = searchTerm.toLowerCase();
    return tableData.filter(row =>
      row.dateFormatted.toLowerCase().includes(term) ||
      row.ventas.toString().includes(term) ||
      row.costo.toString().includes(term) ||
      row.gananciaBruta.toString().includes(term) ||
      row.gananciaNeta.toString().includes(term)
    );
  }, [tableData, searchTerm]);

  // ─── Filtro de productos por búsqueda ────────────────────────────────────
  const filteredProfitData = useMemo(() => {
    if (!profitTableData.length) return [];
    const term = searchTerm.toLowerCase().trim();
    if (!term) return profitTableData;
    return profitTableData.filter(p =>
      p.product_name?.toLowerCase().includes(term) ||
      p.barcode?.toLowerCase().includes(term) ||
      p.category?.toLowerCase().includes(term)
    );
  }, [profitTableData, searchTerm]);

  // ─── Helper para texto del período ──────────────────────────────────────
  const getPeriodText = useCallback(() => {
    const groupLabels = { day: 'Día', month: 'Mes', year: 'Año' };
    const periodLabel = dateOptions.find(option => option.value === datePeriod)?.label || 'Período';
    const groupLabel = groupLabels[groupBy] || groupBy;
    return `${periodLabel}: ${formatDate(resolvedRange.from)} al ${formatDate(resolvedRange.to)} · Agrupado por ${groupLabel} · ${selectedBranchLabel}`;
  }, [dateOptions, datePeriod, groupBy, resolvedRange, selectedBranchLabel]);

  // ─── Nombre de archivo ────────────────────────────────────────────────────
  const getFilename = useCallback(() => {
    const branchSuffix = branchFilter === 'all'
      ? 'todas_las_sucursales'
      : `sucursal_${branchFilter}`;
    const baseName = `reporte_ganancias_${branchSuffix}`;
    const rangeSuffix = resolvedRange.from && resolvedRange.to
      ? `${resolvedRange.from.replace(/-/g, '')}--${resolvedRange.to.replace(/-/g, '')}`
      : 'sin-fecha';
    return `${baseName}_${datePeriod}_${rangeSuffix}`;
  }, [datePeriod, resolvedRange, branchFilter]);

  // ─── Configuración para Excel ────────────────────────────────────────────
  const excelConfig = useMemo(() => {
    if (!data) return null;

    const {
      totalVentas,
      totalCosto,
      gananciaBruta,
      totalGastos,
      gananciaNeta,
      margen,
    } = totals;

    const groupLabels = { day: 'Día', month: 'Mes', year: 'Año' };
    const groupLabel = groupLabels[groupBy] || groupBy;
    const periodText = getPeriodText();
    const filename = getFilename();

    // Columnas tabla de período
    const columnsPeriod = [
      { label: groupBy === 'year' ? 'Mes' : groupLabel, key: 'dateFormatted', align: 'left', width: 6 },
      { label: 'Ventas ($)', key: 'ventas', align: 'right', width: 8, numFmt: '"$"#,##0.00', total: true },
      { label: 'Costo FIFO ($)', key: 'costo', align: 'right', width: 10, numFmt: '"$"#,##0.00', total: true },
      { label: 'Ganancia B.', key: 'gananciaBruta', align: 'right', width: 10, numFmt: '"$"#,##0.00', total: true },
      { label: 'Gastos ($)', key: 'gastos', align: 'right', width: 8, numFmt: '"$"#,##0.00', total: true },
      { label: 'Ganancia N.', key: 'gananciaNeta', align: 'right', width: 10, numFmt: '"$"#,##0.00', total: true },
      { label: 'Margen (%)', key: 'margenPorcentaje', align: 'right', width: 10, numFmt: '0.0"%"', mergeWithNext: true },
      { label: '', key: 'empty', align: 'left', width: 2 },
    ];

    // Columnas tabla de productos
    const columnsProfit = [
      { label: 'Producto', key: 'product_name', align: 'left', width: 25 },
      { label: 'Código de barras', key: 'barcode', align: 'left', width: 18 },
      { label: 'Categoría', key: 'category', align: 'left', width: 18 },
      { label: 'Cantidad', key: 'quantity', align: 'right', width: 4, numFmt: '#,##0' },
      { label: 'Precio Prom.', key: 'precio_promedio', align: 'right', width: 8, numFmt: '"$"#,##0.00' },
      { label: 'Costo Prom.', key: 'costo_promedio', align: 'right', width: 6, numFmt: '"$"#,##0.00' },
      { label: 'T. Ventas', key: 'total_ventas', align: 'right', width: 4, numFmt: '"$"#,##0.00', total: true },
      { label: 'Costo FIFO', key: 'total_costo', align: 'right', width: 4, numFmt: '"$"#,##0.00', total: true },
      { label: 'Ganancia', key: 'total_ganancia', align: 'right', width: 4, numFmt: '"$"#,##0.00', total: true },
      { label: 'Margen %', key: 'margen', align: 'right', width: 8, numFmt: '0.0"%"' },
    ];

    const profitRows = profitTableData.map(p => ({
      product_name: p.product_name,
      barcode: p.barcode || '-',
      category: p.category || 'Sin categoría',
      quantity: p.quantity,
      precio_promedio: p.precio_promedio || 0,
      costo_promedio: p.costo_promedio || 0,
      total_ventas: p.total_ventas || 0,
      total_costo: p.total_costo || 0,
      total_ganancia: p.total_ganancia || 0,
      margen: p.margen || 0,
    }));

    return {
      columns: columnsPeriod,
      title: 'REPORTE DE GANANCIAS',
      subtitle: 'Análisis de Ventas, Gastos y Rentabilidad',
      period: periodSpanish ? 'Período: ' + periodSpanish : periodText,
      filename,
      confidential: true,
      kpis: [
        { label: 'Ventas Totales', value: totalVentas, formatter: fmtCurrency },
        { label: 'Costo de Ventas (FIFO)', value: totalCosto, formatter: fmtCurrency },
        { label: 'Ganancia Bruta', value: gananciaBruta, formatter: fmtCurrency, bold: true },
        { label: 'Gastos Operativos', value: totalGastos, formatter: fmtCurrency },
        { label: 'Ganancia Neta', value: gananciaNeta, formatter: fmtCurrency, bold: true },
        { label: 'Margen de Ganancia', value: margen, formatter: (v) => `${Number(v).toFixed(1)}%`, bold: true },
        { label: 'Total Órdenes', value: totals.totalOrdenes || 0, formatter: (v) => Number(v).toLocaleString() },
      ],
      sections: [
        ...(tableData.length ? [{
          title: `DETALLE POR ${groupLabel.toUpperCase()}`,
          columns: columnsPeriod,
          rows: tableData,
          showTotals: true,
        }] : []),
        ...(profitRows.length ? [{
          title: 'GANANCIAS POR PRODUCTO',
          columns: columnsProfit,
          rows: profitRows,
          showTotals: true,
        }] : []),
      ],
      observations: [
        `Reporte generado para el período ${periodText}.`,
        `Total de órdenes: ${totals.totalOrdenes || 0}.`,
        'Las cifras están expresadas en dólares americanos (USD).',
        totals.gananciaNeta >= 0
          ? '✅ El período presenta ganancias positivas.'
          : '⚠️ El período presenta pérdidas. Se recomienda revisar los gastos operativos.',
      ],
      signatures: [
        { name: user?.firstName || user?.nombre || 'Usuario', role: 'Responsable del Reporte', date: new Date().toISOString() },
        { name: 'Gerencia', role: 'Aprobación', date: new Date().toISOString() },
      ],
    };
  }, [data, tableData, profitTableData, totals, groupBy, getPeriodText, getFilename, user, periodSpanish]);

  // ─── Configuración para PDF ──────────────────────────────────────────────
  const reportConfig = useMemo(() => {
    if (!data) return null;

    const {
      totalVentas,
      totalCosto,
      gananciaBruta,
      totalGastos,
      gananciaNeta,
      margen,
    } = totals;

    const groupLabels = { day: 'Día', month: 'Mes', year: 'Año' };
    const groupLabel = groupLabels[groupBy] || groupBy;
    const periodText = getPeriodText();
    const filename = getFilename();

    const profitRows = profitTableData.map(p => ({
      product_name: p.product_name,
      barcode: p.barcode || '-',
      category: p.category || 'Sin categoría',
      quantity: p.quantity,
      precio_promedio: p.precio_promedio || 0,
      costo_promedio: p.costo_promedio || 0,
      total_ventas: p.total_ventas || 0,
      total_costo: p.total_costo || 0,
      total_ganancia: p.total_ganancia || 0,
      margen: p.margen || 0,
    }));

    return {
      title: 'REPORTE DE GANANCIAS',
      subtitle: 'Análisis de Ventas, Gastos y Rentabilidad',
      period: periodSpanish ? 'Período: ' + periodSpanish : periodText,
      filename,
      confidential: true,
      landscape: false,
      kpis: [
        { label: 'Ventas Totales', value: totalVentas, formatter: fmtCurrency },
        { label: 'Costo de Ventas (FIFO)', value: totalCosto, formatter: fmtCurrency },
        { label: 'Ganancia B.', value: gananciaBruta, formatter: fmtCurrency, bold: true },
        { label: 'Gastos Operativos', value: totalGastos, formatter: fmtCurrency },
        { label: 'Ganancia N.', value: gananciaNeta, formatter: fmtCurrency, bold: true },
        { label: 'Margen de Ganancia', value: margen, formatter: (v) => `${Number(v).toFixed(1)}%`, bold: true },
        { label: 'Total Órdenes', value: totals.totalOrdenes || 0, formatter: (v) => Number(v).toLocaleString() },
      ],
      sections: [
        ...(tableData.length ? [{
          title: `DETALLE POR ${groupLabel.toUpperCase()}`,
          columns: [
            { label: groupBy === 'year' ? 'Mes' : groupLabel, key: 'dateFormatted', align: 'left' },
            { label: 'Ventas ($)', key: 'ventas', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Costo FIFO ($)', key: 'costo', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Ganancia Bruta ($)', key: 'gananciaBruta', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Gastos ($)', key: 'gastos', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Ganancia Neta ($)', key: 'gananciaNeta', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Margen (%)', key: 'margenPorcentaje', align: 'right', formatter: (v) => `${Number(v).toFixed(1)}%` },
          ],
          rows: tableData,
          showTotals: true,
        }] : []),
        ...(profitRows.length ? [{
          title: 'GANANCIAS POR PRODUCTO',
          columns: [
            { label: 'Producto', key: 'product_name', align: 'left' },
            { label: 'Código de barras', key: 'barcode', align: 'left' },
            { label: 'Categoría', key: 'category', align: 'left' },
            { label: 'Cantidad', key: 'quantity', align: 'right' },
            { label: 'Precio Prom.', key: 'precio_promedio', align: 'right', formatter: fmtCurrency },
            { label: 'Costo Prom.', key: 'costo_promedio', align: 'right', formatter: fmtCurrency },
            { label: 'Total Ventas', key: 'total_ventas', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Costo FIFO', key: 'total_costo', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Ganancia', key: 'total_ganancia', align: 'right', formatter: fmtCurrency, total: true },
            { label: 'Margen %', key: 'margen', align: 'right', formatter: (v) => `${Number(v).toFixed(1)}%` },
          ],
          rows: profitRows,
          showTotals: true,
        }] : []),
      ],
      chartRefs: [chartLineRef],
      observations: [
        `Reporte generado para el período ${periodText}.`,
        `Total de órdenes: ${totals.totalOrdenes || 0}.`,
        'Las cifras están expresadas en dólares americanos (USD).',
        totals.gananciaNeta >= 0
          ? '✅ El período presenta ganancias positivas.'
          : '⚠️ El período presenta pérdidas. Se recomienda revisar los gastos operativos.',
      ],
      signatures: [
        { name: user?.firstName || user?.nombre || 'Usuario', role: 'Responsable del Reporte', date: new Date().toISOString() },
        { name: 'Gerencia', role: 'Aprobación', date: new Date().toISOString() },
      ],
    };
  }, [data, tableData, profitTableData, totals, groupBy, resolvedRange, user, getPeriodText, getFilename, chartLineRef, periodSpanish]);

  // ─── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = useMemo(() => (
    <div className="reports-profit-table-toolbar">
      <div className="reports-profit-table-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar ventas</span>
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Buscar por fecha, monto o producto..."
          size="sm"
          variant="bordered"
          className="reports-profit-table-search"
          ariaLabel="Buscar ventas por fecha, monto o producto"
          onClear={() => setSearchTerm('')}
          autoFocus={false}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className={`reports-profit-table-filters${ownerBusinessFilter ? ' reports-profit-table-filters--owner' : ''}`}>
        <OwnerBusinessFilter
          filter={ownerBusinessFilter}
          className="reports-profit-table-filter"
          comboboxClassName="reports-profit-branch-select"
        />
        <div className="reports-profit-table-filter">
          <label>Sucursal</label>
          <CustomCombobox
            size="sm"
            forceDropup={false}
            options={branchOptions}
            value={branchFilter}
            onChange={setBranchFilter}
            ariaLabel="Filtrar por sucursal"
            filterable={branches.length > 4}
            className="reports-profit-branch-select"
          />
        </div>
        <div className="reports-profit-table-filter">
          <label>Agrupar por</label>
          <CustomCombobox
            options={[
              { value: 'day', label: 'Día' },
              { value: 'month', label: 'Mes' },
              { value: 'year', label: 'Año' },
            ]}
            value={groupBy}
            onChange={setGroupBy}
            filterable={false}
            size="sm"
            ariaLabel="Agrupar por"
            className="reports-profit-groupby-select"
          />
        </div>
        <div className="reports-profit-table-filter">
          <label>Período</label>
          <CustomCombobox
            forceDropup={false}
            options={dateOptions}
            value={datePeriod}
            onChange={(value) => {
              if (value === 'custom') {
                setShowCustomDate(true);
                return;
              }
              setDatePeriod(value);
              setCustomStartDate('');
              setCustomEndDate('');
            }}
            placeholder="Todas las fechas"
            filterable={false}
            size="sm"
            ariaLabel="Filtrar por período"
            className="reports-profit-period-select"
          />
        </div>
        <div className="reports-profit-table-filter">
          <label>Categorías</label>
          <CustomCombobox
            options={[
              { value: '', label: 'Todas las categorías' },
              ...categories.map(cat => ({ value: cat.id, label: cat.name })),
            ]}
            value={filterCategory || ''}
            onChange={(value) => setFilterCategory(value || null)}
            placeholder="Todas las categorías"
            filterable
            size="sm"
            ariaLabel="Categoría"
            className="reports-profit-category-select"
          />
        </div>
      </div>
      <div className="reports-profit-table-actions">
        <ButtonGroup>
          <ReportExcelButton
            config={excelConfig}
            onSuccess={() => {
              setSuccess('Excel generado correctamente');
              setTimeout(() => setSuccess(''), 3000);
            }}
            onError={(err) => {
              setError('Error al generar Excel: ' + err.message);
              setTimeout(() => setError(''), 5000);
            }}
          />
          <ReportPdfButton
            customConfig={reportConfig}
            dateRange={{ from: resolvedRange.from, to: resolvedRange.to }}
            groupBy={groupBy}
            onSuccess={() => {
              setSuccess('PDF generado correctamente');
              setTimeout(() => setSuccess(''), 3000);
            }}
            onError={(err) => {
              setError('Error al generar PDF: ' + err.message);
              setTimeout(() => setError(''), 5000);
            }}
          />
        </ButtonGroup>
      </div>
    </div>
  ), [
    searchTerm,
    ownerBusinessFilter,
    branchOptions,
    branches.length,
    branchFilter,
    groupBy,
    dateOptions,
    datePeriod,
    categories,
    filterCategory,
    excelConfig,
    reportConfig,
    resolvedRange,
  ]);

  // ─── Botón de refresh ──────────────────────────────────────────────────────
  const refreshButton = useMemo(() => (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  ), [handleRefresh, refreshing]);

  // ─── Columnas para tabla de ventas ────────────────────────────────────────
  const columns = useMemo(() => [
    {
      accessor: 'dateFormatted',
      label: 'Fecha / Período',
      render: (item) => <span>{item.dateFormatted}</span>,
    },
    {
      accessor: 'ventas',
      label: 'Ventas ($)',
      align: 'right',
      render: (item) => <span style={{ fontWeight: 500 }}>${item.ventas.toFixed(2)}</span>,
    },
    {
      accessor: 'costo',
      label: 'Costo FIFO ($)',
      align: 'right',
      render: (item) => <span style={{ fontWeight: 500 }}>${item.costo.toFixed(2)}</span>,
    },
    {
      accessor: 'gananciaBruta',
      label: 'Ganancia Bruta ($)',
      align: 'right',
      render: (item) => (
        <span
          style={{
            fontWeight: 600,
            color: item.gananciaBruta >= 0 ? 'var(--success)' : 'var(--danger)',
          }}
        >
          ${item.gananciaBruta.toFixed(2)}
        </span>
      ),
    },
    {
      accessor: 'gastos',
      label: 'Gastos ($)',
      align: 'right',
      render: (item) => <span style={{ fontWeight: 500 }}>${item.gastos.toFixed(2)}</span>,
    },
    {
      accessor: 'gananciaNeta',
      label: 'Ganancia Neta ($)',
      align: 'right',
      render: (item) => (
        <span
          style={{
            fontWeight: 600,
            color: item.gananciaNeta >= 0 ? 'var(--success)' : 'var(--danger)',
          }}
        >
          ${item.gananciaNeta.toFixed(2)}
        </span>
      ),
    },
    {
      accessor: 'margenPorcentaje',
      label: 'Margen (%)',
      align: 'right',
      render: (item) => (
        <span
          style={{
            fontWeight: 600,
            color: item.gananciaNeta >= 0 ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {item.margenPorcentaje}%
        </span>
      ),
    },
  ], []);

  // ─── Columnas para tabla de productos ─────────────────────────────────────
  const profitColumns = useMemo(() => [
    {
      accessor: 'product_name',
      label: 'Producto',
      render: (item) => <span style={{ fontWeight: 500 }}>{item.product_name}</span>,
    },
    {
      accessor: 'barcode',
      label: 'Código de barras',
      render: (item) => <span>{item.barcode || '-'}</span>,
    },
    {
      accessor: 'category',
      label: 'Categoría',
      render: (item) => <span>{item.category || 'Sin categoría'}</span>,
    },
    {
      accessor: 'quantity',
      label: 'Cantidad',
      align: 'right',
      render: (item) => <span>{item.quantity}</span>,
    },
    {
      accessor: 'precio_promedio',
      label: 'Precio Prom.',
      align: 'right',
      render: (item) => <span>${item.precio_promedio?.toFixed(2) || '0.00'}</span>,
    },
    {
      accessor: 'costo_promedio',
      label: 'Costo Prom.',
      align: 'right',
      render: (item) => <span>${item.costo_promedio?.toFixed(2) || '0.00'}</span>,
    },
    {
      accessor: 'total_ventas',
      label: 'Total Ventas',
      align: 'right',
      render: (item) => <span style={{ fontWeight: 500 }}>${item.total_ventas?.toFixed(2) || '0.00'}</span>,
    },
    {
      accessor: 'total_costo',
      label: 'Costo FIFO',
      align: 'right',
      render: (item) => <span>${item.total_costo?.toFixed(2) || '0.00'}</span>,
    },
    {
      accessor: 'total_ganancia',
      label: 'Ganancia',
      align: 'right',
      render: (item) => (
        <span
          style={{
            fontWeight: 600,
            color: item.total_ganancia >= 0 ? 'var(--success)' : 'var(--danger)',
          }}
        >
          ${item.total_ganancia?.toFixed(2) || '0.00'}
        </span>
      ),
    },
    {
      accessor: 'margen',
      label: 'Margen %',
      align: 'right',
      render: (item) => (
        <span
          style={{
            fontWeight: 600,
            color: item.margen >= 0 ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {item.margen?.toFixed(1) || '0.0'}%
        </span>
      ),
    },
  ], []);

  // ─── Footer para tabla de productos ──────────────────────────────────────
  const profitFooter = useMemo(() => {
    if (!profitDetail?.summary) return null;
    const s = profitDetail.summary;
    return (
      <tr className="table-footer-totals">
        <td><strong>TOTAL</strong></td>
        <td></td>
        <td></td>
        <td className="text-right"></td>
        <td className="text-right"></td>
        <td className="text-right"></td>
        <td className="text-right">
          <strong style={{ color: 'var(--text-primary)' }}>${s.total_ventas?.toFixed(2) || '0.00'}</strong>
        </td>
        <td className="text-right">
          <strong style={{ color: 'var(--text-primary)' }}>${s.total_costo?.toFixed(2) || '0.00'}</strong>
        </td>
        <td className="text-right">
          <strong style={{ color: 'var(--success)' }}>${s.total_ganancia?.toFixed(2) || '0.00'}</strong>
        </td>
        <td className="text-right">
          <strong style={{ color: 'var(--success)' }}>{s.margen_promedio?.toFixed(1) || '0.0'}%</strong>
        </td>
      </tr>
    );
  }, [profitDetail]);

  // ─── Footer para tabla de ventas ──────────────────────────────────────────
  const tableFooter = useMemo(() => {
    if (!filteredData.length) return null;
    return (
      <tr className="table-footer-totals">
        <td><strong>TOTALES</strong></td>
        <td className="text-right">
          <strong style={{ color: 'var(--text-primary)' }}>
            ${totals.totalVentas.toFixed(2)}
          </strong>
        </td>
        <td className="text-right">
          <strong style={{ color: 'var(--text-primary)' }}>
            ${totals.totalCosto.toFixed(2)}
          </strong>
        </td>
        <td className={`text-right ${totals.gananciaNeta >= 0 ? 'text-success' : 'text-danger'}`}>
          <strong>${totals.gananciaBruta.toFixed(2)}</strong>
        </td>
        <td className="text-right">
          <strong style={{ color: 'var(--text-primary)' }}>
            ${totals.totalGastos.toFixed(2)}
          </strong>
        </td>
        <td className={`text-right ${totals.gananciaNeta >= 0 ? 'text-success' : 'text-danger'}`}>
          <strong>${totals.gananciaNeta.toFixed(2)}</strong>
        </td>
        <td className={`text-right ${totals.margen >= 0 ? 'text-success' : 'text-danger'}`}>
          <strong>{totals.margen.toFixed(1)}%</strong>
        </td>
      </tr>
    );
  }, [filteredData, totals]);

  // ─── Items per page ───────────────────────────────────────────────────────
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Reporte de ganancias"
      subtitle="Análisis de ventas, costos y rentabilidad"
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton variant="chart" />}
      showLoadingContentOnRefresh={Boolean(ownerBusinessFilter)}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="reports-advanced-container custom-dashboard">
        {error && (
          <div className="alert-error">
            <AlertCircle size={16} /> {error}
          </div>
        )}
        {success && (
          <div className="alert-success">
            <Check size={16} /> {success}
          </div>
        )}

        {/* KPIs */}
        {data && (
          <section className="rd-kpi-strip" aria-label="Resumen del reporte de ganancias">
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
            {/* GRÁFICO */}
            {chartData.length > 0 && (
              <div className="dashboard-graph-card" ref={chartLineRef}>
                <h3 className="dashboard-graph-title">
                  {groupBy === 'year' ? 'Ventas vs Costo FIFO vs Gastos (Mensual)' : 'Ventas vs Costo FIFO vs Gastos'}
                  {' · '}{selectedBranchLabel}
                </h3>
                <ResponsiveContainer width="100%" height={420}>
                  <LineChart
                    data={chartData}
                    margin={{
                      top: 10,
                      right: 30,
                      left: 10,
                      bottom: groupBy === 'year' ? 30 : 60,
                    }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border-color)"
                    />
                    <XAxis
                      dataKey="dateFormatted"
                      stroke="var(--text-muted)"
                      interval={0}
                      angle={groupBy === 'year' ? 0 : -45}
                      textAnchor={groupBy === 'year' ? 'middle' : 'end'}
                      height={groupBy === 'year' ? 40 : 70}
                    />
                    <YAxis
                      stroke="var(--text-muted)"
                      tickFormatter={(value) => `$${value}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-sm)',
                      }}
                      labelFormatter={(label) => `${groupBy === 'year' ? 'Mes' : 'Fecha'}: ${label}`}
                      formatter={(value) => `$${Number(value).toFixed(2)}`}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="Ventas"
                      name="Ventas"
                      stroke="#22c55e"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="CostoFIFO"
                      name="Costo FIFO"
                      stroke="#ef4444"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Gastos"
                      name="Gastos"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={{ r: 3 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="GananciaNeta"
                      name="Ganancia Neta"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* TABLA DE VENTAS */}
            <div className="roles-table-container reports-profit-sales-table">
              <Table
                data={filteredData}
                columns={columns}
                keyField="id"
                className="reports-profit-table"
                title="Detalle de Ventas"
                subtitle={`${filteredData.length} ${filteredData.length === 1 ? 'registro' : 'registros'} encontrados`}
                toolbar={toolbar}
                searchable={false}
                pagination={true}
                itemsPerPage={itemsPerPage}
                itemsPerPageOptions={[10, 15, 20, 50]}
                onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
                loading={loading}
                emptyMessage={
                  searchTerm
                    ? 'No hay registros que coincidan con la búsqueda'
                    : 'No hay datos para el período seleccionado'
                }
                striped={true}
                hoverable={true}
                bordered={false}
                compact={true}
                footer={tableFooter}
              />
            </div>

            {/* TABLA DE GANANCIAS POR PRODUCTO */}
            {profitTableData.length > 0 && (
              <div className="roles-table-container reports-profit-products-table">
                <Table
                  data={filteredProfitData}
                  columns={profitColumns}
                  keyField="id"
                  className="reports-profit-table"
                  title="Ganancias por Producto"
                  subtitle={`${filteredProfitData.length} ${filteredProfitData.length === 1 ? 'producto' : 'productos'} encontrados`}
                  searchable={false}
                  pagination={false}
                  emptyMessage={searchTerm ? 'No hay productos que coincidan con la búsqueda' : 'No hay productos para los filtros seleccionados'}
                  striped={true}
                  hoverable={true}
                  bordered={false}
                  compact={true}
                  footer={profitFooter}
                />
              </div>
            )}
          </>
        )}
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
              setDatePeriod('custom');
              setShowCustomDate(false);
            }}
            onClose={() => setShowCustomDate(false)}
          />
        </Modal>
      )}
    </PageTemplate>
  );
}