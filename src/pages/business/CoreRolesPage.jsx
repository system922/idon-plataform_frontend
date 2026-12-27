import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from 'react-router-dom';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import { useSession } from '../../context/SessionContext';
import { useAudit } from '../../Helper/useAudit';
import {
  FiPlus, FiSearch,
  FiEdit2, FiTrash2, FiRefreshCw, FiX, FiAlertCircle
} from "react-icons/fi";
import PageTemplate from '../../components/PageTemplate';
import { fetchWithAuth, getOwnerBusinessHeaders } from '../../config/api';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import TableSkeleton from '../../components/General/TableSkeleton';
import CustomCombobox from '../../components/General/CustomCombobox';
import RolePermissionsEditor, {
  RolePermissionsSummary,
} from '../../components/General/RolePermissionsEditor';
import '../../styles/General/Components/FilterToolbarLabels.css';
import '../../styles/General/Pages/AdminRolesPage.css';
import {
  normalizePermissionsForModules,
} from '../../utils/permissions';

// ─── Helper para obtener nombres de módulos y funcionalidades ──────────
function getPermissionNames(permissions, modules) {
  if (!permissions || !modules) return [];

  return normalizePermissionsForModules(permissions, modules).map(permission => {
    const module = modules.find(item => String(item.id) === permission.modulo);
    return {
      modulo: module?.name || 'Módulo no disponible',
      features: permission.features.map(featurePermission =>
        module?.features?.find(feature => String(feature.id) === featurePermission.id)?.name ||
        'Funcionalidad no disponible'
      ),
    };
  });
}

// ─── Modal de roles ─────────────────────────────────────────────────────
function RoleModal({ role, onClose, onSave, saving, modules, compact = false }) {
  const [form, setForm] = useState({
    name:        role?.name        ?? '',
    description: role?.description ?? '',
    permissions: normalizePermissionsForModules(role?.permissions, modules),
  });
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('❌ El nombre del rol es requerido');
      return;
    }
    onSave(form);
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={role ? 'Editar rol' : 'Nuevo rol'}
      size="lg"
      className={compact ? 'roles-modal owner-role-modal' : ''}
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
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="md"
              icon={<FiPlus size={14} />}
              onClick={handleSubmit}
              disabled={saving || !form.name}
              loading={saving}
            >
              {saving ? 'Guardando...' : role ? 'Guardar cambios' : 'Crear rol'}
            </IconTextButton>
          </ButtonGroup>
        </>
      }
    >
      <form onSubmit={handleSubmit} className={compact ? 'roles-form' : ''}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="role-modal-basic-fields">
            <div className="form-group">
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
                Nombre del rol *
              </label>
              <Input
                type="text"
                value={form.name}
                onChange={(value) => setForm(f => ({ ...f, name: value }))}
                placeholder="Ej: Administrador, Mesero, Cajero"
                size="md"
                autoFocus
                required
              />
            </div>
            <div className="form-group">
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: 'var(--text-secondary)' }}>
                Descripción
              </label>
              <Input
                type="text"
                value={form.description}
                onChange={(value) => setForm(f => ({ ...f, description: value }))}
                placeholder="Descripción del rol (opcional)"
                size="md"
              />
            </div>
          </div>

          <RolePermissionsEditor
            modules={modules}
            permissions={form.permissions}
            onChange={permissions => {
              setForm(current => ({ ...current, permissions }));
              setError('');
            }}
          />
        </div>
      </form>
    </Modal>
  );
}

// ─── Página principal ──────────────────────────────────────────────────────

