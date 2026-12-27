import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Edit2, Plus, RefreshCw, Trash2, X } from 'react-feather';
import { fetchWithAuth } from '../../config/api';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import '../../styles/General/Components/FilterToolbarLabels.css';
import Modal from '../../components/General/Modal';
import Input from '../../components/General/Input';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import { ButtonGroup, IconTextButton } from '../../components/General/Button';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import { useSession } from '../../context/SessionContext';

const LEAVE_TYPES = ['Vacaciones', 'Permiso', 'Enfermedad', 'Otro'];
const EMPTY_FORM = {
  employee_id: '',
  leave_type: 'Vacaciones',
  start_date: '',
  end_date: '',
  status: 'pending',
  notes: '',
};

const STATUS_OPTIONS = [
  { value: '', label: 'Todos los estados' },
  { value: 'pending', label: 'Pendiente' },
  { value: 'approved', label: 'Aprobado' },
  { value: 'rejected', label: 'Rechazado' },
];

function formatDate(value) {
  if (!value) return '—';
  const date = String(value).slice(0, 10);
  const [year, month, day] = date.split('-');
  return year && month && day ? `${day}/${month}/${year}` : '—';
}

function statusLabel(status) {
  return {
    pending: 'Pendiente',
    approved: 'Aprobado',
    rejected: 'Rechazado',
  }[status] || status;
}

function LeaveModal({ employees, leave, onClose, onSave, saving }) {
  const [form, setForm] = useState(leave ? {
    employee_id: leave.employee_id,
    leave_type: leave.leave_type,
    start_date: String(leave.start_date || '').slice(0, 10),
    end_date: String(leave.end_date || '').slice(0, 10),
    status: leave.status,
    notes: leave.notes || '',
  } : { ...EMPTY_FORM });

  const setField = (field, value) => setForm(current => ({ ...current, [field]: value }));
  const employeeOptions = employees.map(employee => ({
    value: employee.id,
    label: `${employee.full_name}${employee.position ? ` · ${employee.position}` : ''}`,
  }));

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnOverlayClick={false}
      title={leave ? 'Editar solicitud' : 'Nueva solicitud'}
      size="lg"
      footer={
        <ButtonGroup>
          <IconTextButton variant="" size="md" onClick={onClose} disabled={saving}>Cancelar</IconTextButton>
          <IconTextButton
            variant="success"
            size="md"
            icon={<Plus size={14} />}
            onClick={() => onSave(form)}
            loading={saving}
            disabled={saving}
          >
            Guardar solicitud
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="form-grid">
        <div className="form-group">
          <label>Colaborador/a *</label>
          <CustomCombobox
            options={employeeOptions}
            value={form.employee_id}
            onChange={value => setField('employee_id', value)}
            placeholder="Seleccionar colaborador/a"
            filterable
          />
        </div>
        <div className="form-group">
          <label>Tipo de solicitud *</label>
          <CustomCombobox
            options={LEAVE_TYPES.map(type => ({ value: type, label: type }))}
            value={form.leave_type}
            onChange={value => setField('leave_type', value)}
            placeholder="Seleccionar tipo"
            filterable={false}
          />
        </div>
        <Input
          label="Desde *"
          type="date"
          value={form.start_date}
          onChange={value => setField('start_date', value)}
          required
        />
        <Input
          label="Hasta *"
          type="date"
          value={form.end_date}
          onChange={value => setField('end_date', value)}
          required
          min={form.start_date || undefined}
        />
        {leave && (
          <div className="form-group">
            <label>Estado *</label>
            <CustomCombobox
              options={STATUS_OPTIONS.filter(option => option.value)}
              value={form.status}
              onChange={value => setField('status', value)}
              placeholder="Seleccionar estado"
              filterable={false}
            />
          </div>
        )}
        <Input
          label="Notas"
          type="textarea"
          value={form.notes}
          onChange={value => setField('notes', value)}
          placeholder="Motivo u observaciones"
          rows={3}
        />
      </div>
    </Modal>
  );
}

