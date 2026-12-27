import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageTemplate from '../../components/PageTemplate';
import { useConfirm, useAlert } from '../../context/ConfirmContext';
import Table from '../../components/General/Table';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import {
  FiRefreshCw, FiCheck, FiAlertCircle, FiSend,
  FiXCircle, FiCheckCircle, FiCalendar, FiMail, FiSearch,
} from 'react-icons/fi';
import { adminApi } from '../../config/api';
import '../../styles/General/Components/FilterToolbarLabels.css';

const SUB_BADGE = {
  active:             { cls: 'admin-badge-success', label: 'Activa' },
  suspended:          { cls: 'admin-badge-danger',  label: 'Suspendida' },
  pending_activation: { cls: 'admin-badge-warning', label: 'Pendiente' },
};

function payInfo(nextBillingAt, status) {
  if (status === 'suspended') return { text: 'Suspendida', color: '#ef4444', bg: 'rgba(239,68,68,.1)' };
  if (!nextBillingAt)          return { text: 'Sin fecha',  color: 'var(--text-muted)', bg: 'transparent' };
  const days = Math.floor((new Date(nextBillingAt) - new Date()) / 86400000);
  if (days < 0)   return { text: `Vencido ${Math.abs(days)}d`, color: '#ef4444', bg: 'rgba(239,68,68,.1)' };
  if (days === 0) return { text: 'Vence hoy',                  color: '#ef4444', bg: 'rgba(239,68,68,.1)' };
  if (days <= 3)  return { text: `Vence en ${days}d`,          color: '#f59e0b', bg: 'rgba(245,158,11,.1)' };
  if (days <= 7)  return { text: `${days}d restantes`,         color: '#ff8c42', bg: 'rgba(255,140,66,.1)' };
  return { text: `${days}d restantes`, color: '#22c55e', bg: 'rgba(34,197,94,.1)' };
}

