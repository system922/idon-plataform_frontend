import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, Archive, Calendar, Check, Eye, FileText, MapPin, Package,
  Printer, RotateCcw, Search, User, X
} from 'react-feather';
import PageTemplate from '../../components/PageTemplate';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import Modal from '../../components/General/Modal';
import { fetchWithAuth } from '../../config/api';
import { usePrinterService } from '../../services/usePrinterService';
import { usePrintPermission } from '../../hooks/usePrintPermission';
import '../../styles/PosReturnsPage.css';
import '../../styles/ReceiptPrintFilters.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

const RETURN_CLASSIFICATIONS = [
  { value: 'apto_venta', label: 'Apto para la venta' },
  { value: 'cuarentena', label: 'Cuarentena' },
  { value: 'dañada_no_apta', label: 'Dañado / no apto' },
  { value: 'rechazada', label: 'Rechazado' },
  { value: 'desecho', label: 'Desecho' }
];

function createIdempotencyKey() {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

function formatReturnDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Fecha no disponible' : date.toLocaleString('es-EC');
}

function formatReturnDateOnly(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('es-EC');
}

function isInReturnDateRange(value, range, customStartDate, customEndDate) {
  if (range === 'all') return true;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;

  const now = new Date();
  let start;
  let end = now;
  switch (range) {
    case 'day':
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case 'week':
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      break;
    case 'quarter':
      start = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
      break;
    case 'year':
      start = new Date(now.getFullYear(), 0, 1);
      break;
    case 'custom':
      if (!customStartDate || !customEndDate) {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      }
      start = new Date(`${customStartDate}T00:00:00`);
      end = new Date(`${customEndDate}T23:59:59.999`);
      break;
    case 'month':
    default:
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
  }
  return date >= start && date <= end;
}

function getVoucherStatusLabel(status) {
  if (status === 'used') return 'Usado';
  if (status === 'void') return 'Anulado';
  return 'Activo';
}

function PosReturnsHistorySkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando historial de devoluciones"
      aria-busy="true"
    >
      <div aria-hidden="true">
        <TableSkeleton
          rows={6}
          columns={7}
          title="Devoluciones realizadas"
          subtitle="Resumen de devoluciones"
          toolbarWidth={150}
          columnWidths={['0.8fr', '1.3fr', '1.3fr', '1.4fr', '0.7fr', '1fr', '0.9fr']}
        />
      </div>
    </div>
  );
}

