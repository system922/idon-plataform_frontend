import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiAlertCircle,
  FiArchive,
  FiEdit2,
  FiEye,
  FiPlus,
  FiPower,
  FiRefreshCw,
  FiX
} from 'react-icons/fi';
import { api, getOwnerBusinessHeaders } from '../../config/api';
import { useSession } from '../../context/SessionContext';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import { ButtonGroup, IconTextButton } from '../../components/General/Button';
import './BranchesPage.css';
import './WarehousesPage.css';

const EMPTY_FORM = {
  code: '',
  name: '',
  type: 'ADICIONAL',
  branch_id: '',
  description: '',
  active: true
};

const TYPE_LABELS = {
  CENTRAL: 'Bodega Central',
  SUCURSAL: 'Bodega de sucursal',
  ADICIONAL: 'Bodega adicional'
};

function getErrorMessage(error, fallback) {
  return error.response?.data?.message ||
    error.response?.data?.error ||
    error.message ||
    fallback;
}

function isValidListResponse(response, label) {
  if (response.data?.success !== true || !Array.isArray(response.data?.data)) {
    throw new Error(`El servidor devolvió una respuesta inválida al listar ${label}`);
  }
  return response.data.data;
}

export default function OwnerWarehousesPage() {
  const { selectedBusiness } = useSession();
  const [searchParams] = useSearchParams();
  const businessId = searchParams.get('businessId') || selectedBusiness?.id;
  const ownerHeaders = useMemo(
    () => getOwnerBusinessHeaders(businessId),
    [businessId]
  );
  const loadRequestRef = useRef(0);
  const detailRequestRef = useRef(0);
  const [warehouses, setWarehouses] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingStatusId, setChangingStatusId] = useState(null);
  const [pageError, setPageError] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [detailWarehouse, setDetailWarehouse] = useState(null);
  const [detailUsage, setDetailUsage] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const loadData = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    setWarehouses([]);
    setBranches([]);
    if (!businessId) {
      setPageError('Selecciona una empresa para consultar sus bodegas.');
      setLoading(false);
      return false;
    }

    setLoading(true);
    setPageError('');
    try {
      const [warehouseResponse, branchResponse] = await Promise.all([
        api.get('/warehouses', { headers: ownerHeaders }),
        api.get('/branches', { headers: ownerHeaders })
      ]);
      const nextWarehouses = isValidListResponse(warehouseResponse, 'bodegas');
      const nextBranches = isValidListResponse(branchResponse, 'sucursales');
      if (requestId !== loadRequestRef.current) return false;
      setWarehouses(nextWarehouses);
      setBranches(nextBranches);
      return true;
    } catch (error) {
      if (requestId === loadRequestRef.current) {
        setPageError(getErrorMessage(error, 'No se pudieron cargar las bodegas'));
      }
      return false;
    } finally {
      if (requestId === loadRequestRef.current) setLoading(false);
    }
  }, [ownerHeaders]);

  useEffect(() => {
    loadData();
    return () => {
      loadRequestRef.current += 1;
    };
  }, [loadData]);

  useEffect(() => {
    detailRequestRef.current += 1;
    setDetailWarehouse(null);
    setDetailUsage(null);
    setDetailError('');
    setModalOpen(false);
    setEditingWarehouse(null);
  }, [businessId]);

  const visibleWarehouses = useMemo(() => {
    return warehouses.filter(warehouse => {
      const matchesType = typeFilter === 'all' || warehouse.type === typeFilter;
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'active' ? warehouse.active : !warehouse.active);
      return matchesType && matchesStatus;
    });
  }, [statusFilter, typeFilter, warehouses]);

  const setFormField = (field, value) => {
    setForm(current => ({ ...current, [field]: value }));
  };

  const openCreateModal = () => {
    setEditingWarehouse(null);
    setForm({ ...EMPTY_FORM });
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (warehouse) => {
    setEditingWarehouse(warehouse);
    setForm({
      code: warehouse.code || '',
      name: warehouse.name || '',
      type: warehouse.type || 'ADICIONAL',
      branch_id: warehouse.branch_id == null ? '' : String(warehouse.branch_id),
      description: warehouse.description || '',
      active: Boolean(warehouse.active)
    });
    setModalError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingWarehouse(null);
    setForm({ ...EMPTY_FORM });
    setModalError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setModalError('');

    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      type: form.type,
      branch_id: form.branch_id ? Number(form.branch_id) : null,
      description: form.description.trim() || null,
      active: Boolean(form.active)
    };

    try {
      if (editingWarehouse) {
        await api.put(
          `/warehouses/${encodeURIComponent(editingWarehouse.id)}`,
          payload,
          { headers: ownerHeaders }
        );
      } else {
        await api.post('/warehouses', payload, { headers: ownerHeaders });
      }
      setModalOpen(false);
      setEditingWarehouse(null);
      setForm({ ...EMPTY_FORM });
      await loadData();
    } catch (error) {
      setModalError(getErrorMessage(error, 'No se pudo guardar la bodega'));
    } finally {
      setSaving(false);
    }
  };

  const changeWarehouseStatus = async (warehouse) => {
    if (warehouse.type === 'CENTRAL' && warehouse.active) return;
    const nextActive = !warehouse.active;
    const action = nextActive ? 'activar' : 'desactivar';
    if (!window.confirm(`¿Confirmas ${action} la bodega "${warehouse.name}"?`)) return;

    setChangingStatusId(String(warehouse.id));
    setPageError('');
    try {
      await api.patch(`/warehouses/${encodeURIComponent(warehouse.id)}/status`, {
        active: nextActive
      }, { headers: ownerHeaders });
      await loadData();
    } catch (error) {
      setPageError(getErrorMessage(error, `No se pudo ${action} la bodega`));
    } finally {
      setChangingStatusId(null);
    }
  };

  const openDetail = async (warehouse) => {
    const requestId = ++detailRequestRef.current;
    setDetailWarehouse(null);
    setDetailUsage(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const response = await api.get(
        `/warehouses/${encodeURIComponent(warehouse.id)}`,
        { headers: ownerHeaders }
      );
      if (requestId !== detailRequestRef.current) return;
      if (response.data?.success !== true || !response.data?.data?.warehouse) {
        throw new Error('El servidor devolvió una respuesta inválida al consultar la bodega');
      }
      setDetailWarehouse(response.data.data.warehouse);
      setDetailUsage(response.data.data.usage || null);
    } catch (error) {
      if (requestId === detailRequestRef.current) {
        setDetailError(getErrorMessage(error, 'No se pudo consultar el detalle de la bodega'));
      }
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    detailRequestRef.current += 1;
    setDetailWarehouse(null);
    setDetailUsage(null);
    setDetailError('');
    setDetailLoading(false);
  };

  const selectedBranch = branches.find(branch => String(branch.id) === form.branch_id);
  const activeBranches = branches.filter(branch => branch.active);
  const needsBranch = form.type === 'SUCURSAL' || form.type === 'ADICIONAL';
  const warehouseColumns = [
    { accessor: 'code', label: 'Código' },
    {
      accessor: 'name',
      label: 'Bodega',
      render: warehouse => (
        <span className="owner-warehouse-name">
          {warehouse.type === 'CENTRAL' && <FiArchive size={14} />}
          {warehouse.name}
        </span>
      )
    },
    {
      accessor: 'type',
      label: 'Tipo',
      render: warehouse => (
        <span className={`owner-warehouse-type is-${warehouse.type.toLowerCase()}`}>
          {TYPE_LABELS[warehouse.type] || warehouse.type}
        </span>
      )
    },
    {
      accessor: 'branch_name',
      label: 'Sucursal relacionada',
      render: warehouse => (
        <>
          {warehouse.branch_name || '—'}
          {warehouse.branch_id && warehouse.branch_active === false && (
            <span className="owner-warehouse-branch-inactive">Sucursal inactiva</span>
          )}
        </>
      )
    },
    {
      accessor: 'active',
      label: 'Estado',
      render: warehouse => (
        <span className={`owner-branch-status ${warehouse.active ? 'is-active' : 'is-inactive'}`}>
          {warehouse.active ? 'Activa' : 'Inactiva'}
        </span>
      )
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      searchable: false,
      render: warehouse => (
        <div className="owner-branch-actions">
          <button
            type="button"
            className="owner-branch-icon-button"
            onClick={() => openDetail(warehouse)}
            aria-label={`Ver detalle de ${warehouse.name}`}
            title="Ver detalle"
          >
            <FiEye size={15} />
          </button>
          <button
            type="button"
            className="owner-branch-icon-button"
            onClick={() => openEditModal(warehouse)}
            aria-label={`Editar ${warehouse.name}`}
            title="Editar"
          >
            <FiEdit2 size={15} />
          </button>
          {warehouse.type === 'CENTRAL' && warehouse.active ? (
            <button
              type="button"
              className="owner-branch-icon-button is-disabled"
              disabled
              aria-label="La Bodega Central no puede desactivarse"
              title="La Bodega Central es obligatoria"
            >
              <FiPower size={15} />
            </button>
          ) : (
            <button
              type="button"
              className={`owner-branch-icon-button ${warehouse.active ? 'is-danger' : ''}`}
              onClick={() => changeWarehouseStatus(warehouse)}
              disabled={changingStatusId === String(warehouse.id)}
              aria-label={`${warehouse.active ? 'Desactivar' : 'Activar'} ${warehouse.name}`}
              title={warehouse.active ? 'Desactivar' : 'Activar'}
            >
              <FiPower size={15} />
            </button>
          )}
        </div>
      )
    }
  ];

  return (
    <section className="owner-branches-page owner-warehouses-page">
      <div className="owner-branches-heading">
        <div>
          <h2>Administra las bodegas de tu empresa</h2>
          <p>Gestiona ubicaciones de almacenamiento independientes de las sucursales.</p>
        </div>
        <div className="owner-branches-heading-actions">
          <button
            type="button"
            className="owner-branches-button owner-branches-button-secondary"
            onClick={loadData}
            disabled={loading}
          >
            <FiRefreshCw size={15} />
            Actualizar
          </button>
        </div>
      </div>

      {pageError && (
        <div className="owner-branches-alert" role="alert">
          <FiAlertCircle size={17} />
          <span>{pageError}</span>
        </div>
      )}

      {loading ? (
        <TableSkeleton
          rows={5}
          columns={warehouseColumns.length}
          title="Bodegas registradas"
          subtitle="Cargando bodegas..."
          columnWidths={['0.8fr', '1.3fr', '1fr', '1.6fr', '0.8fr', '1fr']}
          toolbarWidth={150}
          showSearch
        />
      ) : (
        <Table
          data={visibleWarehouses}
          columns={warehouseColumns}
          keyField="id"
          title="Bodegas registradas"
          subtitle={`${visibleWarehouses.length} de ${warehouses.length} bodega${warehouses.length === 1 ? '' : 's'}`}
          toolbar={(
            <div className="owner-warehouse-filters">
              <select
                value={typeFilter}
                onChange={event => setTypeFilter(event.target.value)}
                aria-label="Filtrar por tipo"
              >
                <option value="all">Todos los tipos</option>
                <option value="CENTRAL">Bodega Central</option>
                <option value="SUCURSAL">Bodega de sucursal</option>
                <option value="ADICIONAL">Bodega adicional</option>
              </select>
              <select
                value={statusFilter}
                onChange={event => setStatusFilter(event.target.value)}
                aria-label="Filtrar por estado"
              >
                <option value="all">Todos los estados</option>
                <option value="active">Activas</option>
                <option value="inactive">Inactivas</option>
              </select>
              <ButtonGroup>
                <IconTextButton
                  variant="success"
                  size="md"
                  icon={<FiPlus size={13} />}
                  onClick={openCreateModal}
                >
                  Nueva bodega
                </IconTextButton>
              </ButtonGroup>
            </div>
          )}
          searchable
          searchPlaceholder="Buscar bodegas..."
          searchFields={['code', 'name', 'branch_name', 'description', 'type']}
          pagination
          itemsPerPage={10}
          itemsPerPageOptions={[10, 25, 50]}
          emptyMessage={warehouses.length === 0
            ? 'No hay bodegas registradas para esta empresa.'
            : 'No se encontraron bodegas con esos filtros.'}
          className="owner-branches-panel"
          tableClassName="owner-branches-table owner-warehouses-table"
          striped
          hoverable
        />
      )}

      {modalOpen && (
        <div className="owner-branch-modal-backdrop">
          <section
            className="owner-branch-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-warehouse-modal-title"
          >
            <div className="owner-branch-modal-header">
              <div>
                <h2 id="owner-warehouse-modal-title">
                  {editingWarehouse ? 'Editar bodega' : 'Nueva bodega'}
                </h2>
                <p>La bodega pertenece a la empresa seleccionada.</p>
              </div>
              <button
                type="button"
                className="owner-branch-modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Cerrar"
              >
                <FiX size={17} />
              </button>
            </div>

            {modalError && (
              <div className="owner-branches-alert owner-branch-modal-alert" role="alert">
                <FiAlertCircle size={17} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="owner-branch-form-grid">
                <label>
                  Código único
                  <input
                    value={form.code}
                    onChange={event => setFormField('code', event.target.value.toUpperCase())}
                    maxLength={20}
                    required
                    autoComplete="off"
                  />
                </label>
                <label>
                  Nombre
                  <input
                    value={form.name}
                    onChange={event => setFormField('name', event.target.value)}
                    maxLength={150}
                    required
                  />
                </label>
                <label>
                  Tipo de bodega
                  <select
                    value={form.type}
                    onChange={event => {
                      const type = event.target.value;
                      setForm(current => ({
                        ...current,
                        type,
                        branch_id: type === 'CENTRAL' ? '' : current.branch_id,
                        active: type === 'CENTRAL' ? true : current.active
                      }));
                    }}
                    disabled={Boolean(editingWarehouse)}
                    required
                  >
                    {(!warehouses.some(warehouse => warehouse.type === 'CENTRAL') || form.type === 'CENTRAL') && (
                      <option value="CENTRAL">CENTRAL — Bodega Central</option>
                    )}
                    <option value="SUCURSAL">SUCURSAL — Relacionada con sucursal</option>
                    <option value="ADICIONAL">ADICIONAL — Bodega especializada</option>
                  </select>
                </label>
                <label>
                  Estado
                  <select
                    value={form.active ? 'active' : 'inactive'}
                    onChange={event => setFormField('active', event.target.value === 'active')}
                    disabled={form.type === 'CENTRAL'}
                  >
                    <option value="active">Activa</option>
                    <option value="inactive">Inactiva</option>
                  </select>
                </label>
                {needsBranch && (
                  <label className="owner-branch-form-full">
                    Sucursal relacionada{form.type === 'ADICIONAL' ? ' (opcional)' : ''}
                    <select
                      value={form.branch_id}
                      onChange={event => setFormField('branch_id', event.target.value)}
                      required={form.type === 'SUCURSAL'}
                    >
                      <option value="">
                        {form.type === 'SUCURSAL' ? 'Selecciona una sucursal' : 'Sin sucursal relacionada'}
                      </option>
                      {selectedBranch && !selectedBranch.active && (
                        <option value={String(selectedBranch.id)} disabled>
                          {selectedBranch.name} (inactiva)
                        </option>
                      )}
                      {activeBranches.map(branch => (
                        <option key={branch.id} value={String(branch.id)}>
                          {branch.code} — {branch.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="owner-branch-form-full">
                  Ubicación o descripción
                  <textarea
                    value={form.description}
                    onChange={event => setFormField('description', event.target.value)}
                    maxLength={1000}
                    rows={3}
                  />
                </label>
                {form.type === 'CENTRAL' && (
                  <p className="owner-warehouse-central-note owner-branch-form-full">
                    La Bodega Central es el destino obligatorio de las recepciones y no puede desactivarse.
                  </p>
                )}
              </div>
              <div className="owner-branch-modal-footer">
                <button
                  type="button"
                  className="owner-branches-button owner-branches-button-secondary"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="owner-branches-button owner-branches-button-primary"
                  disabled={saving}
                >
                  {saving ? 'Guardando…' : editingWarehouse ? 'Guardar cambios' : 'Crear bodega'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {(detailLoading || detailWarehouse || detailError) && (
        <div className="owner-branch-modal-backdrop" onMouseDown={event => {
          if (event.target === event.currentTarget) closeDetail();
        }}>
          <section
            className="owner-branch-modal owner-warehouse-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-warehouse-detail-title"
          >
            <div className="owner-branch-modal-header">
              <div>
                <h2 id="owner-warehouse-detail-title">Detalle de bodega</h2>
                {detailWarehouse && <p>{detailWarehouse.code} — {detailWarehouse.name}</p>}
              </div>
              <button
                type="button"
                className="owner-branch-modal-close"
                onClick={closeDetail}
                aria-label="Cerrar"
              >
                <FiX size={17} />
              </button>
            </div>
            <div className="owner-warehouse-detail-content">
              {detailLoading && <p role="status">Cargando detalle…</p>}
              {detailError && <p className="owner-warehouse-detail-error" role="alert">{detailError}</p>}
              {detailWarehouse && (
                <>
                  <dl>
                    <div><dt>Tipo</dt><dd>{TYPE_LABELS[detailWarehouse.type] || detailWarehouse.type}</dd></div>
                    <div><dt>Estado</dt><dd>{detailWarehouse.active ? 'Activa' : 'Inactiva'}</dd></div>
                    <div><dt>Sucursal relacionada</dt><dd>{detailWarehouse.branch_name || 'Sin sucursal'}</dd></div>
                    <div><dt>Descripción</dt><dd>{detailWarehouse.description || '—'}</dd></div>
                  </dl>
                  {detailWarehouse.branch_id && detailWarehouse.branch_active === false && (
                    <p className="owner-warehouse-central-note">
                      La sucursal relacionada está inactiva. No se asignarán bodegas automáticamente.
                    </p>
                  )}
                  {detailUsage && (
                    <div className="owner-warehouse-usage">
                      <h3>Registros asociados</h3>
                      <p>Existencias: {detailUsage.stockRecords}</p>
                      <p>Movimientos: {detailUsage.movementRecords}</p>
                      <p>Conteos físicos: {detailUsage.physicalCounts}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
