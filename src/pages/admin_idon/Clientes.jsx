import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FiEdit2, FiRefreshCw, FiSearch, FiChevronDown, FiChevronUp,
  FiX, FiCheck, FiCreditCard, FiBriefcase, FiUser, FiMail,
  FiPhone, FiAlertCircle, FiBox, FiDollarSign, FiCalendar,
  FiSettings, FiShoppingCart, FiTruck, FiBarChart2,
  FiPackage, FiStar, FiShoppingBag, FiGrid,
  FiUsers, FiUserCheck, FiMap, FiMapPin, FiList, FiGlobe,
  FiBell, FiFileText, FiThermometer, FiClipboard, FiInfo,
  FiLock, FiDatabase,
} from 'react-icons/fi';
import { useConfirm, useAlert } from '../../context/ConfirmContext';
import PageTemplate from '../../components/PageTemplate';
import Modal from '../../components/General/Modal';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import Checklist from '../../components/General/Checklist';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import SubscriptionModal from './SubscriptionModal';
import BusinessMigrationModal from './BusinessMigrationModal';
import { adminApi } from '../../config/api';
import '../../styles/General/Components/FilterToolbarLabels.css';

const MOD_ICONS = {
  core: <FiSettings size={12}/>, pos: <FiShoppingCart size={12}/>,
  inventory: <FiBox size={12}/>, reports: <FiBarChart2 size={12}/>,
  payments: <FiCreditCard size={12}/>, accounting: <FiDollarSign size={12}/>,
  orders: <FiClipboard size={12}/>, delivery: <FiTruck size={12}/>,
  kitchen: <FiThermometer size={12}/>, tables: <FiGrid size={12}/>,
  reservations: <FiCalendar size={12}/>, loyalty: <FiStar size={12}/>,
  suppliers: <FiTruck size={12}/>, purchases: <FiShoppingBag size={12}/>,
  appointments: <FiCalendar size={12}/>, employees: <FiUsers size={12}/>,
  crm: <FiUserCheck size={12}/>, routes: <FiMap size={12}/>,
  tracking: <FiMapPin size={12}/>, queue: <FiList size={12}/>,
  ecommerce: <FiGlobe size={12}/>, notifications: <FiBell size={12}/>,
  einvoicing: <FiFileText size={12}/>,
};

const MOD_ICON_LG = {
  core: <FiSettings size={16}/>, pos: <FiShoppingCart size={16}/>,
  inventory: <FiBox size={16}/>, reports: <FiBarChart2 size={16}/>,
  payments: <FiCreditCard size={16}/>, accounting: <FiDollarSign size={16}/>,
  orders: <FiClipboard size={16}/>, delivery: <FiTruck size={16}/>,
  kitchen: <FiThermometer size={16}/>, tables: <FiGrid size={16}/>,
  reservations: <FiCalendar size={16}/>, loyalty: <FiStar size={16}/>,
  suppliers: <FiTruck size={16}/>, purchases: <FiShoppingBag size={16}/>,
  appointments: <FiCalendar size={16}/>, employees: <FiUsers size={16}/>,
  crm: <FiUserCheck size={16}/>, routes: <FiMap size={16}/>,
  tracking: <FiMapPin size={16}/>, queue: <FiList size={16}/>,
  ecommerce: <FiGlobe size={16}/>, notifications: <FiBell size={16}/>,
  einvoicing: <FiFileText size={16}/>,
};

