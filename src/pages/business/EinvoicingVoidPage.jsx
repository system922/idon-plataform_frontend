import React, { useState, useEffect, useCallback, useMemo } from 'react';
import PageTemplate from '../../components/PageTemplate';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import {
  AlertCircle, CheckCircle, XCircle, Clock,
  FileText, X, CreditCard, Copy, ExternalLink
} from 'react-feather';
import { FiRefreshCw as FiRefreshCwIcon } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { fetchWithAuth } from '../../config/api';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Modal from '../../components/General/Modal';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import SectionTabs from '../../components/General/SectionTabs';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import useEinvoicingPageAccess from '../../hooks/useEinvoicingPageAccess';
import { useSession } from '../../context/SessionContext';
import '../../styles/EinvoicingInvoicesPage.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

const INV_STATUS = {
  autorizada: { color: '#15803d', bg: 'rgba(34,197,94,0.08)', border: 'rgba(34,197,94,0.3)', label: 'Autorizada', Icon: CheckCircle },
  anulada:    { color: '#b91c1c', bg: 'rgba(225,29,72,0.06)', border: 'rgba(225,29,72,0.25)', label: 'Anulada', Icon: XCircle },
  pendiente:  { color: '#b45309', bg: 'rgba(217,119,6,0.08)', border: 'rgba(217,119,6,0.3)', label: 'Pendiente', Icon: Clock },
  rechazada:  { color: '#b91c1c', bg: 'rgba(225,29,72,0.06)', border: 'rgba(225,29,72,0.25)', label: 'Rechazada', Icon: XCircle },
  error:      { color: '#6b7280', bg: 'rgba(107,114,128,0.08)', border: 'rgba(107,114,128,0.3)', label: 'Error', Icon: AlertCircle },
};

const VOID_STATUS = {
  pendiente_anulacion_sri: { label: 'Pendiente de anulación en SRI', Icon: Clock },
  pendiente_sri: { label: 'Pendiente de anulación en SRI', Icon: Clock },
  pendiente: { label: 'Solicitud antigua sin confirmación SRI', Icon: Clock },
  en_proceso: { label: 'En proceso', Icon: Clock },
  anulada: { label: 'Confirmada manualmente en portal SRI', Icon: CheckCircle },
  rechazada: { label: 'Rechazada por SRI', Icon: XCircle },
  error: { label: 'Error', Icon: AlertCircle },
};

const VOID_DATE_OPTIONS = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'custom', label: 'Personalizado' },
];

const INVOICE_STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  ...Object.entries(INV_STATUS).map(([value, status]) => ({ value, label: status.label })),
];

const VOID_STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  ...Object.entries(VOID_STATUS).map(([value, status]) => ({ value, label: status.label })),
];