export default function Payments() {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [searchParams] = useSearchParams();
  const collectionBusinessId = searchParams.get('businessId');
  const collectionPaymentOpened = useRef(false);
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [dueDateFilter, setDueDateFilter] = useState('all');
  const [acting, setActing] = useState(null);
  const [payModal, setPayModal] = useState(null);
  const [emailModal, setEmailModal] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const r = await adminApi.get('/admin/payments');
      setData(r.data || r || []);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (loading || !collectionBusinessId || collectionPaymentOpened.current) return;
    const business = data.find(item => item.business_id === collectionBusinessId);
    if (business?.sub_id) {
      collectionPaymentOpened.current = true;
      setPayModal({ ...business, collectionDue: true });
    }
  }, [collectionBusinessId, data, loading]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Usa el nuevo endpoint /payments/record
  const handleMarkPaid = async (subscriptionId, payload) => {
    setActing(subscriptionId);
    try {
      const result = await adminApi.post('/admin/payments/record', {
        subscriptionId,
        ...payload
      });
      setPayModal(null);
      await load();
      if (result.data?.invoice_status === 'pendiente') {
        alert.info(
          'Pago registrado. La factura está en proceso de autorización por el SRI y se enviará al correo cuando esté lista.',
          'Factura en Proceso'
        );
      } else if (result.data?.invoice_error) {
        alert.error(`Pago registrado, pero no se pudo emitir la factura: ${result.data.invoice_error}`);
      } else {
        await alert.success(
          result.data?.invoice_number
            ? `Pago registrado. Factura ${result.data.invoice_number} emitida exitosamente.`
            : 'Pago y factura registrados correctamente.',
          'Pago Registrado'
        );
      }
    } catch (e) {
      if (e.response?.data?.data?.payment_recorded) {
        setPayModal(null);
        await load();
        alert.info(
          e.response?.data?.message || 'Pago registrado. La factura está pendiente de autorización por el SRI.',
          'Factura Pendiente'
        );
      } else {
        alert.error('Error: ' + (e.response?.data?.message || e.message));
      }
    } finally {
      setActing(null);
    }
  };

  const handleSendPaymentLinkByEmail = async (item) => {
    if (!item.owner_email?.trim()) {
      alert.error('No se puede enviar el link: el cliente no tiene un correo registrado.');
      return;
    }

    setActing(item.sub_id);
    try {
      await adminApi.post('/payphone/enviar-link-email', {
        amount: item.total_amount,
        subscriptionId: item.sub_id,
        businessId: item.business_id,
        email: item.owner_email,
        businessName: item.business_name,
      });
      await alert.success(
        'Link de pago generado y enviado al correo del cliente exitosamente.',
        'Link de Pago Enviado'
      );
    } catch (e) {
      alert.error('Error al enviar el link: ' + (e.response?.data?.error || e.message));
    } finally {
      setActing(null);
    }
  };

  const handleSuspend = async (subId, businessName) => {
    if (!await showConfirm({
      title: 'Suspender empresa',
      message: `¿Suspender la empresa "${businessName}"? El dueño no podrá iniciar sesión hasta que se reactive.`,
      confirmText: 'Suspender',
      cancelText: 'Cancelar',
      danger: true,
    })) return;
    setActing(subId);
    try {
      await adminApi.post(`/admin/subscriptions/${subId}/suspend`, {});
      await load();
      await alert.success('Empresa suspendida correctamente', 'Empresa suspendida');
    } catch (e) {
      alert.error('Error: ' + e.message);
    } finally {
      setActing(null);
    }
  };

  const handleReactive = async (subId, businessName) => {
    if (!await showConfirm({
      title: 'Reactivar empresa',
      message: `¿Reactivar la empresa "${businessName}"? El dueño podrá iniciar sesión nuevamente.`,
      confirmText: 'Reactivar',
      cancelText: 'Cancelar',
      danger: false,
    })) return;
    setActing(subId);
    try {
      await adminApi.post(`/admin/subscriptions/${subId}/reactivate`, {});
      await load();
      await alert.success('Empresa reactivada correctamente', 'Empresa Reactivada');
    } catch (e) {
      alert.error('Error: ' + (e.response?.data?.message || e.message));
    } finally {
      setActing(null);
    }
  };

  const now = new Date();

  const filteredData = useMemo(() => {
    let result = data;

    if (dueDateFilter === 'overdue') {
      result = result.filter(r => {
        const days = r.next_billing_at ? Math.floor((new Date(r.next_billing_at) - now) / 86400000) : 9999;
        return days < 0 && r.sub_status !== 'suspended';
      });
    } else if (dueDateFilter === 'upcoming') {
      result = result.filter(r => {
        const days = r.next_billing_at ? Math.floor((new Date(r.next_billing_at) - now) / 86400000) : 9999;
        return days >= 0 && days <= 7;
      });
    }

    if (statusFilter === 'active') {
      result = result.filter(r => r.sub_status === 'active');
    } else if (statusFilter === 'pending') {
      result = result.filter(r => r.sub_status === 'pending_activation');
    } else if (statusFilter === 'suspended') {
      result = result.filter(r => r.sub_status === 'suspended');
    } else if (statusFilter === 'no_sub') {
      result = result.filter(r => !r.sub_id);
    }

    const term = searchTerm.trim().toLowerCase();
    if (term) {
      result = result.filter(r =>
        r.business_name?.toLowerCase().includes(term) ||
        r.owner_name?.toLowerCase().includes(term) ||
        r.owner_email?.toLowerCase().includes(term) ||
        r.slug?.toLowerCase().includes(term)
      );
    }

    return result;
  }, [data, dueDateFilter, statusFilter, searchTerm]);

  const counts = useMemo(() => ({
    total: data.length,
    overdue: data.filter(r => r.next_billing_at && Math.floor((new Date(r.next_billing_at)-now)/86400000) < 0 && r.sub_status !== 'suspended').length,
    upcoming: data.filter(r => { const d = r.next_billing_at ? Math.floor((new Date(r.next_billing_at)-now)/86400000) : 9999; return d>=0&&d<=7; }).length,
    active: data.filter(r => r.sub_status === 'active').length,
    pending: data.filter(r => r.sub_status === 'pending_activation').length,
    suspended: data.filter(r => r.sub_status === 'suspended').length,
    no_sub: data.filter(r => !r.sub_id).length,
  }), [data]);

  const statusOptions = [
    { value: 'all', label: `Todos (${counts.total})` },
    { value: 'active', label: `Activas (${counts.active})` },
    { value: 'pending', label: `Pendientes (${counts.pending})` },
    { value: 'suspended', label: `Suspendidos (${counts.suspended})` },
    { value: 'no_sub', label: `Sin suscripción (${counts.no_sub})` },
  ];
  const dueDateOptions = [
    { value: 'all', label: 'Todas las fechas' },
    { value: 'overdue', label: `Vencidos (${counts.overdue})` },
    { value: 'upcoming', label: `Esta semana (${counts.upcoming})` },
  ];
  const hasActiveFilters = Boolean(searchTerm.trim())
    || statusFilter !== 'all'
    || dueDateFilter !== 'all';
  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setDueDateFilter('all');
  };

  const columns = [
    {
      accessor: 'business_name',
      label: 'Empresa',
      render: (item) => (
        <div>
          <strong>{item.business_name}</strong>
          <div className="payment-business-type">{item.business_type} · {item.slug}</div>
          {!item.business_active && item.sub_status === 'suspended' && (
            <span className="payment-login-blocked">LOGIN BLOQUEADO</span>
          )}
        </div>
      ),
    },
    {
      accessor: 'owner_name',
      label: 'Propietario',
      render: (item) => (
        <div>
          <div>{item.owner_name || '—'}</div>
          <div className="payment-owner-email">{item.owner_email}</div>
        </div>
      ),
    },
    {
      accessor: 'subscription',
      label: 'Suscripción',
      render: (item) => {
        const sbdg = SUB_BADGE[item.sub_status] || SUB_BADGE.pending_activation;
        return item.sub_id ? (
          <div>
            <span className={`admin-badge ${sbdg.cls}`}>{sbdg.label}</span>
            <div className="payment-billing-period">
              {item.billing_period === 'monthly' ? 'Mensual' : 'Anual'}
            </div>
          </div>
        ) : (
          <span className="admin-badge admin-badge-warning">Sin suscripción</span>
        );
      },
    },
    {
      accessor: 'next_billing_at',
      label: 'Próximo cobro',
      render: (item) => (
        <div>
          {item.next_billing_at ? (
            <>
              <FiCalendar size={11} className="payment-calendar-icon" />
              {new Date(item.next_billing_at).toLocaleDateString('es-EC')}
            </>
          ) : '—'}
          {item.last_paid_at && (
            <div className="payment-last-paid">
              <FiCheck size={10} /> Últ: {new Date(item.last_paid_at).toLocaleDateString('es-EC')}
            </div>
          )}
        </div>
      ),
    },
    {
      accessor: 'total_amount',
      label: 'Total',
      align: 'center',
      render: (item) => (
        <div>
          <div className="payment-total-amount">
            ${parseFloat(item.total_amount || 0).toFixed(2)}
          </div>
          {item.discount_percentage > 0 && (
            <div className="payment-discount">-{item.discount_percentage}% dto.</div>
          )}
        </div>
      ),
    },
    {
      accessor: 'payment_status',
      label: 'Estado de pago',
      render: (item) => {
        const pi = payInfo(item.next_billing_at, item.sub_status);
        return item.sub_id ? (
          <span className="payment-status-badge" style={{ color: pi.color, background: pi.bg, borderColor: `${pi.color}33` }}>
            {pi.text}
          </span>
        ) : '—';
      },
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <div className="payment-actions">
          {item.sub_id && item.sub_status !== 'suspended' && (
            <IconTextButton
              variant="primary"
              size="sm"
              inline={true}
              icon={<FiSend size={12} />}
              onClick={() => handleSendPaymentLinkByEmail(item)}
              disabled={acting === item.sub_id}
            >
              Enviar link de pago
            </IconTextButton>
          )}
          {item.sub_id && item.sub_status !== 'suspended' && (
            <IconTextButton
              variant="success"
              size="sm"
              inline={true}
              icon={<FiCheck size={12} />}
              onClick={() => setPayModal(item)}
              disabled={acting === item.sub_id}
              className="payment-btn-paid"
            >
              Marcar pagado
            </IconTextButton>
          )}
          {item.sub_id && item.sub_status === 'active' && (
            <IconTextButton
              variant="danger"
              size="sm"
              inline={true}
              icon={<FiXCircle size={12} />}
              onClick={() => handleSuspend(item.sub_id, item.business_name)}
              disabled={acting === item.sub_id}
            >
              Suspender
            </IconTextButton>
          )}
          {item.sub_status === 'suspended' && (
            <IconTextButton
              variant="success"
              size="sm"
              inline={true}
              icon={<FiCheckCircle size={12} />}
              onClick={() => handleReactive(item.sub_id, item.business_name)}
              disabled={acting === item.sub_id}
            >
              Reactivar
            </IconTextButton>
          )}
          {item.owner_email && (
            <IconTextButton
              variant="info"
              size="sm"
              inline={true}
              icon={<FiMail size={12} />}
              onClick={() => setEmailModal(item)}
              disabled={acting === item.sub_id}
              className="payment-btn-email"
            >
              Enviar email
            </IconTextButton>
          )}
        </div>
      ),
    },
  ];

  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar admin-payments-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control">
        <span className="filter-toolbar-control-label">Buscar pagos</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Empresa, propietario, correo o slug..."
          size="sm"
          icon={<FiSearch size={15} />}
          clearable
          className="compact-page-search"
          aria-label="Buscar pagos por empresa, propietario, correo o slug"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={statusOptions}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          ariaLabel="Estado de suscripción"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Vencimiento</span>
        <CustomCombobox
          forceDropup={false}
          options={dueDateOptions}
          value={dueDateFilter}
          onChange={setDueDateFilter}
          placeholder="Todas las fechas"
          ariaLabel="Fecha de vencimiento del pago"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="admin-payments-toolbar-meta">
        {hasActiveFilters && (
          <IconTextButton variant="" size="sm" onClick={clearFilters}>
            Limpiar
          </IconTextButton>
        )}
        <span>{filteredData.length} {filteredData.length === 1 ? 'empresa' : 'empresas'}</span>
      </div>
    </div>
  );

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

  return (
    <PageTemplate
      title="Pagos y suscripciones"
      subtitle="Control de facturación, fechas de pago y estado de empresas"
      theme="admin"
      loading={loading}
      error={error}
      onRetry={load}
      headerAction={refreshButton}
    >
      {error && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      <Table
        data={filteredData}
        columns={columns}
        keyField="business_id"
        className="compact-page-table admin-payments-table"
        title="Empresas"
        subtitle={`${filteredData.length} ${filteredData.length === 1 ? 'empresa' : 'empresas'} encontradas`}
        toolbar={toolbar}
        searchable={false}
        pagination={true}
        itemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50, 100]}
        loading={loading}
        emptyMessage={
          searchTerm.trim() || statusFilter !== 'all' || dueDateFilter !== 'all'
            ? 'No hay empresas que coincidan con los filtros aplicados'
            : 'No hay empresas registradas'
        }
        striped={true}
        hoverable={true}
        bordered={false}
        compact
      />

      {payModal && (
        <PayModal
          row={payModal}
          initialMonths={payModal.collectionDue && payModal.billing_period === 'annual' ? 12 : 1}
          onClose={() => setPayModal(null)}
          onConfirm={handleMarkPaid}
        />
      )}

      {emailModal && (
        <EmailModal
          row={emailModal}
          onClose={() => setEmailModal(null)}
        />
      )}
    </PageTemplate>
  );
}

