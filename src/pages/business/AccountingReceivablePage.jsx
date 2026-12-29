import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useSession } from '../../context/SessionContext'; 
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import {
  FiDollarSign, FiEdit2, FiTrash2, FiRefreshCw,
  FiAlertCircle, FiCheckCircle, FiClock,
  FiAlertTriangle
} from "react-icons/fi";
import PageTemplate from '../../components/PageTemplate';
import ReportLoadingSkeleton from '../../components/General/ReportLoadingSkeleton';
import ReportPdfButton from '../../components/ReportPdfGenerator';
import ReportExcelButton from '../../components/ReportExcelGenerator';
import Table from '../../components/General/Table';
import BranchFilter from '../../components/General/BranchFilter';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import SearchInput from '../../components/General/SearchInput';
import { fetchWithAuth } from '../../config/api'; 
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import usePagePermissions from '../../hooks/usePagePermissions';
import { getMetodoPagoLabel } from '../../utils/helpers';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── Helper para formatear fechas ────────────────────────────────────────────
const toNumber = (val) => Number(val) || 0;

const formatDate = (dateValue) => {
  if (!dateValue) return '-';
  const dateOnly = typeof dateValue === 'string' && dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const date = new Date(dateValue);
  return isNaN(date.getTime()) ? '-' : date.toLocaleDateString('es-EC');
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
  if (isNaN(date.getTime())) return '';
  return date.toISOString().split('T')[0];
};

const formatReceivableDueDate = dateValue => {
  const date = normalizeDate(dateValue);
  return date ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : '-';
};

const SPANISH_MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const fmtCurrency = value => `$${toNumber(value).toFixed(2)}`;

function getDateRangeFromPeriod(period, customStart, customEnd) {
  if (period === 'custom') {
    return { from: customStart || null, to: customEnd || null };
  }
  if (period === 'all') return { from: null, to: null };

  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const to = new Date(from);

  if (period === 'week') {
    const daysSinceMonday = (from.getDay() + 6) % 7;
    from.setDate(from.getDate() - daysSinceMonday);
    to.setTime(from.getTime());
    to.setDate(from.getDate() + 6);
  } else if (period === 'month') {
    from.setDate(1);
    to.setMonth(to.getMonth() + 1, 0);
  } else if (period === 'quarter') {
    from.setMonth(Math.floor(from.getMonth() / 3) * 3, 1);
    to.setMonth(from.getMonth() + 3, 0);
  } else if (period === 'year') {
    from.setMonth(0, 1);
    to.setMonth(11, 31);
  }

  const toISODate = date => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

  return { from: toISODate(from), to: toISODate(to) };
}

function getReceivableStatusLabel(status) {
  if (status === 'paid') return 'Pagado';
  if (status === 'overdue') return 'Vencido';
  if (status === 'partial') return 'Pago parcial';
  return 'Pendiente';
}

function DateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');

  const handleApply = () => {
    if (localStart && localEnd) {
      onApply(localStart, localEnd);
    }
  };

  return (
    <div className="report-date-range-picker">
      <div className="report-date-range-inputs">
        <input
          type="date"
          value={localStart}
          onChange={(e) => setLocalStart(e.target.value)}
        />
        <span>a</span>
        <input
          type="date"
          value={localEnd}
          onChange={(e) => setLocalEnd(e.target.value)}
        />
      </div>
      <div className="report-date-range-actions">
        <button onClick={onClose} className="report-btn-cancel">Cancelar</button>
        <button onClick={handleApply} className="report-btn-apply" disabled={!localStart || !localEnd}>
          Aplicar
        </button>
      </div>
    </div>
  );
}

// ─── Helper para convertir a número seguro ───────────────────────────────────
const formatPaymentMethod = (method) => {
  const normalizedMethod = String(method || '').trim().toLowerCase();
  return normalizedMethod === 'legacy' ? 'Pago histórico' : getMetodoPagoLabel(normalizedMethod);
};

