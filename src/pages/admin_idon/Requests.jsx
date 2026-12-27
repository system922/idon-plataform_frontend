import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useConfirm, useAlert } from '../../context/ConfirmContext';
import {
  FiBox, FiCheck, FiX, FiRefreshCw, FiEye, FiClock,
  FiUser, FiMail, FiPhone, FiFile, FiAlertCircle, FiSearch,
} from 'react-icons/fi';
import { adminApi } from '../../config/api';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import '../../styles/General/Components/FilterToolbarLabels.css';

function getRequestDateRange(period, customStart, customEnd) {
  if (period === 'custom') {
    return { from: customStart || null, to: customEnd || null };
  }
  if (period === 'all') return { from: null, to: null };

  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const to = new Date(from);

  if (period === 'week') {
    const daysSinceMonday = (from.getDay() + 6) % 7;
    from.setDate(from.getDate() - daysSinceMonday);
    to.setTime(from.getTime());
    to.setDate(from.getDate() + 6);
  } else if (period === 'month') {
    from.setDate(1);
    to.setMonth(to.getMonth() + 1, 0);
  } else if (period === 'quarter') {
    from.setMonth(Math.floor(from.getMonth() / 3) * 3, 1);
    to.setMonth(from.getMonth() + 3, 0);
  } else if (period === 'year') {
    from.setMonth(0, 1);
    to.setMonth(11, 31);
  }

  const toISODate = (date) => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

  return { from: toISODate(from), to: toISODate(to) };
}

function RequestDateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');
  const validRange = localStart && localEnd && localStart <= localEnd;

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Seleccionar período"
      size="sm"
      footer={(
        <ButtonGroup>
          <IconTextButton variant="" size="sm" onClick={onClose}>
            Cancelar
          </IconTextButton>
          <IconTextButton
            variant="blue"
            size="sm"
            onClick={() => onApply(localStart, localEnd)}
            disabled={!validRange}
          >
            Aplicar
          </IconTextButton>
        </ButtonGroup>
      )}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Input
          label="Desde"
          type="date"
          value={localStart}
          onChange={setLocalStart}
          size="sm"
        />
        <Input
          label="Hasta"
          type="date"
          value={localEnd}
          onChange={setLocalEnd}
          size="sm"
        />
      </div>
    </Modal>
  );
}

