import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiAlertCircle,
  FiBriefcase,
  FiCalendar,
  FiCheckCircle,
  FiChevronDown,
  FiCreditCard,
  FiDownload,
  FiEye,
  FiEyeOff,
  FiFileText,
  FiLock,
  FiRefreshCw,
  FiSave,
  FiShield,
  FiUser,
  FiX,
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import { useAlert } from '../../components/ConfirmContext';
import { IconTextButton } from '../../components/General/Button';
import CustomCombobox from '../../components/General/CustomCombobox';
import SectionTabs from '../../components/General/SectionTabs';
import { useSession } from '../../context/SessionContext';
import { api, getOwnerBusinessHeaders } from '../../config/api';
import '../../styles/General/Pages/OwnerAccountPage.css';

const PROFILE_TAB = 'profile';
const BUSINESS_TAB = 'business';
const BILLING_TAB = 'billing';
const SECURITY_TAB = 'security';
const BILLING_TABS_ID = 'owner-account-billing';

const BILLING_SUBTABS = [
  { id: 'summary', label: 'Resumen' },
  { id: 'subscription', label: 'Suscripción' },
  { id: 'modules', label: 'Módulos contratados' },
  { id: 'payments', label: 'Pagos y facturas' },
];

const SUBSCRIPTION_STATUS = {
  active: 'Activa',
  pending_activation: 'Pendiente de activación',
  suspended: 'Suspendida',
  cancelled: 'Cancelada',
  expired: 'Vencida',
};

const PAYMENT_STATUS = {
  paid: 'Pagado',
  pending: 'Pendiente',
  overdue: 'Vencido',
  cancelled: 'Cancelado',
};

const INVOICE_STATUS = {
  not_issued: 'No emitida',
  pendiente: 'Pendiente',
  autorizada: 'Autorizada',
  rechazada: 'Rechazada',
  error: 'Error',
};

const HISTORY_FIELDS = {
  status: 'Estado',
  billing_period: 'Periodicidad',
  billing_day: 'Día de facturación',
  amount_monthly: 'Monto mensual',
  amount_annual: 'Monto anual',
  total_amount: 'Total del período',
  discount_percentage: 'Descuento',
  next_billing_at: 'Próximo cobro',
  activated_at: 'Fecha de activación',
  suspended_at: 'Fecha de suspensión',
  cancelled_at: 'Fecha de cancelación',
};

function getResponseData(response) {
  return response.data?.data ?? response.data;
}

function formatCurrency(value) {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(amount)
    : '—';
}

function formatDate(value, includeTime = false) {
  if (!value) return '—';
  const dateOnly = typeof value === 'string'
    ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    : null;
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-EC', includeTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' }).format(date);
}

function formatPeriod(value) {
  if (value === 'monthly') return 'Mensual';
  if (value === 'annual') return 'Anual';
  return value || '—';
}

function formatStatus(value, labels) {
  return labels[value] || value || '—';
}

function getFeatureName(feature) {
  const savedName = feature.name?.trim();
  if (savedName) return savedName;

  const code = feature.code?.trim();
  if (!code) return 'Funcionalidad sin nombre';

  const label = code.includes('.') ? code.slice(code.indexOf('.') + 1) : code;
  return label
    .split(/[._-]+/)
    .filter(Boolean)
    .map(word => `${word[0].toUpperCase()}${word.slice(1)}`)
    .join(' ');
}

function displayValue(value) {
  if (value === true) return 'Sí';
  if (value === false) return 'No';
  if (value === null || value === undefined || value === '') return '—';
  return value;
}

function isMatrixBranch(branch) {
  return String(branch?.sri_establishment_code || '').trim() === '001' ||
    [branch?.code, branch?.name]
      .some(value => String(value || '').trim().toUpperCase() === 'MATRIZ');
}

function getSriEnvironmentLabel(value) {
  if (String(value) === '1') return 'Pruebas';
  if (String(value) === '2') return 'Producción';
  return '—';
}