function isFinalConsumer(invoice) {
  const documentNumber = String(invoice?.customer_ruc || '').replace(/\D/g, '');
  const customerName = String(invoice?.customer_name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return ['9999999999', '9999999999999', '9999999999998'].includes(documentNumber) ||
    customerName === 'CONSUMIDOR FINAL';
}

function getEcuadorDateKey(value = new Date()) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getDateFilterKey(value) {
  const raw = String(value || '');
  if (!raw) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : getEcuadorDateKey(value);
}

function getVoidDateBounds(dateRange, startDate, endDate) {
  if (dateRange === 'custom') return { start: startDate, end: endDate };
  if (dateRange === 'all') return { start: '', end: '' };

  const today = getEcuadorDateKey();
  if (!today) return { start: '', end: '' };
  const [year, month, day] = today.split('-').map(Number);

  if (dateRange === 'today') return { start: today, end: today };
  if (dateRange === 'month') {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return {
      start: `${today.slice(0, 7)}-01`,
      end: `${today.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  if (dateRange === 'week') {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const weekStart = new Date(Date.UTC(year, month - 1, day - weekday));
    const weekEnd = new Date(Date.UTC(year, month - 1, day - weekday + 6));
    const toDateKey = date => date.toISOString().slice(0, 10);
    return { start: toDateKey(weekStart), end: toDateKey(weekEnd) };
  }
  return { start: '', end: '' };
}

function isWithinVoidDateRange(value, bounds) {
  if (!bounds.start && !bounds.end) return true;
  const dateKey = getDateFilterKey(value);
  return Boolean(dateKey) &&
    (!bounds.start || dateKey >= bounds.start) &&
    (!bounds.end || dateKey <= bounds.end);
}

function formatEcuadorDate(value) {
  const dateKey = getEcuadorDateKey(value);
  if (!dateKey) return '—';
  return new Date(`${dateKey}T12:00:00-05:00`).toLocaleDateString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getInvoiceVoidDeadline(emissionDate) {
  const emissionDay = getEcuadorDateKey(emissionDate);
  if (!emissionDay) return null;
  const [year, month] = emissionDay.split('-').map(Number);
  const nextMonth = new Date(Date.UTC(year, month, 1));
  return `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, '0')}-10`;
}

function getVoidEligibility(invoice, requests = []) {
  if (!invoice) {
    return { allowed: false, message: 'Selecciona una factura' };
  }
  if (isFinalConsumer(invoice)) {
    return {
      allowed: false,
      message: 'Las facturas para Consumidor Final no admiten anulación desde este módulo. Puedes emitir una Nota de Crédito si corresponde.',
      tooltip: 'Consumidor Final: esta factura no puede anularse ni modificarse con una Nota de Crédito.',
    };
  }
  if (invoice.bloqueada_por_nc) {
    return {
      allowed: false,
      message: 'Esta factura ya tiene un documento relacionado que impide la anulación.',
      tooltip: invoice.blocked_reason || 'Esta factura ya tiene una Nota de Crédito y no puede anularse en línea.',
    };
  }
  if (invoice.status === 'anulada') {
    return { allowed: false, message: 'Esta factura ya está anulada.', tooltip: 'La factura ya fue registrada como anulada.' };
  }
  if (invoice.status !== 'autorizada') {
    return { allowed: false, message: 'Solo puedes anular facturas autorizadas por el SRI.', tooltip: 'La factura todavía no tiene autorización del SRI.' };
  }
  const deadline = getInvoiceVoidDeadline(invoice.emission_date);
  if (!deadline) {
    return { allowed: false, message: 'No se pudo calcular la fecha límite de anulación.', tooltip: 'IDON no pudo determinar una fecha válida para esta factura.' };
  }
  const existing = requests.find(request =>
    String(request.invoice_id) === String(invoice.id) &&
    ['pendiente_sri', 'pendiente_anulacion_sri', 'pendiente', 'en_proceso', 'anulada'].includes(request.status)
  );
  if (existing) {
    return {
      allowed: false,
      deadline,
      existingRequest: existing,
      message: existing.status === 'anulada'
        ? 'La anulación ya fue confirmada manualmente'
        : existing.status === 'pendiente'
          ? 'Existe una solicitud que todavía no confirma el trámite en el SRI'
          : 'Esta factura ya tiene una solicitud de anulación pendiente',
      tooltip: existing.status === 'anulada'
        ? 'La anulación ya fue confirmada. IDON no realiza una nueva consulta al SRI.'
        : 'Ya existe una solicitud registrada para esta factura.',
    };
  }
  return {
    allowed: true,
    deadline,
    message: `Fecha límite estimada: ${new Date(`${deadline}T12:00:00-05:00`).toLocaleDateString('es-EC')}`,
    tooltip: `Puedes preparar la solicitud. IDON verificará la fecha límite estimada ${new Date(`${deadline}T12:00:00-05:00`).toLocaleDateString('es-EC')} al continuar.`,
  };
}

function withVoidScope(path, record = {}) {
  const params = new URLSearchParams();
  let branchId = record.branch_id || record.portal_branch_id;
  let emissionPointId = record.emission_point_id || record.portal_emission_point_id;
  try {
    branchId = branchId || sessionStorage.getItem('activeBranchId');
    emissionPointId = emissionPointId || sessionStorage.getItem('activeEmissionPointId');
  } catch {
    // The request can still use the authenticated user's active cash-session scope.
  }
  if (branchId) params.set('branch_id', String(branchId));
  if (emissionPointId) params.set('emission_point_id', String(emissionPointId));
  const query = params.toString();
  return query ? `${path}${path.includes('?') ? '&' : '?'}${query}` : path;
}

function VoidModal({ invoice, onClose, onConfirm, submitting }) {
  const [reason, setReason] = useState('');
  const [restrictionsConfirmed, setRestrictionsConfirmed] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = () => {
    if (!reason.trim()) {
      setError('Escribe el motivo de la solicitud');
      return;
    }
    if (!restrictionsConfirmed) {
      setError('Confirma que no aplica ninguna de las restricciones indicadas');
      return;
    }
    onConfirm(reason.trim(), restrictionsConfirmed);
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <span style={{
            background: 'rgba(225,29,72,0.12)',
            borderRadius: 'var(--radius-sm)',
            padding: '6px',
            color: '#e11d48'
          }}>
            <XCircle size={18} />
          </span>
          <span>Preparar anulación en portal SRI</span>
        </div>
      }
      size="md"
      footer={
        <ButtonGroup>
          <IconTextButton
            variant=""
            size="md"
            icon={<X size={14} />}
            onClick={onClose}
            disabled={submitting}
          >
            Cancelar
          </IconTextButton>
          <IconTextButton
            variant="primary"
            size="md"
            icon={<XCircle size={14} />}
            onClick={handleSubmit}
            disabled={submitting}
            loading={submitting}
          >
            {submitting ? 'Preparando…' : 'Continuar al portal SRI'}
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="einv-void-modal-body">
        {/* Info factura */}
        <div className="einv-void-invoice-info">
          <div>
            <span className="einv-void-label">Factura</span>
            <span className="einv-void-value">{invoice.invoice_number}</span>
          </div>
          <div>
            <span className="einv-void-label">Cliente</span>
            <span className="einv-void-value">{invoice.customer_name}</span>
          </div>
          <div>
            <span className="einv-void-label">Total factura</span>
            <span className="einv-void-total">${parseFloat(invoice.total || 0).toFixed(2)}</span>
          </div>
        </div>

        <div>
          <label className="einv-void-label">Motivo de anulación <span className="required">*</span></label>
          <textarea
            value={reason}
            onChange={e => setReason(e.target.value)}
            maxLength={300}
            placeholder="Describe el motivo para tu registro interno"
            rows={3}
            className="einv-void-textarea"
          />
        </div>
        <label className="einv-void-attestation">
          <input
            type="checkbox"
            checked={restrictionsConfirmed}
            onChange={event => setRestrictionsConfirmed(event.target.checked)}
            disabled={submitting}
          />
          <span>Confirmo que esta factura no fue usada para devolución de impuestos ni es comercial negociable ya negociada.</span>
        </label>

        <div className="einv-void-notice" role="note">
          IDON no transmite anulaciones al SRI. Se prepararán los datos para que completes el trámite en el portal oficial; la factura no se marcará como anulada.
        </div>

        {error && (
          <div className="einv-void-error">
            <AlertCircle size={14} /> {error}
          </div>
        )}
      </div>
    </Modal>
  );
}

function PortalVoidModal({ request, onClose, onConfirm, confirming, canUpdate }) {
  const [manualConfirmation, setManualConfirmation] = useState(false);
  const [restrictionsConfirmed, setRestrictionsConfirmed] = useState(false);
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const portalData = request.portal_data || {
    access_key: request.access_key,
    auth_number: request.auth_number,
    auth_date: request.auth_date,
    customer_id: request.customer_id || request.customer_ruc,
    customer_email: request.customer_email,
  };

  const copy = async (label, value) => {
    try {
      await navigator.clipboard.writeText(String(value || ''));
      setCopied(label);
      setError('');
    } catch {
      setError('No se pudo copiar. Selecciona y copia el dato manualmente.');
    }
  };

  const submitConfirmation = () => {
    if (!manualConfirmation || !restrictionsConfirmed) {
      setError('Confirma que completaste el trámite en SRI y que se cumplen las restricciones.');
      return;
    }
    onConfirm({ manualConfirmation, restrictionsConfirmed, notes: notes.trim() });
  };

  const fields = [
    { id: 'document-type', label: 'Tipo de comprobante', value: 'Factura' },
    {
      id: 'authorization-date',
      label: 'Fecha autorización',
      value: portalData.auth_date ? formatEcuadorDate(portalData.auth_date) : '',
      placeholder: 'dd/mm/aaaa',
    },
    { id: 'access-key', label: 'Clave acceso', value: portalData.access_key },
    { id: 'authorization-number', label: 'No. Autorización', value: portalData.auth_number },
    { id: 'receiver-id', label: 'Identificación receptor', value: portalData.customer_id },
    { id: 'receiver-email', label: 'Correo electrónico receptor', value: portalData.customer_email },
  ];

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Completar anulación en SRI"
      size="md"
      footer={
        <ButtonGroup>
          <IconTextButton 
            variant="" 
            size="md" 
            icon={<X size={14} />} 
            onClick={onClose} disabled={confirming}
          >
            Cerrar
          </IconTextButton>
          {canUpdate && request.status !== 'anulada' && (
            <IconTextButton
              variant="primary"
              size="md"
              icon={<CheckCircle size={14} />}
              onClick={submitConfirmation}
              disabled={confirming || !manualConfirmation || !restrictionsConfirmed}
              loading={confirming}
            >
              Confirmar anulación SRI
            </IconTextButton>
          )}
        </ButtonGroup>
      }
    >
      <div className="einv-void-modal-body">
        <div className="einv-void-notice" role="status">
          {request.status === 'anulada'
            ? 'Estado confirmado manualmente por un usuario. IDON no recibió verificación directa del SRI.'
            : 'Ingresa estos datos en el formulario de anulación del portal oficial. IDON no envía ni verifica la solicitud automáticamente.'}
        </div>
        <div className="einv-void-sri-form">
          <strong className="einv-void-sri-form-title">
            Solicite la anulación de un comprobante electrónico autorizado.
          </strong>
          <span className="einv-void-sri-form-description">
            Ingrese los datos para la anulación del comprobante:
          </span>
          {fields.map(({ id, label, value, placeholder }) => (
            <div className="einv-void-sri-form-row" key={id}>
              <label htmlFor={`einv-void-${id}`}>
                <span className="required">*</span> {label}
              </label>
              <div className="einv-void-sri-input-wrap">
                <input
                  id={`einv-void-${id}`}
                  type="text"
                  value={value || ''}
                  placeholder={placeholder || 'No disponible'}
                  readOnly
                  aria-readonly="true"
                />
                <button
                  type="button"
                  aria-label={`Copiar ${label}`}
                  title={`Copiar ${label}`}
                  disabled={!value}
                  onClick={() => copy(label, value)}
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
        {copied && <small role="status">Copiado: {copied}</small>}
        <a
          className="einv-void-portal-link"
          href={request.portal_url || 'https://srienlinea.sri.gob.ec/comprobantes-electronicos-internet/pages/solicitud/anulacion/menuAnulacion.jsf'}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={15} /> Abrir portal SRI
        </a>
        <p className="einv-void-notice" role="note">
          En el portal: SRI en línea → Facturación Electrónica → Producción → Anulación. La fecha límite indicada es {request.deadline || 'la que corresponda según emisión'}.
        </p>
        {request.status !== 'anulada' && (
          <>
            <label className="einv-void-attestation">
              <input
                type="checkbox"
                checked={manualConfirmation}
                onChange={event => setManualConfirmation(event.target.checked)}
                disabled={confirming}
              />
              <span>Ya realicé y confirmé la anulación en el portal SRI.</span>
            </label>
            <label className="einv-void-attestation">
              <input
                type="checkbox"
                checked={restrictionsConfirmed}
                onChange={event => setRestrictionsConfirmed(event.target.checked)}
                disabled={confirming}
              />
              <span>Confirmo nuevamente que no fue usada para devolución de impuestos ni negociada.</span>
            </label>
            <label className="einv-void-label" htmlFor="einv-void-confirm-notes">Notas de confirmación (opcional)</label>
            <textarea
              id="einv-void-confirm-notes"
              value={notes}
              onChange={event => setNotes(event.target.value)}
              maxLength={500}
              rows={2}
              className="einv-void-textarea"
              disabled={confirming}
            />
          </>
        )}
        {error && <div className="einv-void-error" role="alert"><AlertCircle size={14} /> {error}</div>}
      </div>
    </Modal>
  );
}

// ── Componente principal ──────────────────────────────────────────────────
export default function EinvoicingVoidPage({ ownerBusinessFilter = null } = {}) {
  const { branches = [] } = useSession();
  const {
    canCreate,
    canUpdate,
    branchFilter,
    setBranchFilter,
    showBranchFilter,
    withReadScope,
  } = useEinvoicingPageAccess('einvoicing.void');
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [history, setHistory] = useState([]);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [selInvoice, setSelInvoice] = useState(null);
  const [portalRequest, setPortalRequest] = useState(null);
  const [showPortalModal, setShowPortalModal] = useState(false);
  const [confirmingPortal, setConfirmingPortal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('invoices');
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [invRes, voidRes] = await Promise.all([
        fetchWithAuth(withReadScope('/einvoicing/invoices?limit=200')),
        fetchWithAuth(withReadScope('/einvoicing/void?limit=200')),
      ]);
      const [invData, voidData] = await Promise.all([invRes.json(), voidRes.json()]);
      if (!invRes.ok) throw new Error(invData.error || 'No se pudieron cargar las facturas');
      if (!voidRes.ok) throw new Error(voidData.error || 'No se pudieron cargar las solicitudes de anulación');
      if (!Array.isArray(invData) || !Array.isArray(voidData)) {
        throw new Error('El servidor devolvió datos de anulación inválidos');
      }
      setInvoices(invData);
      setHistory(voidData);
    } catch (e) {
      setError(e.message || 'No se pudieron cargar los datos de anulación');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [withReadScope]);

  useEffect(() => { load(); }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
  };

  const openModal = (invoice) => {
    const eligibility = getVoidEligibility(invoice, history);
    if (!eligibility.allowed) {
      if (eligibility.existingRequest && invoice.status === 'autorizada') {
        if (['pendiente_sri', 'pendiente_anulacion_sri', 'anulada'].includes(eligibility.existingRequest.status)) {
          setPortalRequest(eligibility.existingRequest);
          setShowPortalModal(true);
        } else {
          alert.error(eligibility.message);
        }
        return;
      }
      alert.error(eligibility.message);
      return;
    }
    setSelInvoice(invoice);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setSelInvoice(null);
  };

  const handleConfirmVoid = async (reason, restrictionsConfirmed) => {
    if (!selInvoice) return;
    const eligibility = getVoidEligibility(selInvoice, history);
    if (!eligibility.allowed) {
      await alert.error(eligibility.message);
      closeModal();
      return;
    }
    if (!await showConfirm({
      title: 'Continuar al portal SRI',
      message: `Se prepararán los datos de ${selInvoice.invoice_number}. La anulación debe completarse en el portal SRI; IDON no la transmite ni la verifica.`,
      confirmText: 'Continuar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;

    setSubmitting(true);
    try {
      const res = await fetchWithAuth(withVoidScope('/einvoicing/void', selInvoice), {
        method: 'POST',
        body: JSON.stringify({
          invoice_id: selInvoice.id,
          reason,
          restrictions_confirmed: restrictionsConfirmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.use_credit_note) {
          const goToCreditNotes = await showConfirm({
            title: 'Plazo de anulación vencido',
            message: `${data.error || 'La factura está fuera del plazo permitido para anularla en línea.'} Si corresponde, gestiona una Nota de Crédito. IDON no la creará automáticamente.`,
            confirmText: 'Ir a Notas de Crédito',
            cancelText: 'Cerrar',
          });
          if (goToCreditNotes) navigate('/app/einvoicing/einvoicing.credit_notes');
          closeModal();
          return;
        }
        throw new Error(data.error || 'No se pudo preparar la anulación');
      }
      setPortalRequest(data);
      setShowPortalModal(true);
      closeModal();
      await load();
    } catch (e) {
      await alert.error(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPortalVoid = async ({ manualConfirmation, restrictionsConfirmed, notes }) => {
    if (!portalRequest?.id) return;
    setConfirmingPortal(true);
    try {
      const res = await fetchWithAuth(
        withVoidScope(`/einvoicing/void/${portalRequest.id}/confirm`, portalRequest),
        {
          method: 'POST',
          body: JSON.stringify({
            manual_confirmation: manualConfirmation,
            restrictions_confirmed: restrictionsConfirmed,
            notes,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo registrar la confirmación manual');
      setPortalRequest(data);
      setShowPortalModal(false);
      await alert.success('Confirmación manual registrada. Esta actualización no fue verificada directamente por el SRI.');
      await load();
    } catch (e) {
      await alert.error(e.message);
    } finally {
      setConfirmingPortal(false);
    }
  };

  const dateBounds = getVoidDateBounds(dateRange, startDate, endDate);
  const filteredInv = invoices.filter(inv => {
    const q = search.trim().toLowerCase();
    const matchSearch = !q ||
      (inv.invoice_number || '').toLowerCase().includes(q) ||
      (inv.customer_name || '').toLowerCase().includes(q) ||
      (inv.customer_ruc || '').toLowerCase().includes(q);
    const matchDate = isWithinVoidDateRange(inv.emission_date, dateBounds);
    const matchStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchSearch && matchDate && matchStatus;
  });

  const filteredHistory = history.filter(request => {
    const q = search.trim().toLowerCase();
    const matchSearch = !q ||
      (request.invoice_number || '').toLowerCase().includes(q) ||
      (request.customer_name || '').toLowerCase().includes(q) ||
      (request.customer_ruc || '').toLowerCase().includes(q) ||
      (request.reason || '').toLowerCase().includes(q) ||
      (request.status || '').toLowerCase().includes(q);
    const matchDate = isWithinVoidDateRange(request.created_at || request.void_date, dateBounds);
    const matchStatus = statusFilter === 'all' || request.status === statusFilter;
    return matchSearch && matchDate && matchStatus;
  });

  const hasFilters = search.trim() !== '' ||
    dateRange !== 'all' ||
    statusFilter !== 'all' ||
    (dateRange === 'custom' && Boolean(startDate || endDate)) ||
    ((showBranchFilter || ownerBusinessFilter) && branchFilter !== 'all');

  const clearFilters = () => {
    setSearch('');
    setDateRange('all');
    setStartDate('');
    setEndDate('');
    setStatusFilter('all');
    setBranchFilter('all');
  };

  const invoiceColumns = [
    {
      accessor: 'invoice_number',
      label: 'N° Factura',
      render: item => <span>{item.invoice_number}</span>
    },
    {
      accessor: 'emission_date',
      label: 'Fecha',
      render: item => <span style={{ color: 'var(--text-muted)' }}>{formatEcuadorDate(item.emission_date)}</span>
    },
    {
      accessor: 'customer',
      label: 'Cliente',
      render: item => (
        <div>
          <div style={{ fontWeight: 'var(--font-weight-semibold)', color: 'var(--text-primary)' }}>{item.customer_name || '—'}</div>
          {item.customer_ruc && <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' }}>{item.customer_ruc}</div>}
        </div>
      )
    },
    {
      accessor: 'total',
      label: 'Total',
      align: 'right',
      render: item => (
        <span style={{ fontWeight: 'var(--font-weight-bold)', color: 'var(--text-primary)' }}>
          ${parseFloat(item.total || 0).toFixed(2)}
        </span>
      )
    },
    {
      accessor: 'status',
      label: 'Estado',
      render: item => {
        const st = INV_STATUS[item.status] || INV_STATUS.pendiente;
        const Icon = st.Icon;
        return (
          <span className={`einv-status ${item.status}`}>
            <Icon size={11} /> {st.label}
          </span>
        );
      }
    },
    {
      accessor: 'credit_note_status',
      label: 'Notas de Crédito',
      render: item => {
        const status = item.credit_note_status || (item.bloqueada_por_nc ? 'parcial' : 'sin_nc');
        const label = status === 'total'
          ? 'NC total autorizada'
          : status === 'total_pendiente'
            ? 'NC total pendiente'
            : status === 'parcial'
              ? 'NC parcial'
              : 'Sin NC';
        return (
          <div>
            <span
              style={{
                display: 'inline-flex',
                padding: '3px 8px',
                borderRadius: '999px',
                fontSize: 'var(--font-size-xs)',
                fontWeight: 'var(--font-weight-semibold)',
                color: item.bloqueada_por_nc ? 'var(--danger, #b91c1c)' : 'var(--text-secondary, #475569)',
                background: item.bloqueada_por_nc ? 'rgba(225,29,72,0.08)' : 'var(--bg-secondary, #f1f5f9)',
              }}
            >
              {item.bloqueada_por_nc ? 'Bloqueada por NC' : label}
            </span>
            {item.bloqueada_por_nc && (
              <small style={{ display: 'block', marginTop: 4, color: 'var(--danger, #b91c1c)' }}>
                {item.blocked_reason || label}
              </small>
            )}
            {status === 'parcial' && (
              <IconTextButton
                variant=""
                size="sm"
                inline
                onClick={() => navigate('/app/einvoicing/einvoicing.credit_notes')}
              >
                Ir a Nota de Crédito
              </IconTextButton>
            )}
          </div>
        );
      }
    },
    {
      accessor: 'actions',
      label: 'Acción',
      align: 'center',
      render: item => {
        const eligibility = getVoidEligibility(item, history);
        return (
          <div
            className={`einv-void-action ${eligibility.allowed ? 'is-allowed' : 'is-blocked'}`}
            data-tooltip={eligibility.tooltip || eligibility.message}
          >
            {canCreate && (
              <IconTextButton
                variant="danger"
                size="sm"
                inline
                icon={<XCircle size={13} />}
                onClick={() => openModal(item)}
                disabled={!eligibility.allowed}
                aria-label={eligibility.tooltip || eligibility.message}
              >
                Anular
              </IconTextButton>
            )}
            {!eligibility.allowed && (
              <span className="einv-void-action-info" aria-hidden="true">i</span>
            )}
          </div>
        );
      }
    }
  ];

  const voidColumns = [
    { accessor: 'invoice_number', label: 'N° Factura', render: item => <span>{item.invoice_number || '—'}</span> },
    {
      accessor: 'access_key',
      label: 'Clave de acceso',
      render: item => <span title={item.access_key || ''}>{item.access_key ? `${item.access_key.slice(0, 10)}…${item.access_key.slice(-8)}` : '—'}</span>
    },
    {
      accessor: 'customer_name',
      label: 'Cliente',
      render: item => (
        <div>
          <div>{item.customer_name || '—'}</div>
          {item.customer_ruc && <small>{item.customer_ruc}</small>}
        </div>
      )
    },
    {
      accessor: 'reason',
      label: 'Motivo',
      render: item => <span title={item.reason}>{item.reason || '—'}</span>
    },
    {
      accessor: 'created_at',
      label: 'Fecha solicitud',
      render: item => <span>{formatEcuadorDate(item.created_at || item.void_date)}</span>
    },
    {
      accessor: 'status',
      label: 'Estado de anulación',
      render: item => {
        const status = VOID_STATUS[item.status] || { label: item.status || 'Desconocido', Icon: AlertCircle };
        const Icon = status.Icon;
        return (
          <div>
            <span className={`einv-status ${item.status}`}>
              <Icon size={11} /> {status.label}
            </span>
            {canUpdate && ['pendiente_sri', 'pendiente_anulacion_sri'].includes(item.status) && (
              <IconTextButton
                variant="secondary"
                size="sm"
                inline
                icon={<ExternalLink size={13} />}
                onClick={() => {
                  setPortalRequest(item);
                  setShowPortalModal(true);
                }}
              >
                Portal y confirmar
              </IconTextButton>
            )}
            {item.processing_message && (
              <small style={{ display: 'block', marginTop: 4, color: 'var(--text-muted)' }}>
                {item.processing_message}
              </small>
            )}
          </div>
        );
      }
    }
  ];

  // ── Toolbar ────────────────────────────────────────────────────────────
  const branchFilterControl = (showBranchFilter || ownerBusinessFilter) && (
    <div className="filter-toolbar-control reports-products-style-filter-control">
      <span className="filter-toolbar-control-label">Sucursal</span>
      <CustomCombobox
        forceDropup={false}
        options={branchOptions}
        value={branchFilter}
        onChange={setBranchFilter}
        placeholder="Todas las sucursales"
        filterable={branches.length > 5}
        size="sm"
        className="combobox-compact compact-page-filter"
        ariaLabel="Sucursal"
      />
    </div>
  );
  const toolbar = (
    <div className="compact-page-toolbar einv-invoices-toolbar einvoicing-void-toolbar reports-products-style-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control">
        <span className="filter-toolbar-control-label">Buscar anulaciones</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={activeTab === 'invoices'
            ? 'Buscar por No. factura, cliente o RUC...'
            : 'Buscar por factura, cliente o motivo...'}
          size="sm"
          className="compact-page-search"
          onClear={() => setSearch('')}
          autoFocus={false}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      {ownerBusinessFilter && (
        <OwnerBusinessFilter
          filter={ownerBusinessFilter}
          className="reports-products-style-filter-control"
          comboboxClassName="combobox-compact compact-page-filter"
        />
      )}
      {ownerBusinessFilter && branchFilterControl}
      <label className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Período</span>
        <CustomCombobox forceDropup={false}
          options={VOID_DATE_OPTIONS}
          value={dateRange}
          onChange={setDateRange}
          placeholder="Todas las fechas"
          size="sm"
          filterable={false}
          className="combobox-compact compact-page-filter"
        />
      </label>
      {!ownerBusinessFilter && branchFilterControl}
      {dateRange === 'custom' && (
        <div className="einv-date-range" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <input
            type="date"
            className="einv-date-input"
            aria-label="Fecha inicial"
            value={startDate}
            onChange={event => setStartDate(event.target.value)}
            style={{ width: 130, height: 34, padding: '0 8px' }}
          />
          <span className="einv-date-separator" style={{ color: 'var(--text-muted)' }}>→</span>
          <input
            type="date"
            className="einv-date-input"
            aria-label="Fecha final"
            value={endDate}
            onChange={event => setEndDate(event.target.value)}
            style={{ width: 130, height: 34, padding: '0 8px' }}
          />
        </div>
      )}
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox forceDropup={false}
          options={activeTab === 'invoices' ? INVOICE_STATUS_OPTIONS : VOID_STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          size="sm"
          filterable={false}
          className="combobox-compact compact-page-filter"
        />
      </div>
      {hasFilters && (
        <IconTextButton variant="primary" size="sm" icon={<X size={14} />} onClick={clearFilters}>
          Limpiar
        </IconTextButton>
      )}
    </div>
  );

  // ── Botón de refrescar ──────────────────────────────────────────────────
  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCwIcon size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  // ── Tabs ──────────────────────────────────────────────────────────────────
  const tabs = [
    { id: 'invoices', label: 'Facturas', icon: <CreditCard size={14} aria-hidden="true" />, count: filteredInv.length },
    { id: 'void-requests', label: 'Solicitudes de anulación', icon: <FileText size={14} aria-hidden="true" />, count: filteredHistory.length },
  ];
  const handleTabChange = tabId => {
    setActiveTab(tabId);
    clearFilters();
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Anulación de comprobantes"
      subtitle="Solicita la anulación en el portal oficial del SRI y registra aquí el resultado."
      theme="business"
      loading={loading}
      loadingContent={
        <TableSkeleton
          rows={5}
          columns={7}
          columnWidths={['1fr', '1fr', '1.5fr', '0.8fr', '1fr', '1.2fr', '1fr']}
          title={activeTab === 'invoices' ? 'Facturas' : 'Solicitudes de anulación'}
          subtitle="Cargando registros..."
          toolbarWidth={170}
          className="einvoicing-table-skeleton"
        />
      }
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="einv-void-page">
        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={14} /> {error}
          </div>
        )}
        <SectionTabs
          items={tabs.map(tab => ({
            id: tab.id,
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {tab.icon}
                <span>{tab.label}</span>
                <span>{tab.count}</span>
              </span>
            ),
          }))}
          activeKey={activeTab}
          onChange={handleTabChange}
          ariaLabel="Facturas y solicitudes de anulación"
          idPrefix="einvoicing-void"
        />

        {/* Tab content */}
        <div
          id="einvoicing-void-panel"
          role="tabpanel"
          aria-labelledby={`einvoicing-void-tab-${activeTab}`}
          tabIndex={0}
          className="einv-void-tab-content"
        >
          {activeTab === 'invoices' ? (
            <Table
              data={filteredInv}
              columns={invoiceColumns}
              keyField="id"
              title="Facturas"
              subtitle={`${filteredInv.length} ${filteredInv.length === 1 ? 'factura' : 'facturas'} encontradas`}
              toolbar={toolbar}
              searchable={false}
              pagination={true}
              itemsPerPage={itemsPerPage}
              itemsPerPageOptions={[10, 25, 50, 100]}
              onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
              loading={loading}
              compact
              className="einvoicing-compact-table einvoicing-void-table"
              emptyMessage={hasFilters ? 'No hay resultados para los filtros aplicados' : 'No hay facturas'}
              striped
              hoverable
              bordered={false}
            />
          ) : (
            <Table
              data={filteredHistory}
              columns={voidColumns}
              keyField="id"
              title="Solicitudes de anulación"
              subtitle={`${filteredHistory.length} ${filteredHistory.length === 1 ? 'solicitud' : 'solicitudes'}`}
              toolbar={toolbar}
              searchable={false}
              pagination={true}
              itemsPerPage={itemsPerPage}
              itemsPerPageOptions={[10, 25, 50, 100]}
              onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
              loading={loading}
              compact
              className="einvoicing-compact-table einvoicing-void-table"
              emptyMessage={hasFilters ? 'No hay resultados para los filtros aplicados' : 'Sin solicitudes de anulación'}
              striped
              hoverable
              bordered={false}
            />
          )}
        </div>

        {/* Modal de anulación */}
        {showModal && selInvoice && (
          <VoidModal
            invoice={selInvoice}
            onClose={closeModal}
            onConfirm={handleConfirmVoid}
            submitting={submitting}
          />
        )}
        {showPortalModal && portalRequest && (
          <PortalVoidModal
            request={portalRequest}
            onClose={() => setShowPortalModal(false)}
            onConfirm={handleConfirmPortalVoid}
            confirming={confirmingPortal}
            canUpdate={canUpdate}
          />
        )}
      </div>
    </PageTemplate>
  );
}