// Modal de detalles (sin módulos, solo información y aprobar/rechazar)
function DetailModal({ request, onClose, onApprove, onReject }) {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [saving, setSaving] = useState(false);

  const handleApprove = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onApprove();
      // onApprove ya cierra el modal y actualiza la lista
    } catch (err) {
      alert.error(err.message || 'Error al aprobar');
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!await showConfirm({
      title: 'Rechazar solicitud',
      message: `¿Estás seguro de que deseas rechazar la solicitud "${request.empresa}"? Esta acción no se puede deshacer.`,
      confirmText: 'Rechazar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;

    setSaving(true);
    try {
      await onReject();
    } catch (err) {
      alert.error(err.message || 'Error al rechazar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal 
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Detalles de solicitud"
      size="md"
      className="solicitud-modal-detail"
      footer={
        <ButtonGroup>
          <IconTextButton
            variant=""
            size="md"
            icon={<FiX size={14} />}
            onClick={onClose}
            disabled={saving}
          >
            Cerrar
          </IconTextButton>
          {request.estado === 'pendiente' && (
            <>
              <IconTextButton
                variant="danger"
                size="md"
                icon={<FiX size={14} />}
                onClick={handleReject}
                disabled={saving}
              >
                Rechazar
              </IconTextButton>
              <IconTextButton
                variant="success"
                size="md"
                icon={<FiCheck size={14} />}
                onClick={handleApprove}
                disabled={saving}
                loading={saving}
              >
                {saving ? 'Aprobando...' : 'Aprobar'}
              </IconTextButton>
            </>
          )}
        </ButtonGroup>
      }
    >
      <div className="solicitud-modal-body">
        <section className="solicitud-detail-section" aria-labelledby="solicitud-business-heading">
          <h3 id="solicitud-business-heading" className="solicitud-detail-section-title">
            <FiBox size={16} />
            Datos de la empresa
          </h3>
          <div className="solicitud-detail-grid">
            <div className="solicitud-detail-item">
              <span className="solicitud-detail-label">Empresa</span>
              <span className="solicitud-detail-value">{request.empresa}</span>
            </div>
            <div className="solicitud-detail-item">
              <span className="solicitud-detail-label">Tipo de empresa</span>
              <span className="solicitud-detail-value">{request.tipo || '—'}</span>
            </div>
          </div>
        </section>

        <section className="solicitud-detail-section" aria-labelledby="solicitud-owner-heading">
          <h3 id="solicitud-owner-heading" className="solicitud-detail-section-title">
            <FiUser size={16} />
            Contacto del propietario
          </h3>
          <div className="solicitud-detail-grid">
            <div className="solicitud-detail-item">
              <span className="solicitud-detail-label">Propietario</span>
              <span className="solicitud-detail-value">{request.propietario}</span>
            </div>
            <div className="solicitud-detail-item">
              <span className="solicitud-detail-label"><FiFile size={14} /> Cédula / RUC</span>
              <span className="solicitud-detail-value">{request.cedula}</span>
            </div>
            <div className="solicitud-detail-item">
              <span className="solicitud-detail-label"><FiMail size={14} /> Email</span>
              <span className="solicitud-detail-value">{request.email}</span>
            </div>
            <div className="solicitud-detail-item">
              <span className="solicitud-detail-label"><FiPhone size={14} /> Teléfono</span>
              <span className="solicitud-detail-value">{request.telefono}</span>
            </div>
          </div>
        </section>

        <div className="solicitud-detail-date">
          <span className="solicitud-detail-label"><FiClock size={14} /> Fecha de solicitud</span>
          <span className="solicitud-detail-value">{request.creado}</span>
        </div>
      </div>
    </Modal>
  );
}

export default function AdminSolicitudes() {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [allRequests, setAllRequests] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [filterStatus, setFilterStatus] = useState('todos');
  const [filterType, setFilterType] = useState('todos');
  const [dateRange, setDateRange] = useState('all');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const statusOptions = [
    { value: 'todos', label: `Todos (${allRequests.length})` },
    { value: 'pendiente', label: `Pendientes (${allRequests.filter(r => r.estado === 'pendiente').length})` },
    { value: 'aprobado', label: `Aprobados (${allRequests.filter(r => r.estado === 'aprobado').length})` },
    { value: 'rechazado', label: `Rechazados (${allRequests.filter(r => r.estado === 'rechazado').length})` },
  ];

  const typeOptions = useMemo(() => {
    const types = new Map();
    allRequests.forEach((request) => {
      const label = (request.tipo || request.tipo_codigo || '').trim();
      const value = label.toLowerCase();
      if (value && !types.has(value)) types.set(value, label);
    });

    return [
      { value: 'todos', label: 'Todos los tipos' },
      ...Array.from(types, ([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ];
  }, [allRequests]);

  const dateOptions = useMemo(() => ([
    { value: 'all', label: 'Todas las fechas' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' },
  ]), []);

  const handleDateRangeChange = useCallback((value) => {
    if (value === 'custom') {
      setShowCustomDate(true);
      return;
    }
    setDateRange(value);
    setShowCustomDate(false);
    setCustomStartDate('');
    setCustomEndDate('');
  }, []);

  const handleApplyCustomDate = useCallback((start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
    setDateRange('custom');
    setShowCustomDate(false);
  }, []);

  const dateRangeBounds = useMemo(
    () => getRequestDateRange(dateRange, customStartDate, customEndDate),
    [dateRange, customStartDate, customEndDate]
  );

  const mapRequests = (raw) => (raw || []).map(item => ({
    id: item.id,
    propietario: item.contact_name ||
      `${item.owner_first_name || ''} ${item.owner_last_name || ''}`.trim(),
    tipo: item.business_type_name || '',
    tipo_codigo: item.business_type_code || '',
    empresa: item.business_name,
    email: item.owner_email,
    telefono: item.owner_phone || '—',
    cedula: item.owner_document_number || '—',
    status: item.status,
    business_id: item.business_id || null,
    requestedAt: item.requested_at || null,
    estado: item.status === 'pending' ? 'pendiente'
      : item.status === 'approved' ? 'aprobado'
      : item.status === 'rejected' ? 'rechazado'
      : item.status,
    creado: item.requested_at
      ? new Date(item.requested_at).toLocaleString('es-EC', {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit'
        })
      : '—',
  }));

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.get('/admin/requests');
      const allData = mapRequests(res.data);
      setAllRequests(allData);
      setRequests(filterStatus === 'todos'
        ? allData
        : allData.filter(r => r.estado === filterStatus));
    } catch (err) {
      setError(err.message || 'Error al cargar solicitudes');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadRequests();
    setRefreshing(false);
  };

  const handleApprove = async (requestId) => {
    try {
      await adminApi.post(`/admin/${requestId}/approve`, {});
      await loadRequests();
      await alert.success('Solicitud aprobada correctamente', 'Solicitud Aprobada');
    } catch (err) {
      alert.error(err.message || 'Error al aprobar');
    }
  };

  const handleReject = async (requestId) => {
    try {
      await adminApi.post(`/admin/${requestId}/reject`, {});
      await loadRequests();
      alert.info('Solicitud rechazada');
    } catch (err) {
      alert.error(err.message || 'Error al rechazar');
    }
  };

  const getStatusBadge = (status) => {
    const norm = status === 'pendiente' ? 'pending'
      : status === 'aprobado' ? 'approved'
      : status === 'rechazado' ? 'rejected'
      : status;
    const cls = { pending: 'admin-badge-warning', approved: 'admin-badge-success', rejected: 'admin-badge-danger' };
    const label = {
      pending: <><FiClock size={13} /> Pendiente</>,
      approved: <><FiCheck size={13} /> Aprobado</>,
      rejected: <><FiX size={13} /> Rechazado</>,
    };
    return <span className={`admin-badge ${cls[norm] || 'admin-badge-info'}`}>{label[norm] || status}</span>;
  };

  const openDetail = (req) => {
    setSelectedRequest(req);
    setShowDetailModal(true);
  };

  const closeDetail = () => {
    setShowDetailModal(false);
    setSelectedRequest(null);
  };

  const filteredRequests = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return requests.filter((request) => {
      if (filterType !== 'todos'
        && (request.tipo || request.tipo_codigo || '').trim().toLowerCase() !== filterType) {
        return false;
      }

      if (term && ![
        request.propietario,
        request.empresa,
        request.email,
        request.tipo,
        request.tipo_codigo,
        request.cedula,
      ].some(value => value?.toLowerCase().includes(term))) {
        return false;
      }

      if (dateRangeBounds.from && dateRangeBounds.to) {
        if (!request.requestedAt) return false;
        const requestedAt = new Date(request.requestedAt);
        if (Number.isNaN(requestedAt.getTime())) return false;
        const requestDate = [
          requestedAt.getFullYear(),
          String(requestedAt.getMonth() + 1).padStart(2, '0'),
          String(requestedAt.getDate()).padStart(2, '0'),
        ].join('-');
        if (requestDate < dateRangeBounds.from || requestDate > dateRangeBounds.to) return false;
      }

      return true;
    });
  }, [requests, searchTerm, filterType, dateRangeBounds]);

  const columns = [
    {
      accessor: 'propietario',
      label: 'Propietario',
      render: (item) => <strong>{item.propietario}</strong>,
    },
    {
      accessor: 'empresa',
      label: 'Empresa',
    },
    {
      accessor: 'tipo',
      label: 'Tipo',
      render: (item) => item.tipo || item.tipo_codigo || '—',
    },
    {
      accessor: 'estado',
      label: 'Estado',
      render: (item) => getStatusBadge(item.status || item.estado),
    },
    {
      accessor: 'creado',
      label: 'Creado',
      render: (item) => <span className="admin-table-date">{item.creado}</span>,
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
            inline
            icon={<FiEye size={13} />}
            onClick={() => openDetail(item)}
            tooltip="Ver detalles"
          >
            Ver
          </IconTextButton>
          {item.estado === 'pendiente' && (
            <>
              <IconTextButton
                variant="success"
                size="sm"
                inline
                icon={<FiCheck size={13} />}
                onClick={() => handleApprove(item.id)}
                tooltip="Aprobar solicitud"
              >
                Aprobar
              </IconTextButton>
              <IconTextButton
                variant="danger"
                size="sm"
                inline
                icon={<FiX size={13} />}
                onClick={() => handleReject(item.id)}
                tooltip="Rechazar solicitud"
              >
                Rechazar
              </IconTextButton>
            </>
          )}
        </ButtonGroup>
      ),
    },
  ];

  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar admin-requests-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control">
        <span className="filter-toolbar-control-label">Buscar solicitudes</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="compact-page-search"
          aria-label="Buscar por propietario, empresa, email, tipo o documento"
          placeholder="Buscar propietario, empresa o email"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Tipo</span>
        <CustomCombobox
          forceDropup={false}
          options={typeOptions}
          value={filterType}
          onChange={setFilterType}
          placeholder="Todos los tipos"
          ariaLabel="Tipo de empresa"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <label className="compact-page-period filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Período</span>
        <CustomCombobox
          forceDropup={false}
          options={dateOptions}
          value={dateRange}
          onChange={handleDateRangeChange}
          placeholder="Todas las fechas"
          ariaLabel="Período de solicitud"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </label>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={statusOptions}
          value={filterStatus}
          onChange={setFilterStatus}
          placeholder="Todos los estados"
          ariaLabel="Estado de solicitud"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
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
      title="Solicitudes de registro"
      subtitle="Revisa y aprueba nuevas solicitudes de registro de empresas"
      theme="admin"
      loading={loading}
      headerAction={refreshButton}
    >
      {error && (
        <div className="alert alert-error" style={{
          padding: '12px 16px',
          background: 'var(--danger-bg)',
          color: 'var(--danger)',
          borderRadius: 'var(--radius-standard)',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <FiAlertCircle size={16} /> {error}
        </div>
      )}

      <Table
        data={filteredRequests}
        columns={columns}
        keyField="id"
        className="compact-page-table admin-requests-table"
        title="Lista de Solicitudes"
        subtitle={`${filteredRequests.length} ${filteredRequests.length === 1 ? 'solicitud' : 'solicitudes'} encontradas`}
        toolbar={toolbar}
        searchable={false}
        pagination
        itemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50, 100]}
        loading={loading}
        compact
        emptyMessage={
          searchTerm || filterStatus !== 'todos' || filterType !== 'todos'
            || dateRange !== 'all' || customStartDate || customEndDate
            ? 'No hay solicitudes que coincidan con los filtros aplicados'
            : 'No hay solicitudes de registro pendientes'
        }
        striped
        hoverable
      />

      {showCustomDate && (
        <RequestDateRangePicker
          startDate={customStartDate}
          endDate={customEndDate}
          onApply={handleApplyCustomDate}
          onClose={() => setShowCustomDate(false)}
        />
      )}

      {showDetailModal && selectedRequest && (
        <DetailModal
          request={selectedRequest}
          onClose={closeDetail}
          onApprove={() => { handleApprove(selectedRequest.id); closeDetail(); }}
          onReject={() => { handleReject(selectedRequest.id); closeDetail(); }}
        />
      )}
    </PageTemplate>
  );
}