// ============================================================
// Modal para gestionar módulos y aprovisionar
// ============================================================
function BusinessModulesModal({ business, onClose, onSaved }) {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [allModules, setAllModules] = useState([]);
  const [selectedMods, setSelectedMods] = useState([]);
  const [selectedFeats, setSelectedFeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [error, setError] = useState('');
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const allRes = await adminApi.get('/admin/modules-with-features');
        const mods = allRes.data || [];
        setAllModules(mods);
        const bizRes = await adminApi.get(`/admin/businesses/${business.id}/modules`);
        const preModIds = bizRes.data?.moduleIds || [];
        const preFeatIds = bizRes.data?.featureIds || [];
        setSelectedMods(preModIds);
        setSelectedFeats(preFeatIds);
        setHasChanges(false);
      } catch (e) {
        setError('Error al cargar módulos');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [business.id]);

  const checklistItems = useMemo(() => {
    return allModules.map(m => ({
      id: String(m.id),
      label: m.name,
      icon: MOD_ICON_LG[m.code] || <FiBox size={16}/>,
      badge: m.price_monthly ? `$${m.price_monthly}/mes` : '',
      isPremium: parseFloat(m.price_monthly || 0) > 0,
      children: m.features?.map(f => ({
        id: String(f.id),
        label: f.name,
        isPremium: f.is_premium || false,
      })) || [],
    }));
  }, [allModules]);

  const checklistValue = useMemo(() => {
    return selectedMods.map(modId => ({
      modulo: modId,
      features: selectedFeats.filter(featId => {
        const mod = allModules.find(m => m.id === modId);
        return mod?.features?.some(f => f.id === featId);
      }),
    }));
  }, [selectedMods, selectedFeats, allModules]);

  const handlePermissionsChange = (newValue) => {
    const modIds = newValue.map(item => item.modulo);
    const featIds = newValue.flatMap(item => item.features || []);
    setSelectedMods(modIds);
    setSelectedFeats(featIds);
    setError('');
    setHasChanges(true);
  };

  // Guardar solo la selección de módulos (no crea tablas)
  const handleSave = async () => {
    if (saving || !hasChanges) return;
    setSaving(true);
    setError('');
    try {
      await adminApi.put(`/admin/businesses/${business.id}/modules`, {
        moduleIds: selectedMods,
        featureIds: selectedFeats,
      });
      setSaving(false);
      await alert.success('Módulos actualizados correctamente', 'Módulos Actualizados');
      setHasChanges(false); // <-- ya no hay cambios pendientes
      if (onSaved) onSaved();
    } catch (e) {
      setError(e.message || 'Error al guardar módulos');
    } finally {
      setSaving(false);
    }
  };

  // Aprovisionar (crear tablas)
  const handleProvision = async () => {
    if (hasChanges) {
      alert.warning('Primero guarda los módulos seleccionados antes de aprovisionar.', 'Módulos sin guardar');
      return;
    }
    if (provisioning) return;

    const confirmed = await showConfirm({
      title: 'Aprovisionar empresa',
      message: `¿Estás seguro de que deseas crear las tablas para "${business.business_name}"? Esta acción creará todas las tablas necesarias para los módulos seleccionados.`,
      confirmText: 'Sí, aprovisionar',
      cancelText: 'Cancelar',
    });
    if (!confirmed) return;

    setProvisioning(true);
    setError('');
    try {
      const res = await adminApi.post(`/admin/businesses/${business.id}/provision`);
      await alert.success(
        res.data.message || 'Aprovisionamiento completado exitosamente',
        'Aprovisionamiento Completado'
      );
      if (onSaved) onSaved();
      onClose();
    } catch (e) {
      setError(e.message || 'Error al aprovisionar');
    } finally {
      setProvisioning(false);
    }
  };

  const totalMensual = allModules
    .filter(m => selectedMods.includes(m.id))
    .reduce((sum, m) => sum + parseFloat(m.price_monthly || 0), 0);

  // Decidir qué botón mostrar
  const showSaveButton = hasChanges;
  const showProvisionButton = !hasChanges && !loading;

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Módulos de la empresa"
      size="md"
      footer={
        <>
          {error && (
            <div className="modal-error-text" style={{ color: 'var(--danger)', marginBottom: '12px' }}>
              <FiAlertCircle size={16} /> {error}
            </div>
          )}
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="md"
              icon={<FiX size={14} />}
              onClick={onClose}
              disabled={saving || provisioning}
            >
              Cancelar
            </IconTextButton>

            {/* Botón Guardar módulos - visible solo cuando hay cambios */}
            {showSaveButton && (
              <IconTextButton
                variant="success"
                size="md"
                icon={<FiCheck size={14} />}
                onClick={handleSave}
                disabled={saving || provisioning}
                loading={saving}
              >
                {saving ? 'Guardando...' : 'Guardar módulos'}
              </IconTextButton>
            )}

            {/* Botón Aprovisionar - visible solo cuando NO hay cambios (módulos guardados) */}
            {showProvisionButton && (
              <IconTextButton
                variant="warning"
                size="md"
                icon={<FiRefreshCw size={14} />}
                onClick={handleProvision}
                disabled={provisioning || saving}
                loading={provisioning}
              >
                {provisioning ? 'Aprovisionando...' : 'Aprovisionar'}
              </IconTextButton>
            )}
          </ButtonGroup>
        </>
      }
    >
      <div className="clients-modules-body">
        <div className="clients-modules-business">
          <span className="clients-modules-business-name">{business.business_name}</span>
          <span className="clients-modules-business-type">{business.business_type_name}</span>
        </div>

        <hr className="clients-modules-divider" />

        <div className="clients-modules-header">
          <h3><FiPackage size={15} /> Módulos y Funcionalidades</h3>
          <div className="clients-modules-stats">
            <span>
              <strong>{selectedMods.length}</strong> módulos ·{' '}
              <strong>{selectedFeats.length}</strong> funcionalidades
            </span>
            {totalMensual > 0 && (
              <span className="clients-modules-total">${totalMensual.toFixed(2)}/mes</span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="clients-loading">Cargando módulos...</div>
        ) : (
          <Checklist
            items={checklistItems}
            value={checklistValue}
            onChange={handlePermissionsChange}
            mode="hierarchical"
            variant="default"
            maxHeight="none"
            showIcons
            selectAll
            emptyMessage="No hay módulos disponibles"
          />
        )}
      </div>
    </Modal>
  );
}

// ============================================================
// Modales de edición (clientes, negocios) y resto de la página
// (igual que antes)
// ============================================================