// ============================================================
// Modal de pago con selector de meses y visualización del período
// ============================================================
function PayModal({ row, initialMonths = 1, onClose, onConfirm }) {
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('transferencia');
  const [reference, setReference] = useState('');
  const [months, setMonths] = useState(String(initialMonths));
  const [invoiceCustomerName, setInvoiceCustomerName] = useState(row.owner_name || '');
  const [invoiceDocumentType, setInvoiceDocumentType] = useState(
    ['cedula', 'ruc', 'pasaporte'].includes(row.document_type) ? row.document_type : 'cedula'
  );
  const [invoiceDocumentNumber, setInvoiceDocumentNumber] = useState(row.document_number || '');
  const [invoiceEmail, setInvoiceEmail] = useState(row.owner_email || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const monthlyAmount = Number(row.billing_period === 'annual'
    ? Number(row.total_amount || 0) / 12
    : Number(row.total_amount || 0));
  const paymentAmount = Number((monthlyAmount * Number(months)).toFixed(2));

  // Calcular el mes actual a cobrar basado en next_billing_at
  const getCurrentMonth = () => {
    if (!row.next_billing_at) {
      return new Date();
    }
    const next = new Date(row.next_billing_at);
    const now = new Date();
    // Si next es menor que hoy, significa que está vencido, usamos hoy
    if (next < now) {
      return now;
    }
    return next;
  };

  const currentMonth = getCurrentMonth();
  const currentMonthStr = currentMonth.toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });

  // Calcular el período que se cubrirá con los meses seleccionados
  const getPeriodEnd = () => {
    const base = new Date(currentMonth);
    base.setDate(1);
    const end = new Date(base);
    end.setMonth(end.getMonth() + (Number(months) || 1));
    end.setDate(1);
    return end;
  };

  const periodEnd = getPeriodEnd();
  const periodEndStr = periodEnd.toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });

  const handleConfirm = async () => {
    const monthsToPay = Number(months);
    if (!Number.isInteger(monthsToPay) || monthsToPay < 1) {
      setError('El número de meses debe ser un entero mayor que cero.');
      return;
    }
    if (paymentMethod === 'transferencia' && !reference.trim()) {
      setError('Ingresa la referencia o comprobante de la transferencia.');
      return;
    }
    if (!invoiceCustomerName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invoiceEmail.trim())) {
      setError('Ingresa el nombre y un correo válido del cliente para emitir la factura.');
      return;
    }
    if (invoiceDocumentType === 'cedula' && !/^\d{10}$/.test(invoiceDocumentNumber)) {
      setError('La cédula debe tener 10 dígitos.');
      return;
    }
    if (invoiceDocumentType === 'ruc' && !/^\d{13}$/.test(invoiceDocumentNumber)) {
      setError('El RUC debe tener 13 dígitos.');
      return;
    }
    if (invoiceDocumentType === 'pasaporte' && !invoiceDocumentNumber.trim()) {
      setError('El número de pasaporte es obligatorio.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        notes,
        payment_method: paymentMethod,
        reference: paymentMethod === 'transferencia' ? reference : '',
        months: monthsToPay,
        invoice_customer_name: invoiceDocumentType === 'consumidor_final' ? 'CONSUMIDOR FINAL' : invoiceCustomerName.trim(),
        invoice_document_type: invoiceDocumentType,
        invoice_document_number: invoiceDocumentType === 'consumidor_final' ? '9999999999999' : invoiceDocumentNumber.trim(),
        invoice_email: invoiceEmail.trim(),
      };
      await onConfirm(row.sub_id, payload);
    } catch (e) {
      setError(e.message || 'Error al registrar pago');
    } finally {
      setSaving(false);
    }
  };

  const footer = (
    <>
      {error && (
        <div className="modal-error-text">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}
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
          variant="success"
          size="sm"
          icon={<FiCheck size={14} />}
          onClick={handleConfirm}
          disabled={saving}
          loading={saving}
        >
          {saving ? 'Registrando...' : 'Confirmar pago'}
        </IconTextButton>
      </ButtonGroup>
    </>
  );

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('es-EC', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Registrar Pago"
      size="lg"
      className="payments-pay-modal"
      footer={footer}
    >
      <div className="payments-pay-body">
        <p className="payments-pay-business">
          {row.business_name}
        </p>

        <div className="payments-pay-info">
          <div className="payments-pay-amount">
            <span className="payments-pay-label">Monto</span>
            <span className="payments-pay-value">
              ${paymentAmount.toFixed(2)}
            </span>
          </div>
          <div className="payments-pay-due">
            <span className="payments-pay-label">Vencimiento actual</span>
            <span className="payments-pay-value">
              {row.next_billing_at ? formatDate(row.next_billing_at) : '—'}
            </span>
          </div>
        </div>

        {/* Resumen del período a cobrar */}
        <div className="payments-pay-period-summary">
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            <strong>Período a cubrir:</strong>
          </div>
          <div style={{ fontWeight: 500 }}>
            {currentMonthStr} → {periodEndStr}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            ({months} {Number(months) === 1 ? 'mes' : 'meses'})
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Total a facturar (IVA incluido): ${paymentAmount.toFixed(2)}
          </div>
        </div>

        <div className={`payments-pay-fields-grid ${paymentMethod === 'transferencia' ? 'with-reference' : ''}`}>
          <div className="payments-pay-field">
            <label htmlFor="pay-months">Meses a pagar</label>
            <input
              id="pay-months"
              type="number"
              min="1"
              step="1"
              list="payment-month-options"
              value={months}
              onChange={(e) => setMonths(e.target.value)}
              className="payments-pay-input"
            />
            <datalist id="payment-month-options">
              <option value="1" label="1 mes" />
              <option value="2" label="2 meses" />
              <option value="3" label="3 meses" />
              <option value="6" label="6 meses" />
              <option value="12" label="12 meses" />
            </datalist>
          </div>

          <div className="payments-pay-field">
            <label htmlFor="pay-method">M. Pago</label>
            <select
              id="pay-method"
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value);
                if (e.target.value !== 'transferencia') {
                  setReference('');
                }
              }}
              className="payments-pay-select"
            >
              <option value="transferencia">Transferencia Bancaria</option>
              <option value="efectivo">Efectivo</option>
              <option value="tarjeta">Tarjeta de Crédito/Débito</option>
              <option value="otros">Otros</option>
            </select>
          </div>
          {paymentMethod === 'transferencia' && (
            <div className="payments-pay-field">
              <label htmlFor="pay-reference">Referencia / Comprobante *</label>
              <input
                id="pay-reference"
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Número de transferencia o comprobante"
                className="payments-pay-input"
                required
              />
            </div>
          )}
        </div>

        <div className="payments-pay-notes">
          <strong>Datos para la factura electrónica</strong>
          <div className={`payments-pay-invoice-grid ${invoiceDocumentType === 'consumidor_final' ? 'final-consumer' : ''}`}>
            <div className="payments-pay-field">
              <label htmlFor="invoice-document-type">Tipo Doc</label>
              <select
                id="invoice-document-type"
                value={invoiceDocumentType}
                onChange={(e) => {
                  const value = e.target.value;
                  setInvoiceDocumentType(value);
                  if (value === 'consumidor_final') {
                    setInvoiceCustomerName('CONSUMIDOR FINAL');
                    setInvoiceDocumentNumber('9999999999999');
                  } else if (invoiceDocumentType === 'consumidor_final') {
                    setInvoiceCustomerName(row.owner_name || '');
                    setInvoiceDocumentNumber('');
                  }
                }}
                className="payments-pay-select"
              >
                <option value="cedula">Cédula</option>
                <option value="ruc">RUC</option>
                <option value="pasaporte">Pasaporte</option>
                <option value="consumidor_final">Consumidor final</option>
              </select>
            </div>
            {invoiceDocumentType !== 'consumidor_final' && (
              <div className="payments-pay-field">
                <label htmlFor="invoice-document-number">No. Doc</label>
                <input
                  id="invoice-document-number"
                  type="text"
                  value={invoiceDocumentNumber}
                  onChange={(e) => setInvoiceDocumentNumber(e.target.value)}
                  maxLength={invoiceDocumentType === 'ruc' ? 13 : invoiceDocumentType === 'cedula' ? 10 : 20}
                  className="payments-pay-input"
                />
              </div>
            )}
            <div className="payments-pay-field">
              <label htmlFor="invoice-customer-name">Razón social</label>
              <input
                id="invoice-customer-name"
                type="text"
                value={invoiceCustomerName}
                onChange={(e) => setInvoiceCustomerName(e.target.value)}
                className="payments-pay-input"
              />
            </div>
            <div className="payments-pay-field payments-pay-field-full">
              <label htmlFor="invoice-customer-email">Correo</label>
              <input
                id="invoice-customer-email"
                type="email"
                value={invoiceEmail}
                onChange={(e) => setInvoiceEmail(e.target.value)}
                className="payments-pay-input"
              />
            </div>
            <div className="payments-pay-field payments-pay-field-full">
              <label htmlFor="payment-notes">Notas (opcional)</label>
              <Input
                id="payment-notes"
                type="textarea"
                value={notes}
                onChange={setNotes}
                placeholder="Notas adicionales..."
                size="sm"
                rows={2}
              />
            </div>
          </div>
        </div>

        <p className="payments-pay-hint">
          Al confirmar se registrará el pago y se extenderá la suscripción por los meses seleccionados.
        </p>
      </div>
    </Modal>
  );
}

