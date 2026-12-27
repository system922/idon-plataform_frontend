// src/pages/ReportsInventoryPage.jsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSession } from '../../context/SessionContext';
import PageTemplate from '../../components/PageTemplate';
import ReportLoadingSkeleton from '../../components/General/ReportLoadingSkeleton';
import Table from '../../components/General/Table';
import Input from '../../components/General/Input';
import SectionTabs from '../../components/General/SectionTabs';
import { ButtonGroup } from '../../components/General/Button';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import Modal from '../../components/General/Modal';
import {
  FiRefreshCw, FiPackage, FiAlertCircle,
  FiEye, FiCalendar, FiChevronDown, FiSearch
} from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api';
import ReportPdfButton from '../../components/ReportPdfGenerator';
import ReportExcelButton from '../../components/ReportExcelGenerator';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import '../../styles/ReportsInventoryPage.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── Helpers ──────────────────────────────────────────────────────────────
const formatDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const fmtCurrency = (n) => `$${Number(n || 0).toFixed(2)}`;
const fmtNumber = (n) => Number(n || 0).toLocaleString();
const isRawMaterialInventory = (inventory) =>
  ['raw_material', 'raw_materials'].includes(inventory?.inventory_type);
const isReportDifference = (value) => Math.abs(Number(value) || 0) > 1;
const reportDifferenceColor = (value) => {
  const difference = Number(value) || 0;
  if (!isReportDifference(difference)) return '#6b7280';
  return difference > 0 ? '#22c55e' : '#ef4444';
};
const formatMovementType = (type) => ({
  entrada: 'Entrada',
  salida: 'Salida',
  adjustment: 'Ajuste',
  venta: 'Venta',
  purchase: 'Compra',
  production: 'Producción',
  transfer_in: 'Transferencia de entrada',
  transfer_out: 'Transferencia de salida',
  count_gain: 'Aumento por inventario',
  count_loss: 'Disminución por inventario'
}[type] || type);

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// ─── Helper de fechas ─────────────────────────────────────────────────────
const getDateRangeFromPeriod = (period, customStart, customEnd) => {
  const now = new Date();
  let from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let to = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (period === 'all') {
    from = new Date(2020, 0, 1);
    to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (period === 'day') {
    // hoy
  } else if (period === 'week') {
    from = new Date(now);
    from.setDate(now.getDate() - 6);
    to = new Date(now);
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
    if (customStart && customEnd) {
      from = new Date(customStart);
      to = new Date(customEnd);
    } else {
      return { from: null, to: null };
    }
  }

  const formatDateISO = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  return {
    from: formatDateISO(from),
    to: formatDateISO(to)
  };
};

// ─── Filtrado de fechas local ──────────────────────────────────────────
const filterByDateRange = (items, from, to, dateField = 'created_at') => {
  if (!from || !to) return items;
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);

  return items.filter(item => {
    const d = new Date(item[dateField]);
    return d >= start && d <= end;
  });
};

// ─── Componente de selector de fechas personalizadas ───────────────────
function DateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');
  const isValidRange = localStart && localEnd && localStart <= localEnd;

  const handleApply = () => {
    if (isValidRange) onApply(localStart, localEnd);
  };

  return (
    <div className="report-date-range-picker">
      <div className="report-date-range-inputs">
        <input
          type="date"
          value={localStart}
          onChange={(e) => setLocalStart(e.target.value)}
          placeholder="Fecha inicial"
        />
        <span>a</span>
        <input
          type="date"
          value={localEnd}
          onChange={(e) => setLocalEnd(e.target.value)}
          placeholder="Fecha final"
        />
      </div>
      <div className="report-date-range-actions">
        <button onClick={onClose} className="report-btn-cancel">Cancelar</button>
        <button onClick={handleApply} className="report-btn-apply" disabled={!isValidRange}>
          Aplicar
        </button>
      </div>
    </div>
  );
}