function EditClientModal({ client, onClose, onSaved }) {
  const alert = useAlert();
  const [form, setForm] = useState({
    first_name: client.first_name || '',
    last_name: client.last_name || '',
    email: client.email || '',
    phone: client.phone || '',
    document_type: client.document_type || 'cedula',
    document_number: client.document_number || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await adminApi.put(`/admin/clients/${client.id}`, form);
      setSaving(false);
      await alert.success('Cliente actualizado correctamente', 'Cliente Actualizado');
      if (onSaved) onSaved();
      onClose();
    } catch (e) {
      setError(e.message || 'Error al guardar cliente');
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
          onClick={onClose} 
          disabled={saving}
        >
          Cancelar
        </IconTextButton>
        <IconTextButton 
          variant="success" 
          onClick={handleSave} 
          disabled={saving} 
          loading={saving}
        >
          {saving ? 'Guardando...' : 'Guardar'}
        </IconTextButton>
      </ButtonGroup>
    </>
  );

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Editar Cliente"
      size="md"
      className="clients-edit-modal"
      footer={footer}
    >
      <div className="clients-edit-grid">
        <div className="clients-edit-field">
          <label>Nombre</label>
          <input
            value={form.first_name}
            onChange={e => setForm({...form, first_name: e.target.value})}
            placeholder="Nombre"
          />
        </div>
        <div className="clients-edit-field">
          <label>Apellido</label>
          <input
            value={form.last_name}
            onChange={e => setForm({...form, last_name: e.target.value})}
            placeholder="Apellido"
          />
        </div>
        <div className="clients-edit-field full-width">
          <label>Email</label>
          <input
            type="email"
            value={form.email}
            onChange={e => setForm({...form, email: e.target.value})}
            placeholder="Email"
          />
        </div>
        <div className="clients-edit-field">
          <label>Teléfono</label>
          <input
            value={form.phone}
            onChange={e => setForm({...form, phone: e.target.value})}
            placeholder="Teléfono"
          />
        </div>
        <div className="clients-edit-field">
          <label>Tipo Documento</label>
          <select
            value={form.document_type}
            onChange={e => setForm({...form, document_type: e.target.value})}
          >
            <option value="cedula">Cédula</option>
            <option value="pasaporte">Pasaporte</option>
            <option value="ruc">RUC</option>
          </select>
        </div>
        <div className="clients-edit-field full-width">
          <label>Número Documento</label>
          <input
            value={form.document_number}
            onChange={e => setForm({...form, document_number: e.target.value})}
            placeholder="Número de documento"
          />
        </div>
      </div>
    </Modal>
  );
}

function EditBusinessModal({ business, onClose, onSaved }) {
  const alert = useAlert();
  const [name, setName] = useState(business.business_name || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await adminApi.put(`/admin/businesses/${business.id}`, { name });
      setSaving(false);
      await alert.success('Empresa actualizado correctamente', 'Empresa Actualizado');
      if (onSaved) onSaved();
      onClose();
    } catch (e) {
      setError(e.message || 'Error al guardar empresa');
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
          onClick={onClose} disabled={saving}>
          Cancelar
        </IconTextButton>
        <IconTextButton 
          variant="success" 
          onClick={handleSave} 
          disabled={saving} 
          loading={saving}>
          {saving ? 'Guardando...' : 'Guardar'}
        </IconTextButton>
      </ButtonGroup>
    </>
  );

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Editar Empresa"
      size="sm"
      className="clients-edit-business-modal"
      footer={footer}
    >
      <div className="clients-edit-field">
        <label>Nombre de la empresa</label>
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Nombre de la empresa"
        />
      </div>
    </Modal>
  );
}

