import { useMemo, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiRefreshCw, FiAlertCircle, FiX, FiCheck,
  FiImage, FiUploadCloud, FiFileText,
  FiLock
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import { fetchWithAuth, getOwnerBusinessHeaders } from '../../config/api';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import { useSession } from '../../context/SessionContext';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';

const SRI_SKELETON_SECTIONS = [
  { title: 'Logo de la empresa', rows: 2 },
  { title: 'Firma Electrónica', rows: 3 },
];

function isAccountingRequired(value) {
  return value === true ||
    ['1', 'SI', 'TRUE'].includes(String(value ?? '').trim().toUpperCase());
}

function AccountingSriSkeleton() {
  const renderSection = ({ title, rows }) => (
    <section className="cfg-panel" key={title}>
      <header className="cfg-panel-header">
        <div className="cfg-panel-heading">
          <span className="cfg-panel-icon" />
          <span className="cfg-skeleton-title" />
        </div>
      </header>
      <dl className="cfg-details">
        {Array.from({ length: rows }, (_, index) => (
          <div className="cfg-row" key={index}>
            <dt><span className="cfg-skeleton-label" /></dt>
            <dd><span className="cfg-skeleton-value" /></dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <div className="cfg-settings cfg-skeleton" aria-hidden="true">
      <div className="cfg-settings-grid">
        {SRI_SKELETON_SECTIONS.slice(0, 2).map(renderSection)}
      </div>
      {SRI_SKELETON_SECTIONS.slice(2).map(renderSection)}
    </div>
  );
}

export default function AccountingSriPage() {
  const { user, selectedBusiness } = useSession();
  const [searchParams] = useSearchParams();
  const businessId = searchParams.get('businessId') || selectedBusiness?.id;
  const isOwner = user?.isOwner === true ||
    user?.is_owner === true ||
    user?.business?.isOwner === true ||
    user?.business?.is_owner === true ||
    String(user?.userType || '').toLowerCase() === 'owner' ||
    String(user?.roleCode || user?.role || '').toLowerCase() === 'owner';
  const { getPagePermissions } = useBusinessNavigation();
  const permissions = getPagePermissions('accounting', 'accounting.sri');
  const canEdit = permissions.canEdit === true;
  const ownerHeaders = useMemo(
    () => getOwnerBusinessHeaders(isOwner ? businessId : null),
    [businessId, isOwner]
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  const [warn, setWarn] = useState(null);

  const [einvCfg, setEinvCfg] = useState(null);
  const [obligadoContabilidad, setObligadoContabilidad] = useState(false);
  const [savingObligation, setSavingObligation] = useState(false);

  const [logoUrl, setLogoUrl] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const logoInputRef = useRef(null);

  const sigFileRef = useRef();
  const [sigPassword, setSigPassword] = useState('');
  const [sigUploading, setSigUploading] = useState(false);

  // ── Carga ────────────────────────────────────────────────────────────────

  const load = async () => {
    setLoading(true);
    setError(null);
    setWarn(null);
    setMsg(null);
    try {
      // ✅ SIN /api
      const res = await fetchWithAuth('/einvoicing/config', { headers: ownerHeaders });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) {
          setEinvCfg({});
          setObligadoContabilidad(false);
          setWarn(data?.error || 'El módulo de facturación electrónica no está activo para esta empresa');
        } else {
          throw new Error(data?.error || `Error ${res.status}`);
        }
        return;
      }
      setEinvCfg(data);
      setObligadoContabilidad(isAccountingRequired(data?.obligado_contabilidad));
      setLogoUrl(data?.logo_url || null);
    } catch (e) {
      setError(e.message || 'Error al cargar');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [businessId]);

  // ── Refresh ─────────────────────────────────────────────────────────────

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const showMsg = (ok, text) => {
    setMsg({ ok, text });
    if (ok) setTimeout(() => setMsg(null), 3000);
  };

  // ── Logo ─────────────────────────────────────────────────────────────────

  const onLogoChange = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const uploadLogo = async () => {
    if (!logoFile) return;
    setLogoUploading(true);
    try {
      const form = new FormData();
      form.append('file', logoFile);
      // ✅ SIN /api
      const res = await fetchWithAuth('/einvoicing/config/logo', {
        method: 'POST',
        body: form,
        headers: ownerHeaders,
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error || 'Error al subir'); }
      const { logo_url } = await res.json();
      setLogoUrl(logo_url);
      setLogoFile(null);
      setLogoPreview(null);
      if (logoInputRef.current) logoInputRef.current.value = '';
      showMsg(true, 'Logo guardado correctamente');
    } catch (e) {
      showMsg(false, e.message || 'Error al subir el logo');
    } finally {
      setLogoUploading(false);
    }
  };

  const cancelLogoPreview = () => {
    setLogoFile(null);
    setLogoPreview(null);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const saveAccountingObligation = async () => {
    setSavingObligation(true);
    try {
      const res = await fetchWithAuth('/einvoicing/config', {
        method: 'PUT',
        body: JSON.stringify({ obligado_contabilidad: obligadoContabilidad }),
        headers: ownerHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
      setEinvCfg(previous => ({ ...previous, ...data }));
      setObligadoContabilidad(isAccountingRequired(data?.obligado_contabilidad));
      showMsg(true, 'Configuración fiscal guardada correctamente');
    } catch (e) {
      showMsg(false, e.message || 'No se pudo guardar la configuración fiscal');
    } finally {
      setSavingObligation(false);
    }
  };

  // ── Firma electrónica ─────────────────────────────────────────────────────

  const handleSignatureUpload = async () => {
    const file = sigFileRef.current?.files?.[0];
    if (!file) { showMsg(false, 'Selecciona el archivo .p12'); return; }
    if (!sigPassword) { showMsg(false, 'Ingresa la contraseña del certificado'); return; }
    setSigUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('password', sigPassword);
      // ✅ SIN /api
      const res = await fetchWithAuth('/einvoicing/config/signature', {
        method: 'POST',
        body: fd,
        headers: ownerHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al cargar firma');
      setEinvCfg(data);
      setSigPassword('');
      if (sigFileRef.current) sigFileRef.current.value = '';
      showMsg(true, 'Firma electrónica cargada correctamente');
    } catch (e) {
      showMsg(false, e.message);
    } finally {
      setSigUploading(false);
    }
  };

  // ── Botón de refrescar ──────────────────────────────────────────────────

  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header cfg-refresh-btn"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <PageTemplate
      title="Integración SRI"
      subtitle="Logo de la empresa y firma electrónica para facturación electrónica"
      className="cfg-settings-template compact-page-template"
      loading={loading}
      loadingContent={<AccountingSriSkeleton />}
      error={error}
      onRetry={load}
      headerAction={refreshButton}
    >
      {warn && (
        <div className="sri-warning">
          <FiAlertCircle size={15} /> {warn}
        </div>
      )}

      {msg && (
        <div className={`sri-toast ${msg.ok ? 'success' : 'error'}`}>
          {msg.ok ? <FiCheck size={15} /> : <FiAlertCircle size={15} />}
          {msg.text}
        </div>
      )}

      <div className="cfg-settings">
        <div className="cfg-settings-grid">
      {/* ── Logo ── */}
      <div className="sri-card cfg-panel">
        <div className="sri-card-header cfg-panel-header">
          <div className="cfg-panel-heading">
            <span className="sri-card-header-icon cfg-panel-icon">
              <FiImage size={16} />
            </span>
            <span className="sri-card-title cfg-panel-title">Logo de la empresa</span>
          </div>
        </div>

        <div className="sri-card-body">
          <p className="sri-logo-description">
            Este logo aparecerá en la cabecera de las facturas electrónicas (RIDE PDF).
          </p>

          {(logoPreview || logoUrl) && (
            <div className="sri-logo-preview-container">
              <img
                src={logoPreview || logoUrl}
                alt="Logo"
                className="sri-logo-preview"
              />
              <div className="sri-logo-status-preview">
              </div>
            </div>
          )}

          {canEdit && (
            <div className="sri-logo-actions">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                onChange={onLogoChange}
                className="sri-logo-file-input"
                id="logo-file-input-sri"
              />
              <label htmlFor="logo-file-input-sri" className="sri-btn-select">
                <FiImage size={14} /> Seleccionar imagen
              </label>

              {canEdit && logoFile && (
                <ButtonGroup>
                  <IconTextButton
                    variant="success"
                    size="sm"
                    icon={<FiUploadCloud size={14} className={logoUploading ? 'sri-spin' : ''} />}
                    onClick={uploadLogo}
                    disabled={logoUploading}
                    loading={logoUploading}
                  >
                    {logoUploading ? 'Subiendo…' : 'Guardar logo'}
                  </IconTextButton>
                  <IconTextButton
                    variant=""
                    size="sm"
                    icon={<FiX size={13} />}
                    onClick={cancelLogoPreview}
                    disabled={logoUploading}
                  >
                    Cancelar
                  </IconTextButton>
                </ButtonGroup>
              )}
            </div>
          )}
          {logoFile && (
            <p className="sri-logo-file-info">
              {logoFile.name} · {(logoFile.size / 1024).toFixed(1)} KB
            </p>
          )}
        </div>
      </div>

      {/* ── Firma Electrónica ── */}
      <div className="sri-card cfg-panel">
        <div className="sri-card-header cfg-panel-header">
          <div className="cfg-panel-heading">
            <span className="sri-card-header-icon cfg-panel-icon">
              <FiLock size={16} />
            </span>
            <span className="sri-card-title cfg-panel-title">Firma Electrónica · Certificado .p12</span>
          </div>
        </div>

        <div className="sri-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className={`sri-signature-status ${einvCfg?.has_signature ? 'active' : 'inactive'}`}>
            <div className="sri-signature-status-content">
              <div className={`sri-signature-icon-wrapper ${einvCfg?.has_signature ? 'active' : 'inactive'}`}>
                {einvCfg?.has_signature
                  ? <FiCheck size={20} className="icon-success" />
                  : <FiX size={20} className="icon-danger" />
                }
              </div>
              <div>
                <div className={`sri-signature-title ${einvCfg?.has_signature ? 'active' : 'inactive'}`}>
                  {einvCfg?.has_signature ? 'Certificado activo' : 'Sin certificado'}
                </div>
                <div className="sri-signature-subtitle">
                  {einvCfg?.has_signature
                    ? 'Firma electrónica cargada'
                    : canEdit
                      ? 'Carga tu archivo .p12 del SRI'
                      : 'Sin certificado cargado'}
                </div>
              </div>
            </div>

            {einvCfg?.has_signature && (
              <div className="sri-signature-details">
                {einvCfg.cert_valid_until && (
                  <div className="sri-signature-detail">
                    <span className="sri-signature-detail-label">Válido hasta: </span>
                    <span className="sri-signature-detail-value">{einvCfg.cert_valid_until}</span>
                  </div>
                )}
                {einvCfg.razon_social && (
                  <div className="sri-signature-detail">
                    <span className="sri-signature-detail-label">Emisor: </span>
                    <span className="sri-signature-detail-value">{einvCfg.razon_social}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {canEdit && (
            <div className="sri-signature-upload-section">
              <div className="sri-signature-form-group">
                <label className="sri-signature-label">Archivo .p12</label>
                <input
                  ref={sigFileRef}
                  type="file"
                  accept=".p12"
                  className="sri-signature-file-input"
                />
              </div>
              <div className="sri-signature-form-group">
                <label className="sri-signature-label">Contraseña del certificado</label>
                <input
                  type="password"
                  value={sigPassword}
                  onChange={e => setSigPassword(e.target.value)}
                  placeholder="Contraseña del .p12"
                  className="sri-signature-password-input"
                />
              </div>
              <IconTextButton
                variant={einvCfg?.has_signature ? 'warning' : 'purple'}
                size="md"
                icon={<FiUploadCloud size={14} className={sigUploading ? 'sri-spin' : ''} />}
                onClick={handleSignatureUpload}
                disabled={sigUploading}
                loading={sigUploading}
                fullWidth
              >
                {sigUploading ? 'Cargando...' : einvCfg?.has_signature ? 'Reemplazar certificado' : 'Cargar certificado'}
              </IconTextButton>
            </div>
          )}
        </div>
      </div>
        </div>

        {!warn && einvCfg && (
          <div className="sri-card cfg-panel">
            <div className="sri-card-header cfg-panel-header">
              <div className="cfg-panel-heading">
                <span className="sri-card-header-icon cfg-panel-icon">
                  <FiFileText size={16} />
                </span>
                <span className="sri-card-title cfg-panel-title">Configuración fiscal</span>
              </div>
            </div>
            <div className="sri-card-body sri-accounting-setting">
              <label className="sri-accounting-obligation">
                <input
                  type="checkbox"
                  checked={obligadoContabilidad}
                  disabled={!canEdit || savingObligation}
                  onChange={event => setObligadoContabilidad(event.target.checked)}
                />
                <span>Obligado a llevar contabilidad</span>
              </label>
              <p className="sri-logo-description">
                Este valor se incluirá como SI o NO en el XML de las facturas electrónicas.
              </p>
              {canEdit && (
                <IconTextButton
                  variant="success"
                  size="sm"
                  icon={<FiCheck size={14} />}
                  onClick={saveAccountingObligation}
                  disabled={savingObligation}
                  loading={savingObligation}
                >
                  {savingObligation ? 'Guardando…' : 'Guardar configuración fiscal'}
                </IconTextButton>
              )}
            </div>
          </div>
        )}

      </div>
    </PageTemplate>
  );
}