// ============================================================
// Modal de envío de email (sin cambios)
// ============================================================
const PALETTE = ['#22c55e','#f59e0b','#ef4444','#6366f1','#3b82f6','#8b5cf6'];
const TYPE_COLORS = {
  bienvenida: '#22c55e',
  recordatorio_pago: '#f59e0b',
  suspension: '#ef4444',
  activacion: '#6366f1'
};

function EmailModal({ row, onClose }) {
  const alert = useAlert();
  const [selected, setSelected] = useState(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [loadingTpls, setLoadingTpls] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.get('/admin/email-templates')
      .then(r => setTemplates((r.data || r || []).filter(t => t.is_active)))
      .catch(() => setTemplates([]))
      .finally(() => setLoadingTpls(false));
  }, []);

  const handleSend = async () => {
    if (!selected) return;
    setSending(true);
    setResult(null);
    setError('');
    try {
      await adminApi.post('/admin/email/send-template', {
        to: row.owner_email,
        templateKey: selected,
        businessName: row.business_name,
        ownerName: row.owner_name,
        amount: row.total_amount,
        dueDate: row.next_billing_at,
      });
      setResult({ ok: true, msg: 'Correo enviado correctamente.' });
      await alert.success('Correo enviado correctamente', 'Correo Enviado');
    } catch (e) {
      setResult({ ok: false, msg: e.message || 'Error al enviar.' });
      setError(e.message || 'Error al enviar el correo');
    } finally {
      setSending(false);
    }
  };

  const footer = (
    <>
      {error && (
        <div className="modal-error-text">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}
      <ButtonGroup>
        <IconTextButton
          variant=""
          size="md"
          onClick={onClose}
          disabled={sending}
        >
          {result?.ok ? 'Cerrar' : 'Cancelar'}
        </IconTextButton>
        {!result?.ok && (
          <IconTextButton
            variant="success"
            size="md"
            icon={<FiMail size={14} />}
            onClick={handleSend}
            disabled={!selected || sending || loadingTpls}
            loading={sending}
          >
            {sending ? 'Enviando...' : 'Enviar correo'}
          </IconTextButton>
        )}
      </ButtonGroup>
    </>
  );

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Enviar Email"
      size="sm"
      className="payments-email-modal"
      footer={footer}
    >
      <div className="payments-email-body">
        <p className="payments-email-to">
          Para: <strong>{row.owner_name || '—'}</strong>
        </p>
        <p className="payments-email-address">{row.owner_email}</p>

        <p className="payments-email-templates-label">Selecciona una plantilla</p>

        {loadingTpls ? (
          <div className="payments-email-loading">Cargando plantillas...</div>
        ) : templates.length === 0 ? (
          <p className="payments-email-no-templates">
            No hay plantillas activas. Créalas en <strong>Comercial → Plantillas de Email</strong>.
          </p>
        ) : (
          <div className="payments-email-templates">
            {templates.map((t, i) => {
              const color = TYPE_COLORS[t.type] || PALETTE[i % PALETTE.length];
              const isSel = selected === t.type;
              return (
                <div
                  key={t.type}
                  className={`payments-email-template ${isSel ? 'selected' : ''}`}
                  style={{
                    borderColor: isSel ? color : 'var(--border-color)',
                    background: isSel ? `${color}14` : 'var(--bg-tertiary)'
                  }}
                  onClick={() => setSelected(t.type)}
                >
                  <div className="payments-email-template-dot" style={{ background: color }} />
                  <div>
                    <p className="payments-email-template-label">{t.label}</p>
                    {t.description && (
                      <p className="payments-email-template-desc">{t.description}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {result && (
          <div className={`payments-email-result ${result.ok ? 'success' : 'error'}`}>
            {result.msg}
          </div>
        )}
      </div>
    </Modal>
  );
}