export default function RolesPage() {
  const { user, loading: sessionLoading } = useSession();
  const [searchParams] = useSearchParams();
  const selectedBusinessId = searchParams.get('businessId') || '';
  const isOwner = user?.isOwner === true ||
    user?.is_owner === true ||
    user?.userType === 'owner' ||
    user?.roleCode === 'owner';
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  
  const { logInsert, logUpdate, logDelete } = useAudit();
  
  const [roles, setRoles] = useState([]);
  const [rolesBusinessId, setRolesBusinessId] = useState(null);
  const [modules, setModules] = useState([]);
  const [modulesBusinessId, setModulesBusinessId] = useState(null);
  const [modulesLoading, setModulesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedModule, setSelectedModule] = useState('');
  const [ownerBusinesses, setOwnerBusinesses] = useState([]);
  const [ownerBusinessesLoaded, setOwnerBusinessesLoaded] = useState(false);
  const rolesRequestRef = useRef(0);
  const moduleFilterOptions = [
    { value: '', label: 'Todos los módulos' },
    ...modules.map(module => ({
      value: String(module.id),
      label: module.name,
    })),
  ];
  const hasOwnerRoleFilters = Boolean(searchTerm.trim() || selectedModule);

  const getBusinessId = useCallback(() => {
    if (isOwner) return selectedBusinessId || null;
    return user?.businessId || null;
  }, [isOwner, selectedBusinessId, user]);

  const activeBusiness = ownerBusinesses.find(
    business => String(business.id) === String(selectedBusinessId)
  );

  useEffect(() => {
    setSearchTerm('');
    setSelectedModule('');
  }, [selectedBusinessId]);

  useEffect(() => {
    if (sessionLoading) return undefined;
    if (!isOwner) {
      setOwnerBusinessesLoaded(true);
      return undefined;
    }

    let active = true;
    setOwnerBusinessesLoaded(false);

    const loadOwnerBusinesses = async () => {
      try {
        const response = await fetchWithAuth('/owner/tree');
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.data)) {
          throw new Error(data.message || data.error || 'No se pudieron cargar tus empresas');
        }
        if (active) setOwnerBusinesses(data.data);
      } catch (loadError) {
        if (active) setError(loadError.message || 'No se pudieron cargar tus empresas');
      } finally {
        if (active) setOwnerBusinessesLoaded(true);
      }
    };

    loadOwnerBusinesses();
    return () => { active = false; };
  }, [isOwner, sessionLoading]);

  useEffect(() => {
    if (sessionLoading) return undefined;
    const businessId = getBusinessId();
    let active = true;
    setModules([]);
    setModulesBusinessId(null);
    setModulesLoading(Boolean(businessId));
    if (!businessId) {
      setModulesBusinessId('');
      setModulesLoading(false);
      return undefined;
    }

    const loadModules = async () => {
      try {
        const response = await fetchWithAuth('/navigation/business/modules-features', {
          headers: isOwner
            ? getOwnerBusinessHeaders(businessId)
            : { 'x-business-id': businessId }
        });

        const data = await response.json();
        if (!response.ok || data?.success === false) {
          throw new Error(data.message || data.error || 'No se pudieron cargar los módulos de la empresa');
        }

        const formattedModules = Array.isArray(data?.data)
          ? data.data.map(module => ({
            ...module,
            id: String(module.id),
            features: (module.features || []).map(feature => ({
              ...feature,
              id: String(feature.id),
            })),
          }))
          : [];
        if (active) setModules(formattedModules);
      } catch (err) {
        console.error('Error cargando módulos:', err);
        if (active) {
          setModules([]);
          setError(err.message || 'No se pudieron cargar los módulos de la empresa');
        }
      } finally {
        if (active) {
          setModulesBusinessId(String(businessId));
          setModulesLoading(false);
        }
      }
    };

    loadModules();
    return () => { active = false; };
  }, [getBusinessId, isOwner, sessionLoading]);

  const loadRoles = useCallback(async () => {
    if (sessionLoading) return;
    const requestId = ++rolesRequestRef.current;
    setLoading(true);
    setError('');
    setRoles([]);
    setRolesBusinessId(null);
    try {
      const businessId = getBusinessId();
      if (isOwner && !businessId) {
        setRolesBusinessId('');
        return;
      }
      const res = await fetchWithAuth('/core/roles', {
        headers: isOwner ? getOwnerBusinessHeaders(businessId) : {}
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'No se pudieron cargar los roles');
      }
      if (requestId !== rolesRequestRef.current) return;
      setRoles(Array.isArray(data.roles) ? data.roles : []);
      setRolesBusinessId(String(businessId || ''));
    } catch (err) {
      if (requestId !== rolesRequestRef.current) return;
      setError(err.message || 'Error al cargar los roles');
      setRoles([]);
      setRolesBusinessId(String(getBusinessId() || ''));
    } finally {
      if (requestId === rolesRequestRef.current) setLoading(false);
    }
  }, [getBusinessId, isOwner, sessionLoading]);

  useEffect(() => { loadRoles(); }, [loadRoles]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadRoles();
    setRefreshing(false);
  };

  // ─── GUARDAR (CREAR o MODIFICAR) con auditoría ──────────────────────────
  const handleSave = async (form) => {
    setSaving(true);
    setError('');
    try {
      const { name, description, permissions } = form;
      const isEdit = !!editingRole;
      const requestOptions = {
        headers: isOwner ? getOwnerBusinessHeaders(getBusinessId()) : {}
      };

      // Si es edición, obtener el rol actual antes de modificar
      let oldRole = null;
      if (isEdit) {
        const oldRes = await fetchWithAuth(`/core/roles/${editingRole.id}`, requestOptions);
        if (oldRes.ok) {
          oldRole = await oldRes.json();
          // Si la respuesta viene como { role: {...} }, extraer el objeto role
          if (oldRole?.role) {
            oldRole = oldRole.role;
          }
        }
      }

      const res = await fetchWithAuth(
        isEdit ? `/core/roles/${editingRole.id}` : '/core/roles',
        {
          ...requestOptions,
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({ name, description, permissions })
        }
      );
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error ?? data.message ?? 'Error al guardar rol');

      // ─── OBTENER NOMBRES DE MÓDULOS Y FUNCIONALIDADES ───
      const oldPermissionsNames = oldRole?.permissions ? getPermissionNames(oldRole.permissions, modules) : [];
      const newPermissionsNames = data.permissions || permissions ? getPermissionNames(data.permissions || permissions, modules) : [];

      // ─── AUDITORÍA ───
      if (isEdit && oldRole) {
        const oldData = {
          id: null,
          name: oldRole.name || '',
          description: oldRole.description || '',
          permissions: oldPermissionsNames,  // ← Nombres en lugar de IDs
          permissions_raw: oldRole.permissions || []  // ← También guardar raw para referencia
        };

        const newData = {
          id: null,
          name: data.name || name || '',
          description: data.description || description || '',
          permissions: newPermissionsNames,  // ← Nombres en lugar de IDs
          permissions_raw: data.permissions || permissions || []  // ← También guardar raw
        };

        await logUpdate(
          'roles',
          oldData,
          newData,
          `Rol actualizado: ${newData.name}`,
          requestOptions
        );

        setSaving(false);
        await alert.success(
          `Rol "${name}" actualizado correctamente`,
          'Rol Actualizado'
        );
        
      } else {
        const newData = {
          id: null,
          name: data.name || name || '',
          description: data.description || description || '',
          permissions: newPermissionsNames,  // ← Nombres en lugar de IDs
          permissions_raw: data.permissions || permissions || []  // ← También guardar raw
        };

        await logInsert(
          'roles',
          newData,
          `Rol creado: ${newData.name}`,
          requestOptions
        );

        setSaving(false);
        await alert.success(
          `Rol "${name}" creado correctamente`,
          'Rol Creado'
        );
      }

      setShowModal(false);
      setEditingRole(null);
      loadRoles();
      
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // ─── ELIMINAR con auditoría ──────────────────────────────────────────────
  const handleDelete = async (role) => {
    if (!await showConfirm({
      title: 'Confirmar eliminación',
      message: `¿Eliminar permanentemente el rol "${role.name}"? Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;

    setSaving(true);
    try {
      // ─── OBTENER NOMBRES DE MÓDULOS Y FUNCIONALIDADES ───
      const permissionsNames = role.permissions ? getPermissionNames(role.permissions, modules) : [];

      const deleteData = {
        id: null,
        name: role.name || '',
        description: role.description || '',
        permissions: permissionsNames,  // ← Nombres en lugar de IDs
        permissions_raw: role.permissions || []  // ← También guardar raw
      };

      await logDelete(
        'roles',
        deleteData,
        `Rol eliminado: ${role.name}`,
        { headers: isOwner ? getOwnerBusinessHeaders(getBusinessId()) : {} }
      );

      const res = await fetchWithAuth(`/core/roles/${role.id}`, {
        headers: isOwner ? getOwnerBusinessHeaders(getBusinessId()) : {},
        method: 'DELETE'
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error ?? 'Error al eliminar rol');

      setSaving(false);
      await alert.success(
        `Rol "${role.name}" eliminado correctamente`,
        'Rol Eliminado'
      );
      
      loadRoles();
    } catch (e) {
      setError(e.message);
      await alert.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const openCreate = () => { setEditingRole(null); setError(''); setShowModal(true); };
  const openEdit = role => { setEditingRole(role); setError(''); setShowModal(true); };
  const closeModal = () => { setShowModal(false); setEditingRole(null); setError(''); };

  // ── Datos filtrados ──────────────────────────────────────────────────────
  const filteredRoles = useMemo(() => {
    let result = roles;
    
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(r => {
        const nameMatch = r.name?.toLowerCase().includes(term) || false;
        const descMatch = r.description?.toLowerCase().includes(term) || false;
        const moduleMatch = (r.permissions || []).some(p => {
          const mod = modules.find(m =>
            String(m.id) === String(p.modulo) || m.code === p.modulo
          );
          return mod?.name?.toLowerCase().includes(term) || false;
        });
        return nameMatch || descMatch || moduleMatch;
      });
    }
    
    if (selectedModule) {
      result = result.filter(r =>
        (r.permissions || []).some(p =>
          String(p.modulo) === String(selectedModule)
        )
      );
    }
    
    return result;
  }, [roles, searchTerm, selectedModule, modules]);

  // ── Columnas de la tabla ────────────────────────────────────────────────
  const columns = [
    {
      accessor: 'name',
      label: 'Nombre',
      render: (item) => (
        <div>
          <strong>{item.name}</strong>
          {item.description && (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{item.description}</div>
          )}
        </div>
      ),
    },
    {
      accessor: 'permissions',
      label: 'PERMISOS / MÓDULOS',
      render: item => (
        <RolePermissionsSummary permissions={item.permissions} modules={modules} />
      ),
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <ButtonGroup>
          <IconTextButton
            variant="blue"
            size="sm"
            inline={true}
            icon={<FiEdit2 size={14} />}
            onClick={() => openEdit(item)}
            tooltip="Editar rol"
          >
            Editar
          </IconTextButton>
          <IconTextButton
            variant="danger"
            size="sm"
            inline={true}
            icon={<FiTrash2 size={14} />}
            onClick={() => handleDelete(item)}
            tooltip="Eliminar rol"
          >
            Eliminar
          </IconTextButton>
        </ButtonGroup>
      ),
    },
  ];

  // ── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = (
    <div className={`users-toolbar${isOwner ? ' owner-roles-toolbar' : ''}`}>
      {isOwner && (
        <>
          <div className="filter-toolbar-control owner-roles-search-control">
            <span className="filter-toolbar-control-label">Buscar roles</span>
            <Input
              type="text"
              value={searchTerm}
              onChange={setSearchTerm}
              size="sm"
              icon={<FiSearch size={16} />}
              clearable
              className="owner-roles-search-input"
              aria-label="Buscar roles por nombre, descripción o módulo"
              placeholder="Buscar por nombre o descripción"
            />
          </div>
          <span className="filter-toolbar-intro">Filtrar por:</span>
          <div className="filter-toolbar-control owner-roles-filter-control">
            <span className="filter-toolbar-control-label">Módulo</span>
            <CustomCombobox
              options={moduleFilterOptions}
              value={selectedModule}
              onChange={setSelectedModule}
              placeholder="Todos los módulos"
              ariaLabel="Filtrar roles por módulo"
              filterable={moduleFilterOptions.length > 6}
              size="sm"
              className="owner-roles-filter-combobox"
            />
          </div>
          {hasOwnerRoleFilters && (
            <IconTextButton
              variant=""
              size="sm"
              icon={<FiX size={14} />}
              onClick={() => {
                setSearchTerm('');
                setSelectedModule('');
              }}
              className="owner-roles-clear-filters"
            >
              Limpiar filtros
            </IconTextButton>
          )}
        </>
      )}
      <ButtonGroup className={isOwner ? 'owner-roles-toolbar-actions' : undefined}>
        <IconTextButton
          variant="success"
          size={isOwner ? 'sm' : 'md'}
          icon={<FiPlus size={13} />}
          onClick={openCreate}
          disabled={!!saving || (isOwner && !selectedBusinessId)}
          loading={!!saving}
        >
          Nuevo rol
        </IconTextButton>
      </ButtonGroup>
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

  const [itemsPerPage, setItemsPerPage] = useState(10);
  const currentBusinessId = String(getBusinessId() || '');
  const rolesReady = rolesBusinessId !== null &&
    String(rolesBusinessId) === currentBusinessId;
  const modulesReady = modulesBusinessId !== null &&
    String(modulesBusinessId) === currentBusinessId;
  const pageLoading = sessionLoading ||
    loading ||
    modulesLoading ||
    (isOwner && !ownerBusinessesLoaded) ||
    !rolesReady ||
    !modulesReady;

  if (pageLoading) {
    return (
      <PageTemplate
        title="Roles y permisos"
        subtitle={isOwner
          ? activeBusiness
            ? `Roles y permisos de ${activeBusiness.name}`
            : 'Selecciona una empresa para administrar sus roles y permisos'
          : 'Define a qué módulos y funcionalidades puede acceder cada usuario'}
        theme="business"
        className="compact-page-template"
        loading={false}
        headerAction={refreshButton}
      >
        <TableSkeleton 
          rows={5}
          columns={3}
          title="Roles de la empresa"
          subtitle="Cargando roles..."
          columnWidths={['2fr', '3fr', '1.2fr']}
          toolbarWidth={140}
          showSearch={true}
        />
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Roles y permisos"
      subtitle={isOwner
        ? activeBusiness
          ? `Roles y permisos de ${activeBusiness.name}`
          : 'Selecciona una empresa para administrar sus roles y permisos'
        : 'Define a qué módulos y funcionalidades puede acceder cada usuario'}
      theme="business"
      className="compact-page-template"
      loading={loading}
      headerAction={refreshButton}
    >
      {error && (
        <div className="alert alert-error" style={{ padding: '12px 16px', background: 'var(--danger-bg)', color: 'var(--danger)', borderRadius: 'var(--radius-standard)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      <Table
        className={isOwner ? 'owner-roles-table' : ''}
        data={filteredRoles}
        columns={columns}
        keyField="id"
        title={activeBusiness ? `Roles de ${activeBusiness.name}` : 'Roles de la empresa'}
        subtitle={isOwner && !selectedBusinessId
          ? 'Selecciona una empresa para ver sus roles'
          : `${filteredRoles.length} ${filteredRoles.length === 1 ? 'rol' : 'roles'} registrados`}
        toolbar={toolbar}
        searchable={!isOwner}
        searchPlaceholder="Ej: Cajero/a..."
        searchFields={['name', 'description']}
        pagination={true}
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 15]}
        onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
        loading={loading}
        emptyMessage={
          isOwner && !selectedBusinessId
            ? 'Selecciona una empresa para consultar sus roles'
            :
          searchTerm || selectedModule
            ? 'No hay roles que coincidan con los filtros aplicados'
            : 'No hay roles registrados'
        }
        striped={true}
        hoverable={true}
        bordered={false}
        compact={false}
      />

      {showModal && (
        <RoleModal
          role={editingRole}
          modules={modules}
          compact={isOwner}
          onClose={closeModal}
          onSave={handleSave}
          saving={saving}
        />
      )}
    </PageTemplate>
  );
}