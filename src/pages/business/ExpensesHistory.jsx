import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from '../../context/SessionContext'; 
import ExcelJS from 'exceljs';
import {
  FiPlus, FiEdit2, FiTrash2, FiRefreshCw,
  FiAlertCircle, FiEye,
  FiDownload, FiX
} from "react-icons/fi";
import PageTemplate from '../../components/PageTemplate';
import ReportPdfButton from '../../components/ReportPdfButton';
import { fetchWithAuth } from '../../config/api'; 
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import SearchInput from '../../components/General/SearchInput';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import TableSkeleton from '../../components/General/TableSkeleton';
import '../../styles/General/Components/FilterToolbarLabels.css';


// ─── Helper para obtener fecha actual en Ecuador ────────────────────────────
function getTodayDateInEcuador() {
  const TZ = 'America/Guayaquil';
  const now = new Date();
  return now.toLocaleDateString('en-CA', { timeZone: TZ });
}

// ─── Helper para formatear fecha ────────────────────────────────────────────
const formatDate = (dateValue) => {
  if (!dateValue) return '-';
  const date = new Date(dateValue);
  if (isNaN(date.getTime())) return 'Fecha inválida';
  return date.toLocaleDateString('es-EC');
};

const handleBranchChange = (value) => {
  setSelectedEmissionPoint('all');
  setSelectedBranch(value);
};

const formatTime = (dateValue) => {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('es-EC', {
    timeZone: 'America/Guayaquil',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
};

// ─── Helper para convertir a número seguro ───────────────────────────────────
const toNumber = (val) => Number(val) || 0;
const paymentMethodLabels = {
  cash: 'Efectivo',
  efectivo: 'Efectivo',
  card: 'Tarjeta',
  tarjeta: 'Tarjeta',
  transfer: 'Transferencia',
  transferencia: 'Transferencia',
  other: 'Otro',
  otro: 'Otro',
};
const formatPaymentMethod = value =>
  paymentMethodLabels[String(value || '').toLowerCase()] || 'No informado';

// ─── Componente de tarjeta de resumen ─────────────────────────────────────────
function SummaryCard({ title, value }) {
  return (
    <div className="rd-kpi">
      <div className="rd-kpi-label">{title}</div>
      <div className="rd-kpi-value">{value ?? '0'}</div>
    </div>
  );
}

// ─── Componente de selector de fechas personalizadas ─────────────────────────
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
        <button onClick={handleApply} className="report-btn-apply" disabled={!localStart || !localEnd}>
          Aplicar
        </button>
      </div>
    </div>
  );
}