// ─── Componente principal ──────────────────────────────────────────────
export default function ReportsInventoryPage({ ownerBusinessFilter = null } = {}) {
  const { user, branches = [] } = useSession();

  // ─── Estados de datos ────────────────────────────────────────────────
  const [movements, setMovements] = useState([]);
  const [rawMaterialMovements, setRawMaterialMovements] = useState([]);
  const [closedInventories, setClosedInventories] = useState([]);
  const [products, setProducts] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // ─── Estados de filtros globales ─────────────────────────────────────
  const [dateRange, setDateRange] = useState('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [branchFilter, setBranchFilter] = useState('all');

  // ─── Estados de pestañas ─────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('kardex');
  const [inventoryTypeFilter, setInventoryTypeFilter] = useState('products');

  // ─── Filtros por pestaña ─────────────────────────────────────────────
  const [inventorySearch, setInventorySearch] = useState('');
  const [kardexProductFilter, setKardexProductFilter] = useState(null);
  const [kardexCategoryFilter, setKardexCategoryFilter] = useState(null);
  const [kardexSearch, setKardexSearch] = useState('');

  // ─── Estados de modales ──────────────────────────────────────────────
  const [selectedInventory, setSelectedInventory] = useState(null);
  const [showInventoryDetail, setShowInventoryDetail] = useState(false);
  const [inventoryItems, setInventoryItems] = useState([]);

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showProductMovements, setShowProductMovements] = useState(false);
  const [productMovements, setProductMovements] = useState([]);

  const chartRef = useRef(null);

  // ─── Estado para almacenar ítems de inventarios ──────────────────────
  const [inventoryItemsMap, setInventoryItemsMap] = useState({});

  // ─── Opciones ──────────────────────────────────────────────────────────
  const dateOptions = useMemo(() => ([
    { value: 'all', label: 'Todas las fechas' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' }
  ]), []);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);

  const categoryOptions = useMemo(() => [
    { value: '', label: 'Todas las categorías' },
    ...categories.map(c => ({ value: String(c.id), label: c.name }))
  ], [categories]);

  // ─── Carga de datos ──────────────────────────────────────────────────
  const loadData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError('');
      
      const branchParams = new URLSearchParams({ branch_id: branchFilter });
      const branchQuery = branchParams.toString();
      const productMovementQuery = new URLSearchParams({
        branch_id: branchFilter,
        inventory_type: 'product',
        limit: '500'
      }).toString();
      const rawMaterialMovementQuery = new URLSearchParams({
        branch_id: branchFilter,
        inventory_type: 'raw_material',
        limit: '500'
      }).toString();
      const [movRes, rawMovRes, invRes, prodRes, rawMatRes, catRes] = await Promise.all([
        fetchWithAuth(`/inventory/movements?${productMovementQuery}`),
        fetchWithAuth(`/inventory/movements?${rawMaterialMovementQuery}`),
        fetchWithAuth(`/inventory/physical?${branchQuery}`),
        fetchWithAuth('/products'),
        fetchWithAuth('/raw-materials'),
        fetchWithAuth('/categories')
      ]);

      const [movData, rawMovData, invData, prodData, rawMatData, catData] = await Promise.all([
        movRes.json(),
        rawMovRes.json(),
        invRes.json(),
        prodRes.json(),
        rawMatRes.json(),
        catRes.json()
      ]);

      if (!rawMovRes.ok || !Array.isArray(rawMovData)) {
        setError(rawMovData?.error || rawMovData?.message || 'No se pudo cargar el Kardex de materias primas.');
      } else if (!rawMatRes.ok || !Array.isArray(rawMatData)) {
        setError(rawMatData?.error || rawMatData?.message || 'No se pudieron cargar las materias primas.');
      }

      setMovements(Array.isArray(movData) ? movData : []);
      setRawMaterialMovements(Array.isArray(rawMovData) ? rawMovData : []);
      
      const allInventories = Array.isArray(invData) ? invData : [];
      const closed = allInventories.filter(inv => inv.status === 'closed');
      
      const enrichedClosed = [];
      const itemsMap = {};
      for (const inv of closed) {
        try {
          const detailRes = await fetchWithAuth(`/inventory/closed/${inv.id}?${branchQuery}`);
          if (detailRes.ok) {
            const detailData = await detailRes.json();
            const inventory = detailData.inventory || {};
            const items = detailData.items || [];
            
            const pendingCount = items.filter(i => i.status === 'pending').length;
            const diffCount = items.filter(i => isReportDifference(i.difference)).length;
            
            enrichedClosed.push({
              ...inv,
              name: inventory.name || inv.name || '—',
              total_items: inventory.total_items ?? inv.total_items ?? 0,
              items_with_difference: diffCount,
              pending_items: pendingCount
            });
            
            itemsMap[inv.id] = items;
          } else {
            enrichedClosed.push({
              ...inv,
              name: inv.name || '—',
              total_items: inv.total_items || 0,
              items_with_difference: 0,
              pending_items: 0
            });
            itemsMap[inv.id] = [];
          }
        } catch {
          enrichedClosed.push({
            ...inv,
            name: inv.name || '—',
            total_items: inv.total_items || 0,
            items_with_difference: 0,
            pending_items: 0
          });
          itemsMap[inv.id] = [];
        }
      }
      
      setClosedInventories(enrichedClosed);
      setInventoryItemsMap(itemsMap);
      setProducts(Array.isArray(prodData) ? prodData : []);
      setRawMaterials(Array.isArray(rawMatData) ? rawMatData : []);
      setCategories(Array.isArray(catData) ? catData : []);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => { loadData(); }, [loadData]);
  useRealtimeSync([
    'inventory',
    'movements',
    'products',
    'inventory_physical',
    'raw_materials',
    'raw_material_movements'
  ], () => {
    void loadData({ silent: true });
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  // ─── Filtrado de fechas locales ─────────────────────────────────────
  const { from, to } = getDateRangeFromPeriod(dateRange, customStartDate, customEndDate);

  // ─── Datos filtrados por pestaña ─────────────────────────────────────

  const filteredInventories = useMemo(() => {
    let items = closedInventories;
    if (from && to) {
      items = filterByDateRange(items, from, to, 'closed_date');
    }
    if (inventorySearch) {
      const s = inventorySearch.toLowerCase();
      items = items.filter(inv =>
        inv.closed_by_name?.toLowerCase().includes(s) ||
        inv.name?.toLowerCase().includes(s) ||
        String(inv.id).includes(s)
      );
    }
    return items;
  }, [closedInventories, from, to, inventorySearch]);

  const filteredInventoriesForTab = useMemo(
    () => inventoryTypeFilter === 'all'
      ? filteredInventories
      : filteredInventories.filter(inv =>
        inventoryTypeFilter === 'raw_materials'
          ? isRawMaterialInventory(inv)
          : !isRawMaterialInventory(inv)
      ),
    [filteredInventories, inventoryTypeFilter]
  );

  const filteredKardex = useMemo(() => {
    let items = movements;
    if (from && to) {
      items = filterByDateRange(items, from, to, 'created_at');
    }
    if (kardexProductFilter) {
      items = items.filter(m => m.product_id === kardexProductFilter);
    }
    if (kardexCategoryFilter) {
      const categoryId = parseInt(kardexCategoryFilter);
      items = items.filter(m => {
        const prod = products.find(p => p.id === m.product_id);
        return prod && prod.category_id === categoryId;
      });
    }
    if (kardexSearch) {
      const s = kardexSearch.toLowerCase();
      items = items.filter(m =>
        m.product_name?.toLowerCase().includes(s) ||
        m.product_code?.toLowerCase().includes(s) ||
        m.barcode?.toLowerCase().includes(s) ||
        m.notes?.toLowerCase().includes(s)
      );
    }
    return items;
  }, [movements, products, from, to, kardexProductFilter, kardexCategoryFilter, kardexSearch]);

  const filteredRawMaterialMovements = useMemo(() => {
    let items = rawMaterialMovements;
    if (from && to) {
      items = filterByDateRange(items, from, to, 'created_at');
    }
    if (kardexSearch) {
      const s = kardexSearch.toLowerCase();
      items = items.filter(m =>
        m.product_name?.toLowerCase().includes(s) ||
        m.product_code?.toLowerCase().includes(s) ||
        m.barcode?.toLowerCase().includes(s) ||
        m.product_description?.toLowerCase().includes(s) ||
        m.notes?.toLowerCase().includes(s)
      );
    }
    return items;
  }, [rawMaterialMovements, from, to, kardexSearch]);

  // ─── Procesamiento de Kardex (agrupado por producto) ──────────────────
  const kardexProducts = useMemo(() => {
    const movs = filteredKardex;
    if (movs.length === 0) return [];

    const grouped = {};
    for (const m of movs) {
      if (!grouped[m.product_id]) {
        grouped[m.product_id] = {
          product_id: m.product_id,
          product_name: m.product_name,
          product_desc: null,
          product_code: m.product_code,
          barcode: m.barcode || null,
          last_movement_date: m.created_at,
          movements: []
        };
      }
      if (m.barcode && !grouped[m.product_id].barcode) {
        grouped[m.product_id].barcode = m.barcode;
      }
      if (new Date(m.created_at) > new Date(grouped[m.product_id].last_movement_date)) {
        grouped[m.product_id].last_movement_date = m.created_at;
      }
      grouped[m.product_id].movements.push(m);
    }

    const result = Object.values(grouped).map(item => {
      const prod = products.find(p => p.id === item.product_id);
      const finalBarcode = item.barcode || prod?.barcode || item.product_code || '—';
      return {
        ...item,
        stock: prod?.stock || 0,
        product_desc: prod?.description || '—',
        barcode: finalBarcode,
        last_movement_formatted: formatDate(item.last_movement_date),
        category_id: prod?.category_id || null
      };
    });

    if (kardexSearch) {
      const s = kardexSearch.toLowerCase();
      return result.filter(p =>
        p.product_name?.toLowerCase().includes(s) ||
        p.product_code?.toLowerCase().includes(s) ||
        p.barcode?.toLowerCase().includes(s) ||
        p.product_desc?.toLowerCase().includes(s)
      );
    }
    return result;
  }, [filteredKardex, products, kardexSearch]);

  const kardexRawMaterials = useMemo(() => {
    const grouped = new Map();
    for (const movement of filteredRawMaterialMovements) {
      const id = String(movement.raw_material_id || '');
      if (!id) continue;
      if (!grouped.has(id)) {
        grouped.set(id, {
          raw_material_id: id,
          product_name: movement.product_name,
          product_code: movement.product_code,
          barcode: movement.barcode,
          product_desc: movement.product_description,
          unit: movement.unit,
          current_stock: movement.current_stock,
          last_movement_date: movement.created_at
        });
      }
      const item = grouped.get(id);
      if (new Date(movement.created_at) > new Date(item.last_movement_date)) {
        item.last_movement_date = movement.created_at;
        item.current_stock = movement.current_stock;
      }
    }

    return Array.from(grouped.values()).map(item => {
      const material = rawMaterials.find(
        rawMaterial => String(rawMaterial.id) === item.raw_material_id
      );
      return {
        ...item,
        product_name: material?.name || item.product_name || '—',
        product_code: material?.code || item.product_code || '—',
        barcode: material?.barcode || item.barcode || '—',
        product_desc: material?.description || item.product_desc || '—',
        unit: material?.unit || item.unit || '—',
        stock: Number(material?.stock ?? item.current_stock ?? 0),
        last_movement_formatted: formatDate(item.last_movement_date)
      };
    });
  }, [filteredRawMaterialMovements, rawMaterials]);

  const hasRawMaterialMovements = rawMaterials.length > 0 || rawMaterialMovements.length > 0;
  const hasRawMaterialInventories = closedInventories.some(isRawMaterialInventory);

  const hasRawMaterialDataForTab = activeTab === 'inventories'
    ? hasRawMaterialInventories
    : hasRawMaterialMovements;

  useEffect(() => {
    if (
      (inventoryTypeFilter === 'all' && activeTab !== 'inventories') ||
      (inventoryTypeFilter === 'raw_materials' && !hasRawMaterialDataForTab)
    ) {
      setInventoryTypeFilter('products');
    }
  }, [activeTab, inventoryTypeFilter, hasRawMaterialDataForTab]);

  const typeFilterOptions = useMemo(() => [
    ...(activeTab === 'inventories'
      ? [{ value: 'all', label: 'Todos' }]
      : []),
    { value: 'products', label: 'Productos' },
    ...(hasRawMaterialDataForTab
      ? [{ value: 'raw_materials', label: 'Materias primas' }]
      : [])
  ], [activeTab, hasRawMaterialDataForTab]);

  const selectedKardexMovements = inventoryTypeFilter === 'raw_materials'
    ? filteredRawMaterialMovements
    : filteredKardex;
  const isRawMaterialKardex = inventoryTypeFilter === 'raw_materials';
  const kardexTypeLabel = isRawMaterialKardex ? 'materias primas' : 'productos';
  const kardexReportRows = useMemo(() => {
    return selectedKardexMovements.map(movement => {
      const item = isRawMaterialKardex
        ? rawMaterials.find(rawMaterial => String(rawMaterial.id) === String(movement.raw_material_id))
        : products.find(product => String(product.id) === String(movement.product_id));
      return {
        barcode: isRawMaterialKardex
          ? movement.product_code || item?.code || '—'
          : movement.barcode || item?.barcode || movement.product_code || '—',
        product_name: movement.product_name || item?.name || '—',
        category_name: isRawMaterialKardex
          ? movement.unit || item?.unit || '—'
          : categories.find(category => category.id === item?.category_id)?.name || '—',
        created_at: formatDate(movement.created_at),
        type: movement.type,
        quantity: Math.abs(Number(movement.quantity) || 0),
        unit_cost: Number(movement.unit_cost) || 0,
        notes: movement.notes || ''
      };
    });
  }, [selectedKardexMovements, isRawMaterialKardex, rawMaterials, products, categories]);

  // ─── Estadísticas ────────────────────────────────────────────────────
  const stats = useMemo(() => ({
    totalMovements: movements.length + rawMaterialMovements.length,
    totalInventories: closedInventories.length,
    totalProducts: products.length,
    totalRawMaterials: rawMaterials.length,
  }), [movements, rawMaterialMovements, closedInventories, products, rawMaterials]);

  // ─── Ver detalle de inventario ──────────────────────────────────────
  const viewInventoryDetail = useCallback(async (inventoryId) => {
    try {
      const res = await fetchWithAuth(
        `/inventory/closed/${inventoryId}?branch_id=${encodeURIComponent(branchFilter)}`
      );
      if (!res.ok) throw new Error('Error al cargar detalle');
      const data = await res.json();
      setInventoryItems(data.items || []);
      setSelectedInventory(data.inventory || {});
      setShowInventoryDetail(true);
    } catch (err) {
      setError(err.message);
    }
  }, [branchFilter]);

  // ─── 🔧 CORRECCIÓN: Ver kardex de producto (siempre usando todos los movimientos) ──
  const viewProductKardex = useCallback((kardexItem) => {
    // Filtramos todos los movimientos por product_id (comparando como string)
    const movs = movements.filter(m => String(m.product_id) === String(kardexItem.product_id));
    
    setSelectedProduct({
      id: kardexItem.product_id,
      name: kardexItem.product_name,
      barcode: kardexItem.barcode,
      stock: kardexItem.stock,
      category_id: kardexItem.category_id,
      inventory_type: 'product'
    });
    setProductMovements(movs);
    setShowProductMovements(true);
  }, [movements]);

  const viewRawMaterialKardex = useCallback((kardexItem) => {
    const movs = rawMaterialMovements.filter(
      movement => String(movement.raw_material_id) === String(kardexItem.raw_material_id)
    );
    setSelectedProduct({
      id: kardexItem.raw_material_id,
      name: kardexItem.product_name,
      barcode: kardexItem.product_code,
      stock: kardexItem.stock,
      unit: kardexItem.unit,
      inventory_type: 'raw_material'
    });
    setProductMovements(movs);
    setShowProductMovements(true);
  }, [rawMaterialMovements]);

  // ─── Generar nombre de archivo ──────────────────────────────────────
  const getFilename = useCallback((baseName = 'reporte') => {
    const period = dateRange;
    const { from: f, to: t } = getDateRangeFromPeriod(dateRange, customStartDate, customEndDate);
    if (!f || !t) return `${baseName}_${period}`;

    const formatShort = (dateStr) => {
      const parts = dateStr.split('-');
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    };

    if (period === 'day') return `${baseName}_${formatShort(f)}`;
    if (period === 'week') return `${baseName}_${formatShort(f)}--${formatShort(t)}`;
    if (period === 'month') {
      const [year, month] = f.split('-');
      const monthName = MONTHS[parseInt(month) - 1];
      return `${baseName}_${monthName}-${year}`;
    }
    if (period === 'quarter') {
      const [year, month] = f.split('-');
      const quarter = Math.floor((parseInt(month) - 1) / 3) + 1;
      return `${baseName}_Q${quarter}-${year}`;
    }
    if (period === 'year') {
      const [year] = f.split('-');
      return `${baseName}_${year}`;
    }
    if (period === 'custom') {
      return `${baseName}_${formatShort(f)}--${formatShort(t)}`;
    }
    return `${baseName}_${period}`;
  }, [dateRange, customStartDate, customEndDate]);

  // ─── Configuraciones de reportes memoizadas ──────────────────────────

  // Inventarios - Excel
  const excelConfigInventories = useMemo(() => {
    const periodText = dateOptions.find(o => o.value === dateRange)?.label || dateRange;
    const filename = getFilename('reporte_inventarios');
    const isRawMaterial = inventoryTypeFilter === 'raw_materials';
    const isAllInventoryTypes = inventoryTypeFilter === 'all';
    const inventoryTypeLabel = isAllInventoryTypes
      ? 'productos y materias primas'
      : isRawMaterial ? 'materias primas' : 'productos';

    const summaryColumns = [
      { label: 'ID', key: 'id', align: 'left', width: 13, formatter: (v) => String(v || '—') },
      { label: 'Inventario', key: 'name', align: 'left', width: 20, formatter: (v) => String(v || '—') },
      // ← CORREGIDO: eliminado el formatter porque ya aplicamos formatDate en las filas
      { label: 'Fecha cierre', key: 'closed_date', align: 'left', width: 20 },
      { label: 'Cerrado por', key: 'closed_by_name', align: 'left', width: 15, formatter: (v) => String(v || '—') },
      { label: 'T. items', key: 'total_items', align: 'right', width: 13, numFmt: '#,##0', formatter: (v) => String(Number(v || 0).toLocaleString()) },
      { label: 'Con diff.', key: 'items_with_difference', align: 'right', width: 8, numFmt: '#,##0', formatter: (v) => String(Number(v || 0).toLocaleString()) },
      { label: 'Pendientes', key: 'pending_items', align: 'right', width: 10, numFmt: '#,##0', formatter: (v) => String(Number(v || 0).toLocaleString()) }
    ];

    // ← CORREGIDO: aplicamos formatDate a la fecha
    const summaryRows = filteredInventoriesForTab.map(inv => ({
      id: inv.id,
      name: inv.name || '—',
      closed_date: formatDate(inv.closed_date),
      closed_by_name: inv.closed_by_name || '—',
      total_items: inv.total_items || 0,
      items_with_difference: inv.items_with_difference || 0,
      pending_items: inv.pending_items || 0
    }));

    const detailColumns = [
      { label: isRawMaterial ? 'Código' : isAllInventoryTypes ? 'Código / barras' : 'Cód. barras', key: isRawMaterial ? 'product_code' : isAllInventoryTypes ? 'item_code' : 'product_barcode', align: 'left', width: 13 },
      { label: isAllInventoryTypes ? 'Producto / Materia prima' : isRawMaterial ? 'Materia prima' : 'Producto', key: 'product_name', align: 'left', width: 20 },
      { label: isAllInventoryTypes ? 'Categoría / Unidad' : isRawMaterial ? 'Unidad' : 'Categoría', key: isAllInventoryTypes ? 'item_classification' : isRawMaterial ? 'unit' : 'category_name', align: 'left', width: 12 },
      { label: 'Stock sistema', key: 'system_stock', align: 'right', width: 15, numFmt: '#,##0' },
      { label: 'Stock contado', key: 'counted_stock', align: 'right', width: 13, numFmt: '#,##0' },
      {
        label: 'Diferencia',
        key: 'difference',
        align: 'right',
        width: 12,
        numFmt: '#,##0;[Red]-#,##0',
        formatter: (v) => String(Number(v || 0).toLocaleString())
      },
      { label: 'Estado', key: 'status', align: 'left', width: 10 }
    ];

    const statusMap = { adjusted: 'Ajustado', counted: 'Contado', pending: 'Pendiente' };

    const detailRows = [];
    filteredInventoriesForTab.forEach(inv => {
      const items = inventoryItemsMap[inv.id] || [];
      items.forEach(item => {
        detailRows.push({
          inventory_id: inv.id,
          name: inv.name || '—',
          // ← CORREGIDO: aplicamos formatDate a la fecha
          inventory_date: formatDate(inv.closed_date),
          closed_by_name: inv.closed_by_name || '—',
          product_name: item.product_name || '—',
          product_code: item.product_code || '—',
          product_barcode: item.product_barcode || '—',
          category_name: item.category_name || '—',
          unit: item.unit || '—',
          item_code: item.product_barcode || item.product_code || '—',
          item_classification: item.category_name || item.unit || '—',
          system_stock: item.system_stock || 0,
          counted_stock: item.counted_stock || 0,
          difference: item.difference || 0,
          status: statusMap[item.status] || item.status || 'Pendiente'
        });
      });
    });

    const kpis = [
      { label: 'Total items', value: filteredInventoriesForTab.reduce((sum, inv) => sum + (inv.total_items || 0), 0), formatter: (v) => String(v) },
      { label: 'Items con diferencias', value: filteredInventoriesForTab.reduce((sum, inv) => sum + (inv.items_with_difference || 0), 0), formatter: (v) => String(v) },
      { label: 'Items Pendientes', value: filteredInventoriesForTab.reduce((sum, inv) => sum + (inv.pending_items || 0), 0), formatter: (v) => String(v) },
    ];

    return {
      title: 'REPORTE DE INVENTARIO',
      subtitle: `Detalle de ${inventoryTypeLabel} contados`,
      period: `Período: ${periodText}`,
      filename,
      confidential: true,
      kpis,
      sections: [
        {
          title: 'RESUMEN DE INVENTARIO',
          columns: summaryColumns,
          rows: summaryRows,
          showTotals: true
        },
        {
          title: `DETALLE DE ${inventoryTypeLabel.toUpperCase()} CONTADOS`,
          columns: detailColumns,
          rows: detailRows,
          showTotals: false
        }
      ],
      observations: [
        `Reporte generado para el período ${periodText}.`,
        `Total de ${inventoryTypeLabel} contados: ${detailRows.length}.`,
        'Los pendientes son items con diferencia que aún no han sido ajustados.'
      ],
      chartRefs: [chartRef]
    };
  }, [filteredInventoriesForTab, inventoryItemsMap, dateRange, getFilename, dateOptions, inventoryTypeFilter]);

  // Inventarios - PDF
  const pdfConfigInventories = useMemo(() => {
    const periodText = dateOptions.find(o => o.value === dateRange)?.label || dateRange;
    const filename = getFilename('reporte_inventario');
    const isRawMaterial = inventoryTypeFilter === 'raw_materials';
    const isAllInventoryTypes = inventoryTypeFilter === 'all';
    const inventoryTypeLabel = isAllInventoryTypes
      ? 'productos y materias primas'
      : isRawMaterial ? 'materias primas' : 'productos';

    const summaryColumns = [
      { label: 'ID', key: 'id', align: 'center', width: 8, formatter: (v) => String(v || '—') },
      { label: 'Inventario', key: 'name', align: 'center', width: 20, formatter: (v) => String(v || '—') },
      { label: 'Fecha cierre', key: 'closed_date', align: 'center', width: 15, formatter: (v) => formatDate(v) },
      { label: 'Cerrado por', key: 'closed_by_name', align: 'center', width: 20, formatter: (v) => String(v || '—') },
      { label: 'Total items', key: 'total_items', align: 'center', width: 8, formatter: (v) => String(Number(v || 0).toLocaleString()) },
      { label: 'Items con diferencias.', key: 'items_with_difference', align: 'center', width: 10, formatter: (v) => String(Number(v || 0).toLocaleString()) },
    ];

    const summaryRows = filteredInventoriesForTab.map(inv => ({
      id: inv.id,
      name: inv.name || '—',
      closed_date: inv.closed_date,
      closed_by_name: inv.closed_by_name || '—',
      total_items: inv.total_items || 0,
      items_with_difference: inv.items_with_difference || 0,
      pending_items: inv.pending_items || 0
    }));

    const detailColumns = [
      { label: isRawMaterial ? 'Código' : isAllInventoryTypes ? 'Código / barras' : 'Cód. barras', key: isRawMaterial ? 'product_code' : isAllInventoryTypes ? 'item_code' : 'product_barcode', align: 'center', width: 12 },
      { label: isAllInventoryTypes ? 'Producto / Materia prima' : isRawMaterial ? 'Materia prima' : 'Producto', key: 'product_name', align: 'center', width: 18 },
      { label: isAllInventoryTypes ? 'Categoría / Unidad' : isRawMaterial ? 'Unidad' : 'Categoría', key: isAllInventoryTypes ? 'item_classification' : isRawMaterial ? 'unit' : 'category_name', align: 'center', width: 10 },
      { label: 'Sistema', key: 'system_stock', align: 'center', width: 6 },
      { label: 'Contado', key: 'counted_stock', align: 'center', width: 6 },
      { label: 'Diferencia', key: 'difference', align: 'center', width: 6 },
      { label: 'Estado', key: 'status', align: 'center', width: 8, formatter: (v) => {
          const map = { adjusted: 'Ajustado', counted: 'Contado', pending: 'Pendiente' };
          return map[v] || v;
        }
      }
    ];

    const detailRows = [];
    filteredInventoriesForTab.forEach(inv => {
      const items = inventoryItemsMap[inv.id] || [];
      items.forEach(item => {
        detailRows.push({
          inventory_id: inv.id,
          name: inv.name || '—',
          inventory_date: inv.closed_date,
          closed_by_name: inv.closed_by_name || '—',
          product_name: item.product_name || '—',
          product_code: item.product_code || '—',
          product_barcode: item.product_barcode || '—',
          category_name: item.category_name || '—',
          unit: item.unit || '—',
          item_code: item.product_barcode || item.product_code || '—',
          item_classification: item.category_name || item.unit || '—',
          system_stock: item.system_stock || 0,
          counted_stock: item.counted_stock || 0,
          difference: item.difference || 0,
          status: item.status || 'pending'
        });
      });
    });

    const kpis = [
      { label: 'Total items', value: filteredInventoriesForTab.reduce((sum, inv) => sum + (inv.total_items || 0), 0), formatter: (v) => String(v) },
      { label: 'Items con diferencias.', value: filteredInventoriesForTab.reduce((sum, inv) => sum + (inv.items_with_difference || 0), 0), formatter: (v) => String(v) },
      { label: 'Pendientes', value: filteredInventoriesForTab.reduce((sum, inv) => sum + (inv.pending_items || 0), 0), formatter: (v) => String(v) },
    ];

    return {
      title: 'REPORTE DE INVENTARIO',
      subtitle: `Detalle de ${inventoryTypeLabel} contados`,
      period: `Período: ${periodText}`,
      filename,
      confidential: true,
      landscape: false,
      kpis,
      sections: [
        {
          title: 'RESUMEN DE INVENTARIO',
          columns: summaryColumns,
          rows: summaryRows,
          showTotals: true
        },
        {
          title: `DETALLE DE ${inventoryTypeLabel.toUpperCase()} CONTADOS`,
          columns: detailColumns,
          rows: detailRows,
          showTotals: false
        }
      ],
      observations: [
        `Reporte generado para el período ${periodText}.`,
        `Total de inventarios: ${filteredInventoriesForTab.length}.`,
        `Total de ${inventoryTypeLabel} contados: ${detailRows.length}.`,
        'Los pendientes son items con diferencia que aún no han sido ajustados.'
      ],
      chartRefs: [chartRef]
    };
  }, [filteredInventoriesForTab, inventoryItemsMap, dateRange, getFilename, dateOptions, inventoryTypeFilter]);

  // Kardex - Excel
  const excelConfigKardex = useMemo(() => {
    const periodText = dateOptions.find(o => o.value === dateRange)?.label || dateRange;
    const filename = getFilename('reporte_kardex');

    const columns = [
      { label: isRawMaterialKardex ? 'Código' : 'Cód. barra', key: 'barcode', align: 'center', width: 13, formatter: (v) => String(v || '—') },
      { label: isRawMaterialKardex ? 'Materia prima' : 'Producto', key: 'product_name', align: 'center', width: 20, formatter: (v) => String(v || '—') },
      { label: isRawMaterialKardex ? 'Unidad' : 'Categoría', key: 'category_name', align: 'center', width: 10, formatter: (v) => String(v || '—') },
      // ← CORREGIDO: la columna ya recibe el valor formateado en rows, no necesita formatter
      { label: 'F. movimiento', key: 'created_at', align: 'center', width: 20 },
      { label: 'Tipo', key: 'type', align: 'center', width: 10, formatter: formatMovementType },
      { label: 'Cant.', key: 'quantity', align: 'center', width: 8, numFmt: '#,##0', formatter: (v) => String(Number(v || 0).toLocaleString()) },
      { label: 'Notas', key: 'notes', align: 'left', width: 75, formatter: (v) => String(v || '—') }
    ];

    const rows = kardexReportRows;

    const kpis = [
      { label: 'T. movimientos', value: selectedKardexMovements.length, formatter: (v) => String(v) },
      { label: `T. ${kardexTypeLabel}`, value: new Set(selectedKardexMovements.map(m => isRawMaterialKardex ? m.raw_material_id : m.product_id)).size, formatter: (v) => String(v) },
      { label: 'T. Entradas', value: selectedKardexMovements.filter(m => m.type === 'entrada').length, formatter: (v) => String(v) },
      { label: 'T. Salidas', value: selectedKardexMovements.filter(m => m.type === 'salida' || m.type === 'venta').length, formatter: (v) => String(v) },
    ];

    return {
      title: 'REPORTE DE KARDEX',
      subtitle: `Movimientos de inventario por ${kardexTypeLabel}`,
      period: `Período: ${periodText}`,
      filename,
      confidential: true,
      kpis,
      sections: [{ title: 'DETALLE DE MOVIMIENTOS', columns, rows, showTotals: true }],
      observations: [
        `Reporte generado para el período ${periodText}.`,
        `Total de registros: ${rows.length}.`,
        'Las cifras están expresadas en dólares americanos (USD).'
      ],
      chartRefs: [chartRef]
    };
  }, [kardexReportRows, selectedKardexMovements, isRawMaterialKardex, kardexTypeLabel, dateRange, getFilename, dateOptions]);

  // Kardex - PDF
  const pdfConfigKardex = useMemo(() => {
    const periodText = dateOptions.find(o => o.value === dateRange)?.label || dateRange;
    const filename = getFilename('reporte_kardex');

    const columns = [
      { label: isRawMaterialKardex ? 'Código' : 'Cód. barra', key: 'barcode', align: 'center', width: 12 },
      { label: isRawMaterialKardex ? 'Materia prima' : 'Producto', key: 'product_name', align: 'center', width: 18 },
      { label: isRawMaterialKardex ? 'Unidad' : 'Categoría', key: 'category_name', align: 'center', width: 8 },
      { label: 'Fecha', key: 'created_at', align: 'center', width: 15, formatter: (v) => formatDate(v) },
      { label: 'Tipo', key: 'type', align: 'center', width: 8, formatter: formatMovementType },
      { label: 'Cant.', key: 'quantity', align: 'center', width: 6, formatter: (v) => String(Number(v || 0).toLocaleString()) },
      { label: 'C. unit.', key: 'unit_cost', align: 'center', width: 6, formatter: (v) => Number(v || 0) > 0 ? `$${Number(v).toFixed(2)}` : '—' },
      { label: 'Notas', key: 'notes', align: 'left', width: 40 }
    ];

    const rows = kardexReportRows;

    const kpis = [
      { label: 'Total movimientos', value: selectedKardexMovements.length, formatter: (v) => String(v) },
      { label: `${kardexTypeLabel} distintos`, value: new Set(selectedKardexMovements.map(m => isRawMaterialKardex ? m.raw_material_id : m.product_id)).size, formatter: (v) => String(v) },
      { label: 'Entradas', value: selectedKardexMovements.filter(m => m.type === 'entrada').length, formatter: (v) => String(v) },
      { label: 'Salidas', value: selectedKardexMovements.filter(m => m.type === 'salida' || m.type === 'venta').length, formatter: (v) => String(v) },
    ];

    return {
      title: 'REPORTE DE KARDEX',
      subtitle: `Movimientos de inventario por ${kardexTypeLabel}`,
      period: `Período: ${periodText}`,
      filename,
      confidential: true,
      landscape: true,
      kpis,
      sections: [{ title: 'DETALLE DE MOVIMIENTOS', columns, rows, showTotals: true }],
      observations: [
        `Reporte generado para el período ${periodText}.`,
        `Total de registros: ${rows.length}.`,
        'Las cifras están expresadas en dólares americanos (USD).'
      ],
      chartRefs: [chartRef]
    };
  }, [kardexReportRows, selectedKardexMovements, isRawMaterialKardex, kardexTypeLabel, dateRange, getFilename, dateOptions]);

  // ─── Refresh button ────────────────────────────────────────────────────
  const refreshButton = useMemo(
    () => (
      <button
        onClick={handleRefresh}
        className="dashboard-refresh-btn-header"
        disabled={refreshing}
        title="Actualizar datos"
      >
        <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
        <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
      </button>
    ),
    [handleRefresh, refreshing]
  );

  // ─── Columnas para inventarios ──────────────────────────────────────
  const inventoryColumns = useMemo(() => [
    {
      accessor: 'name',
      label: 'Inventario',
      render: (item) => <span>{item.name || '—'}</span>
    },
    {
      accessor: 'closed_date',
      label: 'Fecha cierre',
      render: (item) => <span>{formatDate(item.closed_date)}</span>
    },
    {
      accessor: 'closed_by_name',
      label: 'Cerrado por',
      render: (item) => <span>{item.closed_by_name || '—'}</span>
    },
    {
      accessor: 'total_items',
      label: 'Total items',
      align: 'center',
      render: (item) => <span>{item.total_items || 0}</span>
    },
    {
      accessor: 'items_with_difference',
      label: 'Items con diff.',
      align: 'center',
      render: (item) => (
        <span style={{ color: item.items_with_difference > 0 ? '#f59e0b' : '#22c55e' }}>
          {item.items_with_difference || 0}
        </span>
      )
    },
    {
      accessor: 'pending_items',
      label: 'Pendientes',
      align: 'center',
      render: (item) => (
        <span style={{ color: item.pending_items > 0 ? '#ef4444' : '#22c55e' }}>
          {item.pending_items || 0}
        </span>
      )
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <button className="btn-icon" onClick={() => viewInventoryDetail(item.id)} title="Ver detalle">
          <FiEye size={16} />
        </button>
      )
    }
  ], [viewInventoryDetail]);

  // ─── Columnas para kardex ──────────────────────────────────────────
  const kardexColumns = useMemo(() => [
    {
      accessor: 'barcode',
      label: 'Cód. barras',
      render: (item) => <span>{item.barcode || '—'}</span>
    },
    {
      accessor: 'product_name',
      label: 'Producto',
      render: (item) => <span style={{ fontWeight: 500 }}>{item.product_name || '—'}</span>
    },
    {
      accessor: 'last_movement_formatted',
      label: 'Último movimiento',
      render: (item) => <span>{item.last_movement_formatted || '—'}</span>
    },
    {
      accessor: 'stock',
      label: 'Stock actual',
      align: 'center',
      render: (item) => <span>{item.stock || 0}</span>
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <button className="btn-icon" onClick={() => viewProductKardex(item)} title="Ver kardex">
          <FiEye size={16} />
        </button>
      )
    }
  ], [viewProductKardex]);

  const rawMaterialKardexColumns = useMemo(() => [
    {
      accessor: 'product_code',
      label: 'Código',
      render: (item) => <span>{item.product_code || '—'}</span>
    },
    {
      accessor: 'product_name',
      label: 'Materia prima',
      render: (item) => <span style={{ fontWeight: 500 }}>{item.product_name || '—'}</span>
    },
    {
      accessor: 'unit',
      label: 'Unidad',
      render: (item) => <span>{item.unit || '—'}</span>
    },
    {
      accessor: 'last_movement_formatted',
      label: 'Último movimiento',
      render: (item) => <span>{item.last_movement_formatted || '—'}</span>
    },
    {
      accessor: 'stock',
      label: 'Stock actual',
      align: 'center',
      render: (item) => <span>{item.stock || 0}</span>
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <button className="btn-icon" onClick={() => viewRawMaterialKardex(item)} title="Ver kardex">
          <FiEye size={16} />
        </button>
      )
    }
  ], [viewRawMaterialKardex]);

  // ─── Toolbar ──────────────────────────────────────────────────────────
  const toolbar = (
    <div className="reports-inventory-toolbar">
      <div className="reports-inventory-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">
          {activeTab === 'inventories' ? 'Buscar inventarios' : 'Buscar movimientos'}
        </span>
        <Input
          type="text"
          value={activeTab === 'inventories' ? inventorySearch : kardexSearch}
          onChange={activeTab === 'inventories' ? setInventorySearch : setKardexSearch}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="reports-inventory-search"
          aria-label={activeTab === 'inventories' ? 'Buscar inventarios' : 'Buscar movimientos'}
          placeholder={activeTab === 'inventories'
            ? 'Buscar inventario...'
            : inventoryTypeFilter === 'raw_materials'
              ? 'Buscar materia prima o movimiento...'
              : 'Buscar producto o movimiento...'}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <OwnerBusinessFilter
        filter={ownerBusinessFilter}
        comboboxClassName="reports-inventory-filter"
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
          className="reports-inventory-filter"
        />
      </div>
      <div className="filter-toolbar-control">
        <span className="filter-toolbar-control-label">Tipo</span>
        <CustomCombobox
          forceDropup={false}
          options={typeFilterOptions}
          value={inventoryTypeFilter}
          onChange={setInventoryTypeFilter}
          placeholder="Tipo de inventario"
          ariaLabel="Tipo de inventario"
          size="sm"
          className="reports-inventory-filter"
        />
      </div>
      {activeTab === 'kardex' && inventoryTypeFilter === 'products' && (
        <div className="filter-toolbar-control">
          <span className="filter-toolbar-control-label">Categoría</span>
          <CustomCombobox forceDropup={false}
            options={categoryOptions}
            value={kardexCategoryFilter || ''}
            onChange={(val) => setKardexCategoryFilter(val || null)}
            placeholder="Todas las categorías"
            ariaLabel="Categoría"
            filterable={true}
            size="sm"
            className="reports-inventory-filter"
          />
        </div>
      )}
      <div className="report-dropdown filter-toolbar-control">
        <span className="filter-toolbar-control-label">Fecha</span>
        <button onClick={() => setShowDateDropdown(!showDateDropdown)} className="report-date-btn">
          <FiCalendar size={16} />
          {dateOptions.find(o => o.value === dateRange)?.label || 'Todas las fechas'}
          <FiChevronDown size={14} />
        </button>
        {showDateDropdown && (
          <div className="report-dropdown-menu">
            {dateOptions.map(option => (
              <button
                key={option.value}
                onClick={() => {
                  if (option.value === 'custom') {
                    setShowCustomDate(true);
                  } else {
                    setDateRange(option.value);
                    setCustomStartDate('');
                    setCustomEndDate('');
                  }
                  setShowDateDropdown(false);
                }}
                className={dateRange === option.value ? 'active' : ''}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <ButtonGroup>
        {activeTab === 'inventories' && (
          <>
            <ReportExcelButton config={excelConfigInventories} />
            <ReportPdfButton customConfig={pdfConfigInventories} dateRange={{ from, to }} groupBy={null} />
          </>
        )}
        {activeTab === 'kardex' && (
          <>
            <ReportExcelButton config={excelConfigKardex} />
            <ReportPdfButton customConfig={pdfConfigKardex} dateRange={{ from, to }} groupBy={null} />
          </>
        )}
      </ButtonGroup>
    </div>
  );

  // ─── Render ──────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Reportes de inventario"
      subtitle="Kardex e inventarios realizados"
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton kpiCount={rawMaterials.length > 0 ? 4 : 3} variant="table" />}
      showLoadingContentOnRefresh={Boolean(ownerBusinessFilter)}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="reports-inventory-container">

        {error && (
          <div className="alert alert-error">
            <FiAlertCircle size={16} /> {error}
          </div>
        )}

        <section
          className={`rd-kpi-strip${stats.totalRawMaterials === 0 ? ' rd-kpi-strip-3' : ''}`}
          aria-label="Resumen de inventario"
        >
          <div className="rd-kpi">
            <div className="rd-kpi-label">Movimientos totales</div>
            <div className="rd-kpi-value">{fmtNumber(stats.totalMovements)}</div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Inventarios totales</div>
            <div className="rd-kpi-value">{fmtNumber(stats.totalInventories)}</div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Productos</div>
            <div className="rd-kpi-value">{fmtNumber(stats.totalProducts)}</div>
          </div>
          {stats.totalRawMaterials > 0 && (
            <div className="rd-kpi">
              <div className="rd-kpi-label">Materias primas</div>
              <div className="rd-kpi-value">{fmtNumber(stats.totalRawMaterials)}</div>
            </div>
          )}
        </section>

        <SectionTabs
          items={[
            { id: 'kardex', label: <><FiEye size={16} /> Kardex</> },
            { id: 'inventories', label: <><FiPackage size={16} /> Inventarios realizados</> }
          ]}
          activeKey={activeTab}
          onChange={setActiveTab}
          ariaLabel="Tipo de reporte de inventario"
          idPrefix="inventory-report-sections"
          className="inventory-tabs"
        />

        <div className="inventory-table-container">
          {activeTab === 'inventories' && (
            <Table
              className="reports-inventory-table"
              data={filteredInventoriesForTab}
              columns={inventoryColumns}
              keyField="id"
              title="Inventarios realizados"
              subtitle={`${filteredInventoriesForTab.length} ${filteredInventoriesForTab.length === 1 ? 'inventario' : 'inventarios'}${inventoryTypeFilter === 'all' ? '' : ` de ${inventoryTypeFilter === 'raw_materials' ? 'materias primas' : 'productos'}`}`}
              toolbar={toolbar}
              searchable={false}
              pagination={true}
              itemsPerPage={10}
              itemsPerPageOptions={[10, 15, 30]}
              loading={loading}
              emptyMessage={`No hay inventarios cerrados${inventoryTypeFilter === 'all' ? '' : ` de ${inventoryTypeFilter === 'raw_materials' ? 'materias primas' : 'productos'}`} en este período.`}
              striped={true}
              hoverable={true}
              bordered={false}
              compact={true}
            />
          )}

          {activeTab === 'kardex' && (
            <Table
              className="reports-inventory-table"
              data={isRawMaterialKardex ? kardexRawMaterials : kardexProducts}
              columns={isRawMaterialKardex ? rawMaterialKardexColumns : kardexColumns}
              keyField={isRawMaterialKardex ? 'raw_material_id' : 'product_id'}
              title={`Kardex de ${kardexTypeLabel}`}
              subtitle={`${isRawMaterialKardex ? kardexRawMaterials.length : kardexProducts.length} ${kardexTypeLabel} con movimientos`}
              toolbar={toolbar}
              searchable={false}
              pagination={true}
              itemsPerPage={15}
              itemsPerPageOptions={[10, 15, 30, 50]}
              loading={loading}
              emptyMessage={`No hay movimientos de ${kardexTypeLabel} en este período.`}
              striped={true}
              hoverable={true}
              bordered={false}
              compact={true}
            />
          )}
        </div>

        {/* Modal de detalle de inventario */}
        <Modal
          closeOnOverlayClick={false}
          isOpen={showInventoryDetail}
          onClose={() => setShowInventoryDetail(false)}
          title={`Detalle de inventario #${String(selectedInventory?.id || '').slice(0, 8)}`}
          size="full"
        >
          <div className="inventory-detail-body">
            <div className="inventory-detail-info">
              <div><strong>Inventario:</strong> {selectedInventory?.name || '—'}</div>
              <div><strong>Fecha cierre:</strong> {formatDate(selectedInventory?.closed_date)}</div>
              <div><strong>Cerrado por:</strong> {selectedInventory?.closed_by_name || '—'}</div>
              <div><strong>Total items:</strong> {selectedInventory?.total_items || 0}</div>
              <div><strong>Items con diferencia:</strong> {inventoryItems.filter(i => isReportDifference(i.difference)).length}</div>
            </div>
            <Table
              data={inventoryItems}
              columns={isRawMaterialInventory(selectedInventory) ? [
                { accessor: 'product_code', label: 'Código', render: (i) => <span>{i.product_code || '—'}</span> },
                { accessor: 'product_name', label: 'Materia prima', render: (i) => <span>{i.product_name || '—'}</span> },
                { accessor: 'unit', label: 'Unidad', render: (i) => <span>{i.unit || '—'}</span> },
                { accessor: 'system_stock', label: 'Cant. Sistema', align: 'right', render: (i) => <span>{i.system_stock}</span> },
                { accessor: 'counted_stock', label: 'Cant. Contado', align: 'right', render: (i) => <span>{i.counted_stock}</span> },
                { accessor: 'difference', label: 'Diferencia', align: 'right', render: (i) => <span style={{ color: reportDifferenceColor(i.difference) }}>{i.difference > 0 ? '+' : ''}{i.difference}</span> },
                { accessor: 'status', label: 'Estado', render: (i) => <span>{i.status === 'adjusted' ? '✅ Ajustado' : i.status === 'counted' ? 'Contado' : 'Pendiente'}</span> },
              ] : [
                { accessor: 'product_barcode', label: 'Cód. barras', render: (i) => <span>{i.product_barcode || '—'}</span> },
                { accessor: 'product_name', label: 'Producto', render: (i) => <span>{i.product_name}</span> },
                { accessor: 'category_name', label: 'Categoría', render: (i) => <span>{i.category_name || '—'}</span> },
                { accessor: 'system_stock', label: 'Cant. Sistema', align: 'right', render: (i) => <span>{i.system_stock}</span> },
                { accessor: 'counted_stock', label: 'Cant. Contado', align: 'right', render: (i) => <span>{i.counted_stock}</span> },
                { accessor: 'difference', label: 'Diferencia', align: 'right', render: (i) => <span style={{ color: reportDifferenceColor(i.difference) }}>{i.difference > 0 ? '+' : ''}{i.difference}</span> },
                { accessor: 'status', label: 'Estado', render: (i) => <span>{i.status === 'adjusted' ? '✅ Ajustado' : i.status === 'counted' ? 'Contado' : 'Pendiente'}</span> },
              ]}
              keyField="id"
              pagination={false}
              striped={true}
              hoverable={true}
              bordered={false}
              compact={true}
            />
          </div>
        </Modal>

        {/* Modal de kardex de producto */}
        <Modal
          closeOnOverlayClick={false}
          isOpen={showProductMovements}
          onClose={() => setShowProductMovements(false)}
          title={`Kardex - ${selectedProduct?.name || 'Producto'}`}
          size="xl"
          className="reports-inventory-kardex-modal"
        >
          <div className="product-kardex-body">
            <div className="product-kardex-info">
              <div><strong>{selectedProduct?.inventory_type === 'raw_material' ? 'Código:' : 'Cód. barra:'}</strong> {selectedProduct?.barcode || '—'}</div>
              {selectedProduct?.inventory_type === 'raw_material'
                ? <div><strong>Unidad:</strong> {selectedProduct?.unit || '—'}</div>
                : <div><strong>Categoría:</strong> {selectedProduct?.category_id ? categories.find(c => c.id === selectedProduct.category_id)?.name || '—' : '—'}</div>}
              <div><strong>Stock actual:</strong> {selectedProduct?.stock || 0}</div>
              <div><strong>Total movimientos:</strong> {productMovements.length}</div>
            </div>
            <Table
              data={productMovements}
              columns={[
                { accessor: 'created_at', label: 'Fecha', render: (i) => <span>{formatDate(i.created_at)}</span> },
                { accessor: 'type', label: 'Tipo', render: (i) => <span>{formatMovementType(i.type)}</span> },
                { accessor: 'quantity', label: 'Cantidad', align: 'right', render: (i) => <span>{Math.abs(Number(i.quantity) || 0).toLocaleString()}</span> },
                { accessor: 'unit_cost', label: 'Costo unit.', align: 'right', render: (i) => <span>{i.unit_cost ? fmtCurrency(i.unit_cost) : '—'}</span> },
                { accessor: 'notes', label: 'Notas', render: (i) => <span>{i.notes || '—'}</span> },
              ]}
              searchFields={[
                'product_name',
                'product_code',
                'barcode',
                'type',
                'notes',
                'quantity',
                'unit_cost',
                'created_at'
              ]}
              searchPlaceholder="Buscar movimiento..."
              keyField="id"
              pagination={true}
              itemsPerPage={15}
              striped={true}
              hoverable={true}
              bordered={false}
              compact={true}
            />
          </div>
        </Modal>

        {/* Modal de fechas personalizadas */}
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
      </div>
    </PageTemplate>
  );
}