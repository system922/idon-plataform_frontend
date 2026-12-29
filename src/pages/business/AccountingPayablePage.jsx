import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSession } from '../../context/SessionContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import ExcelJS from 'exceljs';
import PageTemplate from '../../components/PageTemplate';
import ReportLoadingSkeleton from '../../components/General/ReportLoadingSkeleton';
import ReportPdfButton from '../../components/ReportPdfButton';
import Table from '../../components/General/Table';
import BranchFilter from '../../components/General/BranchFilter';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import SearchInput from '../../components/General/SearchInput';
import { fetchWithAuth } from '../../config/api';
import { formatCentsInput } from '../../utils/amountInput';
import TreasuryPaymentSourceSelector from './treasury/TreasuryPaymentSourceSelector';
import '../../styles/General/Components/FilterToolbarLabels.css';
import {
  Home, FileText, RefreshCw,
  Download,
  Eye, AlertCircle, CreditCard, X, Plus,
  Truck, Zap, Server
} from 'react-feather';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const toNumber = (val) => Number(val) || 0;
const formatCurrency = (value) => `$${toNumber(value).toFixed(2)}`;
const formatDate = (dateString) => {
  if (!dateString) return '-';
  const date = new Date(dateString);
  return isNaN(date.getTime()) ? '-' : date.toLocaleDateString('es-EC');
};