// ─── Modal de Gastos ─────────────────────────────────────────────────────────
function ExpenseModal({
  expense,
  categories,
  branches,
  defaultBranchId,
  onClose,
  onSave,
  saving
}) {
  const [form, setForm] = useState({
    description: '',
    amount: '',
    category_id: '',
    branch_id: defaultBranchId || '',
    payment_method: 'cash',
    date: getTodayDateInEcuador(),
    reference: ''
  });
  const [error, setError] = useState('');
  const [centralBox, setCentralBox] = useState(null);
  const [centralBoxLoading, setCentralBoxLoading] = useState(false);
  const [centralBoxError, setCentralBoxError] = useState('');
  const { hasAccess, isLoading: navigationLoading } = useBusinessNavigation();
  const canReadCentralBoxes = hasAccess('accounting', 'treasury.boxes', 'read');

  useEffect(() => {
    if (expense) {
      const amountValue = expense.amount ? Number(expense.amount).toFixed(2) : '';
      setForm({
        description: expense.description || '',
        amount: amountValue,
        category_id: expense.category_id ? String(expense.category_id) : '',
        branch_id: expense.branch_id ? String(expense.branch_id) : '',
        payment_method: expense.payment_method || '',
        date: expense.date?.split('T')[0] || getTodayDateInEcuador(),
        reference: expense.reference || ''
      });
    } else {
      setForm(formState => ({
        ...formState,
        branch_id: defaultBranchId || ''
      }));
    }
  }, [expense, defaultBranchId]);

  useEffect(() => {
    let active = true;
    if (navigationLoading) return () => { active = false; };
    if (!canReadCentralBoxes) {
      setCentralBox(null);
      setCentralBoxError('Se requiere treasury.boxes:read para validar la caja central.');
      setCentralBoxLoading(false);
      return () => { active = false; };
    }
    if (!form.branch_id) {
      setCentralBox(null);
      setCentralBoxError('Seleccione la sucursal del gasto.');
      setCentralBoxLoading(false);
      return () => { active = false; };
    }

    const loadCentralBox = async () => {
      setCentralBoxLoading(true);
      setCentralBoxError('');
      try {
        const response = await fetchWithAuth(
          `/treasury/boxes?scope=branch&branchId=${encodeURIComponent(form.branch_id)}`
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || 'No se pudo consultar la caja central');
        }
        const boxes = Array.isArray(data.boxes) ? data.boxes : [];
        const savedBox = expense?.cash_central_box_id
          ? boxes.find(box => String(box.id) === String(expense.cash_central_box_id))
          : null;
        const box = savedBox || boxes.find(item =>
          item.scope_type === 'branch' &&
          String(item.branch_id) === String(form.branch_id) &&
          item.is_active === true
        );
        if (active) {
          setCentralBox(box || null);
          if (!box) setCentralBoxError('No existe una caja central activa para esta sucursal.');
        }
      } catch (loadError) {
        if (active) {
          setCentralBox(null);
          setCentralBoxError(loadError.message || 'No se pudo consultar la caja central.');
        }
      } finally {
        if (active) setCentralBoxLoading(false);
      }
    };
    loadCentralBox();
    return () => { active = false; };
  }, [canReadCentralBoxes, expense, form.branch_id, navigationLoading]);

  const categoryOptions = useMemo(() => {
    return categories.map(cat => ({
      value: String(cat.id),
      label: cat.name
    }));
  }, [categories]);
  const branchOptions = useMemo(() => branches.map(branch => ({
    value: String(branch.id),
    label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`
  })), [branches]);

  const formatMoneyRealtime = (value) => {
    if (!value) return '';
    let clean = value.toString().replace(/[^\d]/g, '');
    if (!clean) return '';
    const numberValue = parseInt(clean, 10);
    const realValue = numberValue / 100;
    return realValue.toFixed(2);
  };

  const handleAmountChange = (value) => {
    if (!value) {
      setForm(f => ({ ...f, amount: '' }));
      return;
    }
    const formatted = formatMoneyRealtime(value);
    setForm(f => ({ ...f, amount: formatted }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.description.trim()) {
      setError('❌ La descripción es requerida');
      return;
    }
    const amountNumber = parseFloat(form.amount);
    if (!form.amount || isNaN(amountNumber) || amountNumber <= 0) {
      setError('❌ El monto debe ser mayor a 0');
      return;
    }
    if (!form.category_id) {
      setError('❌ La categoría es requerida');
      return;
    }
    if (!form.branch_id) {
      setError('❌ La sucursal es requerida');
      return;
    }
    if (!expense && !form.payment_method) {
      setError('❌ El método de pago es requerido');
      return;
    }
    if (!centralBox || centralBox.is_active !== true) {
      setError(centralBoxError || '❌ Se requiere una caja central activa para registrar el gasto');
      return;
    }
    onSave({
      ...form,
      amount: amountNumber
    });
  };

  const handleFocus = (e) => {
    e.target.select();
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={expense ? 'Editar gasto' : 'Nuevo gasto'}
      size="md"
      className="purchase-expense-modal"
      footer={
        <>
          {error && (
            <div className="modal-error-text" style={{ color: 'var(--danger)', marginBottom: '12px' }}>
              <FiAlertCircle size={16} /> {error}
            </div>
          )}
          <ButtonGroup className="purchase-expense-modal-actions">
            <IconTextButton
              variant="secondary"
              outline
              size="sm"
              icon={<FiX size={14} />}
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<FiPlus size={14} />}
              onClick={handleSubmit}
              disabled={saving || centralBoxLoading || !centralBox || centralBox.is_active !== true ||
                !form.description.trim() || !form.amount ||
                (!expense && !form.payment_method) ||
                !form.category_id || !form.branch_id}
              loading={saving}
            >
              {saving ? 'Guardando...' : expense ? 'Guardar cambios' : 'Crear gasto'}
            </IconTextButton>
          </ButtonGroup>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="purchase-expense-form">
        <div className="purchase-expense-grid">
          <div className="form-group purchase-expense-description">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Descripción *
            </label>
            <Input
              type="text"
              value={form.description}
              onChange={(value) => setForm(f => ({ ...f, description: value }))}
              placeholder="Ej: Compra de insumos, Pago de servicios..."
              size="sm"
              autoFocus
              required
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Categoría *
            </label>
            <CustomCombobox forceDropup={false}
              options={categoryOptions}
              value={form.category_id || ''}
              onChange={(value) => setForm(f => ({ ...f, category_id: value }))}
              placeholder="Seleccionar categoría"
              filterable={true}
              size="sm"
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Método de pago *
            </label>
            <select
              value={form.payment_method}
              onChange={event => setForm(f => ({ ...f, payment_method: event.target.value }))}
              disabled={Boolean(expense)}
              required={!expense}
              style={{ width: '100%' }}
            >
              {expense && !form.payment_method && (
                <option value="">No informado</option>
              )}
              <option value="cash">Efectivo</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
              <option value="other">Otro</option>
            </select>
          </div>

          <div className="form-group">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Monto *
            </label>
            <Input
              type="text"
              value={form.amount}
              onChange={handleAmountChange}
              onFocus={handleFocus}
              placeholder="0.00"
              size="sm"
              required
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Sucursal *
            </label>
            <CustomCombobox
              forceDropup={false}
              options={branchOptions}
              value={form.branch_id}
              onChange={(value) => setForm(f => ({ ...f, branch_id: value }))}
              placeholder="Seleccionar sucursal"
              filterable={branches.length > 5}
              size="sm"
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Caja *
            </label>
            <div
              className="purchase-expense-box-value"
              title={centralBox?.name || centralBoxError || ''}
            >
              {centralBoxLoading
                ? 'Consultando caja…'
                : centralBox
                  ? `${centralBox.name}${centralBox.is_active ? '' : ' (inactiva)'}`
                  : centralBoxError || 'Sin caja central disponible'}
            </div>
          </div>

          <div className="form-group">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Fecha *
            </label>
            <Input
              type="date"
              value={form.date}
              onChange={(value) => setForm(f => ({ ...f, date: value }))}
              size="sm"
              required
            />
          </div>

          <div className="form-group purchase-expense-reference">
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
              Referencia/N°
            </label>
            <Input
              type="text"
              value={form.reference}
              onChange={(value) => setForm(f => ({ ...f, reference: value }))}
              placeholder="Factura #, comprobante..."
              size="sm"
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}

function ExpenseDetailsModal({ expense, onClose }) {
  const branchName = [
    expense.branch_code,
    expense.branch_name,
  ].filter(Boolean).join(' · ') || 'Sin sucursal';
  const reference = String(expense.reference || '').trim();
  const description = String(expense.description || '').trim();
  const details = [
    { label: 'Descripción', value: expense.description || 'Sin descripción', wide: true },
    { label: 'Monto', value: `$${toNumber(expense.amount).toFixed(2)}`, amount: true },
    { label: 'Fecha del gasto', value: formatDate(expense.date) },
    { label: 'Categoría', value: expense.category_name || 'Sin categoría' },
    { label: 'Sucursal', value: branchName },
    { label: 'Método de pago', value: formatPaymentMethod(expense.payment_method) },
    ...(expense.cash_central_box_id
      ? [{ label: 'Caja central', value: expense.cash_central_box_id }]
      : []),
    ...(expense.central_movement_id
      ? [{ label: 'Movimiento de Tesorería', value: expense.central_movement_id, wide: true }]
      : []),
    ...(reference && reference !== '-' && reference !== description
      ? [{ label: 'Referencia', value: reference }]
      : []),
    { label: 'Registrado por', value: expense.created_by_name || 'Usuario no disponible' },
    { label: 'Autorizado por', value: expense.authorized_by || 'Sin autorización registrada' },
    {
      label: expense.authorized_at ? 'Hora de autorización' : 'Hora de registro',
      value: formatTime(expense.authorized_at || expense.created_at),
    },
  ];

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title="Detalle del gasto"
      size="md"
      className="purchase-expense-detail-modal"
      footer={
        <ButtonGroup className="purchase-expense-modal-actions">
          <IconTextButton
            variant="secondary"
            outline
            size="sm"
            icon={<FiX size={14} />}
            onClick={onClose}
          >
            Cerrar
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <dl className="purchase-expense-details">
        {details.map((detail) => (
          <div
            key={detail.label}
            className={[
              'purchase-expense-detail-item',
              detail.wide ? 'is-wide' : '',
              detail.amount ? 'is-amount' : '',
            ].filter(Boolean).join(' ')}
          >
            <dt>{detail.label}</dt>
            <dd>{detail.value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function AccountingExpensesPage() {
  const { user, branches = [], activeBranchId } = useSession();
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState('all');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [selectedEmissionPoint, setSelectedEmissionPoint] = useState('all');
  const [emissionPoints, setEmissionPoints] = useState([]);
  const [emissionPointsLoading, setEmissionPointsLoading] = useState(false);
  const [emissionPointsError, setEmissionPointsError] = useState('');
  const [viewingExpense, setViewingExpense] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const getBusinessId = useCallback(() => {
    return user?.businessId || null;
  }, [user]);

  const businessId = getBusinessId();
  const businessWideBranchAccess = Boolean([
    user?.roleCode,
    user?.role,
    user?.userType
  ].some(role => typeof role === 'string' &&
    ['owner', 'admin', 'administrator', 'administrador', 'business_admin',
      'business-administrator', 'admin_business'].includes(role.toLowerCase())) ||
    user?.isOwner === true ||
    user?.is_owner === true);

  // ─── Opciones de período ───────────────────────────────────────────────────
  const dateOptions = useMemo(() => ([
    { value: 'all', label: 'Todas las fechas' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' }
  ]), []);

  // ─── Opciones para categorías ─────────────────────────────────────────────
  const categoryOptions = useMemo(() => [
    { value: '', label: 'Todas las categorías' },
    ...categories.map(cat => ({ value: cat.id, label: cat.name }))
  ], [categories]);
  const branchFilterOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`
    })),
    ...(businessWideBranchAccess
      ? [{ value: 'unassigned', label: 'Sin sucursal (histórico)' }]
      : [])
  ], [branches, businessWideBranchAccess]);
  const emissionPointFilterOptions = useMemo(() => [
    { value: 'all', label: 'Todos los puntos de emisión' },
    ...emissionPoints.map(point => ({
      value: String(point.id),
      label: `${point.code ? `${point.code} · ` : ''}${point.name || `Punto ${point.id}`}`
    }))
  ], [emissionPoints]);
  const defaultExpenseBranchId = selectedBranch !== 'all' &&
    selectedBranch !== 'unassigned'
    ? String(selectedBranch)
    : String(activeBranchId || user?.branchId ||
      (branches.length === 1 ? branches[0].id : ''));

  // ─── Calcular rango de fechas según selección ──────────────────────────────
  const getDateRange = useCallback(() => {
    if (dateRange === 'all') {
      return { startDate: null, endDate: null };
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let startDate = null;
    let endDate = null;

    if (dateRange === 'day') {
      startDate = new Date(today);
      endDate = new Date(today);
    } else if (dateRange === 'week') {
      const weekStart = new Date(today);
      const day = weekStart.getDay();
      const diff = day === 0 ? 6 : day - 1;
      weekStart.setDate(weekStart.getDate() - diff);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      startDate = weekStart;
      endDate = weekEnd;
    } else if (dateRange === 'month') {
      startDate = new Date(today.getFullYear(), today.getMonth(), 1);
      endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    } else if (dateRange === 'quarter') {
      const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
      startDate = new Date(today.getFullYear(), quarterStartMonth, 1);
      endDate = new Date(today.getFullYear(), quarterStartMonth + 3, 0);
    } else if (dateRange === 'year') {
      startDate = new Date(today.getFullYear(), 0, 1);
      endDate = new Date(today.getFullYear(), 11, 31);
    } else if (dateRange === 'custom' && customStartDate && customEndDate) {
      startDate = new Date(customStartDate);
      endDate = new Date(customEndDate);
    }

    return { startDate, endDate };
  }, [dateRange, customStartDate, customEndDate]);

  // ─── Cargar categorías ─────────────────────────────────────────────────────
  const loadCategories = useCallback(async () => {
    if (!businessId) {
      setCategories([]);
      return;
    }
    try {
      const res = await fetchWithAuth('/expense-categories');
      if (!res.ok) throw new Error('Error al cargar categorías');
      const data = await res.json();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      setCategories([]);
    }
  }, [businessId]);

  // ─── Cargar gastos con filtro de fechas ──────────────────────────────────
  const loadExpenses = useCallback(async ({ silent = false } = {}) => {
    if (!businessId) {
      if (!silent) setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError('');
    
    try {
      const params = new URLSearchParams();
      params.append('branch_id', selectedBranch);
      const { startDate, endDate } = getDateRange();
      
      if (startDate) {
        params.append('date_from', startDate.toISOString().split('T')[0]);
      }
      if (endDate) {
        params.append('date_to', endDate.toISOString().split('T')[0]);
      }
      
      if (selectedCategory) {
        params.append('category_id', selectedCategory);
      }
      if (selectedEmissionPoint !== 'all') {
        params.append('emission_point_id', selectedEmissionPoint);
      }
      params.append('order_by', 'date');
      params.append('order_dir', 'DESC');
      params.append('limit', '9999');
      
      const url = `/expenses?${params.toString()}`;

      const res = await fetchWithAuth(url);
      
      if (!res.ok) {
        const responseError = await res.json().catch(() => ({}));
        throw new Error(responseError.error || responseError.detail || `Error HTTP: ${res.status}`);
      }
      
      const data = await res.json();

      let expensesList = [];
      if (Array.isArray(data)) {
        expensesList = data;
      } else if (data.data && Array.isArray(data.data)) {
        expensesList = data.data;
      } else if (data.expenses && Array.isArray(data.expenses)) {
        expensesList = data.expenses;
      }

      const formatted = expensesList.map((item) => ({
        id: item.id,
        date: item.date,
        description: item.description || 'Sin descripción',
        category_id: item.category_id,
        branch_id: item.branch_id,
        branch_name: item.branch_name || 'Sin sucursal',
        branch_code: item.branch_code || '',
        category_name: item.category_name || categories.find(c => c.id === item.category_id)?.name || 'Sin categoría',
        payment_method: item.payment_method || '',
        cash_central_box_id: item.cash_central_box_id || null,
        cash_day_closed: item.cash_day_closed === true,
        reference: item.reference || '-',
        amount: Number(item.amount) || 0,
        created_by: item.created_by,
        created_by_name: item.created_by_name,
        authorized_by: item.authorized_by,
        authorized_at: item.authorized_at,
        created_at: item.created_at,
      }));
      
      setExpenses(formatted);
      
    } catch (err) {
      setError('Error al cargar los gastos: ' + (err.message || 'Error desconocido'));
      setExpenses([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [
    businessId,
    selectedCategory,
    selectedBranch,
    selectedEmissionPoint,
    categories,
    getDateRange
  ]);

  // ─── Efectos ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (businessId) {
      loadCategories();
    }
  }, [businessId, loadCategories]);

  useEffect(() => {
    let cancelled = false;
    setSelectedEmissionPoint('all');

    if (!businessId || selectedBranch === 'unassigned') {
      setEmissionPoints([]);
      setEmissionPointsError('');
      setEmissionPointsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const params = new URLSearchParams({
      businessId,
      branch_id: selectedBranch
    });
    setEmissionPoints([]);
    setEmissionPointsError('');
    setEmissionPointsLoading(true);

    const loadEmissionPoints = async () => {
      try {
        const response = await fetchWithAuth(`/expenses/filter-options?${params.toString()}`);
        if (!response.ok) {
          const responseError = await response.json().catch(() => ({}));
          throw new Error(
            responseError.error || responseError.detail || `Error HTTP: ${response.status}`
          );
        }
        const data = await response.json();
        if (!Array.isArray(data.emissionPoints)) {
          throw new Error('Respuesta inválida al cargar puntos de emisión');
        }
        if (!cancelled) setEmissionPoints(data.emissionPoints);
      } catch (loadError) {
        if (!cancelled) {
          setEmissionPoints([]);
          setEmissionPointsError(
            `No se pudieron cargar los puntos de emisión: ${loadError.message}`
          );
        }
      } finally {
        if (!cancelled) setEmissionPointsLoading(false);
      }
    };

    void loadEmissionPoints();
    return () => {
      cancelled = true;
    };
  }, [businessId, selectedBranch]);

  useEffect(() => {
    if (businessId) {
      loadExpenses();
    }
  }, [loadExpenses]);

  useRealtimeSync('expenses', () => { void loadExpenses({ silent: true }); });

  useEffect(() => {
    if (selectedBranch !== 'all' &&
        selectedBranch !== 'unassigned' &&
        !branches.some(branch => String(branch.id) === selectedBranch)) {
      setSelectedEmissionPoint('all');
      setSelectedBranch('all');
    }
  }, [branches, selectedBranch]);

  useEffect(() => {
    if (selectedEmissionPoint !== 'all' &&
        !emissionPoints.some(point => String(point.id) === selectedEmissionPoint)) {
      setSelectedEmissionPoint('all');
    }
  }, [emissionPoints, selectedEmissionPoint]);

  // ─── Datos filtrados por búsqueda ──────────────────────────────────────
  const filteredExpenses = useMemo(() => {
    if (!search) return expenses;
    const term = search.toLowerCase();
    return expenses.filter(e =>
      e.description?.toLowerCase().includes(term) ||
      e.reference?.toLowerCase().includes(term) ||
      e.branch_name?.toLowerCase().includes(term)
    );
  }, [expenses, search]);

  // ─── Estadísticas ──────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const total = filteredExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const count = filteredExpenses.length;
    const average = count > 0 ? total / count : 0;
    
    return {
      total: total,
      average: average,
      count: count,
      categories: categories.length
    };
  }, [filteredExpenses, categories]);

  // ─── Handlers ──────────────────────────────────────────────────────────
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([loadExpenses(), loadCategories()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDateRangeChange = (value) => {
    if (value === 'custom') {
      setShowCustomDate(true);
      return;
    }
    setDateRange(value);
    setShowCustomDate(false);
    setCustomStartDate('');
    setCustomEndDate('');
  };

  const handleApplyCustomDate = (start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
    setDateRange('custom');
    setShowCustomDate(false);
  };

  const handleClearFilters = () => {
    setSelectedCategory('');
    setSelectedBranch('all');
    setSelectedEmissionPoint('all');
    setSearch('');
    setDateRange('all');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  const handleSaveExpense = async (form) => {
    setSaving(true);
    setError('');
    try {
      const isEdit = !!editingExpense;
      const url = isEdit ? `/expenses/${editingExpense.id}` : '/expenses';
      const method = isEdit ? 'PUT' : 'POST';
      
      const payload = {
        description: form.description,
        amount: parseFloat(form.amount),
        category_id: form.category_id,
        branch_id: form.branch_id,
        payment_method: form.payment_method,
        date: form.date,
        reference: form.reference || null,
        // created_by: user?.id // Opcional, si el backend lo requiere
      };
      
      const res = await fetchWithAuth(url, {
        method,
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Error al guardar');
      }
      
      setShowModal(false);
      setEditingExpense(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (expense) => {
    // ✅ Confirmación con window.confirm (sin useConfirm)
    if (!window.confirm(`¿Eliminar el gasto "${expense.description}"?`)) return;
    setSaving(true);
    try {
      const res = await fetchWithAuth(`/expenses/${expense.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al eliminar');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // ─── Exportar a Excel ──────────────────────────────────────────────────────
  const handleExportXLSX = async () => {
    if (!filteredExpenses.length) {
      setError('No hay datos para exportar');
      return;
    }

    setExporting(true);
    setError('');
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'IDON Gestion';
      wb.created = new Date();

      const ws = wb.addWorksheet('Gastos', {
        views: [{ showGridLines: false }],
        pageSetup: { paperSize: 9, orientation: 'landscape' },
      });

      ws.columns = [
        { header: 'Fecha', key: 'date', width: 18 },
        { header: 'Descripción', key: 'description', width: 35 },
        { header: 'Sucursal', key: 'branch', width: 22 },
        { header: 'Categoría', key: 'category', width: 20 },
        { header: 'Referencia', key: 'reference', width: 18 },
        { header: 'Monto', key: 'amount', width: 18 },
      ];

      ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E3A5F' } };

      const totalAmount = filteredExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
      
      filteredExpenses.forEach(e => {
        ws.addRow({
          date: formatDate(e.date),
          description: e.description,
          branch: e.branch_name || 'Sin sucursal',
          category: e.category_name || 'Sin categoría',
          reference: e.reference || '-',
          amount: Number(e.amount) || 0
        });
      });

      const totalRow = ws.addRow({
        date: '',
        description: '',
        category: '',
        reference: 'TOTAL',
        amount: totalAmount
      });
      totalRow.font = { bold: true };

      ws.getColumn('amount').numFmt = '"$"#,##0.00';

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gastos_${new Date().toISOString().slice(0,19).replace(/:/g, '-')}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError('Error al exportar a Excel');
    } finally {
      setExporting(false);
    }
  };

  // ─── Configuración para PDF ──────────────────────────────────────────────
  const pdfConfig = useMemo(() => {
    if (!filteredExpenses.length) return null;
    
    const totalAmount = filteredExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const totalCount = filteredExpenses.length;
    const average = totalCount > 0 ? totalAmount / totalCount : 0;
    
    return {
      title: 'Historial de Gastos',
      subtitle: `Período: ${dateOptions.find(o => o.value === dateRange)?.label || dateRange}`,
      kpis: [
        { label: 'Total Gastos', value: totalAmount, formatter: (v) => `$${Number(v).toFixed(2)}` },
        { label: 'Promedio', value: average, formatter: (v) => `$${Number(v).toFixed(2)}` },
        { label: 'Cantidad', value: totalCount },
        { label: 'Categorías', value: categories.length }
      ],
      sections: [{
        title: 'Detalle de Gastos',
        columns: [
          { label: 'Fecha', key: 'date', width: 18, formatter: (v) => formatDate(v) },
          { label: 'Descripción', key: 'description', width: 35 },
          { label: 'Sucursal', key: 'branch', width: 22 },
          { label: 'Categoría', key: 'category', width: 20 },
          { label: 'Referencia', key: 'reference', width: 18 },
          { label: 'Monto', key: 'amount', width: 18, formatter: (v) => `$${Number(v).toFixed(2)}` }
        ],
        rows: filteredExpenses.map(e => ({
          date: e.date,
          description: e.description,
          branch: e.branch_name || 'Sin sucursal',
          category: e.category_name || 'Sin categoría',
          reference: e.reference || '-',
          amount: Number(e.amount) || 0
        }))
      }]
    };
  }, [filteredExpenses, categories, dateRange, dateOptions]);

  // ─── Columnas de la tabla ──────────────────────────────────────────────
  const columns = [
    {
      accessor: 'date',
      label: 'Fecha',
      render: (item) => <span>{formatDate(item.date)}</span>,
    },
    {
      accessor: 'description',
      label: 'Descripción',
      render: (item) => <span>{item.description}</span>,
    },
    {
      accessor: 'branch_name',
      label: 'Sucursal',
      render: (item) => <span>{item.branch_name || 'Sin sucursal'}</span>,
    },
    {
      accessor: 'category_name',
      label: 'Categoría',
      render: (item) => (
        <span className="report-product-category">{item.category_name || 'Sin categoría'}</span>
      ),
    },
    {
      accessor: 'payment_method',
      label: 'Método de pago',
      render: item => <span>{formatPaymentMethod(item.payment_method)}</span>,
    },
    {
      accessor: 'reference',
      label: 'Referencia',
      render: (item) => <span className="report-product-sku">{item.reference || '—'}</span>,
    },
    {
      accessor: 'amount',
      label: 'Monto',
      align: 'center',
      render: (item) => <span>${Number(item.amount).toFixed(2)}</span>,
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
            icon={<FiEye size={14} />}
            onClick={() => setViewingExpense(item)}
            title={item.cash_day_closed
              ? 'Jornada de caja cerrada: solo lectura'
              : 'Ver detalle del gasto'}
          >
            Ver detalle
          </IconTextButton>
          {!item.cash_day_closed && (
            <>
              <IconTextButton
                variant="blue"
                size="sm"
                inline={true}
                icon={<FiEdit2 size={14} />}
                onClick={() => {
                  setEditingExpense(item);
                  setError('');
                  setShowModal(true);
                }}
                tooltip="Editar gasto"
              >
                Editar
              </IconTextButton>
              <IconTextButton
                variant="danger"
                size="sm"
                inline={true}
                icon={<FiTrash2 size={14} />}
                onClick={() => handleDeleteExpense(item)}
                tooltip="Eliminar gasto"
              >
                Eliminar
              </IconTextButton>
            </>
          )}
        </ButtonGroup>
      ),
    },
  ];

  // ─── Toolbar de la tabla ──────────────────────────────────────────────────
  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar purchases-history-toolbar">
        <div className="filter-toolbar-control reports-products-style-search-control">
          <span className="filter-toolbar-control-label">Buscar gastos</span>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Buscar por descripción, referencia o sucursal..."
            size="sm"
            className="compact-page-search"
            onClear={() => setSearch('')}
            autoFocus={false}
          />
        </div>
        <span className="filter-toolbar-intro">Filtrar por:</span>
        <label className="filter-toolbar-control reports-products-style-filter-control">
          <span className="filter-toolbar-control-label">Período</span>
          <CustomCombobox
            options={dateOptions}
            value={dateRange}
            onChange={handleDateRangeChange}
            placeholder="Todas las fechas"
            filterable={false}
            size="sm"
            className="compact-page-filter"
          />
        </label>

        <div className="filter-toolbar-control reports-products-style-filter-control">
          <span className="filter-toolbar-control-label">Sucursal</span>
          <CustomCombobox
            forceDropup={false}
            options={branchFilterOptions}
            value={selectedBranch}
            onChange={handleBranchChange}
            placeholder="Todas las sucursales"
            filterable={branches.length > 5}
            size="sm"
          />
        </div>
        <div className="filter-toolbar-control reports-products-style-filter-control">
          <span className="filter-toolbar-control-label">Punto de emisión</span>
          <CustomCombobox
            forceDropup={false}
            options={emissionPointFilterOptions}
            value={selectedEmissionPoint}
            onChange={setSelectedEmissionPoint}
            placeholder={emissionPointsLoading
              ? 'Cargando puntos...'
              : 'Todos los puntos de emisión'}
            filterable={emissionPoints.length > 5}
            disabled={emissionPointsLoading ||
              selectedBranch === 'unassigned' ||
              emissionPoints.length === 0}
            size="sm"
          />
        </div>
        <div className="filter-toolbar-control reports-products-style-filter-control">
          <span className="filter-toolbar-control-label">Categoría</span>
          <CustomCombobox forceDropup={false}
            options={categoryOptions}
            value={selectedCategory || ''}
            onChange={setSelectedCategory}
            placeholder="Todas las categorías"
            filterable={true}
            size="sm"
          />
        </div>
        {(search || selectedCategory || selectedBranch !== 'all' ||
          selectedEmissionPoint !== 'all' || dateRange !== 'all' ||
          customStartDate || customEndDate) && (
          <IconTextButton
            variant=""
            size="sm"
            icon={<FiX size={14} />}
            onClick={handleClearFilters}
          >
            Limpiar
          </IconTextButton>
        )}
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={14} />}
            onClick={() => {
              setEditingExpense(null);
              setError('');
              setShowModal(true);
            }}
          >
            Nuevo gasto
          </IconTextButton>
          <IconTextButton
            variant="info"
            size="sm"
            icon={<FiDownload size={14} />}
            onClick={handleExportXLSX}
            disabled={exporting || !filteredExpenses.length}
            loading={exporting}
          >
            Excel
          </IconTextButton>
          <ReportPdfButton customConfig={pdfConfig} />
        </ButtonGroup>
    </div>
  );

  // ─── Botón de refrescar ───────────────────────────────────────────────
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

  if (loading) {
    return (
      <PageTemplate
        title="Historial de gastos"
        subtitle="Gestión y control de gastos contables"
        theme="business"
        loading={false}
        className="compact-page-template"
        headerAction={refreshButton}
      >
        <section className="rd-kpi-strip" aria-label="Resumen de gastos" aria-hidden="true">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="rd-kpi">
              <div className="rd-kpi-label">
                <span className="skeleton-line" style={{ width: '60%' }} />
              </div>
              <div className="rd-kpi-value">
                <span className="skeleton-line skeleton-number" style={{ width: '50%' }} />
              </div>
            </div>
          ))}
        </section>

        <TableSkeleton 
          rows={5}
          columns={6}
          title="Listado de gastos"
          subtitle="Cargando gastos..."
          columnWidths={['1.2fr', '2.5fr', '1.5fr', '1.2fr', '0.8fr', '1fr']}
          toolbarWidth={200}
          showSearch={true}
        />

        <style>{`
          .skeleton-line {
            display: block;
            height: 14px;
            background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
            background-size: 200% 100%;
            border-radius: 6px;
            animation: shimmer 1.5s ease-in-out infinite;
          }
          .skeleton-number {
            height: 28px;
            border-radius: 6px;
          }
          @keyframes shimmer {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
          }
        `}</style>
      </PageTemplate>
    );
  }

  // ─── Render ────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Historial de gastos"
      subtitle="Gestión y control de gastos contables"
      theme="business"
      loading={loading}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      {!businessId && !loading && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} /> No se encontró una empresa activa.
        </div>
      )}

      {error && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}
      {emissionPointsError && (
        <div className="alert alert-error" role="alert">
          <FiAlertCircle size={16} /> {emissionPointsError}
        </div>
      )}

      {/* Tarjetas de resumen */}
      <section className="rd-kpi-strip" aria-label="Resumen de gastos">
        <SummaryCard
          title="Total Gastos"
          value={`$${stats.total.toFixed(2)}`}
        />
        <SummaryCard
          title="Promedio"
          value={`$${stats.average.toFixed(2)}`}
        />
        <SummaryCard
          title="Categorías"
          value={stats.categories}
        />
        <SummaryCard
          title="Cantidad Gastos"
          value={stats.count}
        />
      </section>

      {/* Tabla de gastos */}
      <div className="report-table-container">
        <Table
          data={filteredExpenses}
          columns={columns}
          keyField="id"
          title="Listado de gastos"
          subtitle={`${filteredExpenses.length} ${filteredExpenses.length === 1 ? 'gasto' : 'gastos'} registrados`}
          toolbar={toolbar}
          searchable={false}
          className="compact-page-table"
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 15]}
          onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
          loading={loading}
          emptyMessage={
            search || selectedCategory || selectedBranch !== 'all' ||
              selectedEmissionPoint !== 'all' || dateRange !== 'all'
              ? 'No hay gastos que coincidan con los filtros aplicados'
              : 'No hay gastos registrados. ¡Registra tu primer gasto!'
          }
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
          footer={
            filteredExpenses.length > 0 ? (
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '12px 16px', fontWeight: 'bold' }}>
                <span>Total: ${filteredExpenses.reduce((sum, e) => sum + Number(e.amount), 0).toFixed(2)}</span>
              </div>
            ) : null
          }
        />
      </div>

      {/* Modal de fechas personalizadas */}
      {showCustomDate && (
        <div className="report-modal-overlay" onClick={() => setShowCustomDate(false)}>
          <div className="report-modal-box" onClick={e => e.stopPropagation()}>
            <div className="report-modal-header">
              <h2>Seleccionar fechas</h2>
              <button type="button" onClick={() => setShowCustomDate(false)} className="report-modal-close">×</button>
            </div>
            <div className="report-modal-body">
              <DateRangePicker
                startDate={customStartDate}
                endDate={customEndDate}
                onApply={handleApplyCustomDate}
                onClose={() => setShowCustomDate(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal de gasto */}
      {showModal && (
        <ExpenseModal
          expense={editingExpense}
          categories={categories}
          branches={branches}
          defaultBranchId={defaultExpenseBranchId}
          onClose={() => { setShowModal(false); setEditingExpense(null); }}
          onSave={handleSaveExpense}
          saving={saving}
        />
      )}
      {viewingExpense && (
        <ExpenseDetailsModal
          expense={viewingExpense}
          onClose={() => setViewingExpense(null)}
        />
      )}
    </PageTemplate>
  );
}