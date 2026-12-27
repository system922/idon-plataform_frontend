import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import PageTemplate from '../../components/PageTemplate';
import { useConfirm, useAlert } from '../../context/ConfirmContext';
import Table from '../../components/General/Table';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import {
  FiPlus, FiEdit2, FiTrash2, FiCheck, FiRefreshCw,
  FiAlertCircle, FiSearch,
} from 'react-icons/fi';
import { adminApi } from '../../config/api';
import RolePermissionsEditor, {
  RolePermissionsSummary,
} from '../../components/General/RolePermissionsEditor';
import {
  normalizePermissionsForModules,
} from '../../utils/permissions';
import '../../styles/General/Components/FilterToolbarLabels.css';

const parsePerms = (raw, modules) => normalizePermissionsForModules(raw, modules);

function PermsSummary({ permissions, modules }) {
  return <RolePermissionsSummary permissions={permissions} modules={modules} />;
}

function BusinessSelector({ businesses, selectedBiz, onSelect, loading }) {
  const options = [
    { value: '', label: 'Seleccionar Empresa' },
    ...businesses.map(b => ({
      value: String(b.id),
      label: `${b.name} (${b.type || 'Sin tipo'})`
    }))
  ];

  return (
    <div className="filter-toolbar-control reports-products-style-filter-control roles-business-filter-control">
      <span className="filter-toolbar-control-label">Empresa</span>
      {loading ? (
        <span className="roles-selector-loading">Cargando empresas...</span>
      ) : (
        <CustomCombobox
          forceDropup={false}
          options={options}
          value={selectedBiz ? String(selectedBiz.id) : ''}
          onChange={(value) => {
            const biz = businesses.find(b => String(b.id) === value);
            onSelect(biz || null);
          }}
          placeholder="Seleccionar Empresa"
          ariaLabel="Seleccionar empresa para consultar sus roles"
          filterable={true}
          size="sm"
          className="compact-page-filter roles-selector"
        />
      )}
    </div>
  );
}

