// ========== src/pages/ProfilePage.jsx ==========

import React, { useState, useEffect } from 'react';
import PageTemplate from '../../components/PageTemplate';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import { useSession } from '../../context/SessionContext';
import {
  FiUser, FiMail, FiPhone, FiShield,
  FiEdit2, FiEye, FiEyeOff,
  FiRefreshCw, FiX, FiSave
} from 'react-icons/fi';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import { api } from '../../config/api';
import { getRoleLabel } from '../../utils/roleLabels';

function getInitials(first, last) {
  return ((first?.[0] || '') + (last?.[0] || '')).toUpperCase() || '?';
}

function formatCurrency(value) {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(amount)
    : '—';
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('es-EC');
}

function formatBillingStatus(value) {
  const labels = {
    active: 'Activa',
    pending_activation: 'Pendiente de activación',
    suspended: 'Suspendida',
    cancelled: 'Cancelada',
    expired: 'Vencida',
    paid: 'Pagado',
    pending: 'Pendiente',
    overdue: 'Vencido',
    failed: 'Fallido',
    issued: 'Emitida',
    sent: 'Enviada',
    autorizada: 'Autorizada',
    not_issued: 'No emitida',
    pendiente: 'Pendiente',
    error: 'Error',
  };
  return labels[value] || value || '—';
}

function formatBillingPeriod(value) {
  if (value === 'monthly') return 'Mensual';
  if (value === 'annual') return 'Anual';
  return value || '—';
}