// ─── Modal de nueva cuenta por pagar ────────────────────────────────────────
function CreatePayableModal({ onClose, onSave, saving }) {
  const [form, setForm] = useState({
    supplier_id: '',
    supplier_name: '',
    invoice_number: '',
    amount: '',
    issue_date: new Date().toISOString().split('T')[0],
    due_date: '',
    type: 'purchase',
    description: '',
    notes: ''
  });
  const [suppliers, setSuppliers] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [supplierError, setSupplierError] = useState('');
  const [error, setError] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const canSave = form.supplier_id && form.supplier_name.trim() && form.amount > 0 && form.due_date;

  useEffect(() => {
    let active = true;
    const loadSuppliers = async () => {
      try {
        const response = await fetchWithAuth('/suppliers');
        if (!response.ok) throw new Error('No se pudieron cargar los proveedores');
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('La respuesta de proveedores no es válida');
        if (active) setSuppliers(data.filter(supplier => supplier?.id && supplier?.name));
      } catch (loadError) {
        if (active) setSupplierError(loadError.message || 'No se pudieron cargar los proveedores');
      } finally {
        if (active) setLoadingSuppliers(false);
      }
    };

    loadSuppliers();
    return () => { active = false; };
  }, []);

  const supplierOptions = suppliers.map(supplier => ({
    value: supplier.id,
    label: supplier.name,
  }));
  const selectSupplier = supplierId => {
    const supplier = suppliers.find(item => item.id === supplierId);
    setForm(current => ({
      ...current,
      supplier_id: supplier?.id || '',
      supplier_name: supplier?.name || '',
    }));
  };

  const typeOptions = [
    { value: 'purchase', label: 'Compra' },
    { value: 'service', label: 'Servicio' },
    { value: 'rent', label: 'Alquiler' },
    { value: 'tax', label: 'Impuesto' },
    { value: 'utility', label: 'Servicio básico' },
    { value: 'other', label: 'Otro' }
  ];

  const handleSubmit = () => {
    if (!canSave) {
      setError('Complete los campos requeridos');
      return;
    }
    setError('');
    onSave(form);
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Nueva Cuenta por Pagar"
      subtitle="Registrar una nueva obligación con proveedor"
      size="lg"
      className="accounting-payable-create-modal"
      footer={
        <ButtonGroup>
          <IconTextButton 
            variant=""
            size="sm"
            onClick={onClose} 
            disabled={saving}
          >
            Cancelar
          </IconTextButton>
          <IconTextButton 
            variant="primary" 
            size="sm"
            onClick={handleSubmit} 
            disabled={saving || !canSave}
            loading={saving}
          >
            {saving ? 'Guardando...' : 'Crear Cuenta'}
          </IconTextButton>
        </ButtonGroup>
      }
    >
      {error && (
        <div className="alert alert-error" style={{ marginBottom: '16px' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div className="accounting-payable-create-form">
        <div className="form-row accounting-payable-create-row accounting-payable-create-row--supplier">
        <div className="form-group">
          <label>Proveedor *</label>
          <CustomCombobox forceDropup={false}
            options={supplierOptions}
            value={form.supplier_id}
            onChange={selectSupplier}
            placeholder={
              loadingSuppliers
                ? 'Cargando proveedores...'
                : supplierError
                  ? 'Error al cargar proveedores'
                  : supplierOptions.length
                    ? 'Selecciona un proveedor'
                    : 'No hay proveedores registrados'
            }
            filterable={false}
            size="sm"
            disabled={loadingSuppliers || Boolean(supplierError) || supplierOptions.length === 0}
          />
          {supplierError && <small className="form-error" role="alert">{supplierError}</small>}
          {!loadingSuppliers && !supplierError && supplierOptions.length === 0 && (
            <small>Registra un proveedor antes de crear la cuenta por pagar.</small>
          )}
        </div>
        <div className="form-group">
          <label>N° Factura</label>
          <input 
            type="text" 
            value={form.invoice_number} 
            onChange={e => set('invoice_number', e.target.value)} 
            placeholder="Número de factura" 
          />
        </div>
        </div>

        <div className="form-row accounting-payable-create-row accounting-payable-create-row--details">
        <div className="form-group">
          <Input
            label="Monto *"
            type="money"
            inputMode="numeric"
            required
            size="sm"
            value={form.amount}
            onChange={amount => set('amount', formatCentsInput(amount))}
            placeholder="0.00"
          />
        </div>
        <div className="form-group">
          <label>Tipo</label>
          <CustomCombobox forceDropup={false}
            options={typeOptions}
            value={form.type}
            onChange={value => set('type', value)}
            placeholder="Seleccionar tipo"
            filterable={false}
            size="sm"
          />
        </div>
        <div className="form-group">
          <label>Fecha emisión</label>
          <input 
            type="date" 
            value={form.issue_date} 
            onChange={e => set('issue_date', e.target.value)} 
          />
        </div>
        <div className="form-group">
          <label>Fecha vencimiento *</label>
          <input 
            type="date" 
            value={form.due_date} 
            onChange={e => set('due_date', e.target.value)} 
          />
        </div>
        </div>

        <div className="accounting-payable-create-row accounting-payable-create-row--text">
          <div className="form-group">
            <label>Descripción</label>
            <textarea
              value={form.description}
              onChange={e => set('description', e.target.value)}
              rows={2}
              placeholder="Descripción de la obligación"
            />
          </div>

          <div className="form-group">
            <label>Notas</label>
            <textarea
              value={form.notes}
              onChange={e => set('notes', e.target.value)}
              rows={2}
              placeholder="Notas adicionales"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── Modal de registro de pago ─────────────────────────────────────────────
function PaymentModal({ payable, branches, onClose, onSave, saving }) {
  const [form, setForm] = useState({
    payment_method: 'cash',
    amount: Number(payable?.balance || 0).toFixed(2),
    reference_number: '',
    payment_date: new Date().toISOString().split('T')[0]
  });
  const [paymentSource, setPaymentSource] = useState({
    scope: 'business',
    branchId: '',
    boxId: '',
  });
  const [sourceValid, setSourceValid] = useState(false);
  const [paymentMethodBalance, setPaymentMethodBalance] = useState(null);
  const [idempotencyKey] = useState(
    () => `ap-${payable?.id || 'payment'}-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  const [error, setError] = useState('');
  const canSave = form.amount > 0 &&
    form.amount <= (payable?.balance || 0) &&
    sourceValid;
  const maxPaymentAmount = Number.isFinite(paymentMethodBalance)
    ? Math.min(Number(payable?.balance) || 0, paymentMethodBalance)
    : Number(payable?.balance) || 0;

  const paymentMethodOptions = [
    { value: 'cash', label: 'Efectivo' },
    { value: 'card', label: 'Tarjeta' },
    { value: 'transfer', label: 'Transferencia' },
    { value: 'other', label: 'Otro' }
  ];

  const handleSubmit = () => {
    if (!canSave) {
      setError(`El monto no puede superar el saldo pendiente: ${formatCurrency(payable?.balance || 0)}`);
      return;
    }
    setError('');
    onSave({
      ...form,
      cash_central_box_id: paymentSource.boxId || null,
      cash_central_scope: paymentSource.boxId ? paymentSource.scope : null,
      branch_id: paymentSource.scope === 'branch' && paymentSource.branchId
        ? Number(paymentSource.branchId)
        : null,
      idempotencyKey,
    });
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Registrar Pago"
      subtitle={`Factura #${payable?.invoice_number || 'N/A'} - ${payable?.supplier_name}`}
      size="md"
      className="accounting-payable-payment-modal"
      footer={
        <ButtonGroup>
          <IconTextButton 
            variant=""
            size="md" 
            onClick={onClose} 
            disabled={saving}
          >
            Cancelar
          </IconTextButton>
          <IconTextButton 
            variant="primary" 
            size="md" 
            onClick={handleSubmit} 
            disabled={saving || !canSave}
            loading={saving}
          >
            {saving ? 'Procesando...' : 'Registrar Pago'}
          </IconTextButton>
        </ButtonGroup>
      }
    >
      {error && (
        <div className="alert alert-error" style={{ marginBottom: '16px' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div className="payment-info" style={{ marginBottom: '16px' }}>
        <div className="info-row">
          <span>Saldo pendiente:</span>
          <strong className="amount">{formatCurrency(payable?.balance || 0)}</strong>
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
          Selecciona si el pago sale de la caja BUSINESS o de una sucursal.
        </p>
      </div>

      <div className={`accounting-payable-payment-grid${paymentSource.scope === 'branch' ? ' accounting-payable-payment-grid--branch' : ''}`}>
        <TreasuryPaymentSourceSelector
          branches={branches}
          value={paymentSource}
          onChange={setPaymentSource}
          onValidityChange={setSourceValid}
          onBalanceChange={setPaymentMethodBalance}
          validatePaymentBalance
          paymentMethod={form.payment_method}
          amount={form.amount}
          disabled={saving}
          className="accounting-payable-payment-source"
        />

        <div className="form-group accounting-payable-payment-method">
          <label>Método de pago</label>
          <CustomCombobox forceDropup={false}
            options={paymentMethodOptions}
            value={form.payment_method}
            onChange={value => setForm({ ...form, payment_method: value })}
            placeholder="Seleccionar método"
            filterable={false}
          />
        </div>

        <div className="form-group accounting-payable-payment-amount">
          <Input
            label="Monto a pagar"
            type="money"
            inputMode="numeric"
            required
            size="sm"
            value={form.amount}
            onChange={value => {
              const enteredAmount = formatCentsInput(value);
              const amount = enteredAmount && Number(enteredAmount) > maxPaymentAmount
                ? maxPaymentAmount.toFixed(2)
                : enteredAmount;
              setForm(current => ({ ...current, amount }));
            }}
            placeholder="0.00"
            disabled={saving}
          />
        </div>

        <div className="form-group accounting-payable-payment-date">
          <label>Fecha de pago</label>
          <input
            type="date"
            value={form.payment_date}
            onChange={event => setForm({ ...form, payment_date: event.target.value })}
            disabled={saving}
          />
        </div>

      </div>
      {form.payment_method !== 'cash' && (
        <div className="form-group accounting-payable-payment-reference">
          <label>Número de referencia</label>
          <input
            type="text"
            value={form.reference_number}
            onChange={event => setForm({ ...form, reference_number: event.target.value })}
            placeholder="Número de transacción"
            disabled={saving}
          />
        </div>
      )}
    </Modal>
  );
}

// ─── Modal de detalle ──────────────────────────────────────────────────────
function DetailModal({ payable, onClose }) {
  const typeIcons = { 
    purchase: <Truck size={14} />, 
    service: <Server size={14} />, 
    rent: <Home size={14} />, 
    tax: <AlertCircle size={14} />, 
    utility: <Zap size={14} />, 
    other: <FileText size={14} /> 
  };
  const typeLabels = { 
    purchase: 'Compra', 
    service: 'Servicio', 
    rent: 'Alquiler', 
    tax: 'Impuesto', 
    utility: 'Servicio básico', 
    other: 'Otro' 
  };
  
  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Detalle de Cuenta por Pagar"
      subtitle={`${typeIcons[payable?.type]} ${typeLabels[payable?.type] || payable?.type}`}
      size="md"
      footer={
        <ButtonGroup>
          <IconTextButton 
            variant="secondary" 
            size="md" 
            onClick={onClose}
          >
            Cerrar
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="detail-grid">
        <div className="detail-item">
          <label>Proveedor</label>
          <span>{payable?.supplier_name}</span>
        </div>
        <div className="detail-item">
          <label>N° Factura</label>
          <span>{payable?.invoice_number || '-'}</span>
        </div>
        <div className="detail-item">
          <label>Fecha emisión</label>
          <span>{formatDate(payable?.issue_date)}</span>
        </div>
        <div className="detail-item">
          <label>Fecha vencimiento</label>
          <span className={payable?.days_overdue > 0 ? 'overdue-text' : ''}>
            {formatDate(payable?.due_date)}
            {payable?.days_overdue > 0 && ` (${payable.days_overdue} días vencido)`}
          </span>
        </div>
        <div className="detail-item">
          <label>Monto total</label>
          <span className="amount-detail">{formatCurrency(payable?.amount)}</span>
        </div>
        <div className="detail-item">
          <label>Pagado</label>
          <span className="paid-text">{formatCurrency(payable?.paid_amount)}</span>
        </div>
        <div className="detail-item">
          <label>Saldo pendiente</label>
          <span className="balance-text">{formatCurrency(payable?.balance)}</span>
        </div>
        <div className="detail-item">
          <label>Estado</label>
          <span className={`status-badge status-${payable?.payable_status || payable?.status}`}>
            {payable?.status === 'paid' ? 'Pagada' : (payable?.payable_status === 'overdue' ? 'Vencida' : 'Pendiente')}
          </span>
        </div>
      </div>
      
      {payable?.description && (
        <div className="detail-section">
          <label>Descripción</label>
          <p>{payable.description}</p>
        </div>
      )}
      
      {payable?.notes && (
        <div className="detail-section">
          <label>Notas</label>
          <p>{payable.notes}</p>
        </div>
      )}
      
      {payable?.payments && payable.payments.length > 0 && (
        <div className="detail-section">
          <label>Historial de pagos</label>
          <div className="payments-list">
            {payable.payments.map(p => (
              <div key={p.id} className="payment-item">
                <div className="payment-date">{formatDate(p.payment_date)}</div>
                <div className="payment-amount">{formatCurrency(p.amount)}</div>
                <div className="payment-method">{p.payment_method}</div>
                {p.reference_number && <div className="payment-ref">{p.reference_number}</div>}
                {p.central_movement_id && (
                  <div className="payment-ref">Tesorería: {p.central_movement_id}</div>
                )}
                {p.cash_central_box_id && (
                  <div className="payment-ref">
                    Caja central: {p.cash_central_box_code || p.cash_central_box_id}
                    {p.cash_central_box_name ? ` - ${p.cash_central_box_name}` : ''}
                    {p.cash_central_scope === 'business' ? ' (BUSINESS)' : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── Componente principal ───────────────────────────────────────────────────
export default function AccountingPayablePage() {
  const { user, branches = [], selectedBusiness } = useSession();
  const { showConfirm } = useConfirm();
  const alert = useAlert();

  // ─── Obtener businessId de forma robusta (igual que en RolesPage) ──────────
  const getBusinessId = useCallback(
    () => selectedBusiness?.id || user?.businessId || null,
    [selectedBusiness?.id, user?.businessId]
  );

  const businessId = getBusinessId();

  const [payables, setPayables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [branchFilter, setBranchFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [selectedPayable, setSelectedPayable] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [error, setError] = useState('');

  // ─── Cargar cuentas por pagar ─────────────────────────────────────────────
  const loadPayables = useCallback(async () => {
    if (!businessId) {
      setPayables([]);
      setLoading(false);
      return;
    }
    
    try {
      setLoading(true);
      setError('');
      let url = `/accounting-payable/payable?page=${currentPage}&limit=15&status=${statusFilter}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (typeFilter !== 'all') url += `&type=${typeFilter}`;
      url += `&branch_id=${encodeURIComponent(branchFilter)}`;
      const response = await fetchWithAuth(url);
      const data = await response.json();
      
      if (data.success) {
        setPayables(data.data || []);
        setSummary(data.summary);
      } else if (Array.isArray(data)) {
        setPayables(data);
        setSummary(null);
      } else {
        setPayables([]);
        setSummary(null);
      }
    } catch (err) {
      setError(err.message);
      await alert.error('Error al cargar cuentas por pagar');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [businessId, currentPage, statusFilter, typeFilter, search, branchFilter]);

  // ─── useEffect con carga inicial ──────────────────────────────────────────
  useEffect(() => {
    if (businessId) {
      loadPayables();
    } else {
      setLoading(false);
    }
  }, [businessId, loadPayables]);

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const handleRefresh = useCallback(async () => { 
    setRefreshing(true); 
    await loadPayables(); 
    await alert.success('Datos actualizados');
  }, [loadPayables, alert]);
  
  const handleResetFilters = useCallback(async () => { 
    setStatusFilter('pending'); 
    setTypeFilter('all'); 
    setSearch(''); 
    setBranchFilter('all');
    setCurrentPage(1); 
    await alert.success('Filtros restablecidos');
    loadPayables();
  }, [alert, loadPayables]);

  const handleCreatePayable = async (form) => {
    setSaving(true);
    try {
      const res = await fetchWithAuth('/accounting-payable/payable', { 
        method: 'POST', 
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (data.success) {
        setSaving(false);
        await alert.success('Cuenta creada exitosamente');
        setShowCreateModal(false);
        loadPayables();
      } else {
        throw new Error(data.error);
      }
    } catch (err) {
      await alert.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRegisterPayment = async (paymentData) => {
    setSaving(true);
    try {
      const res = await fetchWithAuth(`/accounting-payable/payable/${selectedPayable.id}/register-payment`, { 
        method: 'POST', 
        body: JSON.stringify(paymentData)
      });
      const data = await res.json();
      if (data.success) {
        setSaving(false);
        const centralMovementId = data.data?.centralMovementId;
        if (centralMovementId) {
          await alert.success(`Pago registrado en Tesorería (movimiento ${centralMovementId}).`);
        } else {
          await alert.warning('El pago se registró, pero no quedó vinculado a un movimiento de caja central.');
        }
        setShowPaymentModal(false);
        setSelectedPayable(null);
        loadPayables();
      } else {
        throw new Error(data.error);
      }
    } catch (err) {
      await alert.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayable = async (payable) => {
    if (payable.status === 'paid') {
      await alert.warning('No se puede eliminar una cuenta que ya está pagada');
      return;
    }

    const confirmed = await showConfirm({
      title: 'Confirmar eliminación',
      message: `¿Eliminar la cuenta por pagar "${payable.supplier_name}"?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    });

    if (!confirmed) return;

    setSaving(true);
    try {
      const res = await fetchWithAuth(`/accounting-payable/payable/${payable.id}`, {
        method: 'DELETE' 
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al eliminar');
      
      setSaving(false);
      await alert.success('Cuenta eliminada correctamente');
      loadPayables();
    } catch (err) {
      await alert.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  // ─── Exportación a Excel ──────────────────────────────────────────────────
  const handleExportXLSX = useCallback(async () => {
    if (!payables.length) { 
      await alert.warning('No hay datos para exportar'); 
      return; 
    }
    setExporting(true);
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'IDON Contabilidad';
      wb.created = new Date();

      const COLORS = {
        headerBg: '1E2840',
        sectionBg: '2563EB',
        colHeaderBg: 'DBEAFE',
        totalsBg: '1E40AF',
        rowAlt: 'F0F7FF',
        white: 'FFFFFF',
        black: '000000'
      };
      
      const border = {
        top: { style: 'thin', color: { argb: 'D1D5DB' } },
        bottom: { style: 'thin', color: { argb: 'D1D5DB' } },
        left: { style: 'thin', color: { argb: 'D1D5DB' } },
        right: { style: 'thin', color: { argb: 'D1D5DB' } }
      };
      
      const applyStyle = (cell, style) => { cell.style = style; };
      
      const styleHeader = (cell, text) => {
        cell.value = text;
        applyStyle(cell, {
          fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } },
          font: { bold: true, size: 14, color: { argb: COLORS.white }, name: 'Calibri' },
          alignment: { vertical: 'middle', horizontal: 'center' }
        });
      };
      
      const styleSection = (cell, text) => {
        cell.value = text;
        applyStyle(cell, {
          fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.sectionBg } },
          font: { bold: true, size: 10, color: { argb: COLORS.white }, name: 'Calibri' },
          alignment: { vertical: 'middle', horizontal: 'left' },
          border
        });
      };
      
      const styleColHeader = (cell, text) => {
        cell.value = text;
        applyStyle(cell, {
          fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.colHeaderBg } },
          font: { bold: true, size: 9, color: { argb: '1E3A5F' }, name: 'Calibri' },
          alignment: { vertical: 'middle', horizontal: 'center' },
          border
        });
      };
      
      const styleData = (cell, value, align = 'left', altRow = false, numFmt = null) => {
        cell.value = value;
        const style = {
          fill: altRow 
            ? { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.rowAlt } } 
            : { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.white } },
          font: { size: 9, name: 'Calibri', color: { argb: COLORS.black } },
          alignment: { vertical: 'middle', horizontal: align },
          border
        };
        if (numFmt) style.numFmt = numFmt;
        applyStyle(cell, style);
      };
      
      const styleTotals = (cell, value, align = 'center', numFmt = null) => {
        cell.value = value;
        const style = {
          fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.totalsBg } },
          font: { bold: true, size: 9, color: { argb: COLORS.white }, name: 'Calibri' },
          alignment: { vertical: 'middle', horizontal: align },
          border: {
            top: { style: 'medium', color: { argb: COLORS.white } },
            bottom: { style: 'medium', color: { argb: COLORS.white } },
            left: { style: 'thin', color: { argb: '3B82F6' } },
            right: { style: 'thin', color: { argb: '3B82F6' } }
          }
        };
        if (numFmt) style.numFmt = numFmt;
        applyStyle(cell, style);
      };

      const ws = wb.addWorksheet('Cuentas por Pagar', { 
        views: [{ showGridLines: false }], 
        pageSetup: { paperSize: 9, orientation: 'landscape' } 
      });
      
      ws.columns = [
        { key: 'proveedor', width: 30 },
        { key: 'factura', width: 18 },
        { key: 'fecha', width: 14 },
        { key: 'vencimiento', width: 14 },
        { key: 'monto', width: 15 },
        { key: 'pagado', width: 15 },
        { key: 'saldo', width: 15 },
        { key: 'estado', width: 12 }
      ];
      
      ws.mergeCells('A1:H1');
      styleHeader(ws.getCell('A1'), 'CUENTAS POR PAGAR');
      ws.getRow(1).height = 28;
      
      ws.getRow(2).height = 6;
      ws.mergeCells('A3:H3');
      styleSection(ws.getCell('A3'), '  LISTADO DE OBLIGACIONES CON PROVEEDORES');
      ws.getRow(3).height = 18;

      const headers = ['Proveedor', 'N° Factura', 'Fecha Emisión', 'Vencimiento', 'Monto Total', 'Pagado', 'Saldo Pendiente', 'Estado'];
      headers.forEach((h, i) => styleColHeader(ws.getCell(4, i + 1), h));
      ws.getRow(4).height = 16;

      let sumMonto = 0, sumPagado = 0, sumSaldo = 0;
      
      payables.forEach((p, idx) => {
        const alt = idx % 2 === 1;
        const monto = toNumber(p.amount);
        const pagado = toNumber(p.paid_amount);
        const saldo = toNumber(p.balance);
        sumMonto += monto;
        sumPagado += pagado;
        sumSaldo += saldo;
        
        const rowNum = 5 + idx;
        ws.getRow(rowNum).height = 15;
        styleData(ws.getCell(rowNum, 1), p.supplier_name || '-', 'left', alt);
        styleData(ws.getCell(rowNum, 2), p.invoice_number || '-', 'center', alt);
        styleData(ws.getCell(rowNum, 3), formatDate(p.issue_date), 'center', alt);
        styleData(ws.getCell(rowNum, 4), formatDate(p.due_date), 'center', alt);
        styleData(ws.getCell(rowNum, 5), monto, 'right', alt, '"$"#,##0.00');
        styleData(ws.getCell(rowNum, 6), pagado, 'right', alt, '"$"#,##0.00');
        styleData(ws.getCell(rowNum, 7), saldo, 'right', alt, '"$"#,##0.00');
        const estado = p.status === 'paid' ? 'Pagada' : (p.payable_status === 'overdue' ? 'Vencida' : 'Pendiente');
        styleData(ws.getCell(rowNum, 8), estado, 'center', alt);
      });
      
      const lastRow = 5 + payables.length;
      ws.getRow(lastRow).height = 18;
      styleTotals(ws.getCell(lastRow, 1), 'TOTALES', 'left');
      [2, 3, 4].forEach(c => styleTotals(ws.getCell(lastRow, c), ''));
      styleTotals(ws.getCell(lastRow, 5), sumMonto, 'right', '"$"#,##0.00');
      styleTotals(ws.getCell(lastRow, 6), sumPagado, 'right', '"$"#,##0.00');
      styleTotals(ws.getCell(lastRow, 7), sumSaldo, 'right', '"$"#,##0.00');
      styleTotals(ws.getCell(lastRow, 8), '');

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cuentas_por_pagar_${new Date().toISOString().slice(0,10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      await alert.success('Exportado a Excel');
    } catch (err) {
      setError('Error al exportar a Excel');
      await alert.error('Error al exportar a Excel');
    } finally {
      setExporting(false);
    }
  }, [payables, alert]);

  // ─── Configuración para PDF ────────────────────────────────────────────────
  const pdfConfig = useMemo(() => {
    if (!payables.length) return null;
    return {
      title: 'Cuentas por Pagar',
      kpis: [
        { label: 'Por Pagar', value: summary?.total_pending || 0, formatter: (v) => formatCurrency(v) },
        { label: 'Vencidas', value: summary?.total_overdue || 0, formatter: (v) => formatCurrency(v), bold: true },
        { label: 'Pagadas', value: summary?.total_paid || 0, formatter: (v) => formatCurrency(v) }
      ],
      sections: [{
        title: 'Listado de Obligaciones',
        columns: [
          { label: 'Proveedor', key: 'proveedor', width: 30 },
          { label: 'N° Factura', key: 'factura', width: 16 },
          { label: 'Monto Total', key: 'monto', width: 15, formatter: (v) => formatCurrency(v) },
          { label: 'Pagado', key: 'pagado', width: 15, formatter: (v) => formatCurrency(v) },
          { label: 'Saldo', key: 'saldo', width: 15, formatter: (v) => formatCurrency(v) },
          { label: 'Vencimiento', key: 'vencimiento', width: 14 },
          { label: 'Estado', key: 'estado', width: 12 }
        ],
        rows: payables.map(p => ({
          proveedor: p.supplier_name || '-',
          factura: p.invoice_number || '-',
          monto: toNumber(p.amount),
          pagado: toNumber(p.paid_amount),
          saldo: toNumber(p.balance),
          vencimiento: formatDate(p.due_date),
          estado: p.status === 'paid' ? 'Pagada' : (p.payable_status === 'overdue' ? 'Vencida' : 'Pendiente')
        }))
      }]
    };
  }, [payables, summary]);

  // ─── Columnas de la tabla ──────────────────────────────────────────────────
  const columns = useMemo(() => [
    {
      accessor: 'issue_date',
      label: 'F. Registro',
      render: (item) => <span>{formatDate(item.issue_date)}</span>
    },
    {
      accessor: 'supplier_name',
      label: 'Proveedor',
      render: (item) => (
        <span className="supplier-cell">
          {item.supplier_name}
        </span>
      )
    },
    {
      accessor: 'invoice_number',
      label: 'N° Factura',
      render: (item) => <span className="invoice-number">{item.invoice_number || '-'}</span>
    },
    {
      accessor: 'amount',
      label: 'Monto',
      align: 'right',
      render: (item) => <span className="amount">{formatCurrency(item.amount)}</span>
    },
    {
      accessor: 'paid_amount',
      label: 'Pagado',
      align: 'right',
      render: (item) => <span className="paid">{formatCurrency(item.paid_amount)}</span>
    },
    {
      accessor: 'balance',
      label: 'Saldo',
      align: 'right',
      render: (item) => <span className="balance">{formatCurrency(item.balance)}</span>
    },
    {
      accessor: 'due_date',
      label: 'Vencimiento',
      align: 'center',
      render: (item) => (
        <span className={item.days_overdue > 0 ? 'date-overdue' : 'date-normal'}>
          {formatDate(item.due_date)}
        </span>
      )
    },
    {
      accessor: 'status',
      label: 'Estado',
      align: 'center',
      render: (item) => {
        const status = item.status === 'paid' ? 'paid' : (item.payable_status === 'overdue' ? 'overdue' : 'pending');
        const label = item.status === 'paid' ? 'Pagada' : (item.payable_status === 'overdue' ? 'Vencida' : 'Pendiente');
        return <span className={`status-badge status-${status}`}>{label}</span>;
      }
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <ButtonGroup>
          <IconTextButton
            variant="info"
            size="sm"
            inline={true}
            icon={<Eye size={14} />}
            onClick={() => { setSelectedPayable(item); setShowDetailModal(true); }}
            title="Ver detalle"
          />
          {item.status !== 'paid' && (
            <IconTextButton
              variant="success"
              size="sm"
              inline={true}
              icon={<CreditCard size={14} />}
              onClick={() => { setSelectedPayable(item); setShowPaymentModal(true); }}
              title="Registrar pago"
            />
          )}
          <IconTextButton
            variant=""
            size="sm"
            inline={true}
            icon={<X size={14} />}
            onClick={() => handleDeletePayable(item)}
            title="Eliminar"
            disabled={item.status === 'paid'}
          />
        </ButtonGroup>
      )
    }
  ], [handleDeletePayable]);

  // ─── Estadísticas ──────────────────────────────────────────────────────────
  const stats = useMemo(() => [
    {
      label: 'Por Pagar',
      value: formatCurrency(summary?.total_pending || 0),
      subtext: `${summary?.pending_count || 0} facturas`
    },
    {
      label: 'Vencidas',
      value: formatCurrency(summary?.total_overdue || 0),
      subtext: `${summary?.overdue_count || 0} facturas`
    },
    {
      label: 'Pagadas',
      value: formatCurrency(summary?.total_paid || 0),
      subtext: `${summary?.paid_count || 0} facturas`
    },
  ], [summary]);

  // ─── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = useMemo(() => (
    <div
      className={`compact-page-toolbar accounting-toolbar accounting-toolbar-v5 accounting-toolbar-payable${branches.length > 1 ? ' accounting-toolbar-has-branch' : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'nowrap',
        gridTemplate: 'none',
        alignItems: 'flex-end',
        justifyContent: 'flex-start',
        gap: '8px',
        width: '100%',
      }}
    >
      <div
        className="compact-page-search-control filter-toolbar-control accounting-toolbar-search"
        style={{ flex: '0 1 590px', width: '590px', maxWidth: '590px', minWidth: '180px' }}
      >
        <span className="filter-toolbar-control-label">Buscar cuentas por pagar</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar por proveedor..."
          size="sm"
          className="compact-page-search"
          onClear={() => setSearch('')}
          autoFocus={false}
        />
      </div>
      <span
        className="filter-toolbar-intro accounting-toolbar-intro"
        style={{ flex: '0 0 auto', alignSelf: 'flex-end', marginBottom: '7px' }}
      >
        Filtrar por:
      </span>
      {branches.length > 1 && (
        <div
          className="filter-toolbar-control accounting-toolbar-control accounting-toolbar-branch"
          style={{ display: 'flex', flex: '0 1 150px', width: 'auto', minWidth: '140px' }}
        >
          <span className="filter-toolbar-control-label">Sucursal</span>
          <BranchFilter
            value={branchFilter}
            onChange={value => {
              setCurrentPage(1);
              setBranchFilter(value);
            }}
            className="combobox-compact compact-page-filter"
          />
        </div>
      )}
      <div
        className="filter-toolbar-control accounting-toolbar-control accounting-toolbar-status"
        style={{ display: 'flex', flex: '0 1 150px', width: 'auto', minWidth: '140px' }}
      >
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox forceDropup={false}
          options={[
            { value: 'pending', label: 'Pendientes' },
            { value: 'overdue', label: 'Vencidas' },
            { value: 'paid', label: 'Pagadas' },
            { value: 'all', label: 'Todas' }
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Filtrar por estado"
          filterable={false}
          size="sm"
          className="combobox-compact compact-page-filter"
        />
      </div>
      <div
        className="filter-toolbar-control accounting-toolbar-control accounting-toolbar-type"
        style={{ display: 'flex', flex: '0 1 150px', width: 'auto', minWidth: '140px' }}
      >
        <span className="filter-toolbar-control-label">Tipo</span>
        <CustomCombobox forceDropup={false}
          options={[
            { value: 'all', label: 'Todos los tipos' },
            { value: 'purchase', label: 'Compras' },
            { value: 'service', label: 'Servicios' },
            { value: 'rent', label: 'Alquiler' },
            { value: 'tax', label: 'Impuestos' },
            { value: 'utility', label: 'Servicios básicos' },
            { value: 'other', label: 'Otros' }
          ]}
          value={typeFilter}
          onChange={setTypeFilter}
          placeholder="Filtrar por tipo"
          filterable={false}
          size="sm"
          className="combobox-compact compact-page-filter"
        />
      </div>
      <div
        className="accounting-toolbar-actions"
        style={{ display: 'flex', flex: '0 0 auto', alignItems: 'flex-end', gap: '8px', marginLeft: 'auto', width: 'auto' }}
      >
        {(search || statusFilter !== 'pending' || branchFilter !== 'all' || typeFilter !== 'all') && (
          <IconTextButton
            variant=""
            size="sm"
            icon={<RefreshCw size={14} />}
            onClick={handleResetFilters}
          >
            Limpiar
          </IconTextButton>
        )}
        <ButtonGroup>
          <IconTextButton
            variant="primary"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => setShowCreateModal(true)}
          >
            Nueva Cuenta
          </IconTextButton>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<Download size={14} />}
            onClick={handleExportXLSX}
            disabled={exporting || !payables.length}
            loading={exporting}
          >
            Excel
          </IconTextButton>
          <ReportPdfButton customConfig={pdfConfig} />
        </ButtonGroup>
      </div>
    </div>
  ), [search, statusFilter, branchFilter, typeFilter, payables, exporting, pdfConfig, branches]);

  // ─── Botón de refrescar ──────────────────────────────────────────────────
  const refreshButton = useMemo(() => (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <RefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  ), [handleRefresh, refreshing]);

  // ─── Footer de la tabla ───────────────────────────────────────────────────
  const tableFooter = useMemo(() => {
    if (!payables.length) return null;
    const totalMonto = payables.reduce((sum, p) => sum + toNumber(p.amount), 0);
    const totalPagado = payables.reduce((sum, p) => sum + toNumber(p.paid_amount), 0);
    const totalSaldo = payables.reduce((sum, p) => sum + toNumber(p.balance), 0);
    
    return (
      <tr className="table-footer-totals">
        <td colSpan="3"><strong>TOTALES</strong></td>
        <td className="text-right"><strong>{formatCurrency(totalMonto)}</strong></td>
        <td className="text-right"><strong>{formatCurrency(totalPagado)}</strong></td>
        <td className="text-right"><strong>{formatCurrency(totalSaldo)}</strong></td>
        <td colSpan="2"></td>
        <td></td>
      </tr>
    );
  }, [payables]);

  const [itemsPerPage, setItemsPerPage] = useState(10);

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Cuentas por pagar"
      subtitle="Gestión de obligaciones con proveedores"
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton kpiCount={3} variant="table" />}
      error={error}
      onRetry={loadPayables}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <section className="rd-kpi-strip rd-kpi-strip-3 payable-kpi-strip" aria-label="Resumen de cuentas por pagar">
        {stats.map(stat => (
          <div className="rd-kpi" key={stat.label}>
            <div className="rd-kpi-label">{stat.label}</div>
            <div className="rd-kpi-value">{stat.value}</div>
            <div className="rd-kpi-meta">{stat.subtext}</div>
          </div>
        ))}
      </section>

      {/* Tabla */}
      <Table
        data={payables}
        columns={columns}
        keyField="id"
        title="Cuentas por Pagar"
        subtitle={`${payables.length} ${payables.length === 1 ? 'obligación' : 'obligaciones'}`}
        toolbar={toolbar}
        searchable={false}
        className="compact-page-table"
        searchPlaceholder='Buscar por proveedor'
        pagination={true}
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 15]}
        onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
        loading={loading}
        emptyMessage={
          search || statusFilter !== 'pending' || branchFilter !== 'all' || typeFilter !== 'all'
            ? 'No hay cuentas que coincidan con los filtros aplicados'
            : 'No hay cuentas por pagar registradas'
        }
        striped={true}
        hoverable={true}
        bordered={false}
        compact={true}
        footer={tableFooter}
      />

      {/* Modales */}
      {showCreateModal && (
        <CreatePayableModal 
          onClose={() => setShowCreateModal(false)} 
          onSave={handleCreatePayable} 
          saving={saving} 
        />
      )}
      
      {showPaymentModal && selectedPayable && (
        <PaymentModal 
          payable={selectedPayable} 
          branches={branches}
          onClose={() => { 
            setShowPaymentModal(false); 
            setSelectedPayable(null); 
          }} 
          onSave={handleRegisterPayment} 
          saving={saving} 
        />
      )}
      
      {showDetailModal && selectedPayable && (
        <DetailModal 
          payable={selectedPayable} 
          onClose={() => { 
            setShowDetailModal(false); 
            setSelectedPayable(null); 
          }} 
        />
      )}
    </PageTemplate>
  );
}