export default function Roles() {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [businesses, setBusinesses] = useState([]);
  const [selectedBiz, setSelectedBiz] = useState(null);
  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [loadingBiz, setLoadingBiz] = useState(true);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const rolesRequestId = useRef(0);

  useEffect(() => {
    adminApi.get('/admin/businesses')
      .then(r => setBusinesses(r.data || []))
      .catch(() => setBusinesses([]))
      .finally(() => setLoadingBiz(false));
  }, []);

  const loadRoles = useCallback(async () => {
    const requestId = ++rolesRequestId.current;
    if (!selectedBiz) {
      setRoles([]);
      setModules([]);
      setLoadingRoles(false);
      return;
    }
    setLoadingRoles(true);
    setError(null);
    try {
      const r = await adminApi.get(`/admin/tenant-roles?businessId=${selectedBiz.id}`);
      if (requestId !== rolesRequestId.current) return;
      setRoles(r.roles || []);
      setModules(r.modules || []);
    } catch (e) {
      if (requestId === rolesRequestId.current) setError(e.message);
    } finally {
      if (requestId === rolesRequestId.current) setLoadingRoles(false);
    }
  }, [selectedBiz]);

  useEffect(() => { loadRoles(); }, [loadRoles]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadRoles();
    setRefreshing(false);
  };

  const handleDelete = async (id, name) => {
    if (!await showConfirm({
      title: 'Eliminar rol',
      message: `¿Eliminar el rol "${name}"? Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;
    try {
      await adminApi.delete(`/admin/tenant-roles/${id}?businessId=${selectedBiz.id}`);
      await loadRoles();
      await alert.success('Rol eliminado correctamente', 'Rol Eliminado');
    } catch (e) {
      alert.error('Error: ' + e.message);
    }
  };

  const filteredRoles = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return roles;
    return roles.filter(r =>
      r.name?.toLowerCase().includes(term) ||
      r.description?.toLowerCase().includes(term)
    );
  }, [roles, searchTerm]);

  const hasActiveFilters = Boolean(searchTerm.trim()) || Boolean(selectedBiz);
  const clearFilters = () => {
    setSearchTerm('');
    setSelectedBiz(null);
    setRoles([]);
    setModules([]);
  };

  const columns = [
    {
      accessor: 'name',
      label: 'Nombre',
      render: (item) => (
        <strong className="roles-name">{item.name}</strong>
      ),
    },
    {
      accessor: 'description',
      label: 'Descripción',
      render: (item) => (
        <span className="roles-description">{item.description || '—'}</span>
      ),
    },
    {
      accessor: 'permissions',
      label: 'PERMISOS / MÓDULOS',
      render: (item) => (
        <PermsSummary permissions={item.permissions} modules={modules} />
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
            icon={<FiEdit2 size={13} />}
            onClick={() => setModal(item)}
          >
            Editar
          </IconTextButton>
          <IconTextButton
            variant="danger"
            size="sm"
            inline={true}
            icon={<FiTrash2 size={13} />}
            onClick={() => handleDelete(item.id, item.name)}
          >
            Eliminar
          </IconTextButton>
        </ButtonGroup>
      ),
    },
  ];

  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar roles-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control roles-search-control">
        <span className="filter-toolbar-control-label">Buscar roles</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Nombre o descripción..."
          size="sm"
          icon={<FiSearch size={15} />}
          clearable
          className="compact-page-search"
          aria-label="Buscar roles por nombre o descripción"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <BusinessSelector
        businesses={businesses}
        selectedBiz={selectedBiz}
        onSelect={(biz) => {
          setSelectedBiz(biz);
          setRoles([]);
          setModules([]);
          setSearchTerm('');
        }}
        loading={loadingBiz}
      />
      <div className="roles-toolbar-actions">
        {hasActiveFilters && (
          <IconTextButton variant="" size="sm" onClick={clearFilters}>
            Limpiar
          </IconTextButton>
        )}
        <span className="roles-toolbar-count">
          {filteredRoles.length} {filteredRoles.length === 1 ? 'rol' : 'roles'}
        </span>
        <IconTextButton
          variant="success"
          size="sm"
          icon={<FiPlus size={13} />}
          onClick={() => setModal('new')}
          disabled={!selectedBiz}
        >
          Nuevo rol
        </IconTextButton>
      </div>
    </div>
  );

  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing || !selectedBiz}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  return (
    <PageTemplate
      title="Roles de empresa"
      subtitle="Gestiona los roles y permisos de módulos dentro del esquema de cada empresa"
      theme="admin"
      loading={loadingBiz}
      error={error}
      onRetry={loadRoles}
      headerAction={refreshButton}
    >
      {error && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      <Table
        data={filteredRoles}
        columns={columns}
        keyField="id"
        className="compact-page-table roles-page-table"
        title="Roles de la empresa"
        subtitle={selectedBiz
          ? `${filteredRoles.length} ${filteredRoles.length === 1 ? 'rol' : 'roles'} encontrados • ${selectedBiz.name}`
          : 'Selecciona una empresa para consultar sus roles'}
        toolbar={toolbar}
        searchable={false}
        pagination={true}
        itemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50, 100]}
        loading={loadingRoles}
        emptyMessage={
          !selectedBiz
            ? 'Selecciona una empresa en los filtros para ver sus roles'
            : searchTerm.trim()
              ? 'No hay roles que coincidan con la búsqueda'
              : 'Esta empresa aún no tiene roles definidos'
        }
        striped={true}
        hoverable={true}
        bordered={false}
        compact
      />

      {modal && selectedBiz && (
        <RolModal
          item={modal === 'new' ? null : modal}
          modules={modules}
          businessId={selectedBiz.id}
          onClose={() => setModal(null)}
          onSaved={loadRoles}
        />
      )}
    </PageTemplate>
  );
}

function RolModal({ item, modules, businessId, onClose, onSaved }) {
  const alert = useAlert();
  const [form, setForm] = useState({
    name: item?.name || '',
    description: item?.description || '',
    permissions: parsePerms(item?.permissions, modules),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name) {
      setError('❌ El nombre del rol es requerido');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = { businessId, ...form };
      if (item) {
        await adminApi.put(`/admin/tenant-roles/${item.id}`, payload);
        setSaving(false);
        await alert.success('Rol actualizado correctamente', 'Rol Actualizado');
      } else {
        await adminApi.post('/admin/tenant-roles', payload);
        setSaving(false);
        await alert.success('Rol creado correctamente', 'Rol Creado');
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e.message || 'Error al guardar');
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
          onClick={handleSubmit}
          disabled={saving || !form.name}
          loading={saving}
        >
          {saving ? 'Guardando...' : item ? 'Guardar cambios' : 'Crear rol'}
        </IconTextButton>
      </ButtonGroup>
    </>
  );

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={item ? 'Editar Rol' : 'Nuevo Rol'}
      size="md"
      className="roles-modal"
      footer={footer}
    >
      <form onSubmit={handleSubmit}>
        <div className="roles-form">
          <div className="roles-form-group">
            <label>Nombre *</label>
            <Input
              type="text"
              value={form.name}
              onChange={(value) => setForm(f => ({ ...f, name: value }))}
              placeholder="ej. Cajero, Supervisor..."
              size="sm"
              autoFocus
              required
            />
          </div>

          <div className="roles-form-group">
            <label>Descripción</label>
            <Input
              type="textarea"
              value={form.description}
              onChange={(value) => setForm(f => ({ ...f, description: value }))}
              placeholder="Responsabilidades de este rol..."
              size="sm"
              rows={2}
            />
          </div>

          <RolePermissionsEditor
            modules={modules}
            permissions={form.permissions}
            onChange={permissions => setForm(current => ({ ...current, permissions }))}
          />
        </div>
      </form>
    </Modal>
  );
}