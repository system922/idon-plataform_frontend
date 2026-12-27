import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAlert } from '../../components/ConfirmContext';
import {
  FiRefreshCw, FiDollarSign, FiSave, FiX, FiPlus,
  FiAlertCircle, FiPackage, FiUser, FiTrendingUp, FiTrendingDown,
  FiBarChart2, FiShoppingBag, FiSearch
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import ReportLoadingSkeleton from '../../components/General/ReportLoadingSkeleton';
import ReportPdfButton from '../../components/ReportPdfGenerator';
import ReportExcelButton from '../../components/ReportExcelGenerator';
import { fetchWithAuth } from '../../config/api';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import SectionTabs from '../../components/General/SectionTabs';
import { useSession } from '../../context/SessionContext';
import { formatCurrency, toNumber } from '../../utils/productUtils';
import '../../styles/General/Components/FilterToolbarLabels.css';

const fmtCurrency = value => formatCurrency(toNumber(value));

function formatReportDate(value) {
  if (!value) return '—';
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('es-EC', {
      timeZone: 'America/Guayaquil',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
}

function SupplierPriceModal({ item, itemType, suppliers, itemOptions, onClose, onSave, saving }) {
  const isEditing = Boolean(item && !item.isNew);
  const [supplierId, setSupplierId] = useState(item?.supplier_id || '');
  const [productId, setProductId] = useState(item?.product_id || '');
  const [unitCost, setUnitCost] = useState(String(item?.last_unit_cost ?? ''));
  const [error, setError] = useState('');

  const handleSubmit = () => {
    const parsedCost = Number(unitCost);
    if (unitCost === '') {
      setError('Ingresa el precio de compra');
      return;
    }
    if (!supplierId || !productId) {
      setError('Selecciona un proveedor y un producto');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setError('Ingresa un precio válido mayor o igual a 0');
      return;
    }
    onSave({
      supplier_id: supplierId,
      product_id: productId,
      product_type: itemType,
      unit_cost: parsedCost
    });
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={isEditing ? 'Actualizar precio del proveedor' : 'Registrar precio del proveedor'}
      size="sm"
      footer={
        <>
          {error && (
            <div style={{ color: 'var(--danger)', marginBottom: '12px', fontSize: '13px' }}>
              <FiAlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
              {error}
            </div>
          )}
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="md"
              icon={<FiX size={14} />}
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="md"
              icon={<FiSave size={14} />}
              onClick={handleSubmit}
              disabled={saving}
              loading={saving}
            >
              {saving ? 'Guardando...' : 'Guardar precio'}
            </IconTextButton>
          </ButtonGroup>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="form-group">
          <label>Proveedor *</label>
          <CustomCombobox forceDropup={false}
            options={suppliers
              .filter(supplier => supplier.is_active !== false)
              .map(supplier => ({ value: supplier.id, label: supplier.name }))}
            value={supplierId}
            onChange={setSupplierId}
            placeholder="Seleccionar proveedor..."
            filterable
            size="md"
            disabled={isEditing}
          />
        </div>
        <div className="form-group">
          <label>{itemType === 'COMMERCIAL' ? 'Producto' : 'Materia prima'} *</label>
          <CustomCombobox forceDropup={false}
            options={itemOptions}
            value={productId}
            onChange={setProductId}
            placeholder={`Seleccionar ${itemType === 'COMMERCIAL' ? 'producto' : 'materia prima'}...`}
            filterable
            size="md"
            disabled={isEditing}
          />
        </div>
        <div className="form-group">
          <label>Precio de compra / unidad *</label>
          <Input
            type="number"
            value={unitCost}
            onChange={(value) => {
              setUnitCost(value);
              setError('');
            }}
            size="md"
            step="0.01"
            min="0"
            autoFocus
            icon={<FiDollarSign size={14} />}
          />
        </div>
      </div>
    </Modal>
  );
}

// ─── Página principal ──────────────────────────────────────────────────────
export default function SupplierPriceHistoryPage() {
  const alert = useAlert();
  const { user } = useSession();

  const [history, setHistory] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('products'); // 'products' | 'raw_materials'

  // Modal para registrar o actualizar el precio de compra de un proveedor.
  const [editModal, setEditModal] = useState(null);
  const [saving, setSaving] = useState(false);

  // ── Carga de datos ──────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [productsRes, rawRes, suppliersRes, catalogRes, rawMaterialsRes] = await Promise.all([
        fetchWithAuth('/suppliers/product-history'),
        fetchWithAuth('/suppliers/raw-material-history'),
        fetchWithAuth('/suppliers'),
        fetchWithAuth('/products'),
        fetchWithAuth('/raw-materials')
      ]);
      const responses = [
        [productsRes, 'historial de productos'],
        [rawRes, 'historial de materias primas'],
        [suppliersRes, 'proveedores'],
        [catalogRes, 'catálogo de productos'],
        [rawMaterialsRes, 'catálogo de materias primas']
      ];
      for (const [response, label] of responses) {
        if (!response.ok) {
          const responseData = await response.json().catch(() => ({}));
          throw new Error(responseData.error || `Error al cargar ${label}`);
        }
      }
      const [productsData, rawData, suppliersData, catalogData, rawCatalogData] = await Promise.all(
        responses.map(([response]) => response.json())
      );

      // Combinar con tipo
      const combined = [
        ...(Array.isArray(productsData) ? productsData.map(p => ({ ...p, item_type: 'COMMERCIAL' })) : []),
        ...(Array.isArray(rawData) ? rawData.map(r => ({ ...r, item_type: 'MANUFACTURED' })) : [])
      ];

      setHistory(combined);
      setSuppliers(Array.isArray(suppliersData) ? suppliersData : []);
      setProducts(Array.isArray(catalogData) ? catalogData : []);
      setRawMaterials(Array.isArray(rawCatalogData) ? rawCatalogData : []);

    } catch (err) {
      console.error('Error cargando datos:', err);
      setError(err.message || 'Error al cargar los datos');
      setHistory([]);
      setSuppliers([]);
      setProducts([]);
      setRawMaterials([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleSaveSupplierPrice = async (data) => {
    setSaving(true);
    try {
      const res = await fetchWithAuth('/suppliers/prices', {
        method: 'PUT',
        body: JSON.stringify(data)
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Error al guardar el precio del proveedor');
      }

      setSaving(false);
      await alert.success(`Precio del proveedor guardado: ${formatCurrency(data.unit_cost)}`);
      await loadData();
      setEditModal(null);
    } catch (err) {
      await alert.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  // ── Filtrar datos ──────────────────────────────────────────────────────
  const filteredData = useMemo(() => {
    let result = history;

    // Filtrar por tipo de item (tab activa)
    if (activeTab === 'products') {
      result = result.filter(item => item.item_type === 'COMMERCIAL');
    } else if (activeTab === 'raw_materials') {
      result = result.filter(item => item.item_type === 'MANUFACTURED');
    }

    // Filtro por búsqueda
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(item =>
        (item.supplier_name?.toLowerCase() || '').includes(term) ||
        (item.product_name?.toLowerCase() || '').includes(term) ||
        (item.product_code?.toLowerCase() || '').includes(term)
      );
    }

    // Filtro por proveedor
    if (supplierFilter !== 'all') {
      result = result.filter(item => item.supplier_id === supplierFilter);
    }

    // Ordenar por total_orders descendente
    result = [...result].sort((a, b) => (b.total_orders || 0) - (a.total_orders || 0));

    return result;
  }, [history, searchTerm, supplierFilter, activeTab]);

  const filteredProducts = useMemo(
    () => filteredData.filter(item => item.item_type === 'COMMERCIAL'),
    [filteredData]
  );
  const filteredRawMaterials = useMemo(
    () => filteredData.filter(item => item.item_type === 'MANUFACTURED'),
    [filteredData]
  );
  const resolvedRange = useMemo(() => ({ from: null, to: null }), []);
  const periodSpanish = useMemo(() => 'Todas las fechas', []);

  const sortedProducts = useMemo(() => filteredProducts
    .map(item => {
      const cost = toNumber(item.last_unit_cost);
      const salePrice = item.current_sale_price == null
        ? null
        : toNumber(item.current_sale_price);
      return {
        supplier_id: item.supplier_id,
        supplier_name: item.supplier_name || '—',
        product_name: item.product_name || '—',
        product_code: item.product_code || '—',
        last_cost: cost,
        sale_price: salePrice ?? 0,
        profitability_pct: salePrice == null || cost <= 0
          ? 0
          : ((salePrice - cost) / cost) * 100,
        profitability_amount: salePrice == null ? 0 : salePrice - cost,
        orders_count: toNumber(item.total_orders),
        updated_at: item.last_order_date || item.updated_at || '',
      };
    })
    .sort((a, b) => (
      a.supplier_name.localeCompare(b.supplier_name, 'es')
      || a.product_name.localeCompare(b.product_name, 'es')
    )), [filteredProducts]);

  const sortedRawMaterials = useMemo(() => filteredRawMaterials
    .map(item => ({
      supplier_id: item.supplier_id,
      supplier_name: item.supplier_name || '—',
      material_name: item.material_name || item.product_name || '—',
      material_code: item.material_code || item.product_code || '—',
      orders_count: toNumber(item.total_orders),
      updated_at: item.last_order_date || item.updated_at || '',
    }))
    .sort((a, b) => (
      a.supplier_name.localeCompare(b.supplier_name, 'es')
      || a.material_name.localeCompare(b.material_name, 'es')
    )), [filteredRawMaterials]);

  const sortedRows = activeTab === 'products' ? sortedProducts : sortedRawMaterials;
  const activeFilteredRows = activeTab === 'products' ? filteredProducts : filteredRawMaterials;

  const totals = useMemo(() => {
    const suppliersWithOrders = new Set(activeFilteredRows
      .map(item => item.supplier_id ?? item.supplier_name)
      .filter(value => value != null && String(value).trim() !== '')
      .map(String));
    const productRows = activeTab === 'products' ? activeFilteredRows : [];
    const rowsWithSalePrice = productRows.filter(item => item.current_sale_price != null);

    return {
      totalRegistros: activeFilteredRows.length,
      totalProveedores: suppliersWithOrders.size,
      totalOrdenes: activeFilteredRows.reduce(
        (sum, item) => sum + toNumber(item.total_orders),
        0
      ),
      costoPromedio: productRows.length
        ? productRows.reduce((sum, item) => sum + toNumber(item.last_unit_cost), 0) / productRows.length
        : 0,
      precioPromedio: rowsWithSalePrice.length
        ? rowsWithSalePrice.reduce((sum, item) => sum + toNumber(item.current_sale_price), 0) / rowsWithSalePrice.length
        : 0,
      rentabilidadPromedio: rowsWithSalePrice.length
        ? rowsWithSalePrice.reduce((sum, item) => {
          const cost = toNumber(item.last_unit_cost);
          const margin = cost > 0
            ? ((toNumber(item.current_sale_price) - cost) / cost) * 100
            : 0;
          return sum + margin;
        }, 0) / rowsWithSalePrice.length
        : 0,
    };
  }, [activeFilteredRows, activeTab]);

  const productColumns = useMemo(() => [
    { label: 'Proveedor', key: 'supplier_name', align: 'left', width: 28 },
    { label: 'Producto', key: 'product_name', align: 'left', width: 28 },
    { label: 'Código', key: 'product_code', align: 'left', width: 14 },
    { label: 'Último costo', key: 'last_cost', align: 'right', width: 14, numFmt: '"$"#,##0.00' },
    { label: 'Precio venta actual', key: 'sale_price', align: 'right', width: 16, numFmt: '"$"#,##0.00' },
    { label: 'Rentabilidad %', key: 'profitability_pct', align: 'right', width: 14, numFmt: '0.0"%"' },
    { label: 'Rentabilidad ($)', key: 'profitability_amount', align: 'right', width: 14, numFmt: '"$"#,##0.00' },
    { label: 'Órdenes', key: 'orders_count', align: 'right', width: 10, numFmt: '#,##0', total: true },
    { label: 'Actualizado', key: 'updated_at', align: 'center', width: 14, formatter: formatReportDate },
  ], []);

  const rawMaterialColumns = useMemo(() => [
    { label: 'Proveedor', key: 'supplier_name', align: 'left', width: 28 },
    { label: 'Materia prima', key: 'material_name', align: 'left', width: 28 },
    { label: 'Código', key: 'material_code', align: 'left', width: 14 },
    { label: 'Órdenes', key: 'orders_count', align: 'right', width: 10, numFmt: '#,##0', total: true },
    { label: 'Actualizado', key: 'updated_at', align: 'center', width: 14, formatter: formatReportDate },
  ], []);

  const getFilename = useCallback(
    () => `precios_proveedor_${activeTab === 'products' ? 'productos' : 'materias_primas'}_${new Date().toISOString().slice(0, 10)}`,
    [activeTab]
  );

  const excelConfig = useMemo(() => {
    if (!activeFilteredRows.length) return null;

    const isProducts = activeTab === 'products';
    const columns = isProducts ? productColumns : rawMaterialColumns;
    const rows = sortedRows;
    const kpis = isProducts
      ? [
        { label: 'Registros', value: totals.totalRegistros, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Proveedores', value: totals.totalProveedores, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Órdenes', value: totals.totalOrdenes, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Costo promedio', value: totals.costoPromedio, formatter: fmtCurrency },
        { label: 'Precio venta promedio', value: totals.precioPromedio, formatter: fmtCurrency, bold: true },
        { label: 'Rentabilidad promedio', value: totals.rentabilidadPromedio, formatter: value => `${Number(value || 0).toFixed(1)}%`, bold: true },
      ]
      : [
        { label: 'Registros', value: totals.totalRegistros, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Proveedores', value: totals.totalProveedores, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Órdenes', value: totals.totalOrdenes, formatter: value => Number(value).toLocaleString('es-EC') },
      ];
    const signatures = [
      { name: user?.firstName || user?.nombre || 'Usuario', role: 'Responsable del Reporte', date: new Date().toISOString() },
      { name: 'Gerencia', role: 'Aprobación', date: new Date().toISOString() },
    ];

    return {
      columns,
      title: 'PRECIOS POR PROVEEDOR',
      subtitle: isProducts
        ? 'Consulta y administración de precios de compra por proveedor y producto'
        : 'Consulta y administración de precios de compra por proveedor y materia prima',
      period: periodSpanish ? `Período: ${periodSpanish}` : 'Todas las fechas',
      filename: getFilename(),
      confidential: true,
      sheetName: isProducts ? 'Precios Productos' : 'Precios Materias Primas',
      kpis,
      sections: [{
        title: isProducts ? 'DETALLE DE PRECIOS · PRODUCTOS' : 'DETALLE DE PRECIOS · MATERIAS PRIMAS',
        columns,
        rows,
        showTotals: true,
      }],
      observations: [
        `Reporte generado para el período ${periodSpanish || 'Todas las fechas'}.`,
        `Total de registros: ${totals.totalRegistros}.`,
        'Las cifras están expresadas en dólares americanos (USD).',
      ],
      signatures,
    };
  }, [
    activeFilteredRows.length,
    activeTab,
    getFilename,
    periodSpanish,
    productColumns,
    rawMaterialColumns,
    sortedRows,
    totals,
    user,
  ]);

  const pdfConfig = useMemo(() => {
    if (!excelConfig) return null;
    return {
      ...excelConfig,
      landscape: activeTab === 'products',
      sections: excelConfig.sections.map(section => ({
        ...section,
        columns: section.columns.map(column => ({
          label: column.label,
          key: column.key,
          align: column.align,
          total: column.total,
          formatter: column.formatter || (column.numFmt
            ? value => {
              if (column.numFmt.includes('"$"')) return fmtCurrency(value);
              if (column.numFmt.includes('%')) return `${Number(value || 0).toFixed(1)}%`;
              return Number(value || 0).toLocaleString('es-EC');
            }
            : undefined),
        })),
      })),
      chartRefs: [],
    };
  }, [activeTab, excelConfig]);

  // ── Columnas ────────────────────────────────────────────────────────────
  const columns = useMemo(() => [
    {
      accessor: 'supplier_name',
      label: 'Proveedor',
      render: (item) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FiUser size={14} style={{ color: 'var(--text-muted)' }} />
          <strong>{item.supplier_name}</strong>
        </div>
      ),
    },
    {
      accessor: 'product_name',
      label: 'Producto / Materia Prima',
      render: (item) => (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span>{item.product_name}</span>
          {item.product_code && (
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
              {item.product_code}
            </span>
          )}
        </div>
      ),
    },
    {
      accessor: 'last_unit_cost',
      label: 'Último costo',
      align: 'right',
      render: (item) => (
        <span style={{ fontWeight: '600' }}>
          {formatCurrency(toNumber(item.last_unit_cost))}
        </span>
      ),
    },
    ...(activeTab === 'products' ? [
      {
        accessor: 'current_sale_price',
        label: 'Precio venta actual',
        align: 'right',
        render: (item) => (
          item.current_sale_price != null
            ? <span style={{ fontWeight: '700', color: 'var(--primary)' }}>
                {formatCurrency(toNumber(item.current_sale_price))}
              </span>
            : <span style={{ color: 'var(--text-muted)' }}>—</span>
        ),
      },
      {
        accessor: 'profit_margin',
        label: 'Rentabilidad',
        align: 'right',
        render: (item) => {
          if (item.current_sale_price == null) {
            return <span style={{ color: 'var(--text-muted)' }}>—</span>;
          }
          const cost = toNumber(item.last_unit_cost);
          const sale = toNumber(item.current_sale_price);
          const profit = sale - cost;
          const margin = cost > 0 ? ((sale - cost) / cost) * 100 : 0;

          return (
            <span style={{
              fontWeight: '600',
              color: margin >= 0 ? 'var(--success)' : 'var(--danger)'
            }}>
              {margin >= 0 ? '+' : ''}{margin.toFixed(1)}%
              <span style={{ fontSize: '11px', fontWeight: '400', marginLeft: '4px', color: 'var(--text-muted)' }}>
                ({profit >= 0 ? '+' : ''}{formatCurrency(profit)})
              </span>
            </span>
          );
        },
      },
    ] : []),
    {
      accessor: 'total_orders',
      label: 'Órdenes',
      align: 'center',
      render: (item) => (
        <span style={{ 
          display: 'inline-flex', 
          alignItems: 'center', 
          gap: '4px',
          background: 'var(--bg-secondary)',
          padding: '2px 10px',
          borderRadius: 'var(--radius-standard)',
          fontSize: '12px'
        }}>
          <FiShoppingBag size={12} style={{ color: 'var(--text-muted)' }} />
          {item.total_orders || 0}
        </span>
      ),
    },
    {
      accessor: 'last_order_date',
      label: 'Actualizado',
      align: 'center',
      render: (item) => {
        const referenceDate = item.last_order_date || item.updated_at;
        if (!referenceDate) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
        const date = new Date(referenceDate);
        return (
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {date.toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric' })}
          </span>
        );
      },
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <ButtonGroup>
          <IconTextButton
            variant="blue"
            size="sm"
            inline={true}
            icon={<FiDollarSign size={13} />}
            onClick={() => setEditModal(item)}
            tooltip="Actualizar precio del proveedor"
          >
            Editar precio
          </IconTextButton>
        </ButtonGroup>
      ),
    },
  ], [activeTab]);

  // ── Opciones para el filtro de proveedor ──────────────────────────────
  const supplierOptions = useMemo(() => {
    const options = [{ value: 'all', label: 'Todos los proveedores' }];
    suppliers.forEach(s => {
      options.push({ value: s.id, label: s.name });
    });
    return options;
  }, [suppliers]);

  // ── Contar items por tab ──────────────────────────────────────────────
  const productsCount = history.filter(i => i.item_type === 'COMMERCIAL').length;
  const rawMaterialsCount = history.filter(i => i.item_type === 'MANUFACTURED').length;
  const itemOptions = (activeTab === 'products' ? products : rawMaterials).map(item => ({
    value: item.id,
    label: `${item.name}${item.code ? ` (${item.code})` : ''}`
  }));

  // ── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = (
    <div className="supplier-prices-toolbar">
      <div className="supplier-prices-filter-control supplier-prices-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar historial de precios</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="supplier-prices-search"
          aria-label="Buscar proveedor o producto"
          placeholder="Buscar proveedor o producto..."
        />
      </div>
      <span className="filter-toolbar-intro supplier-prices-filter-intro">Filtrar por:</span>
      <div className="supplier-prices-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Proveedor</span>
        <CustomCombobox
          forceDropup={false}
          options={supplierOptions}
          value={supplierFilter}
          onChange={setSupplierFilter}
          placeholder="Todos los proveedores"
          filterable={false}
          size="sm"
          className="supplier-prices-filter-combobox"
        />
      </div>

      {(searchTerm || supplierFilter !== 'all') && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={() => {
            setSearchTerm('');
            setSupplierFilter('all');
          }}
          className="supplier-prices-clear-filters"
        >
          Limpiar
        </IconTextButton>
      )}
      <div className="supplier-prices-toolbar-actions">
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={14} />}
            onClick={() => setEditModal({ isNew: true })}
            disabled={suppliers.length === 0 || itemOptions.length === 0}
          >
            Registrar precio
          </IconTextButton>
          <IconTextButton
            variant="primary"
            size="sm"
            icon={<FiRefreshCw size={13} />}
            onClick={handleRefresh}
            disabled={refreshing}
            loading={refreshing}
          >
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </IconTextButton>
        </ButtonGroup>
        <ButtonGroup>
          <ReportExcelButton config={excelConfig} />
          <ReportPdfButton
            customConfig={pdfConfig}
            dateRange={{ from: resolvedRange.from, to: resolvedRange.to }}
            groupBy={null}
          />
        </ButtonGroup>
      </div>
    </div>
  );

  // ── Botón de refrescar (header) ──────────────────────────────────────
  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  const [itemsPerPage, setItemsPerPage] = useState(10);

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Precios por proveedor"
      subtitle="Consulta y administra los precios de compra por proveedor y producto"
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton kpiCount={0} variant="table" />}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      {/* Mensaje de error */}
      {error && (
        <div style={{
          padding: '12px 16px',
          background: 'var(--danger-bg)',
          color: 'var(--danger)',
          borderRadius: 'var(--radius-standard)',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      <SectionTabs
        items={[
          {
            id: 'products',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FiPackage size={14} aria-hidden="true" />
                <span>Productos</span>
                <span>{productsCount}</span>
              </span>
            ),
          },
          {
            id: 'raw_materials',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FiBarChart2 size={14} aria-hidden="true" />
                <span>Materias Primas</span>
                <span>{rawMaterialsCount}</span>
              </span>
            ),
          },
        ]}
        activeKey={activeTab}
        onChange={setActiveTab}
        ariaLabel="Tipos de historial de precios"
        idPrefix="supplier-price-history"
      />

      <div
        id="supplier-price-history-panel"
        role="tabpanel"
        aria-labelledby={`supplier-price-history-tab-${activeTab}`}
        tabIndex={0}
      >
        <Table
          data={filteredData}
          columns={columns}
          keyField="id"
          title=""
          toolbar={toolbar}
          searchable={false}
          className="compact-page-table supplier-prices-table"
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 15, 20, 50]}
          onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
          loading={loading}
          emptyMessage={
            searchTerm || supplierFilter !== 'all'
              ? 'No hay registros que coincidan con los filtros aplicados'
              : activeTab === 'products'
                ? 'No hay productos con historial de compras'
                : 'No hay materias primas con historial de compras'
          }
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
        />
      </div>

      {/* Modal de edición de precio */}
      {editModal && (
        <SupplierPriceModal
          item={editModal}
          itemType={activeTab === 'products' ? 'COMMERCIAL' : 'MANUFACTURED'}
          suppliers={suppliers}
          itemOptions={itemOptions}
          onClose={() => setEditModal(null)}
          onSave={handleSaveSupplierPrice}
          saving={saving}
        />
      )}
    </PageTemplate>
  );
}