// ============================================================
// Componente Acordeón de cliente
// ============================================================
function ClientAccordion({
  client,
  onEditClient,
  onEditBusiness,
  onModBusiness,
  onSubBusiness,
  onRegisterPayment,
  onMigrateBusiness,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedBusinesses, setExpandedBusinesses] = useState({});

  const toggleClientExpand = () => {
    setIsExpanded(!isExpanded);
  };

  const toggleBusinessExpand = (businessId, e) => {
    e.stopPropagation();
    setExpandedBusinesses(prev => ({
      ...prev,
      [businessId]: !prev[businessId]
    }));
  };

  const SubBadge = ({ sub }) => {
    if (!sub) return null;
    
    const statusMap = {
      'active': { cls: 'active', label: '✓ Activa' },
      'pending_activation': { cls: 'pending', label: '⏳ Pendiente de pago' },
      'suspended': { cls: 'suspended', label: '✕ Suspendida' },
    };
    
    const status = statusMap[sub.status] || { cls: '', label: sub.status };
    
    return (
      <span className={`clients-sub-badge ${status.cls}`}>
        {status.label}
      </span>
    );
  };

  return (
    <div className="clients-accordion-item">
      <div 
        className={`clients-accordion-header ${isExpanded ? 'expanded' : ''}`}
        onClick={toggleClientExpand}
      >
        <div className="clients-accordion-header-left">
          <div className="clients-client-avatar">
            <FiUser size={18} />
          </div>
          <div>
            <div className="clients-client-name">{client.full_name}</div>
            <div className="clients-client-email">
              <FiMail size={11} /> {client.email}
              {client.phone && (
                <>
                  <span>·</span>
                  <FiPhone size={11} /> {client.phone}
                </>
              )}
            </div>
          </div>
        </div>
        <div className="clients-accordion-header-right">
          <span className="clients-business-count">
            {client.businesses?.length || 0}{' '}
            {client.businesses?.length === 1 ? 'empresa' : 'empresas'}
          </span>
          <IconTextButton
            variant="blue"
            size="sm"
            icon={<FiEdit2 size={13} />}
            onClick={(e) => { e.stopPropagation(); onEditClient(client); }}
          >
            Editar
          </IconTextButton>
          <span className="clients-accordion-chevron">
            {isExpanded ? <FiChevronUp size={18} /> : <FiChevronDown size={18} />}
          </span>
        </div>
      </div>

      <div className={`clients-accordion-body ${isExpanded ? 'open' : 'closed'}`}>
        {isExpanded && (
          <>
            {client.businesses?.length === 0 ? (
              <div className="clients-no-businesses">
                <FiInfo size={24} />
                <p>Sin empresas aprovisionados</p>
              </div>
            ) : (
              <div className="clients-businesses-list">
                {client.businesses.map(biz => {
                  const hasSub = !!biz.subscription;
                  const isBizExpanded = expandedBusinesses[biz.id] || false;
                  const migrationStatus = biz.migrationStatus?.status || 'unavailable';
                  const migrationLabels = {
                    pending: 'Pendiente',
                    running: 'En progreso',
                    completed: 'Migrado',
                    failed: 'Error',
                    rolled_back: 'Error',
                    unavailable: 'Estado no disponible',
                  };
                  const migrationColors = {
                    pending: { color: '#64748b', background: 'rgba(100, 116, 139, 0.12)' },
                    running: { color: '#b45309', background: 'rgba(245, 158, 11, 0.14)' },
                    completed: { color: '#15803d', background: 'rgba(34, 197, 94, 0.14)' },
                    failed: { color: '#b91c1c', background: 'rgba(239, 68, 68, 0.12)' },
                    rolled_back: { color: '#b91c1c', background: 'rgba(239, 68, 68, 0.12)' },
                    unavailable: { color: '#64748b', background: 'rgba(100, 116, 139, 0.12)' },
                  };
                  const migrationButtonLabels = {
                    pending: 'Migrar',
                    running: 'En progreso',
                    completed: 'Re-migrar',
                    failed: 'Reintentar',
                    rolled_back: 'Reintentar',
                    unavailable: 'Ver estado',
                  };
                  
                  return (
                    <div key={biz.id} className={`clients-business-item ${hasSub ? 'has-sub' : 'no-sub'}`}>
                      <div 
                        className="clients-business-header"
                        onClick={(e) => toggleBusinessExpand(biz.id, e)}
                      >
                        <div className="clients-business-info">
                          <p className="clients-business-name">
                            <FiBriefcase size={13} /> {biz.business_name}
                          </p>
                          <p className="clients-business-type">
                            {biz.business_type_name} · slug: {biz.slug}
                          </p>
                          <span
                            role="status"
                            className="clients-migration-status"
                            aria-label={`Estado de migración: ${migrationLabels[migrationStatus] || migrationLabels.unavailable}`}
                            style={{
                              ...(migrationColors[migrationStatus] || migrationColors.unavailable),
                            }}
                          >
                            {migrationLabels[migrationStatus] || migrationLabels.unavailable}
                          </span>
                          {biz.is_provisioned === false && (
                            <span className="clients-business-provision-warning">
                              ⚠ Pendiente de aprovisionar
                            </span>
                          )}
                          {hasSub && (
                            <div className="clients-business-subscription-badge">
                              <FiCreditCard size={12} />
                              <span className="clients-sub-period">
                                {biz.subscription.billing_period === 'monthly' ? 'Mensual' : 'Anual'}
                              </span>
                              <span className="clients-sub-amount">
                                ${parseFloat(biz.subscription.total_amount || 0).toFixed(2)}
                              </span>
                              <SubBadge sub={biz.subscription} />
                            </div>
                          )}
                        </div>
                        <div className="clients-business-header-actions">
                          <IconTextButton
                            variant=""
                            size="sm"
                            icon={<FiEdit2 size={13} />}
                            onClick={(e) => { e.stopPropagation(); onEditBusiness(biz); }}
                          >
                            Editar
                          </IconTextButton>
                          <IconTextButton
                            variant="info"
                            size="sm"
                            icon={<FiPackage size={13} />}
                            onClick={(e) => { e.stopPropagation(); onModBusiness(biz); }}
                          >
                            Módulos
                          </IconTextButton>
                          <IconTextButton
                            variant="warning"
                            size="sm"
                            icon={migrationStatus === 'running'
                              ? <FiRefreshCw size={13} className="spinning" />
                              : <FiDatabase size={13} />}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (migrationStatus !== 'running') {
                                onMigrateBusiness({ ...biz, ownerName: client.full_name });
                              }
                            }}
                            disabled={migrationStatus === 'running'}
                            loading={migrationStatus === 'running'}
                            title={
                              biz.migrationStatus?.latestRun?.errors?.[0]?.message ||
                              biz.migrationStatus?.error
                            }
                          >
                            {migrationButtonLabels[migrationStatus] || 'Ver estado'}
                          </IconTextButton>
                          <IconTextButton
                            variant={hasSub ? 'success' : 'primary'}
                            size="sm"
                            icon={<FiCreditCard size={13} />}
                            disabled={!hasSub && !biz.is_provisioned}
                            title={!biz.is_provisioned ? 'Aprovisiona la empresa primero' : undefined}
                            onClick={(e) => { e.stopPropagation(); onSubBusiness({ ...biz, existingSubscription: biz.subscription }); }}
                          >
                            {!biz.is_provisioned
                              ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    Suscripción
                                    <FiLock size={13} aria-hidden="true" />
                                  </span>
                                )
                              : hasSub ? 'Editar Suscripción' : 'Suscripción'}
                          </IconTextButton>
                          {hasSub && biz.subscription?.status === 'pending_activation' && (
                            <IconTextButton
                              variant="success"
                              size="sm"
                              icon={<FiCheck size={13} />}
                              onClick={(e) => { 
                                e.stopPropagation();
                                onRegisterPayment({
                                  ...biz,
                                  invoice_customer_name: client.full_name,
                                  invoice_document_type: client.document_type || 'cedula',
                                  invoice_document_number: client.document_number || '',
                                  invoice_email: client.email || '',
                                });
                              }}
                            >
                              Registrar Pago
                            </IconTextButton>
                          )}
                          <span className="clients-business-chevron">
                            {isBizExpanded ? <FiChevronUp size={16} /> : <FiChevronDown size={16} />}
                          </span>
                        </div>
                      </div>

                      <div className={`clients-business-detail ${isBizExpanded ? 'open' : 'closed'}`}>
                        {isBizExpanded && (
                          <>
                            {biz.modules?.length > 0 && (
                              <div className="clients-business-modules">
                                <span className="clients-business-modules-label">Módulos activos:</span>
                                <div className="clients-business-modules-list">
                                  {biz.modules.map(m => (
                                    <span key={m.id} className="clients-business-module">
                                      {MOD_ICONS[m.code] || <FiBox size={11}/>} {m.name}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {hasSub && (
                              <div className="clients-business-subscription-detail">
                                <div className="clients-sub-detail-row">
                                  <span className="clients-sub-detail-label">Próximo cobro:</span>
                                  <span className="clients-sub-detail-value">
                                    {biz.subscription.next_billing_at 
                                      ? new Date(biz.subscription.next_billing_at).toLocaleDateString('es-EC')
                                      : '—'}
                                  </span>
                                </div>
                                {biz.subscription.last_paid_at && (
                                  <div className="clients-sub-detail-row">
                                    <span className="clients-sub-detail-label">Último pago:</span>
                                    <span className="clients-sub-detail-value">
                                      {new Date(biz.subscription.last_paid_at).toLocaleDateString('es-EC')}
                                    </span>
                                  </div>
                                )}
                                {biz.subscription.notes && (
                                  <div className="clients-sub-detail-row">
                                    <span className="clients-sub-detail-label">Notas:</span>
                                    <span className="clients-sub-detail-value">{biz.subscription.notes}</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Página principal
// ============================================================
export default function ClientsPage() {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [editClient, setEditClient] = useState(null);
  const [editBusiness, setEditBusiness] = useState(null);
  const [subBusiness, setSubBusiness] = useState(null);
  const [modBusiness, setModBusiness] = useState(null);
  const [migrationBusiness, setMigrationBusiness] = useState(null);
  const [businessTypeFilter, setBusinessTypeFilter] = useState('all');
  const [migrationStatusFilter, setMigrationStatusFilter] = useState('all');
  const [subscriptionStatusFilter, setSubscriptionStatusFilter] = useState('all');
  
  const [payBusiness, setPayBusiness] = useState(null);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [savingPay, setSavingPay] = useState(false);
  const [payError, setPayError] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payReference, setPayReference] = useState('');
  const [payMethod, setPayMethod] = useState('transferencia');
  const [invoiceCustomerName, setInvoiceCustomerName] = useState('');
  const [invoiceDocumentType, setInvoiceDocumentType] = useState('cedula');
  const [invoiceDocumentNumber, setInvoiceDocumentNumber] = useState('');
  const [invoiceEmail, setInvoiceEmail] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.get('/admin/clients');
      const payload = res?.data ?? res;
      const clientRows = Array.isArray(payload) ? payload : payload?.data || [];
      const businesses = clientRows.flatMap(client => client.businesses || []);
      const statusEntries = await Promise.all(businesses.map(async business => {
        try {
          const response = await adminApi.get(
            `/admin/businesses/${business.id}/migration-status`
          );
          const statusPayload = response?.data ?? response;
          return [business.id, statusPayload?.data ?? statusPayload];
        } catch (statusError) {
          return [business.id, {
            status: 'unavailable',
            error: statusError.response?.data?.message || statusError.message,
          }];
        }
      }));
      const statusByBusiness = new Map(statusEntries);
      setClients(clientRows.map(client => ({
        ...client,
        businesses: (client.businesses || []).map(business => ({
          ...business,
          migrationStatus: statusByBusiness.get(business.id) || { status: 'unavailable' },
        })),
      })));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleRegisterPayment = (business) => {
    setPayBusiness(business);
    setPayModalOpen(true);
    setPayError('');
    setPayNotes('');
    setPayReference('');
    setPayMethod('transferencia');
    setInvoiceCustomerName(business.invoice_customer_name || '');
    setInvoiceDocumentType(business.invoice_document_type || 'cedula');
    setInvoiceDocumentNumber(business.invoice_document_number || '');
    setInvoiceEmail(business.invoice_email || '');
  };

  const closePayModal = () => {
    setPayModalOpen(false);
    setPayBusiness(null);
    setPayError('');
    setPayNotes('');
    setPayReference('');
    setPayMethod('transferencia');
    setInvoiceCustomerName('');
    setInvoiceDocumentType('cedula');
    setInvoiceDocumentNumber('');
    setInvoiceEmail('');
  };

  const handleConfirmPayment = async () => {
    if (savingPay) return;
    setPayError('');

    const amount = Number.parseFloat(payBusiness?.subscription?.total_amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPayError('El monto a pagar no puede ser $0.00.');
      return;
    }

    setSavingPay(true);

    const customerName = invoiceCustomerName.trim();
    const customerEmail = invoiceEmail.trim();
    const documentNumber = invoiceDocumentNumber.trim();
    if (invoiceDocumentType !== 'consumidor_final' && !customerName) {
      setPayError('El nombre o razón social para la factura es obligatorio');
      setSavingPay(false);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      setPayError('Ingrese un correo válido para enviar la factura');
      setSavingPay(false);
      return;
    }
    if (invoiceDocumentType === 'cedula' && !/^\d{10}$/.test(documentNumber)) {
      setPayError('La cédula debe tener 10 dígitos');
      setSavingPay(false);
      return;
    }
    if (invoiceDocumentType === 'ruc' && !/^\d{13}$/.test(documentNumber)) {
      setPayError('El RUC debe tener 13 dígitos');
      setSavingPay(false);
      return;
    }
    if (invoiceDocumentType === 'pasaporte' && (!documentNumber || documentNumber.length > 20)) {
      setPayError('Ingrese un número de pasaporte válido (máximo 20 caracteres)');
      setSavingPay(false);
      return;
    }

    try {
      const subId = payBusiness.subscription?.id;
      if (!subId) {
        throw new Error('No se encontró la suscripción');
      }
      
      const res = await adminApi.post(`/admin/subscriptions/${subId}/mark-paid`, {
        notes: payNotes,
        payment_method: payMethod,
        reference: payMethod === 'transferencia' ? payReference : '',
        invoice_customer_name: invoiceDocumentType === 'consumidor_final' ? 'CONSUMIDOR FINAL' : customerName,
        invoice_document_type: invoiceDocumentType,
        invoice_document_number: invoiceDocumentType === 'consumidor_final' ? '9999999999999' : documentNumber,
        invoice_email: customerEmail,
      });

      closePayModal();
      await loadData();
      const result = res.data || res;
      if (result.invoice_status === 'pendiente') {
        alert.info(
          'Pago registrado. La factura está en proceso de autorización por el SRI y se enviará al correo cuando esté lista.',
          '⏳ Factura en Proceso'
        );
      } else if (result.invoice_error) {
        alert.error(`Pago registrado, pero no se pudo emitir la factura: ${result.invoice_error}`);
      } else {
        await alert.success('Pago registrado y factura emitida correctamente.', 'Pago Registrado');
      }
    } catch (e) {
      const errorMessage = e.response?.data?.message || e.message || 'Error al registrar el pago';
      if (e.response?.data?.data?.payment_recorded) {
        closePayModal();
        await loadData();
        alert.info(
          'Pago registrado. La factura está pendiente de autorización por el SRI y se enviará al correo cuando esté lista.',
          '⏳ Factura en Proceso'
        );
      } else {
        setPayError(errorMessage);
      }
    } finally {
      setSavingPay(false);
    }
  };

  const businessTypeOptions = useMemo(() => {
    const types = new Map();
    clients.forEach(client => (client.businesses || []).forEach(business => {
      const value = String(business.business_type_code || business.business_type_name || '')
        .trim()
        .toLowerCase();
      const label = business.business_type_name || business.business_type_code || '';
      if (value && !types.has(value)) types.set(value, label);
    }));

    return [
      { value: 'all', label: 'Todos los tipos' },
      ...Array.from(types, ([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ];
  }, [clients]);

  const migrationStatusOptions = [
    { value: 'all', label: 'Todos los estados' },
    { value: 'pending', label: 'Pendiente' },
    { value: 'running', label: 'En progreso' },
    { value: 'completed', label: 'Migrado' },
    { value: 'failed', label: 'Error / rollback' },
    { value: 'unavailable', label: 'No disponible' },
  ];

  const subscriptionStatusOptions = useMemo(() => {
    const statusLabels = {
      active: 'Activa',
      pending_activation: 'Pendiente de pago',
      suspended: 'Suspendida',
      none: 'Sin suscripción',
    };
    const statuses = new Set(['none']);
    clients.forEach(client => (client.businesses || []).forEach(business => {
      statuses.add(business.subscription?.status || (business.subscription ? 'unknown' : 'none'));
    }));

    return [
      { value: 'all', label: 'Todas las suscripciones' },
      ...Array.from(statuses, value => ({
        value,
        label: statusLabels[value] || value,
      })).sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ];
  }, [clients]);

  const filteredClients = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const hasBusinessFilters = businessTypeFilter !== 'all'
      || migrationStatusFilter !== 'all'
      || subscriptionStatusFilter !== 'all';
    const clientSearchFields = client => [
      client.full_name,
      client.email,
      client.phone,
      client.document_type,
      client.document_number,
    ];
    const businessSearchFields = business => [
      business.business_name,
      business.business_type_name,
      business.business_type_code,
      business.slug,
    ];

    return clients.flatMap(client => {
      const clientMatchesSearch = !term || clientSearchFields(client)
        .some(value => String(value || '').toLowerCase().includes(term));
      const businesses = client.businesses || [];

      if (!businesses.length) {
        return clientMatchesSearch && !hasBusinessFilters ? [client] : [];
      }

      const matchingBusinesses = businesses.filter(business => {
        const type = String(business.business_type_code || business.business_type_name || '')
          .trim()
          .toLowerCase();
        const migrationStatus = business.migrationStatus?.status || 'unavailable';
        const subscriptionStatus = business.subscription?.status
          || (business.subscription ? 'unknown' : 'none');

        if (businessTypeFilter !== 'all' && type !== businessTypeFilter) return false;
        if (migrationStatusFilter === 'failed'
          ? !['failed', 'rolled_back'].includes(migrationStatus)
          : migrationStatusFilter !== 'all' && migrationStatus !== migrationStatusFilter) {
          return false;
        }
        if (subscriptionStatusFilter !== 'all'
          && subscriptionStatus !== subscriptionStatusFilter) return false;

        return !term || clientMatchesSearch || businessSearchFields(business)
          .some(value => String(value || '').toLowerCase().includes(term));
      });

      return matchingBusinesses.length
        ? [{ ...client, businesses: matchingBusinesses }]
        : [];
    });
  }, [
    clients,
    searchTerm,
    businessTypeFilter,
    migrationStatusFilter,
    subscriptionStatusFilter,
  ]);
  const filteredBusinessCount = filteredClients.reduce(
    (count, client) => count + (client.businesses?.length || 0),
    0
  );
  const hasActiveFilters = Boolean(searchTerm.trim())
    || businessTypeFilter !== 'all'
    || migrationStatusFilter !== 'all'
    || subscriptionStatusFilter !== 'all';
  const clearFilters = () => {
    setSearchTerm('');
    setBusinessTypeFilter('all');
    setMigrationStatusFilter('all');
    setSubscriptionStatusFilter('all');
  };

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
      title="Gestión de clientes"
      subtitle="Administra clientes, empresas y suscripciones"
      theme="admin"
      loading={loading}
      error={error}
      onRetry={loadData}
      headerAction={refreshButton}
    >
      {error && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      <div className="clients-container admin-clients-compact">
        <div className="clients-toolbar-wrapper">
          <div className="clients-toolbar compact-page-toolbar reports-products-style-toolbar admin-clients-toolbar">
            <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control">
              <span className="filter-toolbar-control-label">Buscar clientes y empresas</span>
              <Input
                type="text"
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Nombre, empresa, correo, tipo o slug..."
                size="sm"
                icon={<FiSearch size={15} />}
                clearable
                className="compact-page-search"
                aria-label="Buscar clientes, empresas, correo, teléfono, documento, tipo o slug"
              />
            </div>
            <span className="filter-toolbar-intro">Filtrar por:</span>
            <div className="filter-toolbar-control reports-products-style-filter-control">
              <span className="filter-toolbar-control-label">Tipo</span>
              <CustomCombobox
                forceDropup={false}
                options={businessTypeOptions}
                value={businessTypeFilter}
                onChange={setBusinessTypeFilter}
                placeholder="Todos los tipos"
                ariaLabel="Tipo de empresa"
                filterable={false}
                size="sm"
                className="compact-page-filter"
              />
            </div>
            <div className="filter-toolbar-control reports-products-style-filter-control">
              <span className="filter-toolbar-control-label">Migración</span>
              <CustomCombobox
                forceDropup={false}
                options={migrationStatusOptions}
                value={migrationStatusFilter}
                onChange={setMigrationStatusFilter}
                placeholder="Todos los estados"
                ariaLabel="Estado de migración"
                filterable={false}
                size="sm"
                className="compact-page-filter"
              />
            </div>
            <div className="filter-toolbar-control reports-products-style-filter-control">
              <span className="filter-toolbar-control-label">Suscripción</span>
              <CustomCombobox
                forceDropup={false}
                options={subscriptionStatusOptions}
                value={subscriptionStatusFilter}
                onChange={setSubscriptionStatusFilter}
                placeholder="Todas las suscripciones"
                ariaLabel="Estado de suscripción"
                filterable={false}
                size="sm"
                className="compact-page-filter"
              />
            </div>
            <div className="clients-toolbar-meta">
              {hasActiveFilters && (
                <IconTextButton variant="" size="sm" onClick={clearFilters}>
                  Limpiar
                </IconTextButton>
              )}
              <span className="clients-total-count">
                {filteredClients.length} {filteredClients.length === 1 ? 'cliente' : 'clientes'}
                {' · '}{filteredBusinessCount} {filteredBusinessCount === 1 ? 'empresa' : 'empresas'}
              </span>
            </div>
          </div>
        </div>

        <div className="clients-accordion-list">
          {loading ? (
            <div className="clients-loading">Cargando clientes...</div>
          ) : filteredClients.length === 0 ? (
            <div className="clients-empty">
              <FiUser size={48} />
              <p>No hay clientes registrados</p>
              <span>Los clientes aparecerán aquí cuando se registren</span>
            </div>
          ) : (
            filteredClients.map(client => (
              <ClientAccordion
                key={client.id}
                client={client}
                onEditClient={setEditClient}
                onEditBusiness={setEditBusiness}
                onModBusiness={setModBusiness}
                onSubBusiness={setSubBusiness}
                onRegisterPayment={handleRegisterPayment}
                onMigrateBusiness={setMigrationBusiness}
              />
            ))
          )}
        </div>
      </div>

      {editClient && (
        <EditClientModal
          client={editClient}
          onClose={() => setEditClient(null)}
          onSaved={loadData}
        />
      )}
      {editBusiness && (
        <EditBusinessModal
          business={editBusiness}
          onClose={() => setEditBusiness(null)}
          onSaved={loadData}
        />
      )}
      {subBusiness && (
        <SubscriptionModal
          business={subBusiness}
          existingSubscription={subBusiness.existingSubscription}
          onClose={() => setSubBusiness(null)}
          onSaved={loadData}
        />
      )}
      {modBusiness && (
        <BusinessModulesModal
          business={modBusiness}
          onClose={() => setModBusiness(null)}
          onSaved={loadData}
        />
      )}
      {migrationBusiness && (
        <BusinessMigrationModal
          business={migrationBusiness}
          onClose={() => setMigrationBusiness(null)}
          onFinished={loadData}
        />
      )}

      {/* Modal de registro de pago */}
      {payModalOpen && payBusiness && (
        <Modal
          closeOnOverlayClick={false}
          isOpen={true}
          onClose={closePayModal}
          title="Registrar Pago"
          size="sm"
          className="clients-pay-modal"
          footer={
            <>
              {payError && (
                <div className="modal-error-text">
                  <FiAlertCircle size={16} /> {payError}
                </div>
              )}
              <ButtonGroup>
                <IconTextButton
                  variant=""
                  size="md"
                  onClick={closePayModal}
                  disabled={savingPay}
                >
                  Cancelar
                </IconTextButton>
                <IconTextButton
                  variant="success"
                  size="md"
                  icon={<FiCheck size={14} />}
                  onClick={handleConfirmPayment}
                  disabled={savingPay}
                  loading={savingPay}
                >
                  {savingPay ? 'Registrando...' : 'Confirmar Pago'}
                </IconTextButton>
              </ButtonGroup>
            </>
          }
        >
          <div className="clients-pay-body">
            <p className="clients-pay-business">
              <strong>{payBusiness.business_name}</strong>
            </p>
            
            <div className="clients-pay-info">
              <div className="clients-pay-amount">
                <span className="clients-pay-label">Monto a pagar</span>
                <span className="clients-pay-value">
                  ${parseFloat(payBusiness.subscription?.total_amount || 0).toFixed(2)}
                </span>
              </div>
              <div className="clients-pay-due">
                <span className="clients-pay-label">Vencimiento</span>
                <span className="clients-pay-value">
                  {payBusiness.subscription?.next_billing_at 
                    ? new Date(payBusiness.subscription.next_billing_at).toLocaleDateString('es-EC', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric'
                      })
                    : '—'}
                </span>
              </div>
            </div>

            <div className="clients-pay-field">
              <label htmlFor="pay-method">Método de Pago</label>
              <select
                id="pay-method"
                value={payMethod}
                onChange={(e) => {
                  setPayMethod(e.target.value);
                  if (e.target.value !== 'transferencia') {
                    setPayReference('');
                  }
                }}
                className="clients-pay-select"
              >
                <option value="transferencia">Transferencia Bancaria</option>
                <option value="efectivo">Efectivo</option>
                <option value="tarjeta">Tarjeta de Crédito/Débito</option>
                <option value="otros">Otros</option>
              </select>
            </div>

            <div className="clients-pay-field">
              <label htmlFor="invoice-customer-name">Nombre o razón social</label>
              <input
                id="invoice-customer-name"
                type="text"
                value={invoiceCustomerName}
                onChange={(e) => setInvoiceCustomerName(e.target.value)}
                className="clients-pay-input"
              />
            </div>

            <div className="clients-pay-field">
              <label htmlFor="invoice-document-type">Tipo de identificación</label>
              <select
                id="invoice-document-type"
                value={invoiceDocumentType}
                onChange={(e) => {
                  const value = e.target.value;
                  setInvoiceDocumentType(value);
                  if (value === 'consumidor_final') {
                    setInvoiceCustomerName('CONSUMIDOR FINAL');
                    setInvoiceDocumentNumber('9999999999999');
                  } else {
                    if (invoiceDocumentType === 'consumidor_final') {
                      setInvoiceCustomerName(payBusiness?.invoice_customer_name || '');
                    }
                    setInvoiceDocumentNumber('');
                  }
                }}
                className="clients-pay-select"
              >
                <option value="cedula">Cédula</option>
                <option value="ruc">RUC</option>
                <option value="pasaporte">Pasaporte</option>
                <option value="consumidor_final">Consumidor final</option>
              </select>
            </div>

            {invoiceDocumentType !== 'consumidor_final' && (
              <div className="clients-pay-field">
                <label htmlFor="invoice-document-number">Número de identificación</label>
                <input
                  id="invoice-document-number"
                  type="text"
                  value={invoiceDocumentNumber}
                  onChange={(e) => setInvoiceDocumentNumber(e.target.value)}
                  maxLength={invoiceDocumentType === 'ruc' ? 13 : invoiceDocumentType === 'cedula' ? 10 : 20}
                  className="clients-pay-input"
                />
              </div>
            )}

            <div className="clients-pay-field">
              <label htmlFor="invoice-email">Correo para enviar la factura</label>
              <input
                id="invoice-email"
                type="email"
                value={invoiceEmail}
                onChange={(e) => setInvoiceEmail(e.target.value)}
                className="clients-pay-input"
              />
            </div>

            {payMethod === 'transferencia' && (
              <div className="clients-pay-field">
                <label htmlFor="pay-reference">Referencia / Comprobante (opcional)</label>
                <input
                  id="pay-reference"
                  type="text"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  placeholder="Número de transferencia, comprobante, etc."
                  className="clients-pay-input"
                />
              </div>
            )}

            <div className="clients-pay-field">
              <label htmlFor="pay-notes">Notas (opcional)</label>
              <textarea
                id="pay-notes"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Notas adicionales..."
                className="clients-pay-textarea"
                rows={2}
              />
            </div>

            <p className="clients-pay-hint">
              Al confirmar se registrará el pago, se activará la suscripción y se emitirá la factura electrónica al correo indicado.
            </p>
          </div>
        </Modal>
      )}
    </PageTemplate>
  );
}