function ReturnHistorySection({ returns = [], canPrint, canRegenerate, onPrint, onRegenerate }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState('month');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [selectedReturn, setSelectedReturn] = useState(null);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [regenerationError, setRegenerationError] = useState('');
  const [regenerationSuccess, setRegenerationSuccess] = useState('');
  const dateOptions = [
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' },
    { value: 'all', label: 'Todas las fechas' }
  ];
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es-EC');
  const filteredReturns = returns.filter(entry => {
    if (!isInReturnDateRange(entry.created_at, dateRange, customStartDate, customEndDate)) return false;
    if (!normalizedSearch) return true;
    const searchValues = [
      entry.return?.id,
      entry.return?.credit_note_id,
      entry.return?.invoice_id,
      entry.credit_note?.number,
      entry.credit_note?.invoice_number,
      entry.customer?.name,
      entry.customer?.document_number,
      entry.voucher?.code,
      entry.voucher?.status,
      entry.reason,
      entry.warehouse?.name,
      ...(entry.items || []).map(item => item.description)
    ];
    return searchValues.some(value =>
      String(value || '').toLocaleLowerCase('es-EC').includes(normalizedSearch)
    );
  });
  const tableRows = filteredReturns.map(entry => ({
    ...entry,
    return_id: entry.return.id,
    history_entry: entry
  }));
  const total = filteredReturns.reduce((sum, entry) => sum + Number(entry.voucher?.amount || 0), 0);
  const toolbar = (
    <div className="receipt-print-filter-toolbar pos-returns-history-toolbar">
      <div className="receipt-print-filter-control receipt-print-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar devoluciones</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          size="sm"
          icon={<Search size={16} />}
          clearable
          className="receipt-print-search-input"
          aria-label="Buscar devoluciones"
          placeholder="Buscar por NC, factura, cliente o código..."
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="receipt-print-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Fecha</span>
        <CustomCombobox
          forceDropup={false}
          options={dateOptions}
          value={dateRange}
          onChange={value => {
            setDateRange(value);
            if (value === 'custom') {
              setShowCustomDate(true);
            } else {
              setShowCustomDate(false);
              setCustomStartDate('');
              setCustomEndDate('');
            }
          }}
          leadingIcon={<Calendar size={16} />}
          placeholder="Período"
          ariaLabel="Período de devoluciones"
          filterable={false}
          size="sm"
          className="receipt-print-filter-combobox"
        />
      </div>
      <IconTextButton
        variant=""
        size="sm"
        icon={<X size={14} />}
        onClick={() => {
          setSearchTerm('');
          setDateRange('month');
          setShowCustomDate(false);
          setCustomStartDate('');
          setCustomEndDate('');
        }}
        className="receipt-print-clear-filters"
      >
        Limpiar filtros
      </IconTextButton>
    </div>
  );
  const columns = [
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: item => <span>{formatReturnDateOnly(item.created_at)}</span>
    },
    {
      accessor: 'credit_note_number',
      label: 'N° Nota de crédito',
      render: item => <span>{item.credit_note?.number || item.return.credit_note_id || '—'}</span>
    },
    {
      accessor: 'invoice_number',
      label: 'N° Factura',
      render: item => <span>{item.credit_note?.invoice_number || item.return.invoice_id || '—'}</span>
    },
    {
      accessor: 'customer_name',
      label: 'Cliente',
      render: item => <span>{item.customer?.name || '—'}</span>
    },
    {
      accessor: 'return_total',
      label: 'Total',
      align: 'right',
      render: item => <span>${Number(item.voucher?.amount || item.return.total || 0).toFixed(2)}</span>
    },
    {
      accessor: 'voucher_code',
      label: 'Código voucher',
      render: item => <span className="pos-returns-voucher-code">{item.voucher?.code || '—'}</span>
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: item => (
        <ButtonGroup className="pos-returns-history-actions">
          <IconTextButton
            variant="info"
            size="sm"
            inline
            icon={<Eye size={14} />}
            onClick={() => {
              setSelectedReturn(item.history_entry);
              setRegenerationError('');
              setRegenerationSuccess('');
            }}
            title="Ver detalle de devolución"
          >
            Ver
          </IconTextButton>
          {canPrint && (
            <IconTextButton
              variant="success"
              size="sm"
              inline
              icon={<Printer size={14} />}
              onClick={() => onPrint(item.history_entry)}
              title="Reimprimir voucher"
            >
              Reimprimir
            </IconTextButton>
          )}
        </ButtonGroup>
      )
    }
  ];

  if (!returns.length) return null;

  const handleRegenerateCode = async () => {
    if (!selectedReturn || selectedReturn.voucher?.status !== 'active' ||
        !canRegenerate || regeneratingCode) return;
    if (!window.confirm('¿Generar un código nuevo? El código anterior dejará de funcionar.')) return;

    setRegeneratingCode(true);
    setRegenerationError('');
    setRegenerationSuccess('');
    try {
      const updatedEntry = await onRegenerate(selectedReturn);
      setSelectedReturn(updatedEntry);
      setRegenerationSuccess('Código renovado. El código anterior ya no es válido.');
    } catch (error) {
      setRegenerationError(error.message || 'No se pudo regenerar el código del voucher');
    } finally {
      setRegeneratingCode(false);
    }
  };

  return (
    <section className="pos-returns-history" aria-label="Devoluciones realizadas">
      <Table
        data={tableRows}
        columns={columns}
        keyField="return_id"
        title="Devoluciones realizadas"
        subtitle={`${filteredReturns.length} ${filteredReturns.length === 1 ? 'devolución' : 'devoluciones'} · $${total.toFixed(2)} en total`}
        toolbar={toolbar}
        searchable={false}
        pagination
        itemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50]}
        emptyMessage="No hay devoluciones que coincidan con los filtros."
        striped
        hoverable
        className="pos-returns-history-table-container"
        tableClassName="pos-returns-history-table"
      />
      {showCustomDate && (
        <Modal
          closeOnOverlayClick={false}
          isOpen
          onClose={() => {
            setShowCustomDate(false);
            setDateRange('month');
          }}
          title="Seleccionar fechas"
          size="sm"
          footer={
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="sm"
                onClick={() => {
                  setShowCustomDate(false);
                  setDateRange('month');
                }}
              >
                Cancelar
              </IconTextButton>
              <IconTextButton
                variant="success"
                size="sm"
                onClick={() => setShowCustomDate(false)}
                disabled={!customStartDate || !customEndDate || customStartDate > customEndDate}
              >
                Aplicar
              </IconTextButton>
            </ButtonGroup>
          }
        >
          <div className="pos-returns-date-range">
            <label>
              Desde
              <input
                type="date"
                value={customStartDate}
                onChange={event => setCustomStartDate(event.target.value)}
              />
            </label>
            <span>a</span>
            <label>
              Hasta
              <input
                type="date"
                value={customEndDate}
                onChange={event => setCustomEndDate(event.target.value)}
              />
            </label>
          </div>
        </Modal>
      )}
      <Modal
        isOpen={Boolean(selectedReturn)}
        onClose={() => {
          setSelectedReturn(null);
          setRegenerationError('');
          setRegenerationSuccess('');
        }}
        title="Detalle de devolución"
        size="lg"
        footer={
          <ButtonGroup>
            {canRegenerate && selectedReturn?.voucher?.status === 'active' && (
              <IconTextButton
                variant="warning"
                size="sm"
                icon={<RotateCcw size={14} />}
                onClick={handleRegenerateCode}
                disabled={regeneratingCode}
                loading={regeneratingCode}
              >
                Generar nuevo código
              </IconTextButton>
            )}
            <IconTextButton
              variant=""
              size="sm"
              onClick={() => {
                setSelectedReturn(null);
                setRegenerationError('');
                setRegenerationSuccess('');
              }}
            >
              Cerrar
            </IconTextButton>
          </ButtonGroup>
        }
      >
        {selectedReturn && (
          <div className="pos-returns-detail-modal">
            {canRegenerate && selectedReturn.voucher?.status === 'active' && (
              <p className="pos-returns-rotation-hint">
                Puedes renovar este código mientras el voucher siga activo. Al hacerlo, el anterior dejará de servir.
              </p>
            )}
            {regenerationError && (
              <div className="pos-returns-alert" role="alert">
                <AlertCircle size={15} />
                <span>{regenerationError}</span>
              </div>
            )}
            {regenerationSuccess && (
              <div className="pos-returns-rotation-success" role="status">
                <Check size={15} />
                <span>{regenerationSuccess}</span>
              </div>
            )}
            <div className="pos-returns-history-details">
              <div><span>Fecha</span><strong>{formatReturnDate(selectedReturn.created_at)}</strong></div>
              <div><span>Nota de crédito</span><strong>{selectedReturn.credit_note?.number || selectedReturn.return.credit_note_id || '—'}</strong></div>
              <div><span>Factura</span><strong>{selectedReturn.credit_note?.invoice_number || selectedReturn.return.invoice_id || '—'}</strong></div>
              <div><span>Cliente</span><strong>{selectedReturn.customer?.name || '—'}</strong></div>
              <div><span>Documento</span><strong>{selectedReturn.customer?.document_number || '—'}</strong></div>
              <div><span>Voucher</span><strong className="pos-returns-voucher-code">{selectedReturn.voucher?.code || '—'}</strong></div>
              <div><span>Estado del voucher</span><strong>{getVoucherStatusLabel(selectedReturn.voucher?.status)}</strong></div>
              <div><span>Bodega</span><strong>{selectedReturn.warehouse?.name || '—'}</strong></div>
              <div><span>Monto</span><strong>${Number(selectedReturn.voucher?.amount || 0).toFixed(2)}</strong></div>
              <div><span>Motivo</span><strong>{selectedReturn.reason || '—'}</strong></div>
            </div>
            <div className="pos-returns-detail-items">
              <h3>Productos devueltos</h3>
              <ul>
                {(selectedReturn.items || []).map(item => (
                  <li key={`${selectedReturn.return.id}-${item.credit_note_item_index}`}>
                    <span>{item.description} · {item.quantity} × ${Number(item.credit_amount).toFixed(2)}</span>
                    <strong>{item.classification || '—'}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}

export default function PosReturnsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const canPrint = usePrintPermission('pos', 'pos.returns', 'create');
  const { print } = usePrinterService({ enabled: canPrint });
  const creditNoteId = searchParams.get('credit_note_id');
  const [context, setContext] = useState(null);
  const [returnHistory, setReturnHistory] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [classifications, setClassifications] = useState({});
  const [productBarcodes, setProductBarcodes] = useState({});
  const [warehouseId, setWarehouseId] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [voucherResult, setVoucherResult] = useState(null);
  const idempotency = useRef({ fingerprint: '', key: '' });

  const loadContext = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!creditNoteId) {
        const response = await fetchWithAuth('/einvoicing/credit-note-returns');
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudo cargar el historial de devoluciones');
        if (!Array.isArray(data)) throw new Error('El servidor devolvió un historial de devoluciones inválido');
        setContext(null);
        setReturnHistory(data);
        return;
      }
      const response = await fetchWithAuth(
        `/einvoicing/credit-notes/${encodeURIComponent(creditNoteId)}/return-context`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo cargar la devolución');
      setContext(data);
      setReturnHistory(data.returns || []);
      setWarehouseId(data.warehouses?.[0]?.id ? String(data.warehouses[0].id) : '');
      setQuantities(Object.fromEntries((data.items || []).map(item => [
        item.credit_note_item_index,
        ''
      ])));
      setClassifications(Object.fromEntries((data.items || []).map(item => [
        item.credit_note_item_index,
        'apto_venta'
      ])));
      setProductBarcodes({});
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [creditNoteId]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const selectedItems = (context?.items || []).flatMap(item => {
    const quantity = Number(quantities[item.credit_note_item_index]);
    if (!Number.isFinite(quantity) || quantity <= 0) return [];
    const classification = classifications[item.credit_note_item_index] || 'apto_venta';
    return [{
      credit_note_item_index: item.credit_note_item_index,
      quantity,
      classification,
      ...(!item.product_id && classification === 'apto_venta'
        ? { product_barcode: String(productBarcodes[item.credit_note_item_index] || '').trim() }
        : {})
    }];
  });
  const warehouseOptions = (context?.warehouses || []).map(warehouse => ({
    value: String(warehouse.id),
    label: `${warehouse.name} (Sucursal ${warehouse.branch_id})`
  }));
  const hasReturnableItems = (context?.items || []).some(item =>
    Number(item.quantity_available) > 0
  );

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    if (!warehouseId) {
      setError('Seleccione una bodega');
      return;
    }
    if (!reason.trim()) {
      setError('Ingrese el motivo de la devolución');
      return;
    }
    if (selectedItems.length === 0) {
      setError('Ingrese una cantidad para al menos un producto');
      return;
    }
    const exceedsAvailable = selectedItems.some(item => {
      const line = context.items.find(contextItem =>
        contextItem.credit_note_item_index === item.credit_note_item_index
      );
      return item.quantity > Number(line?.quantity_available || 0);
    });
    if (exceedsAvailable) {
      setError('La cantidad devuelta no puede superar lo acreditado disponible');
      return;
    }
    const missingBarcode = selectedItems.some(item => item.product_barcode === '');
    if (missingBarcode) {
      setError('Ingrese el código de barras para cada producto apto para la venta sin vínculo de inventario');
      return;
    }
    const payload = {
      warehouse_id: Number(warehouseId),
      reason: reason.trim(),
      items: selectedItems
    };
    const fingerprint = JSON.stringify({ creditNoteId, ...payload });
    if (idempotency.current.fingerprint !== fingerprint) {
      idempotency.current = { fingerprint, key: createIdempotencyKey() };
    }

    setSubmitting(true);
    try {
      const response = await fetchWithAuth(
        `/einvoicing/credit-notes/${encodeURIComponent(creditNoteId)}/returns`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotency.current.key },
          body: JSON.stringify(payload)
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo registrar la devolución');
      setVoucherResult(data);
      idempotency.current = { fingerprint: '', key: '' };
      await loadContext();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintVoucher = async (returnEntry = voucherResult) => {
    if (!returnEntry?.voucher?.code) return;
    try {
      const configResponse = await fetchWithAuth('/einvoicing/config');
      if (!configResponse.ok) {
        const configError = await configResponse.json();
        throw new Error(configError.error || 'No se pudo cargar la configuración fiscal');
      }
      const config = await configResponse.json();
      const customer = returnEntry.customer || context?.customer;
      const creditNote = returnEntry.credit_note || context?.credit_note;
      const result = await print('printer_main', 'credit-voucher', {
        bizInfo: {
          ruc: config.ruc,
          company_name: config.razon_social,
          trade_name: config.nombre_comercial || config.razon_social,
          address: config.direccion_matriz
        },
        voucher: {
          ...returnEntry.voucher,
          return_id: returnEntry.return.id
        },
        customer: {
          name: customer?.name,
          id: customer?.document_number
        },
        creditNote: { number: creditNote?.number || creditNote?.credit_note_number }
      });
      if (result?.success === false) {
        throw new Error(result.error || 'No se pudo imprimir el voucher');
      }
    } catch (printError) {
      setError(printError.message);
    }
  };

  const handleRegenerateVoucherCode = async entry => {
    const returnId = entry?.return?.id;
    if (!returnId) throw new Error('No se pudo identificar la devolución del voucher');
    const response = await fetchWithAuth(
      `/einvoicing/credit-note-returns/${encodeURIComponent(returnId)}/regenerate-code`,
      { method: 'POST' }
    );
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'No se pudo regenerar el código del voucher');
    }
    const updatedEntry = {
      ...entry,
      return: { ...entry.return, ...data.return },
      voucher: { ...entry.voucher, ...data.voucher }
    };
    const replaceVoucherCode = entries => entries.map(current =>
      String(current.return?.id) === String(returnId) ? updatedEntry : current
    );
    setReturnHistory(replaceVoucherCode);
    setContext(current => current
      ? { ...current, returns: replaceVoucherCode(current.returns || []) }
      : current);
    return updatedEntry;
  };

  const onQuantityChange = (item, value) => {
    setQuantities(current => ({
      ...current,
      [item.credit_note_item_index]: value
    }));
    setVoucherResult(null);
  };

  return (
    <PageTemplate
      title={creditNoteId ? 'Devolución de productos' : 'Historial de devoluciones'}
      subtitle={creditNoteId
        ? 'Registre la devolución física de una nota de crédito autorizada y emita el voucher de crédito.'
        : 'Consulte las devoluciones físicas realizadas y reimprima los vouchers emitidos.'}
      theme="business"
      className="pos-returns-page"
      loading={loading}
      loadingVariant="table"
      loadingContent={!creditNoteId ? <PosReturnsHistorySkeleton /> : null}
      onRetry={loadContext}
    >
      <div className="pos-returns-content">
        {error && (
          <div className="pos-returns-alert" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {!loading && context && (
          <>
            <section className="pos-returns-origin-card" aria-label="Origen de la devolución">
              <div className="pos-returns-origin-heading">
                <div className="pos-returns-origin-title">
                  <span className="pos-returns-icon-tile"><FileText size={17} /></span>
                  <div>
                    <span className="pos-returns-eyebrow">Documento de origen</span>
                    <h2>NC {context.credit_note.credit_note_number || context.credit_note.id}</h2>
                  </div>
                </div>
                <span className="pos-returns-status">
                  <Check size={13} /> Autorizada
                </span>
              </div>
              <div className="pos-returns-origin-details">
                <div className="pos-returns-origin-detail">
                  <FileText size={15} />
                  <span className="pos-returns-detail-label">Factura relacionada</span>
                  <strong>{context.credit_note.invoice_number || context.credit_note.invoice_id || '—'}</strong>
                </div>
                <div className="pos-returns-origin-detail">
                  <User size={15} />
                  <span className="pos-returns-detail-label">Cliente</span>
                  <strong>{context.customer.name || '—'}</strong>
                </div>
                <div className="pos-returns-origin-detail">
                  <Archive size={15} />
                  <span className="pos-returns-detail-label">Documento</span>
                  <strong>{context.customer.document_number || '—'}</strong>
                </div>
              </div>
            </section>

            {voucherResult?.voucher && (
              <section className="pos-returns-voucher" role="status">
                <span className="pos-returns-voucher-icon"><Check size={20} /></span>
                <div className="pos-returns-voucher-copy">
                  <h2>Devolución registrada</h2>
                  <p>El voucher de crédito está listo para entregarse al cliente.</p>
                </div>
                <div className="pos-returns-voucher-data">
                  <span>Código de seguridad</span>
                  <strong className="pos-returns-voucher-code">{voucherResult.voucher.code}</strong>
                </div>
                <div className="pos-returns-voucher-data pos-returns-voucher-amount">
                  <span>Monto</span>
                  <strong>${Number(voucherResult.voucher.amount).toFixed(2)}</strong>
                </div>
                {canPrint && (
                  <IconTextButton
                    variant="success"
                    size="sm"
                    icon={<Printer size={14} />}
                    onClick={handlePrintVoucher}
                  >
                    Imprimir voucher
                  </IconTextButton>
                )}
              </section>
            )}

            <ReturnHistorySection
              returns={context.returns}
              canPrint={canPrint}
              canRegenerate={canPrint}
              onPrint={handlePrintVoucher}
              onRegenerate={handleRegenerateVoucherCode}
            />

            {hasReturnableItems ? (
              <form className="pos-returns-form" onSubmit={handleSubmit}>
              <section className="pos-returns-card">
                <div className="pos-returns-section-heading">
                  <span className="pos-returns-icon-tile"><MapPin size={17} /></span>
                  <div>
                    <h2>Datos de la devolución</h2>
                    <p>Selecciona la bodega y documenta el motivo del retorno.</p>
                  </div>
                </div>
                <div className="pos-returns-fields">
                  <div className="pos-returns-field">
                    <label>Bodega de destino <span>*</span></label>
                    <CustomCombobox
                      forceDropup={false}
                      options={warehouseOptions}
                      value={warehouseId}
                      onChange={value => {
                        setWarehouseId(value);
                        setVoucherResult(null);
                      }}
                      placeholder="Selecciona una bodega"
                      ariaLabel="Bodega de devolución"
                      filterable={warehouseOptions.length > 5}
                      disabled={submitting || warehouseOptions.length === 0}
                      size="sm"
                      className="pos-returns-combobox"
                    />
                  </div>
                  <div className="pos-returns-field pos-returns-reason">
                    <label htmlFor="pos-returns-reason">Motivo / observaciones <span>*</span></label>
                    <Input
                      id="pos-returns-reason"
                      aria-label="Motivo de devolución"
                      type="textarea"
                      rows={2}
                      placeholder="Describe brevemente el motivo de la devolución"
                      value={reason}
                      onChange={value => {
                        setReason(value);
                        setVoucherResult(null);
                      }}
                      maxLength={500}
                      disabled={submitting}
                      size="sm"
                    />
                  </div>
                </div>
              </section>

              <section className="pos-returns-card pos-returns-products-card">
                <div className="pos-returns-section-heading pos-returns-products-heading">
                  <span className="pos-returns-icon-tile"><Package size={17} /></span>
                  <div>
                    <h2>Productos acreditados</h2>
                    <p>Indica cuánto recibes y clasifica la condición de cada producto.</p>
                  </div>
                  <span className="pos-returns-selection-count">
                    {selectedItems.length} {selectedItems.length === 1 ? 'seleccionado' : 'seleccionados'}
                  </span>
                </div>

                <div className="pos-returns-table-scroll">
                  <table className="pos-returns-table">
                    <thead>
                      <tr>
                        <th scope="col">Código</th>
                        <th scope="col">Producto</th>
                        <th scope="col" className="is-number">Acreditado</th>
                        <th scope="col" className="is-number">Devuelto</th>
                        <th scope="col" className="is-number">Disponible</th>
                        <th scope="col">Cantidad a devolver</th>
                        <th scope="col">Condición del producto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(context.items || []).map(item => (
                        <tr key={item.credit_note_item_index}>
                          <td>
                            {!item.product_id &&
                              (classifications[item.credit_note_item_index] || 'apto_venta') === 'apto_venta' ? (
                                <Input
                                  id={`pos-returns-barcode-${item.credit_note_item_index}`}
                                  aria-label={`Código de barras ${item.description}`}
                                  value={productBarcodes[item.credit_note_item_index] || ''}
                                  onChange={value => {
                                    setProductBarcodes(current => ({
                                      ...current,
                                      [item.credit_note_item_index]: value
                                    }));
                                    setVoucherResult(null);
                                  }}
                                  placeholder="Código exacto"
                                  disabled={submitting}
                                  size="sm"
                                  className="pos-returns-barcode"
                                />
                              ) : (
                                <span className="pos-returns-no-barcode">—</span>
                              )}
                          </td>
                          <td>
                            <div className="pos-returns-product-details">
                              <div className="pos-returns-product-name">{item.description}</div>
                              <span className="pos-returns-product-reference">
                                Línea {Number(item.credit_note_item_index) + 1}
                              </span>
                            </div>
                          </td>
                          <td className="is-number">{item.quantity_credited}</td>
                          <td className="is-number">{item.quantity_returned}</td>
                          <td className="is-number">
                            <span className="pos-returns-available">{item.quantity_available}</span>
                          </td>
                          <td>
                            <Input
                              aria-label={`Cantidad devuelta ${item.description}`}
                              type="number"
                              min="0"
                              max={item.quantity_available}
                              step="0.001"
                              placeholder="0"
                              value={quantities[item.credit_note_item_index] || ''}
                              disabled={submitting || Number(item.quantity_available) <= 0}
                              onChange={value => onQuantityChange(item, value)}
                              size="sm"
                              className="pos-returns-quantity"
                            />
                          </td>
                          <td>
                            <CustomCombobox
                              forceDropup={false}
                              options={RETURN_CLASSIFICATIONS}
                              value={classifications[item.credit_note_item_index] || 'apto_venta'}
                              onChange={value => {
                                setClassifications(current => ({
                                  ...current,
                                  [item.credit_note_item_index]: value
                                }));
                                setVoucherResult(null);
                              }}
                              ariaLabel={`Clasificación ${item.description}`}
                              filterable={false}
                              disabled={submitting}
                              size="sm"
                              className="pos-returns-combobox"
                            />
                          </td>
                        </tr>
                      ))}
                      {context.items?.length === 0 && (
                        <tr>
                          <td colSpan={7} className="pos-returns-empty">
                            No hay productos acreditados disponibles para devolución.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="pos-returns-guidance">
                  <span className="pos-returns-guidance-icon"><MapPin size={14} /></span>
                  <span>Solo puedes devolver las cantidades acreditadas que aún estén disponibles.</span>
                </div>
              </section>

              <div className="pos-returns-form-footer">
                <IconTextButton
                  variant=""
                  size="sm"
                  onClick={() => navigate('/app/einvoicing/einvoicing.credit_notes')}
                  disabled={submitting}
                >
                  Volver a notas de crédito
                </IconTextButton>
                <ButtonGroup>
                  <IconTextButton
                    variant="success"
                    size="sm"
                    icon={<RotateCcw size={14} />}
                    type="submit"
                    loading={submitting}
                    disabled={loading || submitting || warehouseOptions.length === 0}
                  >
                    Registrar devolución
                  </IconTextButton>
                </ButtonGroup>
              </div>
              </form>
            ) : context.returns?.length > 0 ? (
              <section className="pos-returns-completed" role="status">
                <Check size={18} />
                <span>Todas las cantidades acreditadas ya fueron devueltas. Usa el historial para ver o reimprimir cada voucher.</span>
              </section>
            ) : (
              <section className="pos-returns-completed" role="status">
                <span>No hay cantidades acreditadas disponibles para una devolución.</span>
              </section>
            )}
          </>
        )}
        {!loading && !creditNoteId && !error && (
          returnHistory.length > 0 ? (
            <ReturnHistorySection
              returns={returnHistory}
              canPrint={canPrint}
              canRegenerate={canPrint}
              onPrint={handlePrintVoucher}
              onRegenerate={handleRegenerateVoucherCode}
            />
          ) : (
            <div className="pos-returns-empty-state">
              <span className="pos-returns-icon-tile"><Package size={18} /></span>
              <strong>Aún no hay devoluciones registradas</strong>
              <p>Las devoluciones completadas aparecerán aquí para su consulta y reimpresión.</p>
            </div>
          )
        )}
        {!loading && creditNoteId && !context && !error && (
          <div className="pos-returns-empty-state">
            <span className="pos-returns-icon-tile"><Package size={18} /></span>
            <strong>No hay contexto de devolución disponible</strong>
            <p>Abre esta pantalla desde una nota de crédito autorizada.</p>
          </div>
        )}
      </div>
    </PageTemplate>
  );
}
