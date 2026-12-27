import React, { useState, useEffect, useMemo, useCallback } from 'react';
import PageTemplate from '../../components/PageTemplate';
import { useConfirm, useAlert } from '../../context/ConfirmContext';
import Table from '../../components/General/Table';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import {
  FiPlus, FiEdit2, FiTrash2, FiCheck,
  FiRefreshCw, FiSettings, FiAlertCircle, FiSearch,
} from 'react-icons/fi';
import { adminApi } from '../../config/api';
import '../../styles/General/Components/FilterToolbarLabels.css';

export default function AdminModulos() {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('todos');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const r = await adminApi.get('/admin/modules');
      setModules(Array.isArray(r.data) ? r.data : []);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleDelete = async (id, name) => {
    if (!await showConfirm({
      title: 'Eliminar módulo',
      message: `¿Eliminar el módulo "${name}"? Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;
    try {
      await adminApi.delete(`/admin/modules/${id}`);
      await load();
      await alert.success('Módulo eliminado correctamente', 'Módulo Eliminado');
    } catch (e) {
      alert.error('Error: ' + e.message);
    }
  };

  const filteredModules = useMemo(() => {
    let result = modules;
    const term = searchTerm.trim().toLowerCase();

    if (term) {
      result = result.filter(m =>
        m.name?.toLowerCase().includes(term) ||
        m.code?.toLowerCase().includes(term) ||
        m.description?.toLowerCase().includes(term)
      );
    }

    if (filterStatus === 'active') {
      result = result.filter(m => m.is_active !== false);
    } else if (filterStatus === 'inactive') {
      result = result.filter(m => m.is_active === false);
    }

    return result;
  }, [modules, searchTerm, filterStatus]);

  const statusOptions = [
    { value: 'todos', label: `Todos (${modules.length})` },
    { value: 'active', label: `Activos (${modules.filter(m => m.is_active !== false).length})` },
    { value: 'inactive', label: `Inactivos (${modules.filter(m => m.is_active === false).length})` },
  ];
  const hasActiveFilters = Boolean(searchTerm.trim()) || filterStatus !== 'todos';
  const clearFilters = () => {
    setSearchTerm('');
    setFilterStatus('todos');
  };

  const columns = [
    {
      accessor: 'name',
      label: 'Módulo',
      style: { width: '32%' },
      cellStyle: { width: '32%' },
      render: (item) => (
        <div className="modulo-name">
          <div className="modulo-icon">
            <FiSettings size={14} />
          </div>
          <div>
            <strong>{item.name}</strong>
            {item.description && (
              <div className="modulo-description">{item.description}</div>
            )}
          </div>
        </div>
      ),
    },
    {
      accessor: 'code',
      label: 'Código',
      style: { width: '12%' },
      cellStyle: { width: '12%' },
      render: (item) => (
        <code className="modulo-code">{item.code}</code>
      ),
    },
    {
      accessor: 'price_monthly',
      label: 'Precio/mes',
      align: 'right',
      style: { width: '11%' },
      cellStyle: { width: '11%' },
      render: (item) => (
        <span className="modulo-price-monthly">
          ${parseFloat(item.price_monthly || 0).toFixed(2)}
        </span>
      ),
    },
    {
      accessor: 'price_annual',
      label: 'Precio/año',
      align: 'right',
      style: { width: '11%' },
      cellStyle: { width: '11%' },
      render: (item) => (
        <span className="modulo-price-annual">
          ${parseFloat(item.price_annual || 0).toFixed(2)}
        </span>
      ),
    },
    {
      accessor: 'sort_order',
      label: 'Orden',
      align: 'center',
      style: { width: '8%' },
      cellStyle: { width: '8%' },
      render: (item) => (
        <span className="modulo-sort-order">{item.sort_order}</span>
      ),
    },
    {
      accessor: 'is_active',
      label: 'Estado',
      style: { width: '10%' },
      cellStyle: { width: '10%' },
      render: (item) => (
        item.is_active !== false
          ? <span className="admin-badge admin-badge-success"><FiCheck size={11} /> Activo</span>
          : <span className="admin-badge admin-badge-warning">Inactivo</span>
      ),
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      style: { width: '16%' },
      cellStyle: { width: '16%' },
      render: (item) => (
        <ButtonGroup className="modulo-actions">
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
    <div className="compact-page-toolbar reports-products-style-toolbar admin-modules-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control">
        <span className="filter-toolbar-control-label">Buscar módulos</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Nombre, código o descripción..."
          size="sm"
          icon={<FiSearch size={15} />}
          clearable
          className="compact-page-search"
          aria-label="Buscar módulos por nombre, código o descripción"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={statusOptions}
          value={filterStatus}
          onChange={setFilterStatus}
          placeholder="Todos los estados"
          ariaLabel="Estado del módulo"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="admin-modules-toolbar-meta">
        {hasActiveFilters && (
          <IconTextButton variant="" size="sm" onClick={clearFilters}>
            Limpiar
          </IconTextButton>
        )}
        <span>{filteredModules.length} {filteredModules.length === 1 ? 'módulo' : 'módulos'}</span>
      </div>
      <ButtonGroup>
        <IconTextButton
          variant="success"
          size="sm"
          icon={<FiPlus size={13} />}
          onClick={() => setModal('new')}
        >
          Nuevo módulo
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

  return (
    <PageTemplate
      title="Módulos"
      subtitle="Gestiona los módulos del sistema y sus precios"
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
        data={filteredModules}
        columns={columns}
        keyField="id"
        className="compact-page-table admin-modules-table"
        title="Módulos del Sistema"
        subtitle={`${filteredModules.length} ${filteredModules.length === 1 ? 'módulo' : 'módulos'} encontrados`}
        toolbar={toolbar}
        searchable={false}
        pagination={true}
        itemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50, 100]}
        loading={loading}
        emptyMessage={
          searchTerm.trim() || filterStatus !== 'todos'
            ? 'No hay módulos que coincidan con los filtros aplicados'
            : 'No hay módulos registrados'
        }
        striped={true}
        hoverable={true}
        bordered={false}
        compact
      />

      {modal && (
        <ModuloModal
          item={modal === 'new' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={load}
        />
      )}
    </PageTemplate>
  );
}

function ModuloModal({ item, onClose, onSaved }) {
  const alert = useAlert();
  const [form, setForm] = useState({
    code: item?.code || '',
    name: item?.name || '',
    description: item?.description || '',
    price_monthly: item?.price_monthly || 0,
    price_annual: item?.price_annual || 0,
    icon: item?.icon || '',
    icon_code: item?.icon_code || '',
    sort_order: item?.sort_order || 0,
    is_active: item?.is_active !== false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.code || !form.name) {
      setError('Código y nombre son requeridos');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (item) {
        await adminApi.put(`/admin/modules/${item.id}`, form);
        setSaving(false);
        await alert.success('Módulo actualizado correctamente', 'Módulo Actualizado');
      } else {
        await adminApi.post('/admin/modules', form);
        setSaving(false);
        await alert.success('Módulo creado correctamente', 'Módulo Creado');
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const monthly = parseFloat(form.price_monthly || 0);
  const annual = parseFloat(form.price_annual || 0);
  const savingAmount = monthly > 0 && annual > 0 ? (monthly * 12 - annual) : 0;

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
          disabled={saving}
        >
          Cancelar
        </IconTextButton>
        <IconTextButton
          variant="success"
          size="md"
          icon={<FiCheck size={14} />}
          onClick={handleSubmit}
          disabled={saving || !form.name || !form.code}
          loading={saving}
        >
          {saving ? 'Guardando...' : item ? 'Guardar cambios' : 'Crear módulo'}
        </IconTextButton>
      </ButtonGroup>
    </>
  );

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={item ? 'Editar Módulo' : 'Nuevo Módulo'}
      size="md"
      className="modulos-modal"
      footer={footer}
    >
      <form onSubmit={handleSubmit}>
        <div className="modulos-form">
          <div className="modulos-form-row">
            <div className="modulos-form-group">
              <label>Nombre *</label>
              <Input
                type="text"
                value={form.name}
                onChange={(value) => setForm(f => ({ ...f, name: value }))}
                placeholder="Ej: Punto de Venta, Inventario..."
                size="sm"
                autoFocus
                required
              />
            </div>
            <div className="modulos-form-group">
              <label>Código *</label>
              <Input
                type="text"
                value={form.code}
                onChange={(value) => setForm(f => ({ ...f, code: value }))}
                placeholder="pos, inventory..."
                size="sm"
                disabled={!!item}
                required
              />
            </div>
          </div>

          <div className="modulos-form-row">
            <div className="modulos-form-group">
              <label>Precio mensual ($)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={form.price_monthly}
                onChange={(value) => setForm(f => ({ ...f, price_monthly: value }))}
                placeholder="0.00"
                size="sm"
              />
            </div>
            <div className="modulos-form-group">
              <label>Precio anual ($)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={form.price_annual}
                onChange={(value) => setForm(f => ({ ...f, price_annual: value }))}
                placeholder="0.00"
                size="sm"
              />
            </div>
          </div>

          <div className="modulos-form-row">
            <div className="modulos-form-group">
              <label>Ícono legado</label>
              <Input
                type="text"
                value={form.icon}
                onChange={(value) => setForm(f => ({ ...f, icon: value }))}
                placeholder="shopping-cart"
                size="sm"
              />
            </div>
            <div className="modulos-form-group">
              <label>Ícono del sidebar (icon_code)</label>
              <Input
                type="text"
                value={form.icon_code}
                onChange={(value) => setForm(f => ({ ...f, icon_code: value }))}
                placeholder="truck"
                size="sm"
              />
            </div>
          </div>

          <div className="modulos-form-row">
            <div className="modulos-form-group">
              <label>Orden de aparición</label>
              <Input
                type="number"
                min="0"
                value={form.sort_order}
                onChange={(value) => setForm(f => ({ ...f, sort_order: value }))}
                placeholder="0"
                size="sm"
              />
            </div>
          </div>

          <div className="modulos-form-group full-width">
            <label>Descripción</label>
            <Input
              type="textarea"
              value={form.description}
              onChange={(value) => setForm(f => ({ ...f, description: value }))}
              placeholder="Descripción del módulo"
              size="sm"
              rows={2}
            />
          </div>

          <label className="modulos-checkbox">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
            />
            Módulo activo
          </label>

          {(monthly > 0 || annual > 0) && (
            <div className="modulos-preview">
              <span>Mensual: <strong className="modulos-preview-monthly">${monthly.toFixed(2)}</strong></span>
              <span>Anual: <strong className="modulos-preview-annual">${annual.toFixed(2)}</strong></span>
              {monthly > 0 && annual > 0 && (
                <span className="modulos-preview-saving">
                  Ahorro anual: <strong>${savingAmount.toFixed(2)}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}