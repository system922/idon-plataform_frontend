// src/pages/business/InvoiceReprintPage.jsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSession } from '../../context/SessionContext';
import {
  FiCalendar, FiRefreshCw, FiAlertCircle,
  FiFileText, FiEye, FiPrinter, FiSearch, FiX,
  FiDollarSign, FiUser, FiShoppingCart
} from "react-icons/fi";
import PageTemplate from '../../components/PageTemplate';
import { fetchWithAuth } from '../../config/api';
import { usePrinterService } from '../../services/usePrinterService';
import { usePrintPermission } from '../../hooks/usePrintPermission';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import { buildInvoiceReprintData } from '../../utils/invoiceReprintData';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Modal from '../../components/General/Modal';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import '../../styles/ReceiptPrintFilters.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── HELPERS ──────────────────────────────────────────────────────────────
const fmt = (n) => `$${parseFloat(n || 0).toFixed(2)}`;

const getEcuadorDate = () => {
  const now = new Date();
  const ecuadorDate = new Date(now.getTime() - (5 * 60 * 60 * 1000));
  return ecuadorDate.toISOString().split('T')[0];
};

const formatDate = (dateString) => {
  if (!dateString) return '-';
  const d = new Date(dateString);
  return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('es-EC');
};

// ─── MODAL DE DETALLE DE FACTURA ──────────────────────────────────────
function InvoiceDetailModal({ sale, onClose, isOpen }) {
  const { user } = useSession();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (sale && isOpen) {
      loadDetail();
    }
  }, [sale, isOpen]);

  const loadDetail = async () => {
    if (!sale) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchWithAuth(`/reports/sales/detail/${sale.id}`);
      const data = await res.json();
      if (data.success) {
        setDetail(data.data);
      } else {
        setError(data.error || 'Error al cargar detalle');
      }
    } catch (err) {
      setError('Error al cargar detalle');
    } finally {
      setLoading(false);
    }
  };

  const factura = detail?.factura || {};
  const orden = detail?.orden || {};
  const mesa = String(orden.mesa ?? '').trim();

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={isOpen}
      onClose={onClose}
      title="Detalle de Factura"
      size="lg"
      footer={
        <ButtonGroup>
          <IconTextButton
            variant=""
            size="md"
            icon={<FiX size={14} />}
            onClick={onClose}
          >
            Cerrar
          </IconTextButton>
        </ButtonGroup>
      }
    >
      {loading && <div className="detail-loading">Cargando detalle...</div>}
      {error && (
        <div className="detail-error">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}
      {detail && !loading && (
        <div className="report-sale-detail receipt-print-detail">
          {/* Datos de la Factura */}
          <div className="detail-section">
            <h4 className="detail-section-title">
              <FiFileText size={16} /> Datos de la Factura
            </h4>
            <div className="detail-grid">
              <div className="detail-item">
                <label>N° Factura</label>
                <span className="detail-value">{factura.numero_factura || sale.numero_factura_electronica || 'N/A'}</span>
              </div>
              <div className="detail-item">
                <label>Estado</label>
                <span className={`status-badge ${factura.estado || 'pendiente'}`}>
                  {factura.estado || 'pendiente'}
                </span>
              </div>
              <div className="detail-item">
                <label>Fecha Emisión</label>
                <span className="detail-value">{formatDate(factura.fecha_emision || sale.fecha)}</span>
              </div>
              {factura.clave_acceso && (
                <div className="detail-item">
                  <label>Clave Acceso</label>
                  <span className="detail-value-mono">{factura.clave_acceso}</span>
                </div>
              )}
            </div>
          </div>

          {/* Datos del Cliente */}
          <div className="detail-section">
            <h4 className="detail-section-title"><FiUser size={16} /> Datos del Cliente</h4>
            <div className="detail-grid">
              <div className="detail-item">
                <label>Nombre</label>
                <span className="detail-value">{factura.cliente_nombre || sale.cliente_nombre || 'CONSUMIDOR FINAL'}</span>
              </div>
              <div className="detail-item">
                <label>RUC/CI</label>
                <span className="detail-value">{factura.cliente_ruc || sale.cliente_cedula || '-'}</span>
              </div>
            </div>
          </div>

          {/* Datos de la Orden */}
          {orden.id && (
            <div className="detail-section">
              <h4 className="detail-section-title"><FiShoppingCart size={16} /> Datos de la Orden</h4>
              <div className="detail-grid order-detail-grid">
                <div className="detail-item">
                  <label>N° Orden</label>
                  <span className="detail-value">{orden.numero_orden || '-'}</span>
                </div>
                {mesa && mesa !== '-' && mesa !== '—' && (
                  <div className="detail-item">
                    <label>Mesa</label>
                    <span className="detail-value">{mesa}</span>
                  </div>
                )}
              </div>
              {orden.items && orden.items.length > 0 && (
                <div className="detail-items-table">
                  <h5>Productos</h5>
                  <div className="items-table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Código</th>
                          <th>Producto</th>
                          <th className="text-center">Cant.</th>
                          <th className="text-right">P. Unit.</th>
                          <th className="text-right">IVA</th>
                          <th className="text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orden.items.map((item, idx) => (
                          <tr key={idx}>
                            <td>{item.barcode || item.product_barcode || item.code || '-'}</td>
                            <td>{item.product_name}</td>
                            <td className="text-center">{item.quantity}</td>
                            <td className="text-right">{fmt(item.unit_price)}</td>
                            <td className="text-right">{fmt(item.iva_amount)}</td>
                            <td className="text-right">{fmt(item.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Resumen de Totales */}
          <div className="detail-summary">
            <h4 className="detail-section-title"><FiDollarSign size={16} /> Resumen de Totales</h4>
            <div className="summary-grid">
              <div className="summary-item">
                <label>Subtotal</label>
                <div className="summary-value">{fmt(factura.subtotal || sale.subtotal)}</div>
              </div>
              <div className="summary-item">
                <label>IVA</label>
                <div className="summary-value">{fmt(factura.iva || sale.iva || 0)}</div>
              </div>
              <div className="summary-item">
                <label>Descuento</label>
                <div className="summary-value">{fmt(factura.descuento || sale.descuento || 0)}</div>
              </div>
              <div className="summary-item summary-item-total">
                <label>Total</label>
                <div className="summary-value">{fmt(factura.total || sale.total)}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── PÁGINA PRINCIPAL ──────────────────────────────────────────────────
export default function InvoiceReprintPage() {
  const { user, selectedBusiness } = useSession();
  const canPrint = usePrintPermission('pos', 'pos.receipt_print', 'create');
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const { print } = usePrinterService({ enabled: canPrint });

  const [sales, setSales] = useState([]);
  const [filteredSales, setFilteredSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState('month');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);
  const [stats, setStats] = useState({
    total_facturas: 0,
    total_ingresos: 0
  });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [invoiceNumbers, setInvoiceNumbers] = useState({});
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [bizInfo, setBizInfo] = useState(null);

  const dateOptions = [
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' }
  ];

  const toNumber = (val) => Number(val) || 0;

  // ── Obtener rango efectivo ────────────────────────────────────────────
  const getEffectiveDateRange = useCallback(() => {
    const now = new Date();
    let from, to;

    if (dateRange === 'day') {
      const today = getEcuadorDate();
      from = today;
      to = today;
    } else if (dateRange === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 7);
      from = weekAgo.toISOString().split('T')[0];
      to = now.toISOString().split('T')[0];
    } else if (dateRange === 'month') {
      const monthAgo = new Date(now);
      monthAgo.setMonth(now.getMonth() - 1);
      from = monthAgo.toISOString().split('T')[0];
      to = now.toISOString().split('T')[0];
    } else if (dateRange === 'quarter') {
      const quarterStart = new Date(now);
      quarterStart.setMonth(now.getMonth() - 3);
      from = quarterStart.toISOString().split('T')[0];
      to = now.toISOString().split('T')[0];
    } else if (dateRange === 'year') {
      from = `${now.getFullYear()}-01-01`;
      to = `${now.getFullYear()}-12-31`;
    } else if (dateRange === 'custom' && customStartDate && customEndDate) {
      from = customStartDate;
      to = customEndDate;
    } else {
      // default month
      const monthAgo = new Date(now);
      monthAgo.setMonth(now.getMonth() - 1);
      from = monthAgo.toISOString().split('T')[0];
      to = now.toISOString().split('T')[0];
    }
    return { from, to };
  }, [dateRange, customStartDate, customEndDate]);

  // ── Cargar estadísticas ──────────────────────────────────────────────
  const loadStats = useCallback(async () => {
    if (!selectedBusiness?.id) return;
    try {
      const { from, to } = getEffectiveDateRange();
      let url = `/reports/sales/summary`;
      const params = [];
      if (from && to) {
        params.push(`from=${from}`);
        params.push(`to=${to}`);
      }
      if (params.length) url += `?${params.join('&')}`;

      const res = await fetchWithAuth(url);
      if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
      const data = await res.json();
      if (data.success && data.data) {
        setStats({
          total_facturas: data.data.total_ventas ?? 0,
          total_ingresos: data.data.total_ingresos ?? 0,
          ticket_promedio: data.data.total_ventas > 0 ? (data.data.total_ingresos / data.data.total_ventas) : 0,
          clientes_unicos: data.data.clientes_unicos ?? 0
        });
      }
    } catch (err) {
      // silencioso
    }
  }, [selectedBusiness, getEffectiveDateRange]);

  // ── Cargar ventas ─────────────────────────────────────────────────────
  const loadSales = useCallback(async (page = 1) => {
    if (!selectedBusiness?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setInvoiceNumbers({});

    try {
      const { from, to } = getEffectiveDateRange();
      const params = new URLSearchParams();
      params.append('page', page);
      params.append('limit', '20');
      if (from && to) {
        params.append('from', from);
        params.append('to', to);
      }

      const url = `/reports/sales?${params.toString()}`;
      const res = await fetchWithAuth(url);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Error al cargar facturas');
      }
      const result = await res.json();
      if (result.success) {
        setSales(result.data);
        setFilteredSales(result.data);
        setPagination({
          page: result.pagination.page,
          totalPages: result.pagination.totalPages,
          total: result.pagination.total
        });

        // Obtener números de factura (solo para visualización)
        const saleIds = result.data.map(sale => sale.id).filter(id => id);
        if (saleIds.length > 0) {
          setLoadingInvoices(true);
          try {
            const detailPromises = saleIds.map(id =>
              fetchWithAuth(`/reports/sales/detail/${id}`)
                .then(res => res.json())
                .then(data => ({
                  id,
                  numero_factura: data?.data?.factura?.numero_factura || null
                }))
                .catch(() => ({ id, numero_factura: null }))
            );
            const results = await Promise.all(detailPromises);
            const invoiceMap = {};
            results.forEach(({ id, numero_factura }) => {
              if (numero_factura) invoiceMap[id] = numero_factura;
            });
            setInvoiceNumbers(invoiceMap);
          } catch (err) {
            console.warn('Error al obtener números de factura:', err);
          } finally {
            setLoadingInvoices(false);
          }
        }
      } else {
        throw new Error(result.error || 'Error al cargar facturas');
      }
    } catch (err) {
      setError(err.message);
      setSales([]);
      setFilteredSales([]);
    } finally {
      setLoading(false);
    }
  }, [selectedBusiness, getEffectiveDateRange]);

  // ── Cargar datos de negocio para impresión ────────────────────────────
  useEffect(() => {
    if (!selectedBusiness?.id) return;
    const loadBizInfo = async () => {
      try {
        const response = await fetchWithAuth('/settings/receipt-info');
        const data = await response.json();
        setBizInfo(data);
      } catch (error) {
        console.warn('Error cargando info de la empresa:', error);
      }
    };
    loadBizInfo();
  }, [selectedBusiness]);

  // ── Carga inicial ─────────────────────────────────────────────────────
  useEffect(() => {
    if (selectedBusiness?.id) {
      loadStats();
      loadSales(1);
    }
  }, [dateRange, customStartDate, customEndDate, selectedBusiness]);

  // ── Filtro por búsqueda ──────────────────────────────────────────────
  useEffect(() => {
    if (!searchTerm.trim()) {
      setFilteredSales(sales);
      return;
    }
    const lowerSearch = searchTerm.toLowerCase();
    const filtered = sales.filter(sale =>
      (sale.numero_orden || '').toLowerCase().includes(lowerSearch) ||
      (sale.numero_factura || '').toLowerCase().includes(lowerSearch) ||
      (sale.cliente_nombre || '').toLowerCase().includes(lowerSearch) ||
      (sale.cliente_cedula || '').includes(lowerSearch)
    );
    setFilteredSales(filtered);
  }, [searchTerm, sales]);

  // ─── HANDLERS ──────────────────────────────────────────────────────────
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([loadSales(pagination.page), loadStats()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDateRangeChange = (value) => {
    setDateRange(value);
    if (value === 'custom') {
      setShowCustomDate(true);
    } else {
      setShowCustomDate(false);
      setCustomStartDate('');
      setCustomEndDate('');
    }
  };

  const handleApplyCustomDate = (start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
    setDateRange('custom');
    setShowCustomDate(false);
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setDateRange('month');
    setCustomStartDate('');
    setCustomEndDate('');
    setShowCustomDate(false);
  };

  // ─── REIMPRIMIR FACTURA ──────────────────────────────────────────────
  const handlePrintInvoice = async (sale) => {
    if (!canPrint) return;
    setLoading(true);
    try {
      const detailResponse = await fetchWithAuth(`/reports/sales/detail/${sale.id}`);
      const detailResult = await detailResponse.json();
      if (!detailResponse.ok || !detailResult.success || !detailResult.data) {
        throw new Error(detailResult.error || 'No se pudo cargar el detalle completo de la factura.');
      }

      let printBizInfo = bizInfo;
      if (!printBizInfo) {
        const settingsResponse = await fetchWithAuth('/settings/receipt-info');
        printBizInfo = await settingsResponse.json();
        if (!settingsResponse.ok || !printBizInfo) {
          throw new Error('No se pudieron cargar los datos de la empresa para imprimir la factura.');
        }
        setBizInfo(printBizInfo);
      }

      const printData = buildInvoiceReprintData({
        detail: detailResult.data,
        sale,
        bizInfo: printBizInfo,
      });
      if (printData.items.length === 0) {
        throw new Error('La factura no contiene productos para reimprimir.');
      }

      const result = await print('printer_main', 'invoice', printData, false);
      if (result?.success) {
        alert.success('Factura reimpresa correctamente');
      } else {
        throw new Error(result?.error || 'Error al imprimir factura');
      }
    } catch (error) {
      alert.error(error.message || 'Error al reimprimir la factura');
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetail = (sale) => {
    setSelectedSale(sale);
    setShowDetailModal(true);
  };

  // ─── COLUMNAS ──────────────────────────────────────────────────────────
  const getNumeroVenta = (sale) => sale.numero_orden || sale.numero_factura || '-';
  const getNumeroFactura = (sale) => {
    if (invoiceNumbers[sale.id]) return invoiceNumbers[sale.id];
    return sale.numero_factura_electronica || sale.factura_numero || sale.documento || '-';
  };
  const getTaxAmount = (sale) => toNumber(sale.iva || 0);

  const columns = [
    { accessor: 'fecha', label: 'Fecha', render: (item) => <span>{formatDate(item.fecha)}</span> },
    { accessor: 'numero_venta', label: 'N° Venta', render: (item) => <span className="invoice-number">{getNumeroVenta(item)}</span> },
    { accessor: 'numero_factura', label: 'N° Factura', render: (item) => {
        const factura = getNumeroFactura(item);
        return <span>{loadingInvoices && !factura ? 'Cargando...' : factura}</span>;
      }
    },
    { accessor: 'cliente_nombre', label: 'Cliente', render: (item) => <span>{item.cliente_nombre || 'CONSUMIDOR FINAL'}</span> },
    { accessor: 'subtotal', label: 'Subtotal', align: 'center', render: (item) => <span>{fmt(item.subtotal)}</span> },
    { accessor: 'tax', label: 'IVA', align: 'center', render: (item) => <span>{fmt(getTaxAmount(item))}</span> },
    { accessor: 'total', label: 'Total', align: 'center', render: (item) => <span className="amount">{fmt(item.total)}</span> },
    { accessor: 'actions', label: 'Acciones', align: 'center', render: (item) => (
        <ButtonGroup>
          <IconTextButton
            variant="info"
            size="sm"
            inline={true}
            icon={<FiEye size={14} />}
            onClick={() => handleViewDetail(item)}
            title="Ver detalle"
          >
            Ver
          </IconTextButton>
          {canPrint && <IconTextButton
            variant="success"
            size="sm"
            inline={true}
            icon={<FiPrinter size={14} />}
            onClick={() => handlePrintInvoice(item)}
            disabled={loading}
            title="Reimprimir factura"
          >
            Reimprimir
          </IconTextButton>}
        </ButtonGroup>
      )
    },
  ];

  // ─── TOOLBAR ──────────────────────────────────────────────────────────
  const toolbar = (
    <div className="receipt-print-filter-toolbar">
      <div className="receipt-print-filter-control receipt-print-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar facturas</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="receipt-print-search-input"
          aria-label="Buscar facturas"
          placeholder="Buscar..."
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="receipt-print-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Fecha</span>
        <CustomCombobox
          forceDropup={false}
          options={dateOptions}
          value={dateRange}
          onChange={handleDateRangeChange}
          leadingIcon={<FiCalendar size={16} />}
          placeholder="Período"
          ariaLabel="Período"
          filterable={false}
          size="sm"
          className="receipt-print-filter-combobox"
        />
      </div>
      <IconTextButton
        variant=""
        size="sm"
        icon={<FiX size={14} />}
        onClick={handleClearFilters}
        className="receipt-print-clear-filters"
      >
        Limpiar filtros
      </IconTextButton>
    </div>
  );

  // ─── BOTÓN DE REFRESCAR ──────────────────────────────────────────────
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

  // ─── HEADER ACTIONS ──────────────────────────────────────────────────
  const headerActions = (
    <div className="products-header-actions"> 
      {refreshButton}
    </div>
  );

  // ─── RENDER ──────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Reimpresión de facturas"
      subtitle={`${stats.total_facturas || 0} facturas • ${fmt(stats.total_ingresos || 0)} en total`}
      theme="business"
      loading={loading}
      loadingContent={
        <TableSkeleton
          rows={6}
          columns={8}
          title="Detalle de Ventas"
          subtitle="Cargando facturas..."
          toolbarWidth={140}
          columnWidths={['0.9fr', '1.2fr', '1.4fr', '2fr', '0.9fr', '0.7fr', '0.9fr', '1.5fr']}
        />
      }
      className="compact-page-template"
      headerAction={headerActions}
    >
      {error && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      {/* Tabla con acciones de reimpresión */}
      <div className="report-table-container">
        <Table
          data={filteredSales}
          columns={columns}
          keyField="id"
          title="Detalle de Ventas"
          subtitle={`${filteredSales.length} ${filteredSales.length === 1 ? 'factura' : 'facturas'} listas para reimprimir`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 15]}
          onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
          loading={loading}
          emptyMessage={
            error ? error : 
            'No hay facturas registradas en este período. Intenta cambiar el rango de fechas.'
          }
          striped={true}
          hoverable={true}
          bordered={false}
          compact={false}
        />
      </div>

      {/* Modal de fechas personalizadas */}
      {showCustomDate && (
        <Modal
          closeOnOverlayClick={false}
          isOpen={true}
          onClose={() => setShowCustomDate(false)}
          title="Seleccionar fechas"
          size="sm"
          footer={
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="md"
                icon={<FiX size={14} />}
                onClick={() => setShowCustomDate(false)}
              >
                Cancelar
              </IconTextButton>
              <IconTextButton
                variant="success"
                size="md"
                onClick={() => handleApplyCustomDate(customStartDate, customEndDate)}
                disabled={!customStartDate || !customEndDate}
              >
                Aplicar
              </IconTextButton>
            </ButtonGroup>
          }
        >
          <div className="report-date-range-picker">
            <div className="report-date-range-inputs">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                placeholder="Fecha inicial"
              />
              <span>a</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                placeholder="Fecha final"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Modal de detalle de factura */}
      <InvoiceDetailModal
        sale={selectedSale}
        isOpen={!!selectedSale}
        onClose={() => setSelectedSale(null)}
      />
    </PageTemplate>
  );
}