function getInitials(firstName, lastName) {
  return `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase() || '?';
}

function InfoField({ label, value, source }) {
  return (
    <div className="owner-account-info-field">
      <span className="owner-account-info-label">{label}</span>
      <strong className="owner-account-info-value">{displayValue(value)}</strong>
      {source && <small>{source}</small>}
    </div>
  );
}

function StatusBadge({ children, tone = 'default' }) {
  return <span className={`owner-account-status owner-account-status-${tone}`}>{children}</span>;
}

function getHistorySummary(entry) {
  if (entry.entity_type === 'module') {
    const module = entry.current_data || entry.previous_data || {};
    if (entry.event_type === 'module_added') return `Módulo agregado: ${module.module_name || module.module_code || 'Módulo'}`;
    if (entry.event_type === 'module_removed') return `Módulo retirado: ${module.module_name || module.module_code || 'Módulo'}`;
    return `Módulo actualizado: ${module.module_name || module.module_code || 'Módulo'}`;
  }

  if (entry.event_type === 'created') return 'Suscripción creada';
  if (entry.event_type === 'deleted') return 'Suscripción eliminada';
  return 'Suscripción actualizada';
}

function getHistoryChanges(entry) {
  if (entry.entity_type !== 'subscription' || entry.event_type !== 'updated') return [];
  const previous = entry.previous_data || {};
  const current = entry.current_data || {};
  return Object.keys(HISTORY_FIELDS)
    .filter(field => String(previous[field] ?? '') !== String(current[field] ?? ''))
    .map(field => ({
      field,
      label: HISTORY_FIELDS[field],
      before: previous[field],
      after: current[field],
    }));
}

export default function OwnerAccountPage() {
  const { updateUser, selectedBusiness: sessionBusiness } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const alert = useAlert();
  const [activeSection, setActiveSection] = useState(PROFILE_TAB);
  const [activeBillingTab, setActiveBillingTab] = useState('summary');
  const [profile, setProfile] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [accountData, setAccountData] = useState(null);
  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesError, setBranchesError] = useState('');
  const branchesRequestRef = useRef(0);
  const initialBusinessIdRef = useRef(
    searchParams.get('businessId') || sessionBusiness?.id || ''
  );
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState('');
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [profileEditMode, setProfileEditMode] = useState(false);
  const [profileForm, setProfileForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [passwordVisibility, setPasswordVisibility] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [downloadingDocument, setDownloadingDocument] = useState('');
  const [expandedPaymentId, setExpandedPaymentId] = useState(null);

  useEffect(() => {
    if (searchParams.get('section') === BILLING_TAB) {
      setActiveSection(BILLING_TAB);
    }
  }, [searchParams]);

  const selectedBusiness = useMemo(
    () => businesses.find(item => String(item.id) === String(selectedBusinessId)) || null,
    [businesses, selectedBusinessId]
  );
  const subscription = accountData?.subscription || null;
  const modules = accountData?.modules || [];
  const payments = accountData?.payments || [];

  const loadBusinessBranches = useCallback(async businessId => {
    const requestId = ++branchesRequestRef.current;
    if (!businessId) {
      setBranches([]);
      setBranchesError('');
      setBranchesLoading(false);
      return false;
    }

    setBranches([]);
    setBranchesLoading(true);
    setBranchesError('');
    try {
      const response = await api.get('/branches', {
        headers: getOwnerBusinessHeaders(businessId),
      });
      const branchList = getResponseData(response);
      if (!Array.isArray(branchList)) {
        throw new Error('El servidor devolvió una respuesta inválida al listar sucursales.');
      }
      const branchesWithEmissionPoints = await Promise.all(branchList.map(async branch => {
        try {
          const pointsResponse = await api.get(
            `/branches/${encodeURIComponent(branch.id)}/emission-points`,
            { headers: getOwnerBusinessHeaders(businessId) }
          );
          const emissionPoints = getResponseData(pointsResponse);
          if (!Array.isArray(emissionPoints)) {
            throw new Error('Respuesta inválida al listar puntos de emisión.');
          }
          return { ...branch, emission_points: emissionPoints };
        } catch (error) {
          return {
            ...branch,
            emission_points: [],
            emission_points_error:
              error.response?.data?.message ||
              error.message ||
              'No se pudieron cargar los puntos de emisión.',
          };
        }
      }));
      if (requestId === branchesRequestRef.current) {
        setBranches(branchesWithEmissionPoints);
      }
      return true;
    } catch (error) {
      if (requestId === branchesRequestRef.current) {
        setBranches([]);
        setBranchesError(
          error.response?.data?.message ||
          error.message ||
          'No se pudieron cargar la matriz y las sucursales.'
        );
      }
      return false;
    } finally {
      if (requestId === branchesRequestRef.current) {
        setBranchesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitialData = async () => {
      setInitialLoading(true);
      setInitialError('');
      try {
        const [profileResponse, businessesResponse] = await Promise.all([
          api.get('/owner/profile'),
          api.get('/owner/businesses'),
        ]);
        if (!active) return;

        const profileData = getResponseData(profileResponse);
        const businessList = getResponseData(businessesResponse);
        const ownerBusinesses = Array.isArray(businessList) ? businessList : [];

        setProfile(profileData);
        setProfileForm({
          firstName: profileData.first_name || '',
          lastName: profileData.last_name || '',
          phone: profileData.phone || '',
        });
        setBusinesses(ownerBusinesses);
        const preferredBusinessId = initialBusinessIdRef.current;
        setSelectedBusinessId(currentId =>
          [preferredBusinessId, currentId]
            .find(candidate => ownerBusinesses.some(
              item => String(item.id) === String(candidate)
            )) || ownerBusinesses[0]?.id || ''
        );
      } catch (error) {
        if (active) {
          setInitialError(error.response?.data?.message || 'No se pudo cargar Mi cuenta.');
        }
      } finally {
        if (active) setInitialLoading(false);
      }
    };

    loadInitialData();
    return () => {
      active = false;
      branchesRequestRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!selectedBusinessId) return;
    const requestedBusinessId = searchParams.get('businessId');
    if (
      requestedBusinessId &&
      businesses.some(item => String(item.id) === String(requestedBusinessId)) &&
      String(requestedBusinessId) !== String(selectedBusinessId)
    ) {
      setSelectedBusinessId(requestedBusinessId);
    }
  }, [businesses, searchParams, selectedBusinessId]);

  useEffect(() => {
    if (!selectedBusinessId) {
      setAccountData(null);
      setAccountError('');
      setBranches([]);
      setBranchesError('');
      return undefined;
    }

    let active = true;
    setAccountData(null);
    setAccountLoading(true);
    setAccountError('');
    setExpandedPaymentId(null);

    api.get(`/owner/businesses/${encodeURIComponent(selectedBusinessId)}/account`)
      .then(response => {
        if (active) setAccountData(getResponseData(response));
      })
      .catch(error => {
        if (active) {
          setAccountError(error.response?.data?.message || 'No se pudo cargar la información de esta empresa.');
        }
      })
      .finally(() => {
        if (active) setAccountLoading(false);
      });

    return () => { active = false; };
  }, [selectedBusinessId]);

  useEffect(() => {
    loadBusinessBranches(selectedBusinessId);
    return () => {
      branchesRequestRef.current += 1;
    };
  }, [loadBusinessBranches, selectedBusinessId]);

  const refreshSelectedBusiness = async () => {
    if (!selectedBusinessId) return;
    setAccountLoading(true);
    setAccountError('');
    try {
      const response = await api.get(
        `/owner/businesses/${encodeURIComponent(selectedBusinessId)}/account`
      );
      setAccountData(getResponseData(response));
      await loadBusinessBranches(selectedBusinessId);
    } catch (error) {
      setAccountError(error.response?.data?.message || 'No se pudo actualizar la información de esta empresa.');
    } finally {
      setAccountLoading(false);
    }
  };

  const handleProfileSave = async event => {
    event.preventDefault();
    setProfileSaving(true);
    try {
      const response = await api.put('/auth/me', {
        firstName: profileForm.firstName,
        lastName: profileForm.lastName,
        phone: profileForm.phone || undefined,
      });
      const updatedProfile = getResponseData(response);
      setProfile(updatedProfile);
      updateUser({
        firstName: updatedProfile.first_name,
        lastName: updatedProfile.last_name,
        phone: updatedProfile.phone,
      });
      setProfileEditMode(false);
      await alert.success('Tus datos personales se actualizaron.', 'Mi perfil');
    } catch (error) {
      await alert.error(error.response?.data?.message || 'No se pudo actualizar el perfil.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSave = async event => {
    event.preventDefault();
    if (passwordForm.next !== passwordForm.confirm) {
      await alert.error('La nueva contraseña y su confirmación no coinciden.');
      return;
    }
    if (passwordForm.next.length < 6) {
      await alert.error('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setPasswordSaving(true);
    try {
      await api.put('/auth/change-password', {
        currentPassword: passwordForm.current,
        newPassword: passwordForm.next,
      });
      setPasswordForm({ current: '', next: '', confirm: '' });
      await alert.success('La contraseña se actualizó correctamente.', 'Seguridad');
    } catch (error) {
      await alert.error(error.response?.data?.message || 'No se pudo cambiar la contraseña.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const downloadInvoiceDocument = async (payment, format) => {
    const key = `${payment.id}-${format}`;
    setDownloadingDocument(key);
    try {
      const response = await api.get(
        `/owner/businesses/${encodeURIComponent(selectedBusinessId)}/billing/${encodeURIComponent(payment.id)}/invoice/${format}`,
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement('a');
      const invoiceNumber = String(payment.invoice_number || payment.id)
        .replace(/[^a-zA-Z0-9_-]/g, '');
      link.href = url;
      link.download = `factura-IDON-${invoiceNumber}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (error) {
      await alert.error(error.response?.data?.message || `No se pudo descargar el documento ${format.toUpperCase()}.`);
    } finally {
      setDownloadingDocument('');
    }
  };

  const refreshButton = (
    <button
      type="button"
      className="dashboard-refresh-btn-header"
      onClick={refreshSelectedBusiness}
      disabled={!selectedBusinessId || accountLoading}
      title="Actualizar datos de la empresa seleccionada"
    >
      <FiRefreshCw size={17} className={accountLoading ? 'spinning' : ''} />
      <span>{accountLoading ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  const renderBusinessSelector = () => (
    <div className="owner-account-business-context">
      <div>
        <span className="owner-account-eyebrow">EMPRESA CONSULTADA</span>
        <strong>{selectedBusiness?.name || 'Selecciona una empresa'}</strong>
      </div>
      {businesses.length > 1 && (
        <div className="owner-account-business-select">
          <span>Empresa</span>
          <CustomCombobox
            forceDropup={false}
            options={businesses.map(business => ({
              value: String(business.id),
              label: business.name || ''
            }))}
            value={String(selectedBusinessId)}
            onChange={businessId => {
              setSelectedBusinessId(businessId);
              setSearchParams(current => {
                const next = new URLSearchParams(current);
                next.set('businessId', String(businessId));
                return next;
              }, { replace: true });
            }}
            placeholder="Selecciona una empresa"
            ariaLabel="Seleccionar empresa para consultar"
            filterable={businesses.length > 5}
            size="sm"
          />
        </div>
      )}
    </div>
  );

  const renderAccountLoadState = () => {
    if (!businesses.length) {
      return (
        <div className="owner-account-empty">
          No encontramos empresas asociadas a tu usuario como propietario.
        </div>
      );
    }
    if (accountLoading) {
      return <div className="owner-account-loading">Cargando datos de {selectedBusiness?.name || 'la empresa'}...</div>;
    }
    if (accountError) {
      return (
        <div className="owner-account-error">
          <span>{accountError}</span>
          <button type="button" onClick={refreshSelectedBusiness}>Reintentar</button>
        </div>
      );
    }
    if (!accountData) {
      return <div className="owner-account-empty">Selecciona una empresa para consultar sus datos.</div>;
    }
    return null;
  };

  const renderProfileSection = () => (
    <div className="owner-account-section-content">
      <div className="owner-account-profile-layout">
        <aside className="owner-account-card owner-account-identity">
          <div className="owner-account-avatar">
            {getInitials(profile?.first_name, profile?.last_name)}
          </div>
          <h2>{`${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || 'Propietario'}</h2>
          <p>{profile?.email || '—'}</p>
          <StatusBadge tone="navy">Propietario de la empresa</StatusBadge>
        </aside>

        <article className="owner-account-card">
          <header className="owner-account-card-header">
            <div>
              <h2><FiUser /> Datos personales</h2>
              <p>Información guardada en tu cuenta de IDON.</p>
            </div>
            {!profileEditMode && (
              <button
                type="button"
                className="owner-account-secondary-button"
                onClick={() => setProfileEditMode(true)}
              >
                Editar datos
              </button>
            )}
          </header>
          <div className="owner-account-card-body">
            {profileEditMode ? (
              <form className="owner-account-form" onSubmit={handleProfileSave}>
                <div className="owner-account-form-grid">
                  <label>
                    Nombre
                    <input
                      required
                      value={profileForm.firstName}
                      onChange={event => setProfileForm(current => ({
                        ...current,
                        firstName: event.target.value,
                      }))}
                    />
                  </label>
                  <label>
                    Apellido
                    <input
                      required
                      value={profileForm.lastName}
                      onChange={event => setProfileForm(current => ({
                        ...current,
                        lastName: event.target.value,
                      }))}
                    />
                  </label>
                  <label>
                    Teléfono
                    <input
                      type="tel"
                      value={profileForm.phone}
                      onChange={event => setProfileForm(current => ({
                        ...current,
                        phone: event.target.value,
                      }))}
                    />
                  </label>
                  <label>
                    Correo electrónico
                    <input value={profile?.email || ''} readOnly aria-readonly="true" />
                    <small>El correo de acceso no se puede cambiar desde esta pantalla.</small>
                  </label>
                </div>
                <div className="owner-account-actions">
                  <IconTextButton
                    variant="primary"
                    size="md"
                    icon={<FiSave size={15} />}
                    type="submit"
                    loading={profileSaving}
                    disabled={profileSaving}
                  >
                    Guardar cambios
                  </IconTextButton>
                  <IconTextButton
                    variant=""
                    size="md"
                    icon={<FiX size={15} />}
                    type="button"
                    disabled={profileSaving}
                    onClick={() => {
                      setProfileEditMode(false);
                      setProfileForm({
                        firstName: profile?.first_name || '',
                        lastName: profile?.last_name || '',
                        phone: profile?.phone || '',
                      });
                    }}
                  >
                    Cancelar
                  </IconTextButton>
                </div>
              </form>
            ) : (
              <div className="owner-account-info-grid">
                <InfoField label="Nombre" value={profile?.first_name} source="Datos de tu cuenta" />
                <InfoField label="Apellido" value={profile?.last_name} source="Datos de tu cuenta" />
                <InfoField label="Correo de acceso" value={profile?.email} source="No editable desde esta pantalla" />
                <InfoField label="Teléfono" value={profile?.phone} source="Datos de tu cuenta" />
              </div>
            )}
          </div>
        </article>
      </div>
    </div>
  );

  const renderBusinessSection = () => {
    const business = accountData?.business;
    const commercial = business?.commercial_settings || {};
    const fiscal = business?.fiscal_settings;
    const sortedBranches = [...branches].sort((first, second) => {
      const matrixOrder = Number(isMatrixBranch(second)) - Number(isMatrixBranch(first));
      return matrixOrder || String(first.code || first.name || '')
        .localeCompare(String(second.code || second.name || ''), 'es');
    });

    return (
      <div className="owner-account-section-content">
        {!businesses.length ? renderAccountLoadState() : (
          <>
            {renderBusinessSelector()}
            {renderAccountLoadState() || (
              <div className="owner-account-data-groups">
                <article className="owner-account-card">
                  <header className="owner-account-card-header">
                    <div>
                      <h2><FiBriefcase /> Identidad de la empresa en IDON Control</h2>
                      <p>Datos principales registrados en la plataforma.</p>
                    </div>
                    <StatusBadge tone={business.is_active ? 'success' : 'muted'}>
                      {business.is_active ? 'Empresa activa' : 'Empresa inactiva'}
                    </StatusBadge>
                  </header>
                  <div className="owner-account-card-body">
                    <div className="owner-account-info-grid">
                      <InfoField label="Nombre comercial en IDON" value={business.name} />
                      <InfoField label="Tipo de empresa" value={business.business_type_name} />
                      <InfoField label="Verificado" value={business.is_verified} />
                      <InfoField label="Fecha de registro" value={formatDate(business.created_at)} />
                    </div>
                  </div>
                </article>

                <article className="owner-account-card">
                  <header className="owner-account-card-header">
                    <div>
                      <h2><FiBriefcase /> Configuración comercial y operativa</h2>
                      <p>Valores registrados en la configuración comercial y operativa.</p>
                    </div>
                    <span className="owner-account-readonly">Se administra en Configuración general</span>
                  </header>
                  <div className="owner-account-card-body">
                    {Object.keys(commercial).length > 0 ? (
                      <div className="owner-account-info-grid">
                        <InfoField label="Nombre de empresa" value={commercial.company_name} />
                        <InfoField label="Nombre comercial" value={commercial.trade_name} />
                        <InfoField label="Dirección" value={commercial.address} />
                        <InfoField label="Ciudad" value={commercial.city} />
                        <InfoField label="País" value={commercial.country} />
                        <InfoField label="RUC / identificación" value={commercial.ruc} />
                        <InfoField label="Teléfono" value={commercial.phone} />
                        <InfoField label="Correo" value={commercial.email} />
                      </div>
                    ) : (
                      <p className="owner-account-empty-inline">No hay datos comerciales registrados en la configuración de la empresa.</p>
                    )}
                  </div>
                </article>

                <article className="owner-account-card">
                  <header className="owner-account-card-header">
                    <div>
                      <h2><FiFileText /> Configuración fiscal y SRI</h2>
                      <p>Datos usados para emitir facturas electrónicas. Las credenciales del certificado no se exponen.</p>
                    </div>
                    <span className="owner-account-readonly">Se administra en configuración SRI</span>
                  </header>
                  <div className="owner-account-card-body">
                    {fiscal ? (
                      <div className="owner-account-info-grid">
                        <InfoField label="Razón social del emisor" value={fiscal.razon_social} />
                        <InfoField label="Nombre comercial del emisor" value={fiscal.nombre_comercial} />
                        <InfoField label="RUC del emisor" value={fiscal.ruc} />
                        <InfoField label="Firma configurada" value={fiscal.has_signature} />
                        <InfoField
                          label="Certificado válido hasta"
                          value={formatDate(fiscal.cert_valid_until)}
                          source={fiscal.cert_valid_until_error}
                        />
                      </div>
                    ) : (
                      <p className="owner-account-empty-inline">No hay configuración fiscal SRI disponible para esta empresa.</p>
                    )}
                    <section
                      className="owner-account-branches"
                      aria-label="Matriz y sucursales para facturación"
                    >
                      <header className="owner-account-branches-header">
                        <div>
                          <h3>Matriz y sucursales</h3>
                          <p>Establecimientos registrados para la emisión de comprobantes.</p>
                        </div>
                        {!branchesLoading && !branchesError && (
                          <span className="owner-account-branches-count">
                            {sortedBranches.length} {sortedBranches.length === 1 ? 'establecimiento' : 'establecimientos'}
                          </span>
                        )}
                      </header>
                      {branchesLoading ? (
                        <p className="owner-account-branches-message" role="status">
                          Cargando establecimientos...
                        </p>
                      ) : branchesError ? (
                        <div className="owner-account-branches-error" role="alert">
                          <span>{branchesError}</span>
                          <button
                            type="button"
                            onClick={() => loadBusinessBranches(selectedBusinessId)}
                          >
                            Reintentar
                          </button>
                        </div>
                      ) : sortedBranches.length > 0 ? (
                        <div className="owner-account-branches-list">
                          {sortedBranches.map(branch => {
                            const isMatrix = isMatrixBranch(branch);
                            return (
                              <article className="owner-account-branch" key={branch.id}>
                                <header className="owner-account-branch-header">
                                  <div>
                                    <h4>{branch.name || 'Establecimiento sin nombre'}</h4>
                                    <span>Código interno: {displayValue(branch.code)}</span>
                                  </div>
                                  <StatusBadge tone={branch.active ? 'success' : 'muted'}>
                                    {isMatrix ? 'Matriz' : 'Sucursal'} · {branch.active ? 'Activa' : 'Inactiva'}
                                  </StatusBadge>
                                </header>
                                <div className="owner-account-info-grid">
                                  <InfoField
                                    label="Código de establecimiento SRI"
                                    value={branch.sri_establishment_code}
                                  />
                                  <InfoField label="Dirección" value={branch.address} />
                                  <InfoField label="Teléfono" value={branch.phone} />
                                </div>
                                <div className="owner-account-emission-points">
                                  <span className="owner-account-info-label">Puntos de emisión y ambiente SRI</span>
                                  {branch.emission_points_error ? (
                                    <p className="owner-account-branches-message" role="alert">
                                      {branch.emission_points_error}
                                    </p>
                                  ) : branch.emission_points.length > 0 ? (
                                    <div className="owner-account-emission-points-list">
                                      {branch.emission_points.map(point => (
                                        <div className="owner-account-emission-point" key={point.id}>
                                          <div>
                                            <strong>{point.description || `Punto ${point.code || '—'}`}</strong>
                                            <span>Código: {displayValue(point.code)}</span>
                                          </div>
                                          <StatusBadge tone={point.active ? 'success' : 'muted'}>
                                            {point.active ? '' : 'Inactivo · '}
                                            Ambiente SRI: {getSriEnvironmentLabel(point.sri_environment)}
                                          </StatusBadge>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="owner-account-branches-message">
                                      No hay puntos de emisión registrados para este establecimiento.
                                    </p>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="owner-account-branches-message">
                          No hay establecimientos registrados para esta empresa.
                        </p>
                      )}
                    </section>
                  </div>
                </article>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const renderSummary = () => {
    if (!subscription) {
      return <div className="owner-account-empty">Esta empresa todavía no tiene una suscripción registrada.</div>;
    }

    const activeModuleCount = modules.filter(module => module.currently_active === true).length;
    return (
      <div className="owner-account-billing-content">
        <article className="owner-account-card owner-account-summary-card">
          <header className="owner-account-card-header">
            <div>
              <span className="owner-account-eyebrow">RESUMEN DE FACTURACIÓN</span>
              <h2>{accountData.business.name}</h2>
              <p>La suscripción está asociada a módulos; no existe un plan independiente registrado.</p>
            </div>
            <StatusBadge tone={subscription.status === 'active' ? 'success' : 'warning'}>
              {formatStatus(subscription.status, SUBSCRIPTION_STATUS)}
            </StatusBadge>
          </header>
          <div className="owner-account-card-body">
            <div className="owner-account-info-grid owner-account-info-grid-four">
              <InfoField label="Período de pago" value={formatPeriod(subscription.billing_period)} />
              <InfoField label="Total del período" value={formatCurrency(subscription.total_amount)} />
              <InfoField label="Descuento aplicado" value={`${Number(subscription.discount_percentage || 0)}%`} />
              <InfoField label="Próximo cobro" value={formatDate(subscription.next_billing_at)} />
              <InfoField label="Fecha de activación" value={formatDate(subscription.activated_at)} />
              <InfoField label="Módulos activos" value={`${activeModuleCount} de ${modules.length}`} />
            </div>
          </div>
        </article>
      </div>
    );
  };

  const renderSubscription = () => {
    if (!subscription) {
      return <div className="owner-account-empty">No hay información de suscripción para esta empresa.</div>;
    }

    return (
      <div className="owner-account-billing-content">
        <article className="owner-account-card">
          <header className="owner-account-card-header">
            <div>
              <h2><FiCreditCard /> Detalle de la suscripción</h2>
              <p>Importes y fechas del registro actual de suscripción. No hay un plan separado configurado.</p>
            </div>
            <StatusBadge tone={subscription.status === 'active' ? 'success' : 'warning'}>
              {formatStatus(subscription.status, SUBSCRIPTION_STATUS)}
            </StatusBadge>
          </header>
          <div className="owner-account-card-body">
            <div className="owner-account-info-grid owner-account-info-grid-three">
              <InfoField label="Empresa asociada" value={accountData.business.name} />
              <InfoField label="Periodicidad" value={formatPeriod(subscription.billing_period)} />
              <InfoField label="Día de facturación" value={subscription.billing_day} />
              <InfoField label="Monto mensual" value={formatCurrency(subscription.amount_monthly)} />
              <InfoField label="Monto anual" value={formatCurrency(subscription.amount_annual)} />
              <InfoField label="Total del período seleccionado" value={formatCurrency(subscription.total_amount)} />
              <InfoField label="Descuento registrado" value={`${Number(subscription.discount_percentage || 0)}%`} />
              <InfoField label="Activada" value={formatDate(subscription.activated_at)} />
              <InfoField label="Próxima renovación" value={formatDate(subscription.next_billing_at)} />
              <InfoField label="Suspendida" value={formatDate(subscription.suspended_at)} />
              <InfoField label="Cancelada" value={formatDate(subscription.cancelled_at)} />
              <InfoField label="Última actualización" value={formatDate(subscription.updated_at, true)} />
            </div>
          </div>
        </article>

        <article className="owner-account-card">
          <header className="owner-account-card-header">
            <div>
              <h2><FiCalendar /> Historial de cambios</h2>
              <p>Registro de cambios capturados desde que se habilitó el historial.</p>
            </div>
          </header>
          <div className="owner-account-card-body">
            {!accountData.subscription_history_available ? (
              <div className="owner-account-notice">
                El historial de cambios todavía no está habilitado para esta cuenta.
              </div>
            ) : accountData.subscription_history.length === 0 ? (
              <div className="owner-account-empty-inline">
                No hay cambios anteriores registrados. Los eventos se guardan desde la habilitación del historial.
              </div>
            ) : (
              <ol className="owner-account-history-list">
                {accountData.subscription_history.map(entry => {
                  const changes = getHistoryChanges(entry);
                  return (
                    <li key={entry.id}>
                      <div className="owner-account-history-marker" />
                      <div className="owner-account-history-body">
                        <strong>{getHistorySummary(entry)}</strong>
                        <time>{formatDate(entry.created_at, true)}</time>
                        {changes.length > 0 && (
                          <ul>
                            {changes.map(change => (
                              <li key={change.field}>
                                {change.label}: {displayValue(change.before)} → {displayValue(change.after)}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </article>
      </div>
    );
  };

  const renderModules = () => {
    if (!subscription) {
      return <div className="owner-account-empty">No hay suscripción ni módulos contratados registrados.</div>;
    }

    const historical = accountData.module_source === 'subscription_line_items';

    return (
      <div className="owner-account-billing-content">
        <article className="owner-account-card">
          <header className="owner-account-card-header">
            <div>
              <h2><FiBriefcase /> Módulos de {accountData.business.name}</h2>
              <p>
                {historical
                  ? 'Módulos registrados en la suscripción y funcionalidades activas para esta empresa.'
                  : 'Módulos actualmente activos y funcionalidades habilitadas para esta empresa.'}
              </p>
            </div>
            <StatusBadge tone={historical ? 'navy' : 'warning'}>
              {historical ? 'Contratados' : 'Activos actualmente'}
            </StatusBadge>
          </header>
          <div className="owner-account-card-body">
            {modules.length === 0 ? (
              <div className="owner-account-empty-inline">No hay módulos disponibles para esta suscripción.</div>
            ) : (
              <div className="owner-account-module-list">
                {modules.map(module => (
                  <details className="owner-account-module-accordion" key={module.id}>
                    <summary>
                      <strong>{module.module_name || module.module_code}</strong>
                      <span>
                        {module.features?.length || 0} funcionalidades
                        <FiChevronDown aria-hidden="true" />
                      </span>
                    </summary>
                    <div className="owner-account-module-features">
                      {module.features?.length ? (
                        <ul>
                          {module.features.map(feature => (
                            <li key={feature.id}>
                              <strong>{getFeatureName(feature)}</strong>
                              {feature.description && <p>{feature.description}</p>}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="owner-account-empty-inline">
                          No hay funcionalidades activas registradas para este módulo.
                        </p>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            )}
          </div>
        </article>
      </div>
    );
  };

  const renderPayments = () => {
    if (!subscription) {
      return <div className="owner-account-empty">No hay pagos ni facturas de suscripción para esta empresa.</div>;
    }
    if (payments.length === 0) {
      return <div className="owner-account-empty">No hay registros de facturación todavía.</div>;
    }

    return (
      <article className="owner-account-card">
        <div className="owner-account-table-scroll">
          <table className="owner-account-payments-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Período pagado</th>
                <th>Importe</th>
                <th>Estado del pago</th>
                <th>Estado de factura</th>
                <th aria-label="Detalle" />
              </tr>
            </thead>
            <tbody>
              {payments.map(payment => {
                const isExpanded = expandedPaymentId === payment.id;
                const invoiceFailed = ['error', 'rechazada'].includes(payment.invoice_status);
                const paymentTone = payment.payment_status === 'paid'
                  ? 'success'
                  : payment.payment_status === 'overdue'
                    ? 'danger'
                    : payment.payment_status === 'cancelled'
                      ? 'muted'
                      : 'warning';
                const invoiceTone = invoiceFailed
                  ? 'danger'
                  : payment.invoice_status === 'autorizada'
                    ? 'success'
                    : payment.invoice_status === 'not_issued'
                      ? 'muted'
                      : 'navy';

                return (
                  <React.Fragment key={payment.id}>
                    <tr>
                      <td>{formatDate(payment.billing_date || payment.created_at)}</td>
                      <td>{`${formatDate(payment.period_start)} – ${formatDate(payment.period_end)}`}</td>
                      <td className="owner-account-payment-amount">{formatCurrency(payment.amount)}</td>
                      <td>
                        <StatusBadge tone={paymentTone}>
                          {formatStatus(payment.payment_status, PAYMENT_STATUS)}
                        </StatusBadge>
                      </td>
                      <td>
                        <StatusBadge tone={invoiceTone}>
                          {formatStatus(payment.invoice_status, INVOICE_STATUS)}
                        </StatusBadge>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="owner-account-details-button"
                          aria-expanded={isExpanded}
                          aria-controls={`owner-payment-details-${payment.id}`}
                          onClick={() => setExpandedPaymentId(isExpanded ? null : payment.id)}
                        >
                          {isExpanded ? 'Ocultar detalle' : 'Ver detalle'}
                          <FiChevronDown className={isExpanded ? 'expanded' : ''} />
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="owner-account-payment-details-row">
                        <td colSpan={6}>
                          <div
                            id={`owner-payment-details-${payment.id}`}
                            className="owner-account-payment-details"
                          >
                            <div className="owner-account-info-grid owner-account-info-grid-three">
                              <InfoField label="Registrado" value={formatDate(payment.created_at, true)} />
                              <InfoField label="Fecha de pago" value={formatDate(payment.billing_date)} />
                              <InfoField label="Vencimiento" value={formatDate(payment.due_date)} />
                              <InfoField label="Meses pagados" value={payment.months_paid} />
                              <InfoField label="Método de pago" value={payment.payment_method} />
                              <InfoField label="Referencia" value={payment.reference} />
                              <InfoField label="Número de factura IDON" value={payment.invoice_number} />
                              <InfoField label="Estado del documento SRI" value={payment.document_status} />
                              <InfoField label="Clave de acceso" value={payment.invoice_access_key} />
                              <InfoField label="Número de autorización" value={payment.invoice_auth_number} />
                              <InfoField label="Fecha de emisión" value={formatDate(payment.invoice_emission_date)} />
                              <InfoField label="Fecha de autorización" value={formatDate(payment.invoice_auth_date)} />
                              <InfoField label="Facturado a" value={payment.customer_name} />
                              <InfoField label="Tipo de identificación" value={payment.customer_document_type} />
                              <InfoField label="Identificación del cliente" value={payment.customer_document_number || payment.invoice_customer_ruc} />
                              <InfoField label="Correo de facturación" value={payment.customer_email} />
                              <InfoField label="Total de factura" value={formatCurrency(payment.invoice_total)} />
                            </div>

                            {payment.invoice_error && (
                              <div className="owner-account-invoice-error">
                                <FiAlertCircle />
                                <div>
                                  <strong>Detalle de facturación</strong>
                                  <p>{payment.invoice_error}</p>
                                </div>
                              </div>
                            )}

                            {(payment.has_pdf || payment.has_xml) && (
                              <div className="owner-account-document-actions">
                                <span>Documentos IDON autorizados</span>
                                {payment.has_pdf && (
                                  <button
                                    type="button"
                                    onClick={() => downloadInvoiceDocument(payment, 'pdf')}
                                    disabled={downloadingDocument === `${payment.id}-pdf`}
                                  >
                                    <FiDownload />
                                    {downloadingDocument === `${payment.id}-pdf` ? 'Descargando PDF...' : 'Descargar PDF IDON'}
                                  </button>
                                )}
                                {payment.has_xml && (
                                  <button
                                    type="button"
                                    onClick={() => downloadInvoiceDocument(payment, 'xml')}
                                    disabled={downloadingDocument === `${payment.id}-xml`}
                                  >
                                    <FiDownload />
                                    {downloadingDocument === `${payment.id}-xml` ? 'Descargando XML...' : 'Descargar XML firmado'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
    );
  };

  const renderBillingSection = () => (
    <div className="owner-account-section-content">
      {!businesses.length ? renderAccountLoadState() : (
        <>
          {renderBusinessSelector()}
          {renderAccountLoadState() || (
            <>
              <SectionTabs
                items={BILLING_SUBTABS}
                activeKey={activeBillingTab}
                onChange={setActiveBillingTab}
                ariaLabel="Suscripción y facturación"
                idPrefix={BILLING_TABS_ID}
                className="owner-account-subtabs"
              />
              <section
                id={`${BILLING_TABS_ID}-panel`}
                role="tabpanel"
                aria-labelledby={`${BILLING_TABS_ID}-tab-${activeBillingTab}`}
                tabIndex={0}
                className="owner-account-billing-panel"
              >
                {activeBillingTab === 'summary' && renderSummary()}
                {activeBillingTab === 'subscription' && renderSubscription()}
                {activeBillingTab === 'modules' && renderModules()}
                {activeBillingTab === 'payments' && renderPayments()}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );

  const sections = [
    { id: PROFILE_TAB, label: 'Mi perfil', icon: <FiUser /> },
    { id: BUSINESS_TAB, label: 'Mi empresa', icon: <FiBriefcase /> },
    { id: BILLING_TAB, label: 'Suscripción y facturación', icon: <FiCreditCard /> },
    { id: SECURITY_TAB, label: 'Seguridad', icon: <FiShield /> },
  ];

  const renderSecuritySection = () => (
    <div className="owner-account-section-content owner-account-security-layout">
      <article className="owner-account-card">
        <header className="owner-account-card-header">
          <div>
            <h2><FiLock /> Cambiar contraseña</h2>
            <p>Actualiza la contraseña que utilizas para acceder a IDON.</p>
          </div>
        </header>
        <div className="owner-account-card-body">
          <form className="owner-account-form" onSubmit={handlePasswordSave}>
            <div className="owner-account-form-grid">
              {[
                ['current', 'Contraseña actual'],
                ['next', 'Nueva contraseña'],
                ['confirm', 'Confirmar nueva contraseña'],
              ].map(([field, label]) => (
                <label key={field}>
                  {label}
                  <span className="owner-account-password-input">
                    <input
                      type={passwordVisibility[field] ? 'text' : 'password'}
                      value={passwordForm[field]}
                      onChange={event => setPasswordForm(current => ({
                        ...current,
                        [field]: event.target.value,
                      }))}
                      autoComplete={field === 'current' ? 'current-password' : 'new-password'}
                      required
                    />
                    <button
                      type="button"
                      aria-label={passwordVisibility[field] ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      onClick={() => setPasswordVisibility(current => ({
                        ...current,
                        [field]: !current[field],
                      }))}
                    >
                      {passwordVisibility[field] ? <FiEyeOff /> : <FiEye />}
                    </button>
                  </span>
                </label>
              ))}
            </div>
            <div className="owner-account-actions">
              <IconTextButton
                variant="primary"
                size="md"
                icon={<FiShield size={15} />}
                type="submit"
                loading={passwordSaving}
                disabled={passwordSaving || !passwordForm.current || !passwordForm.next || !passwordForm.confirm}
              >
                Actualizar contraseña
              </IconTextButton>
            </div>
          </form>
        </div>
      </article>
      <div className="owner-account-notice">
        <FiCheckCircle />
        <span>Las sesiones activas no se muestran aquí porque el sistema aún no ofrece una función para consultarlas y revocarlas.</span>
      </div>
    </div>
  );

  return (
    <PageTemplate
      title="Mi cuenta"
      subtitle="Administra tu perfil y consulta la relación de tus empresas con IDON."
      headerAction={refreshButton}
      loading={initialLoading}
      error={initialError}
      theme="business"
    >
      <div className="owner-account-page">
        <div className="owner-account-layout">
          <nav className="owner-account-navigation" aria-label="Secciones de Mi cuenta">
            {sections.map(section => (
              <button
                type="button"
                key={section.id}
                className={activeSection === section.id ? 'active' : ''}
                aria-current={activeSection === section.id ? 'page' : undefined}
                onClick={() => setActiveSection(section.id)}
              >
                {section.icon}
                <span>{section.label}</span>
              </button>
            ))}
          </nav>
          <main className="owner-account-main">
            {activeSection === PROFILE_TAB && renderProfileSection()}
            {activeSection === BUSINESS_TAB && renderBusinessSection()}
            {activeSection === BILLING_TAB && renderBillingSection()}
            {activeSection === SECURITY_TAB && renderSecuritySection()}
          </main>
        </div>
      </div>
    </PageTemplate>
  );
}