export default function ProfilePage() {
  const { user, updateUser } = useSession();
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  
  // Estado de edición
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [saving, setSaving] = useState(false);
  
  // Estado de contraseña
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
  const [pwSaving, setPwSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('profile');
  const [billingData, setBillingData] = useState({ subscriptions: [], payments: [] });
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState('');

  const userType = user?.userType;
  const hasPhone = userType !== 'admin_idon' && userType !== 'schema_employee';
  const canViewBilling = [userType, user?.role, profile?.role, profile?.role_name]
    .some(role => String(role || '').toLowerCase() === 'owner');

  // ─── Cargar perfil ──────────────────────────────────────────────────────
  const loadProfile = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/auth/me');
      const data = response.data?.data || response.data;
      setProfile(data);
      setForm({
        firstName: data.first_name || '',
        lastName: data.last_name || '',
        phone: data.phone || '',
      });
    } catch (err) {
      setError('Error al cargar el perfil');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadProfile(); }, []);

  const loadBilling = async () => {
    setBillingLoading(true);
    setBillingError('');
    try {
      const response = await api.get('/owner/subscriptions');
      const data = response.data?.data || response.data;
      setBillingData({
        subscriptions: Array.isArray(data?.subscriptions) ? data.subscriptions : [],
        payments: Array.isArray(data?.payments) ? data.payments : [],
      });
    } catch (err) {
      setBillingError(err.response?.data?.message || 'No se pudo cargar la información de suscripciones y pagos.');
    } finally {
      setBillingLoading(false);
    }
  };

  useEffect(() => {
    if (canViewBilling) loadBilling();
  }, [canViewBilling]);

  // ─── Handlers ───────────────────────────────────────────────────────────
  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      loadProfile(),
      canViewBilling ? loadBilling() : Promise.resolve(),
    ]);
    setRefreshing(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const response = await api.put('/auth/me', {
        firstName: form.firstName,
        lastName: form.lastName,
        phone: form.phone || undefined,
      });
      const data = response.data?.data || response.data;
      setProfile(data);
      updateUser({ firstName: form.firstName, lastName: form.lastName, phone: form.phone });
      
      setSaving(false);
      await alert.success('Perfil actualizado correctamente', 'Perfil Actualizado');
      setEditMode(false);
    } catch (err) {
      await alert.error(err.response?.data?.message || err.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwSaving(true);
    
    if (pwForm.next !== pwForm.confirm) {
      await alert.error('Las contraseñas nuevas no coinciden');
      setPwSaving(false);
      return;
    }
    
    if (pwForm.next.length < 6) {
      await alert.error('La nueva contraseña debe tener al menos 6 caracteres');
      setPwSaving(false);
      return;
    }

    try {
      await api.put('/auth/change-password', {
        currentPassword: pwForm.current,
        newPassword: pwForm.next,
      });
      
      await alert.success('Contraseña actualizada correctamente', 'Contraseña Actualizada');
      setPwForm({ current: '', next: '', confirm: '' });
    } catch (err) {
      await alert.error(err.response?.data?.message || err.message || 'Error al cambiar contraseña');
    } finally {
      setPwSaving(false);
    }
  };

  // ─── Datos del usuario ──────────────────────────────────────────────────
  const fullName = profile
    ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
    : '—';
  
  const roleLabel = getRoleLabel(
    profile?.role_name || profile?.role || user?.roleName || user?.role || user?.roleCode || user?.userType,
    '—'
  );

  // ─── Botón de refrescar ──────────────────────────────────────────────────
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

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Mi perfil"
      subtitle="Visualiza y edita tu información personal"
      loading={loading}
      error={error}
      onRetry={handleRefresh}
      theme="business"
      headerAction={refreshButton}
    >
      {canViewBilling && (
        <div className="profile-tabs" role="tablist" aria-label="Secciones del perfil">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            className={activeTab === 'profile' ? 'active' : ''}
            onClick={() => setActiveTab('profile')}
          >
            Perfil
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'subscriptions'}
            className={activeTab === 'subscriptions' ? 'active' : ''}
            onClick={() => setActiveTab('subscriptions')}
          >
            Suscripciones
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'payments'}
            className={activeTab === 'payments' ? 'active' : ''}
            onClick={() => setActiveTab('payments')}
          >
            Pagos registrados
          </button>
        </div>
      )}

      {activeTab === 'profile' && (
      <div className="profile-grid">
          <div className="profile-card profile-personal-card">
            <div className="profile-card-header">
              <h2><FiUser size={15} /> Información personal</h2>
              {!editMode && (
                <IconTextButton
                  variant="blue"
                  size="xs"
                  icon={<FiEdit2 size={13} />}
                  onClick={() => setEditMode(true)}
                >
                  Editar
                </IconTextButton>
              )}
            </div>
            <div className="profile-personal-layout">
              <div className="profile-identity-summary">
                <div className="profile-avatar">
                  {getInitials(profile?.first_name, profile?.last_name)}
                </div>
                <span className="profile-role">{roleLabel}</span>
              </div>
              <div className="profile-card-body profile-personal-details">
              {editMode ? (
                <form onSubmit={handleSave} className="profile-form">
                  <div className="profile-form-grid">
                    <div className="profile-form-group">
                      <label>Nombre *</label>
                      <Input
                        type="text"
                        value={form.firstName}
                        onChange={(value) => setForm(f => ({ ...f, firstName: value }))}
                        placeholder="Nombre"
                        size="sm"
                        required
                      />
                    </div>
                    <div className="profile-form-group">
                      <label>Apellido *</label>
                      <Input
                        type="text"
                        value={form.lastName}
                        onChange={(value) => setForm(f => ({ ...f, lastName: value }))}
                        placeholder="Apellido"
                        size="sm"
                        required
                      />
                    </div>
                  </div>

                  {hasPhone && (
                    <div className="profile-form-group">
                      <label>Teléfono</label>
                      <Input
                        type="tel"
                        value={form.phone}
                        onChange={(value) => setForm(f => ({ ...f, phone: value }))}
                        placeholder="ej. 0987654321"
                        size="sm"
                      />
                    </div>
                  )}

                  <div className="profile-form-actions">
                    <IconTextButton
                      variant=""
                      size="sm"
                      icon={<FiX size={14} />}
                      onClick={() => { setEditMode(false); }}
                      disabled={saving}
                    >
                      Cancelar
                    </IconTextButton>
                    <IconTextButton
                      variant="success"
                      size="sm"
                      icon={<FiSave size={14} />}
                      type="submit"
                      disabled={saving}
                      loading={saving}
                    >
                      {saving ? 'Guardando...' : 'Guardar cambios'}
                    </IconTextButton>
                  </div>
                </form>
              ) : (
                <div className="profile-info-list">
                  <div className="profile-info-row">
                    <FiUser size={14} className="profile-info-icon" />
                    <span className="profile-info-label">Nombre</span>
                    <span className="profile-info-value">{fullName}</span>
                  </div>
                  <div className="profile-info-row">
                    <FiMail size={14} className="profile-info-icon" />
                    <span className="profile-info-label">Email</span>
                    <span className="profile-info-value">{profile?.email || user?.email || '—'}</span>
                  </div>
                  {hasPhone && (
                    <div className="profile-info-row">
                      <FiPhone size={14} className="profile-info-icon" />
                      <span className="profile-info-label">Teléfono</span>
                      <span className="profile-info-value">{profile?.phone || '—'}</span>
                    </div>
                  )}
                </div>
              )}
              </div>
            </div>
          </div>

          {/* ─── Cambiar contraseña ────────────────────────────────────── */}
          <div className="profile-card profile-security-card">
            <div className="profile-card-header">
              <h2><FiShield size={15} /> Cambiar contraseña</h2>
            </div>
            <div className="profile-card-body">
              <form onSubmit={handlePasswordChange} className="profile-password-form">
                <div className="profile-password-fields">
                  
                  {/* Contraseña actual */}
                  <div className="profile-form-group">
                    <label>Contraseña actual</label>
                    <div className="profile-password-input-wrapper">
                      <input
                        type={showPw.current ? 'text' : 'password'}
                        value={pwForm.current}
                        onChange={(e) => setPwForm(f => ({ ...f, current: e.target.value }))}
                        placeholder="••••••••"
                        className="profile-password-field"
                        required
                      />
                      <button
                        type="button"
                        className="profile-password-toggle"
                        onClick={() => setShowPw(s => ({ ...s, current: !s.current }))}
                        tabIndex="-1"
                      >
                        {showPw.current ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                      </button>
                    </div>
                  </div>

                  {/* Nueva contraseña */}
                  <div className="profile-form-group">
                    <label>Nueva contraseña</label>
                    <div className="profile-password-input-wrapper">
                      <input
                        type={showPw.next ? 'text' : 'password'}
                        value={pwForm.next}
                        onChange={(e) => setPwForm(f => ({ ...f, next: e.target.value }))}
                        placeholder="••••••••"
                        className="profile-password-field"
                        required
                      />
                      <button
                        type="button"
                        className="profile-password-toggle"
                        onClick={() => setShowPw(s => ({ ...s, next: !s.next }))}
                        tabIndex="-1"
                      >
                        {showPw.next ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                      </button>
                    </div>
                  </div>

                  {/* Confirmar nueva contraseña */}
                  <div className="profile-form-group">
                    <label>Confirmar nueva contraseña</label>
                    <div className="profile-password-input-wrapper">
                      <input
                        type={showPw.confirm ? 'text' : 'password'}
                        value={pwForm.confirm}
                        onChange={(e) => setPwForm(f => ({ ...f, confirm: e.target.value }))}
                        placeholder="••••••••"
                        className="profile-password-field"
                        required
                      />
                      <button
                        type="button"
                        className="profile-password-toggle"
                        onClick={() => setShowPw(s => ({ ...s, confirm: !s.confirm }))}
                        tabIndex="-1"
                      >
                        {showPw.confirm ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                      </button>
                    </div>
                  </div>

                </div>

                <IconTextButton
                  variant="primary"
                  size="md"
                  icon={<FiShield size={14} />}
                  type="submit"
                  disabled={pwSaving || !pwForm.current || !pwForm.next || !pwForm.confirm}
                  loading={pwSaving}
                >
                  {pwSaving ? 'Actualizando...' : 'Actualizar contraseña'}
                </IconTextButton>
              </form>
            </div>
          </div>

      </div>
      )}

      {canViewBilling && activeTab === 'subscriptions' && (
        <section className="profile-billing-section" role="tabpanel">
          {billingLoading && <div className="profile-billing-state">Cargando suscripciones...</div>}
          {billingError && (
            <div className="profile-billing-state profile-billing-error">
              <span>{billingError}</span>
              <button type="button" onClick={loadBilling}>Reintentar</button>
            </div>
          )}
          {!billingLoading && !billingError && billingData.subscriptions.length === 0 && (
            <div className="profile-billing-state">No se encontraron suscripciones para tus empresas.</div>
          )}
          {!billingLoading && !billingError && billingData.subscriptions.length > 0 && (
            <div className="profile-subscription-list">
              {billingData.subscriptions.map(subscription => (
                <article className="profile-card profile-billing-card" key={subscription.id}>
                  <div className="profile-card-header profile-billing-card-header">
                    <div>
                      <h2>{subscription.business_name}</h2>
                      <span className="profile-billing-muted">
                        {subscription.business_active ? 'Empresa activa' : 'Empresa inactiva'}
                      </span>
                    </div>
                    <span className="profile-billing-status">{formatBillingStatus(subscription.status)}</span>
                  </div>
                  <div className="profile-card-body">
                    <dl className="profile-billing-details">
                      <div><dt>Periodo</dt><dd>{formatBillingPeriod(subscription.billing_period)}</dd></div>
                      <div><dt>Monto mensual</dt><dd>{formatCurrency(subscription.amount_monthly)}</dd></div>
                      <div><dt>Monto anual</dt><dd>{formatCurrency(subscription.amount_annual)}</dd></div>
                      <div><dt>Total del período seleccionado</dt><dd>{formatCurrency(subscription.total_amount)}</dd></div>
                      <div><dt>Descuento</dt><dd>{subscription.discount_percentage ?? 0}%</dd></div>
                      <div><dt>Día de facturación</dt><dd>{subscription.billing_day ?? '—'}</dd></div>
                      <div><dt>Próximo cobro</dt><dd>{formatDate(subscription.next_billing_at)}</dd></div>
                      <div><dt>Activada</dt><dd>{formatDate(subscription.activated_at)}</dd></div>
                      <div><dt>Creada</dt><dd>{formatDate(subscription.created_at)}</dd></div>
                      <div><dt>Actualizada</dt><dd>{formatDate(subscription.updated_at)}</dd></div>
                      {subscription.suspended_at && (
                        <div><dt>Suspendida</dt><dd>{formatDate(subscription.suspended_at)}</dd></div>
                      )}
                      {subscription.cancelled_at && (
                        <div><dt>Cancelada</dt><dd>{formatDate(subscription.cancelled_at)}</dd></div>
                      )}
                    </dl>

                    <div className="profile-billing-subsection">
                      <h3>Módulos contratados</h3>
                      {subscription.line_items_source === 'active_business_modules' && (
                        <p className="profile-billing-muted">
                          No hay detalle histórico de módulos; se muestran los módulos activos de la empresa.
                        </p>
                      )}
                      {subscription.line_items?.length > 0 && (
                        <p className="profile-billing-muted">
                          Los precios de los módulos son antes del descuento aplicado al total.
                        </p>
                      )}
                      {subscription.line_items?.length ? (
                        <div className="profile-billing-line-items">
                          {subscription.line_items.map(item => (
                            <div className="profile-billing-line-item" key={item.id}>
                              <div className="profile-billing-module">
                                <strong>{item.module_name || item.module_code}</strong>
                                {item.module_code && item.module_name && (
                                  <span>{item.module_code}</span>
                                )}
                                <small>
                                  {item.quantity ?? 1} × {formatCurrency(item.unit_price)} por unidad
                                </small>
                              </div>
                              <strong>{formatCurrency(item.total_price ?? item.unit_price)}</strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="profile-billing-muted">No hay módulos activos asociados a esta suscripción.</p>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {canViewBilling && activeTab === 'payments' && (
        <section className="profile-billing-section" role="tabpanel">
          {billingLoading && <div className="profile-billing-state">Cargando pagos...</div>}
          {billingError && (
            <div className="profile-billing-state profile-billing-error">
              <span>{billingError}</span>
              <button type="button" onClick={loadBilling}>Reintentar</button>
            </div>
          )}
          {!billingLoading && !billingError && billingData.payments.length === 0 && (
            <div className="profile-billing-state">Todavía no hay pagos registrados.</div>
          )}
          {!billingLoading && !billingError && billingData.payments.length > 0 && (
            <div className="profile-payment-list">
              {billingData.payments.map(payment => (
                <article className="profile-card profile-billing-card" key={payment.id}>
                  <div className="profile-card-header profile-billing-card-header">
                    <div>
                      <h2>{payment.business_name}</h2>
                      <span className="profile-billing-muted">
                        {formatBillingStatus(payment.status)} · {formatDate(payment.billing_date || payment.created_at)}
                      </span>
                    </div>
                    <div className="profile-payment-total">
                      <span>Pago registrado</span>
                      <strong className="profile-payment-amount">{formatCurrency(payment.amount)}</strong>
                    </div>
                  </div>
                  <div className="profile-card-body">
                    <dl className="profile-billing-details">
                      <div><dt>Periodo pagado</dt><dd>{formatDate(payment.period_start)} – {formatDate(payment.period_end)}</dd></div>
                      <div><dt>Fecha de registro</dt><dd>{formatDate(payment.created_at)}</dd></div>
                      <div><dt>Meses</dt><dd>{payment.months_paid ?? '—'}</dd></div>
                      <div><dt>Método de pago</dt><dd>{payment.payment_method || '—'}</dd></div>
                      <div><dt>Referencia</dt><dd>{payment.reference || '—'}</dd></div>
                      <div><dt>N.º de factura</dt><dd>{payment.invoice_number || '—'}</dd></div>
                      <div><dt>Estado de factura</dt><dd>{formatBillingStatus(payment.invoice_status)}</dd></div>
                      <div><dt>Vencimiento</dt><dd>{formatDate(payment.due_date)}</dd></div>
                      <div><dt>Facturado a</dt><dd>{payment.customer_name || '—'}</dd></div>
                      <div>
                        <dt>Documento</dt>
                        <dd>
                          {[payment.customer_document_type, payment.customer_document_number].filter(Boolean).join(' ') || '—'}
                        </dd>
                      </div>
                      <div><dt>Correo de facturación</dt><dd>{payment.customer_email || '—'}</dd></div>
                      {payment.notes && <div><dt>Observaciones</dt><dd>{payment.notes}</dd></div>}
                    </dl>
                    {payment.invoice_error && (
                      <div className="profile-invoice-error">
                        <strong>Detalle del error de factura</strong>
                        <p>{payment.invoice_error}</p>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </PageTemplate>
  );
}