export default function EmployeesLeavesPage() {
  const { getPagePermissions } = useBusinessNavigation();
  const permissions = getPagePermissions('employees', 'employees.leaves');
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const { branches = [] } = useSession();
  const [leaves, setLeaves] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [leavesResponse, employeesResponse] = await Promise.all([
        fetchWithAuth(`/employee-leaves?branch_id=${encodeURIComponent(branchFilter)}`),
        fetchWithAuth(`/employee-leaves/employees?branch_id=${encodeURIComponent(branchFilter)}`),
      ]);
      const [leavesData, employeesData] = await Promise.all([
        leavesResponse.json(),
        employeesResponse.json(),
      ]);
      if (!leavesResponse.ok) throw new Error(leavesData.error || 'No se pudieron cargar las solicitudes.');
      if (!employeesResponse.ok) throw new Error(employeesData.error || 'No se pudieron cargar los colaboradores.');
      if (!Array.isArray(leavesData) || !Array.isArray(employeesData)) {
        throw new Error('La respuesta del servidor no tiene el formato esperado.');
      }
      setLeaves(leavesData);
      setEmployees(employeesData);
    } catch (loadError) {
      setError(loadError.message || 'No se pudieron cargar las solicitudes.');
      setLeaves([]);
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const filteredLeaves = useMemo(() => {
    const query = search.trim().toLowerCase();
    return leaves.filter(leave => {
      const matchesStatus = !statusFilter || leave.status === statusFilter;
      const searchable = [
        leave.full_name,
        leave.position,
        leave.leave_type,
        leave.notes,
      ].join(' ').toLowerCase();
      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [leaves, search, statusFilter]);

  const saveLeave = async form => {
    if (!form.employee_id || !form.start_date || !form.end_date) {
      await alert.error('Completa el colaborador y las fechas de la solicitud.');
      return;
    }
    if (form.start_date > form.end_date) {
      await alert.error('La fecha de inicio no puede ser posterior a la fecha de fin.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetchWithAuth(
        editing
          ? `/employee-leaves/${editing.id}?branch_id=${encodeURIComponent(branchFilter)}`
          : `/employee-leaves?branch_id=${encodeURIComponent(branchFilter)}`,
        {
          method: editing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar la solicitud.');
      setSaving(false);
      await alert.success(editing ? 'Solicitud actualizada correctamente.' : 'Solicitud creada correctamente.');
      setShowModal(false);
      setEditing(null);
      await loadData();
    } catch (saveError) {
      await alert.error(saveError.message || 'No se pudo guardar la solicitud.');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (leave, status) => {
    try {
      const response = await fetchWithAuth(
        `/employee-leaves/${leave.id}?branch_id=${encodeURIComponent(branchFilter)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employee_id: leave.employee_id,
            leave_type: leave.leave_type,
            start_date: String(leave.start_date).slice(0, 10),
            end_date: String(leave.end_date).slice(0, 10),
            status,
            notes: leave.notes || '',
          }),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo actualizar el estado.');
      await alert.success(`Solicitud ${statusLabel(status).toLowerCase()}.`);
      await loadData();
    } catch (statusError) {
      await alert.error(statusError.message || 'No se pudo actualizar el estado.');
    }
  };

  const deleteLeave = async leave => {
    if (!await showConfirm({
      title: 'Eliminar solicitud',
      message: `¿Quieres eliminar la solicitud de ${leave.full_name}?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;

    try {
      const response = await fetchWithAuth(
        `/employee-leaves/${leave.id}?branch_id=${encodeURIComponent(branchFilter)}`,
        { method: 'DELETE' }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo eliminar la solicitud.');
      await alert.success('Solicitud eliminada correctamente.');
      await loadData();
    } catch (deleteError) {
      await alert.error(deleteError.message || 'No se pudo eliminar la solicitud.');
    }
  };

  const columns = [
    { accessor: 'full_name', label: 'COLABORADOR/A', render: leave => leave.full_name || '—' },
    { accessor: 'leave_type', label: 'TIPO', render: leave => leave.leave_type },
    { accessor: 'start_date', label: 'DESDE', render: leave => formatDate(leave.start_date) },
    { accessor: 'end_date', label: 'HASTA', render: leave => formatDate(leave.end_date) },
    {
      accessor: 'status',
      label: 'ESTADO',
      render: leave => {
        const colors = {
          pending: ['#b45309', 'rgba(245, 158, 11, 0.12)'],
          approved: ['#047857', 'rgba(16, 185, 129, 0.12)'],
          rejected: ['#b91c1c', 'rgba(239, 68, 68, 0.12)'],
        };
        const [color, background] = colors[leave.status] || ['var(--text-secondary)', 'var(--bg-tertiary)'];
        return (
          <span style={{ color, background, borderRadius: 999, padding: '4px 10px', fontWeight: 600, fontSize: 12 }}>
            {statusLabel(leave.status)}
          </span>
        );
      },
    },
    { accessor: 'notes', label: 'NOTAS', render: leave => leave.notes || '—' },
  ];

  const renderRow = leave => (
    <tr key={leave.id} className="table-row">
      {columns.map(column => (
        <td key={column.accessor} className="table-cell" data-label={column.label}>
          {column.render(leave)}
        </td>
      ))}
      <td className="table-cell table-actions-cell">
        <ButtonGroup>
          {permissions.canEdit && leave.status === 'pending' && (
            <>
              <IconTextButton
                variant="success"
                size="sm"
                inline
                icon={<Check size={12} />}
                onClick={() => updateStatus(leave, 'approved')}
              >
                Aprobar
              </IconTextButton>
              <IconTextButton
                variant="danger"
                size="sm"
                inline
                icon={<X size={12} />}
                onClick={() => updateStatus(leave, 'rejected')}
              >
                Rechazar
              </IconTextButton>
            </>
          )}
          {permissions.canEdit && (
            <IconTextButton
              variant="blue"
              size="sm"
              inline
              icon={<Edit2 size={12} />}
              onClick={() => { setEditing(leave); setShowModal(true); }}
            >
              Editar
            </IconTextButton>
          )}
          {permissions.canDelete && (
            <IconTextButton
              variant="danger"
              size="sm"
              inline
              icon={<Trash2 size={12} />}
              onClick={() => deleteLeave(leave)}
            >
              Eliminar
            </IconTextButton>
          )}
        </ButtonGroup>
      </td>
    </tr>
  );

  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar employees-leaves-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control">
        <span className="filter-toolbar-control-label">Buscar solicitudes</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar colaborador o tipo..."
          size="sm"
          variant="bordered"
          className="compact-page-search"
          onClear={() => setSearch('')}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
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
          className="compact-page-filter"
          ariaLabel="Sucursal"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Filtrar estado"
          filterable={false}
          size="sm"
        />
      </div>
      {permissions.canCreate && (
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<Plus size={13} />}
            onClick={() => { setEditing(null); setShowModal(true); }}
          >
            Nueva solicitud
          </IconTextButton>
        </ButtonGroup>
      )}
    </div>
  );

  const headerAction = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar solicitudes"
    >
      <RefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  return (
    <PageTemplate
      title="Permisos y vacaciones"
      subtitle="Registra, revisa y resuelve las solicitudes del personal"
      theme="business"
      loading={loading}
      loadingContent={
        <TableSkeleton
          rows={5}
          columns={7}
          title="Solicitudes del personal"
          subtitle="Cargando solicitudes..."
          toolbarWidth={160}
          columnWidths={['1.5fr', '1fr', '1fr', '1fr', '1fr', '1.5fr', '1fr']}
        />
      }
      error={error}
      onRetry={loadData}
      className="compact-page-template"
      headerAction={headerAction}
    >
      <Table
        data={filteredLeaves}
        columns={columns}
        keyField="id"
        renderRow={renderRow}
        actionsHeaderLabel="ACCIONES"
        title="Solicitudes del personal"
        subtitle={`${filteredLeaves.length} ${filteredLeaves.length === 1 ? 'solicitud' : 'solicitudes'}`}
        toolbar={toolbar}
        searchable={false}
        className="compact-page-table"
        pagination
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 15, 25]}
        onItemsPerPageChange={setItemsPerPage}
        emptyMessage={search || statusFilter ? 'No hay solicitudes para los filtros seleccionados.' : 'No hay solicitudes registradas.'}
        striped
        hoverable
        bordered={false}
        compact
      />
      {showModal && (
        <LeaveModal
          employees={employees}
          leave={editing}
          onClose={() => { setShowModal(false); setEditing(null); }}
          onSave={saveLeave}
          saving={saving}
        />
      )}
    </PageTemplate>
  );
}