function ReceivablePaymentsHistory({ receivableId }) {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadPayments = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetchWithAuth(`/accounting-receivable/receivables/${receivableId}/payments`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudo cargar el historial');
        if (active) setPayments(Array.isArray(data.data) ? data.data : []);
      } catch (err) {
        if (active) setError(err.message || 'No se pudo cargar el historial');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadPayments();
    return () => { active = false; };
  }, [receivableId]);

  return (
    <section style={{ marginTop: '24px' }}>
      <h3 style={{ margin: '0 0 14px', fontSize: '18px' }}>Historial de pagos</h3>
      {loading && <p>Cargando pagos...</p>}
      {error && <div className="alert alert-error">{error}</div>}
      {!loading && !error && !payments.length && <p>No hay pagos registrados.</p>}
      {!loading && !error && payments.length > 0 && (
        <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
          <table style={{ width: '100%', minWidth: '780px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead style={{ background: '#f8fafc', color: '#475569' }}>
              <tr>
                {['Fecha', 'Monto', 'Método', 'Referencia', 'Notas', 'Registrado por'].map(label => (
                  <th key={label} style={{ padding: '11px 12px', textAlign: 'left', whiteSpace: 'nowrap', borderBottom: '1px solid #e2e8f0' }}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payments.map((payment, index) => {
                const paidAt = payment.paid_at
                  ? new Intl.DateTimeFormat('es-EC', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hourCycle: 'h23',
                    timeZone: 'America/Guayaquil',
                  }).format(new Date(payment.paid_at))
                  : '—';
                const cellStyle = {
                  padding: '11px 12px',
                  borderBottom: index === payments.length - 1 ? 'none' : '1px solid #e2e8f0',
                  background: index % 2 ? '#f8fafc' : '#fff',
                  color: '#334155',
                  verticalAlign: 'top',
                };
                return (
                  <tr key={payment.id}>
                    <td style={{ ...cellStyle, whiteSpace: 'nowrap' }}>{paidAt}</td>
                    <td style={{ ...cellStyle, whiteSpace: 'nowrap', fontWeight: 600 }}>${toNumber(payment.amount).toFixed(2)}</td>
                    <td style={cellStyle}>{formatPaymentMethod(payment.payment_method)}</td>
                    <td style={cellStyle}>{payment.reference_number || '—'}</td>
                    <td style={{ ...cellStyle, minWidth: '140px' }}>{payment.notes || '—'}</td>
                    <td style={{ ...cellStyle, minWidth: '130px' }}>{payment.registered_by_name || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ─── Modal de Edición de Cuenta por Cobrar ──────────────────────────────────
function ReceivableEditModal({ receivable, customers, onClose, onSave, saving, viewOnly = false }) {
  const [form, setForm] = useState({
    customer_id: '',
    customer_cedula: '',
    amount: '',
    description: '',
    due_date: '',
    invoice_number: '',
    status: 'pending',
    notes: ''
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (receivable) {
      setForm({
        customer_id: receivable.customer_id || '',
        customer_cedula: receivable.customer_cedula || '',
        amount: receivable.amount || '',
        description: receivable.description || '',
        due_date: receivable.due_date?.split('T')[0] || '',
        invoice_number: receivable.invoice_number || receivable.order_number || '',
        status: receivable.status || 'pending',
        notes: receivable.notes || ''
      });
    }
  }, [receivable]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (viewOnly) return;
    if (!form.customer_id) {
      setError('Seleccione un cliente');
      return;
    }
    if (!form.amount || parseFloat(form.amount) <= 0) {
      setError('El monto debe ser mayor a 0');
      return;
    }
    if (!form.description.trim()) {
      setError('La descripción es requerida');
      return;
    }
    if (!form.due_date) {
      setError('La fecha de vencimiento es requerida');
      return;
    }
    
    onSave({
      ...form,
      amount: parseFloat(form.amount),
      customer_cedula: form.customer_cedula
    });
  };

  const selectedCustomer = customers.find(c => c.id === form.customer_id);
  const customerName = selectedCustomer?.name || receivable?.customer_name || '';
  const isPaid = receivable?.status === 'paid';
  const readOnly = isPaid || viewOnly;

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={viewOnly ? 'Cuenta por cobrar e historial' : 'Editar cuenta por cobrar'}
      size={viewOnly ? 'xl' : 'lg'}
      footer={
        <ButtonGroup>
          <IconTextButton
            variant=""
            size="md"
            onClick={onClose}
            disabled={saving}
          >
            {viewOnly ? 'Cerrar' : 'Cancelar'}
          </IconTextButton>
          {!viewOnly && (
            <IconTextButton
              variant="primary"
              size="md"
              type="submit"
              disabled={saving || isPaid}
              loading={saving}
              form="receivable-edit-form"
            >
              {isPaid ? 'Cuenta pagada - No editable' : (saving ? 'Guardando...' : 'Guardar cambios')}
            </IconTextButton>
          )}
        </ButtonGroup>
      }
    >
      {error && (
        <div className="alert alert-error" style={{ marginBottom: '16px' }}>
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      {isPaid && (
        <div className="alert alert-info" style={{ marginBottom: '16px' }}>
          <FiCheckCircle size={16} /> Esta cuenta ya está pagada y no se puede modificar.
        </div>
      )}

      {viewOnly ? (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          {[
            ['N° Factura/Comprobante', form.invoice_number || '—'],
            ['Cliente', customerName || '—'],
            ['Monto', `$${toNumber(form.amount).toFixed(2)}`],
            ['Descripción', form.description || '—'],
            ['Fecha de vencimiento', formatDate(form.due_date)],
            ['Estado', form.status === 'pending' ? 'Pendiente' : form.status === 'partial' ? 'Pago parcial' : form.status === 'paid' ? 'Pagado' : form.status === 'overdue' ? 'Vencido' : 'Pendiente'],
          ].map(([label, value]) => (
            <div key={label} style={{ padding: '12px 14px', border: '1px solid #e2e8f0', borderRadius: '9px', background: '#f8fafc', minWidth: 0 }}>
              <div style={{ marginBottom: '5px', color: '#64748b', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>{label}</div>
              <div style={{ color: '#1e293b', fontSize: '14px', fontWeight: 500, overflowWrap: 'anywhere' }}>{value}</div>
            </div>
          ))}
          {form.notes && (
            <div style={{ gridColumn: '1 / -1', padding: '12px 14px', border: '1px solid #e2e8f0', borderRadius: '9px', background: '#fff' }}>
              <div style={{ marginBottom: '5px', color: '#64748b', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>Notas</div>
              <div style={{ color: '#334155', fontSize: '14px', overflowWrap: 'anywhere' }}>{form.notes}</div>
            </div>
          )}
        </section>
      ) : (
        <form id="receivable-edit-form" onSubmit={handleSubmit} style={{ padding: '0' }}>
          <div className="form-row">
            <div className="form-group">
              <label>N° Factura/Comprobante</label>
              <input type="text" value={form.invoice_number} disabled={true} placeholder="Factura #" />
            </div>
            <div className="form-group">
              <label>Cliente *</label>
              <input type="text" value={customerName} disabled={true} placeholder="Cliente" />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Monto *</label>
              <input type="number" step="0.01" value={form.amount} disabled={true} placeholder="0.00" />
            </div>
            <div className="form-group">
              <label>Descripción *</label>
              <input type="text" value={form.description} disabled={true} placeholder="Ej: Venta de productos, Servicio..." />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Fecha de vencimiento *</label>
              <input
                type="date"
                value={form.due_date}
                onChange={e => setForm({ ...form, due_date: e.target.value })}
                disabled={readOnly}
              />
            </div>
            <div className="form-group">
              <label>Estado</label>
              <input
                type="text"
                value={form.status === 'pending' ? 'Pendiente' : form.status === 'partial' ? 'Pago parcial' : form.status === 'paid' ? 'Pagado' : form.status === 'overdue' ? 'Vencido' : 'Pendiente'}
                disabled={true}
                placeholder="Estado"
              />
            </div>
          </div>
          <div className="form-group">
            <label>Notas (opcional)</label>
            <textarea
              value={form.notes}
              onChange={e => setForm({ ...form, notes: e.target.value })}
              rows={3}
              placeholder="Notas adicionales..."
              disabled={readOnly}
            />
          </div>
        </form>
      )}
      <ReceivablePaymentsHistory receivableId={receivable.id} />
    </Modal>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function AccountingReceivablePage() {
  const { user, branches = [], selectedBusiness, activeCashSession } = useSession();
  const navigate = useNavigate();
  const { accessiblePages, isLoading: navigationLoading } = useBusinessNavigation();
  const receivablePermissions = usePagePermissions('accounting', 'accounting.receivable');
  const canCollectReceivables =
    receivablePermissions.canPerformSpecialAction('Registrar cobro');
  const canUpdateReceivables = receivablePermissions.canUpdate;
  const canDeleteReceivables = receivablePermissions.canDelete;
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const canUsePosSales = accessiblePages.some(page => page.moduleCode === 'pos' && page.code === 'pos.sales');
  const canUsePosGeneral = accessiblePages.some(page => page.moduleCode === 'pos' && page.code === 'pos.general');
  const canUsePosRetail = accessiblePages.some(page => page.moduleCode === 'pos' && page.code === 'pos.retail');
  const canUsePosWater = accessiblePages.some(
    page => page.moduleCode === 'activos_retornables' && page.code === 'activos_retornables.rutas'
  );

  // ─── Obtener businessId de forma robusta (igual que en RolesPage) ──────────
  const getBusinessId = useCallback(
    () => selectedBusiness?.id || user?.businessId || null,
    [selectedBusiness?.id, user?.businessId]
  );

  const businessId = getBusinessId();

  const [receivables, setReceivables] = useState([]);
  const [receivableSummary, setReceivableSummary] = useState(null);
  const [receivableTotalCount, setReceivableTotalCount] = useState(0);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [dateRange, setDateRange] = useState('all');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingReceivable, setEditingReceivable] = useState(null);
  const [receivableModalViewOnly, setReceivableModalViewOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingReceivablePayment, setPendingReceivablePayment] = useState(null);

  // ─── Cargar cuentas por cobrar ──────────────────────────────────────────
  const loadReceivables = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!businessId) {
        setReceivables([]);
        setReceivableSummary(null);
        setReceivableTotalCount(0);
        return;
      }

      const params = new URLSearchParams({ branch_id: branchFilter });
      const response = await fetchWithAuth(`/accounting-receivable/receivables?${params.toString()}`);
      const data = await response.json();
      const rows = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
      setReceivableSummary(data?.summary || null);
      setReceivableTotalCount(Number(data?.pagination?.total) || rows.length);
      setReceivables(rows.map(row => ({
        ...row,
        status: row.receivable_status || row.status,
      })));
    } catch (err) {
      setReceivables([]);
      setReceivableSummary(null);
      setReceivableTotalCount(0);
      setError(err.message || 'Error al cargar cuentas por cobrar');
    } finally {
      setLoading(false);
    }
  }, [businessId, branchFilter]);

  // ─── Cargar clientes ──────────────────────────────────────────────────────
  const loadCustomers = useCallback(async () => {
    try {
      if (!businessId) {
        setCustomers([]);
        return;
      }

      const response = await fetchWithAuth('/customers');
      const data = await response.json();
      const rows = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
      setCustomers(rows);
    } catch (err) {
      setCustomers([]);
    }
  }, [businessId]);

  // ─── Cargar datos al montar y cuando cambie businessId ──────────────────
  useEffect(() => {
    if (businessId) {
      loadReceivables();
      loadCustomers();
    } else {
      setLoading(false);
    }
  }, [businessId, loadReceivables, loadCustomers]);

  // ─── Opciones de fecha y estado ──────────────────────────────────────────
  const dateOptions = useMemo(() => ([
    { value: 'all', label: 'Todas las fechas' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' }
  ]), []);

  const statusOptions = useMemo(() => ([
    { value: 'all', label: 'Todos los estados' },
    { value: 'pending', label: 'Pendiente' },
    { value: 'partial', label: 'Pago parcial' },
    { value: 'paid', label: 'Pagado' },
    { value: 'overdue', label: 'Vencido' }
  ]), []);

  const resolvedRange = useMemo(
    () => getDateRangeFromPeriod(dateRange, customStartDate, customEndDate),
    [dateRange, customStartDate, customEndDate]
  );

  const periodSpanish = useMemo(() => {
    const { from, to } = resolvedRange;
    if (!from || !to) return '';

    const [fromYear, fromMonth] = from.split('-');
    const [toYear, toMonth] = to.split('-');
    const formatDateSpanish = value => {
      const [year, month, day] = value.split('-');
      return `${day}/${month}/${year}`;
    };

    if (fromYear === toYear && fromMonth === toMonth) {
      const monthName = SPANISH_MONTHS[Number(fromMonth) - 1];
      if (monthName) {
        return `${monthName.toLocaleLowerCase('es-EC')} ${fromYear} al ${formatDateSpanish(to)}`;
      }
    }

    return `${formatDateSpanish(from)} al ${formatDateSpanish(to)}`;
  }, [resolvedRange]);

  const handleDateRangeChange = useCallback((value) => {
    if (value === 'custom') {
      setShowCustomDate(true);
      return;
    }
    setDateRange(value);
    setShowCustomDate(false);
    setCustomStartDate('');
    setCustomEndDate('');
  }, []);

  const handleApplyCustomDate = useCallback((start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
    setDateRange('custom');
    setShowCustomDate(false);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearch('');
    setStatusFilter('all');
    setBranchFilter('all');
    setDateRange('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setShowCustomDate(false);
    setBranchFilter('all');
  }, []);

  // ─── Filtrado de cuentas ──────────────────────────────────────────────────
  const filteredReceivables = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let rangeStart = null;
    let rangeEnd = null;

    if (dateRange === 'day') {
      rangeStart = today;
      rangeEnd = today;
    } else if (dateRange === 'week') {
      const weekStart = new Date(today);
      const day = weekStart.getDay();
      const diff = day === 0 ? 6 : day - 1;
      weekStart.setDate(weekStart.getDate() - diff);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      rangeStart = weekStart;
      rangeEnd = weekEnd;
    } else if (dateRange === 'month') {
      rangeStart = new Date(today.getFullYear(), today.getMonth(), 1);
      rangeEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    } else if (dateRange === 'quarter') {
      const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
      rangeStart = new Date(today.getFullYear(), quarterStartMonth, 1);
      rangeEnd = new Date(today.getFullYear(), quarterStartMonth + 3, 0);
    } else if (dateRange === 'year') {
      rangeStart = new Date(today.getFullYear(), 0, 1);
      rangeEnd = new Date(today.getFullYear(), 11, 31);
    } else if (dateRange === 'custom' && customStartDate && customEndDate) {
      rangeStart = new Date(`${customStartDate}T00:00:00`);
      rangeEnd = new Date(`${customEndDate}T23:59:59`);
    }

    return receivables.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }

      if (searchTerm) {
        const searchable = [item.customer_name, item.description, item.order_number, item.invoice_number, item.customer_cedula]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!searchable.includes(searchTerm)) return false;
      }

      if (rangeStart && rangeEnd) {
        const dueDate = normalizeDate(item.due_date);
        if (!dueDate) return false;
        const due = new Date(`${dueDate}T00:00:00`);
        if (due < rangeStart || due > rangeEnd) return false;
      }

      return true;
    });
  }, [receivables, search, statusFilter, dateRange, customStartDate, customEndDate]);

  // ─── Estadísticas ──────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const totalReceivable = filteredReceivables.reduce((sum, r) => sum + toNumber(r.amount), 0);
    const totalPaid = filteredReceivables.reduce((sum, r) => {
      const amount = toNumber(r.amount);
      const balance = r.balance == null ? null : toNumber(r.balance);
      const paid = balance === null
        ? toNumber(r.paid_amount || (r.status === 'paid' ? amount : 0))
        : Math.max(0, amount - balance);
      return sum + paid;
    }, 0);
    const totalPending = filteredReceivables
      .filter(r => r.status === 'pending' || r.status === 'partial')
      .reduce((sum, r) => sum + toNumber(r.balance !== undefined ? r.balance : r.amount), 0);
    const totalOverdue = filteredReceivables
      .filter(r => r.status === 'overdue')
      .reduce((sum, r) => sum + toNumber(r.balance !== undefined ? r.balance : r.amount), 0);

    return {
      total_receivable: totalReceivable,
      total_paid: totalPaid,
      total_pending: totalPending,
      total_overdue: totalOverdue,
    };
  }, [filteredReceivables]);

  const sortedReceivables = useMemo(() => filteredReceivables
    .map(receivable => ({
      ...receivable,
      customer_name: receivable.customer_name || 'Sin cliente',
      description: receivable.description || '—',
      order_number: receivable.order_number || receivable.invoice_number || '—',
      due_date: receivable.due_date,
      status: getReceivableStatusLabel(receivable.status),
      total_amount: toNumber(receivable.total_amount ?? receivable.amount ?? receivable.monto_total),
      pending_balance: toNumber(
        receivable.pending_balance
          ?? receivable.saldo_pendiente
          ?? receivable.balance
          ?? (receivable.status === 'paid' ? 0 : receivable.amount)
      ),
    }))
    .sort((a, b) => (
      normalizeDate(a.due_date).localeCompare(normalizeDate(b.due_date))
      || a.customer_name.localeCompare(b.customer_name, 'es')
    )), [filteredReceivables]);

  const totals = useMemo(() => {
    const hasCompleteApiSummary = ['total_paid', 'total_pending', 'total_overdue']
      .every(key => receivableSummary?.[key] !== undefined && receivableSummary?.[key] !== null);
    const canUseApiSummary = hasCompleteApiSummary
      && receivableTotalCount === receivables.length
      && !search.trim()
      && statusFilter === 'all'
      && dateRange === 'all'
      && !customStartDate
      && !customEndDate;

    if (canUseApiSummary) {
      const pending = toNumber(receivableSummary.total_pending)
        + toNumber(receivableSummary.total_overdue);
      const overdue = toNumber(receivableSummary.total_overdue);
      const paid = toNumber(receivableSummary.total_paid);
      return {
        total: toNumber(receivableSummary.total_receivable ?? receivableSummary.total_amount)
          || paid + pending,
        paid,
        pending,
        overdue,
      };
    }

    const total = sortedReceivables.reduce((sum, row) => sum + row.total_amount, 0);
    const pending = sortedReceivables.reduce((sum, row) => sum + row.pending_balance, 0);
    const overdue = sortedReceivables
      .filter(row => row.status.toLowerCase().includes('vencid'))
      .reduce((sum, row) => sum + row.pending_balance, 0);
    return { total, paid: total - pending, pending, overdue };
  }, [
    customEndDate,
    customStartDate,
    dateRange,
    receivableSummary,
    receivableTotalCount,
    receivables.length,
    search,
    sortedReceivables,
    statusFilter,
  ]);

  const receivableColumns = useMemo(() => [
    { label: 'Cliente', key: 'customer_name', align: 'left', width: 28 },
    { label: 'Descripción', key: 'description', align: 'left', width: 24 },
    { label: 'N° Orden', key: 'order_number', align: 'left', width: 14 },
    { label: 'Vencimiento', key: 'due_date', align: 'center', width: 14, formatter: formatReceivableDueDate },
    { label: 'Estado', key: 'status', align: 'center', width: 12 },
    { label: 'Monto Total', key: 'total_amount', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
    { label: 'Saldo Pendiente', key: 'pending_balance', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  ], []);

  const getFilename = useCallback(
    () => `cuentas_por_cobrar_${new Date().toISOString().slice(0, 10)}`,
    []
  );

  const excelConfig = useMemo(() => {
    const period = periodSpanish
      ? `Período: ${periodSpanish}`
      : `Generado: ${new Date().toLocaleString('es-EC')}`;
    const signatures = [
      { name: user?.firstName || user?.nombre || 'Usuario', role: 'Responsable del Reporte', date: new Date().toISOString() },
      { name: 'Gerencia', role: 'Aprobación', date: new Date().toISOString() },
    ];

    return {
      title: 'CUENTAS POR COBRAR',
      subtitle: 'Resumen ejecutivo y listado de cuentas por cobrar',
      period,
      filename: getFilename(),
      confidential: true,
      sheetName: 'Cuentas por Cobrar',
      kpis: [
        { label: 'Total por cobrar', value: totals.total, formatter: fmtCurrency, bold: true },
        { label: 'Pagado', value: totals.paid, formatter: fmtCurrency },
        { label: 'Pendiente', value: totals.pending, formatter: fmtCurrency, bold: true },
        { label: 'Vencido', value: totals.overdue, formatter: fmtCurrency, bold: true },
      ],
      columns: receivableColumns,
      sections: [{
        title: 'LISTADO DE CUENTAS POR COBRAR',
        columns: receivableColumns,
        rows: sortedReceivables,
        showTotals: true,
      }],
      observations: [
        `Reporte generado para el período ${periodSpanish || 'todas las fechas'}.`,
        `Total de cuentas: ${sortedReceivables.length}.`,
        'Las cifras están expresadas en dólares americanos (USD).',
      ],
      signatures,
    };
  }, [getFilename, periodSpanish, receivableColumns, sortedReceivables, totals, user]);

  const pdfConfig = useMemo(() => ({
    ...excelConfig,
    landscape: false,
    sections: excelConfig.sections.map(section => ({
      ...section,
      columns: section.columns.map(column => ({
        label: column.label,
        key: column.key,
        align: column.align,
        formatter: column.formatter
          || (column.numFmt?.includes('"$"') ? fmtCurrency : undefined),
        total: column.total,
      })),
    })),
    chartRefs: [],
  }), [excelConfig]);

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadReceivables();
    await loadCustomers();
    setRefreshing(false);
  }, [loadReceivables, loadCustomers]);

  const handleSaveReceivable = async (form) => {
    setSaving(true);
    setError('');
    try {
      const url = `/accounting-receivable/receivables/${editingReceivable.id}`;
      const method = 'PUT';
      const res = await fetchWithAuth(url, { method, body: JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar');
      setShowEditModal(false);
      setEditingReceivable(null);
      loadReceivables();
      setSaving(false);
      await alert.success('Cuenta por cobrar actualizada correctamente');
    } catch (e) {
      setError(e.message);
      await alert.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  // ─── Eliminar con confirmación y auditoría ──────────────────────────────
  const handleDeleteReceivable = useCallback(async (receivable) => {
    if (!canDeleteReceivables) return;
    if (receivable.status === 'paid') {
      await alert.warning('No se puede eliminar una cuenta que ya está pagada');
      return;
    }

    const confirmed = await showConfirm({
      title: 'Confirmar eliminación',
      message: `¿Eliminar la cuenta por cobrar "${receivable.description || 'sin descripción'}"?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    });

    if (!confirmed) return;

    setSaving(true);
    try {
      const userId = user?.id || user?.userId || null;
      const userName = user?.firstName || user?.first_name || user?.nombre || user?.name || 'Usuario';
      const userEmail = user?.email || '';

      const descriptionText = receivable.description || 'sin descripción';
      const customerName = receivable.customer_name || 'Sin cliente';
      const invoiceNumber = receivable.invoice_number || '';
      const orderNumber = receivable.order_number || '';
      const amount = toNumber(receivable.amount).toFixed(2);
      
      let auditDescription = `Cuenta por cobrar eliminada: ${descriptionText}`;
      if (orderNumber) auditDescription += ` - Orden #${orderNumber}`;
      if (invoiceNumber && invoiceNumber !== orderNumber) auditDescription += ` - Factura #${invoiceNumber}`;
      auditDescription += ` - Cliente: ${customerName}`;

      const auditPayload = {
        user_id: userId,
        user_name: userName,
        user_email: userEmail,
        table_name: 'accounts_receivable',
        action: 'DELETE',
        record_id: null,
        old_values: {
          id: receivable.id,
          customer_id: receivable.customer_id,
          customer_name: receivable.customer_name,
          customer_cedula: receivable.customer_cedula,
          amount: receivable.amount,
          description: receivable.description,
          due_date: receivable.due_date,
          status: receivable.status,
          invoice_number: receivable.invoice_number,
          order_number: receivable.order_number,
          notes: receivable.notes
        },
        new_values: null,
        description: auditDescription
      };

      const auditResponse = await fetchWithAuth('/audit-log', {
        method: 'POST',
        body: JSON.stringify(auditPayload),
      });

      if (!auditResponse.ok) {
        const auditError = await auditResponse.json().catch(() => ({}));
        throw new Error(`Error al registrar auditoría: ${auditError.detail || auditError.error || 'Error desconocido'}`);
      }

      const res = await fetchWithAuth(`/accounting-receivable/receivables/${receivable.id}`, { 
        method: 'DELETE',
        body: JSON.stringify({
          user_id: userId,
          user_name: userName,
          user_email: userEmail
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al eliminar');
      
      loadReceivables();
      
      setSaving(false);
      await alert.success(
        `Cuenta por cobrar eliminada: ${descriptionText}`,
        'Cuenta Eliminada'
      );
    } catch (e) {
      setError(e.message);
      await alert.error(e.message);
    } finally {
      setSaving(false);
    }
  }, [canDeleteReceivables, user, showConfirm, alert, loadReceivables]);

  // ─── Navegación a POS para cobro ──────────────────────────────────────────
  const navigateToPos = useCallback((receivable, path) => {
    const orderNum = receivable.order_number || receivable.invoice_number;
    const cedula = receivable.customer_cedula || receivable.customer_document || '9999999999';
    const nombre = receivable.customer_name || 'CONSUMIDOR FINAL';
    const email = receivable.customer_email || '';
    const telefono = receivable.customer_phone || '';
    const direccion = receivable.customer_address || '';
    
    navigate(path, {
      state: { 
        receivableId: receivable.id,
        receivableAmount: toNumber(receivable.amount),
        receivableBalance: toNumber(receivable.balance ?? receivable.amount),
        receivableDueDate: receivable.due_date || null,
        receivableStatus: receivable.status || 'pending',
        orderNumber: orderNum, 
        customerCedula: cedula,
        customerName: nombre,
        customerEmail: email,
        customerPhone: telefono,
        customerAddress: direccion,
        fromReceivable: true,
        centralPostingMode: activeCashSession ? 'journey_close' : 'immediate',
        cashSessionId: activeCashSession?.session_id || activeCashSession?.id || null,
      } 
    });
  }, [activeCashSession, navigate]);

  const handleNavigateToPayment = useCallback((receivable) => {
    if (!canCollectReceivables) return;
    if (navigationLoading) {
      alert.info('Cargando los accesos disponibles a los POS. Intente nuevamente en unos segundos.');
      return;
    }

    const availablePoses = [
      canUsePosGeneral && '/app/pos/pos.general',
      canUsePosRetail && '/app/pos/pos.retail',
      canUsePosSales && '/app/pos/pos.sales',
      canUsePosWater && '/app/pos/pos.water_pos'
    ].filter(Boolean);

    if (availablePoses.length > 1) {
      setPendingReceivablePayment(receivable);
    } else if (availablePoses.length === 1) {
      navigateToPos(receivable, availablePoses[0]);
    } else {
      alert.error('No tiene acceso a POS Retail, POS General, POS Ventas ni POS de Rutas para cobrar esta cuenta.');
    }
  }, [alert, canCollectReceivables, canUsePosGeneral, canUsePosRetail, canUsePosSales, canUsePosWater, navigationLoading, navigateToPos]);

  const choosePaymentPos = useCallback((path) => {
    if (!pendingReceivablePayment) return;
    navigateToPos(pendingReceivablePayment, path);
    setPendingReceivablePayment(null);
  }, [navigateToPos, pendingReceivablePayment]);

  // ─── Abrir modal de edición ──────────────────────────────────────────────
  const openEditReceivable = useCallback((receivable) => {
    if (!canUpdateReceivables) return;
    if (receivable.status === 'paid') {
      alert.warning('No se puede editar una cuenta que ya está pagada');
      return;
    }
    setEditingReceivable(receivable);
    setReceivableModalViewOnly(false);
    setError('');
    setShowEditModal(true);
  }, [alert, canUpdateReceivables]);

  const openReceivableHistory = useCallback((receivable) => {
    setEditingReceivable(receivable);
    setReceivableModalViewOnly(true);
    setError('');
    setShowEditModal(true);
  }, []);

  // ─── Badge de estado ──────────────────────────────────────────────────────
  const getStatusBadge = (status) => {
    const config = {
      pending: { label: 'Pendiente', icon: <FiClock size={12} />, class: 'pending' },
      partial: { label: 'Pago parcial', icon: <FiAlertTriangle size={12} />, class: 'partial' },
      paid: { label: 'Pagado', icon: <FiCheckCircle size={12} />, class: 'paid' },
      overdue: { label: 'Vencido', icon: <FiAlertCircle size={12} />, class: 'overdue' }
    };
    const c = config[status] || config.pending;
    return (<span className={`status-badge status-${c.class}`}>{c.icon} {c.label}</span>);
  };

  // ─── Columnas de la tabla ──────────────────────────────────────────────────
  const columns = useMemo(() => [
    {
      accessor: 'customer_name',
      label: 'Cliente',
      render: (item) => (
        <div className="customer-cell">
          <strong>{item.customer_name}</strong>
          {item.customer_phone && <small>{item.customer_phone}</small>}
        </div>
      )
    },
    {
      accessor: 'order_number',
      label: 'N° Orden',
      render: (item) => <span>{item.order_number || '—'}</span>
    },
    {
      accessor: 'due_date',
      label: 'Fecha vencimiento',
      align: 'center',
      render: (item) => {
        const isOverdue = new Date(item.due_date) < new Date() && item.status !== 'paid';
        return <span className={isOverdue ? 'overdue-date' : ''}>{formatDate(item.due_date)}</span>;
      }
    },
    {
      accessor: 'status',
      label: 'Estado',
      align: 'center',
      render: (item) => getStatusBadge(item.status)
    },
    {
      accessor: 'amount',
      label: 'Monto total',
      align: 'right',
      render: (item) => <span>${toNumber(item.amount).toFixed(2)}</span>
    },
    {
      accessor: 'balance',
      label: 'Saldo pendiente',
      align: 'right',
      render: (item) => {
        const remaining = toNumber(item.balance !== undefined ? item.balance : item.amount);
        return <span className="pending-amount">${remaining.toFixed(2)}</span>;
      }
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => {
        const isPaid = item.status === 'paid';
        return (
          <div className="action-buttons" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', flexWrap: 'nowrap' }}>
            {!isPaid && canCollectReceivables && (
              <IconTextButton
                variant="success"
                size="sm"
                inline={true}
                icon={<FiDollarSign size={14} />}
                onClick={() => handleNavigateToPayment(item)}
                title="Ir a cobrar"
              />
            )}
            <IconTextButton
              variant="info"
              size="sm"
              inline={true}
              icon={<FiClock size={14} />}
              onClick={() => openReceivableHistory(item)}
              title="Historial de pagos"
            />
            {canUpdateReceivables && (
              <IconTextButton
                variant="info"
                size="sm"
                inline={true}
                icon={<FiEdit2 size={14} />}
                onClick={() => openEditReceivable(item)}
                title={isPaid ? "Cuenta pagada - No editable" : "Editar"}
                disabled={isPaid}
              />
            )}
            {canDeleteReceivables && (
              <IconTextButton
                variant="danger"
                size="sm"
                inline={true}
                icon={<FiTrash2 size={14} />}
                onClick={() => handleDeleteReceivable(item)}
                title={isPaid ? "Cuenta pagada - No se puede eliminar" : "Eliminar"}
                disabled={isPaid}
              />
            )}
          </div>
        );
      }
    }
  ], [
    canCollectReceivables,
    canDeleteReceivables,
    canUpdateReceivables,
    handleDeleteReceivable,
    handleNavigateToPayment,
    openEditReceivable,
    openReceivableHistory
  ]);

  // ─── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = useMemo(() => (
    <div
      className={`compact-page-toolbar accounting-toolbar accounting-toolbar-v5 accounting-toolbar-receivable${branches.length > 1 ? ' accounting-toolbar-has-branch' : ''}`}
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
        <span className="filter-toolbar-control-label">Buscar cuentas por cobrar</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar por cliente, descripción o factura..."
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
            onChange={setBranchFilter}
            className="combobox-compact compact-page-filter"
          />
        </div>
      )}
      <label
        className="compact-page-period filter-toolbar-control accounting-toolbar-control accounting-toolbar-period"
        style={{ display: 'flex', flex: '0 1 150px', width: 'auto', minWidth: '140px' }}
      >
        <span>Período</span>
        <CustomCombobox forceDropup={false}
          options={dateOptions}
          value={dateRange}
          onChange={handleDateRangeChange}
          placeholder="Todas las fechas"
          filterable={false}
          size="sm"
          className="combobox-compact compact-page-filter"
        />
      </label>
      <div
        className="filter-toolbar-control accounting-toolbar-control accounting-toolbar-status"
        style={{ display: 'flex', flex: '0 1 150px', width: 'auto', minWidth: '140px' }}
      >
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox forceDropup={false}
          options={statusOptions}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          filterable={false}
          size="sm"
          className="combobox-compact compact-page-filter"
        />
      </div>
      <div
        className="accounting-toolbar-actions"
        style={{ display: 'flex', flex: '0 0 auto', alignItems: 'flex-end', gap: '8px', marginLeft: 'auto', width: 'auto' }}
      >
        {(search || statusFilter !== 'all' || branchFilter !== 'all' || dateRange !== 'all' || customStartDate || customEndDate) && (
          <IconTextButton variant="" size="sm" icon={<FiRefreshCw size={14} />} onClick={handleClearFilters}>
            Limpiar
          </IconTextButton>
        )}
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
  ), [search, statusFilter, branchFilter, excelConfig, pdfConfig, resolvedRange, dateRange, customStartDate, customEndDate, dateOptions, statusOptions, handleClearFilters, handleDateRangeChange, branches]);

  // ─── Botón de refrescar ──────────────────────────────────────────────────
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

  // ─── Footer de la tabla ───────────────────────────────────────────────────
  const tableFooter = useMemo(() => {
    if (!filteredReceivables.length) return null;
    const totalMonto = filteredReceivables.reduce((sum, r) => sum + toNumber(r.amount), 0);
    const totalSaldo = filteredReceivables.reduce((sum, r) => sum + toNumber(r.balance !== undefined ? r.balance : r.amount), 0);
    
    return (
      <tr className="table-footer-totals">
        <td colSpan="5"><strong>TOTALES</strong></td>
        <td className="text-right"><strong>${totalMonto.toFixed(2)}</strong></td>
        <td className="text-right"><strong>${totalSaldo.toFixed(2)}</strong></td>
        <td></td>
      </tr>
    );
  }, [filteredReceivables]);

  const [itemsPerPage, setItemsPerPage] = useState(10);

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Cuentas por cobrar"
      subtitle="Gestión de créditos y cobranzas a clientes"
      theme="business"
      loading={loading}
      loadingContent={<ReportLoadingSkeleton variant="table" />}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      {error && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      <section className="rd-kpi-strip" aria-label="Resumen de cuentas por cobrar">
        <div className="rd-kpi">
          <div className="rd-kpi-label">Total por cobrar</div>
          <div className="rd-kpi-value">${stats.total_receivable.toFixed(2)}</div>
        </div>
        <div className="rd-kpi">
          <div className="rd-kpi-label">Pagado</div>
          <div className="rd-kpi-value">${stats.total_paid.toFixed(2)}</div>
        </div>
        <div className="rd-kpi">
          <div className="rd-kpi-label">Pendiente</div>
          <div className="rd-kpi-value">${stats.total_pending.toFixed(2)}</div>
        </div>
        <div className="rd-kpi">
          <div className="rd-kpi-label">Vencido</div>
          <div className="rd-kpi-value">${stats.total_overdue.toFixed(2)}</div>
        </div>
      </section>

      {/* Tabla */}
      <div className="report-table-container">
        <Table
          data={filteredReceivables}
          columns={columns}
          keyField="id"
          title="Cuentas por Cobrar"
          subtitle={`${filteredReceivables.length} ${filteredReceivables.length === 1 ? 'cuenta' : 'cuentas'}`}
          toolbar={toolbar}
          searchable={false}
          className="accounting-receivable-table"
          searchPlaceholder="Buscar por cliente, descripción o factura..."
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 15]}
          onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
          loading={loading}
          emptyMessage={
            search || statusFilter !== 'all' || branchFilter !== 'all' || dateRange !== 'all' || customStartDate || customEndDate
              ? 'No hay cuentas que coincidan con los filtros aplicados'
              : 'No hay cuentas por cobrar registradas'
          }
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
          footer={tableFooter}
        />
      </div>

      {/* Modales */}
      {showEditModal && (
        <ReceivableEditModal
          receivable={editingReceivable}
          customers={customers}
          viewOnly={receivableModalViewOnly}
          onClose={() => {
            setShowEditModal(false);
            setEditingReceivable(null);
            setReceivableModalViewOnly(false);
          }}
          onSave={handleSaveReceivable}
          saving={saving}
        />
      )}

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
            onApply={handleApplyCustomDate}
            onClose={() => setShowCustomDate(false)}
          />
        </Modal>
      )}

      {pendingReceivablePayment && (
        <Modal
          closeOnOverlayClick={false}
          isOpen={true}
          onClose={() => setPendingReceivablePayment(null)}
          title="Seleccionar POS"
          size="sm"
          footer={
            <ButtonGroup>
              <IconTextButton variant="" size="md" onClick={() => setPendingReceivablePayment(null)}>
                Cancelar
              </IconTextButton>
              {canUsePosGeneral && (
                <IconTextButton variant="primary" size="md" onClick={() => choosePaymentPos('/app/pos/pos.general')}>
                  POS General
                </IconTextButton>
              )}
              {canUsePosRetail && (
                <IconTextButton variant="primary" size="md" onClick={() => choosePaymentPos('/app/pos/pos.retail')}>
                  POS Retail
                </IconTextButton>
              )}
              {canUsePosSales && (
                <IconTextButton variant="primary" size="md" onClick={() => choosePaymentPos('/app/pos/pos.sales')}>
                  POS Ventas
                </IconTextButton>
              )}
              {canUsePosWater && (
                <IconTextButton variant="primary" size="md" onClick={() => choosePaymentPos('/app/pos/pos.water_pos')}>
                  POS Water
                </IconTextButton>
              )}
            </ButtonGroup>
          }
        >
          <p>
            Elija a qué POS enviar la cuenta <strong>#{pendingReceivablePayment.order_number || pendingReceivablePayment.invoice_number}</strong>.
            El cliente y el saldo pendiente se enviarán al POS seleccionado.
          </p>
        </Modal>
      )}
    </PageTemplate>
  );
}