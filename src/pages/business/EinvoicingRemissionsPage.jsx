import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Download,
  Eye,
  FileText,
  Mail,
  Plus,
  Send,
  X,
  XCircle,
} from 'react-feather';
import { api } from '../../config/api';
import { useSession } from '../../context/SessionContext';
import useEinvoicingPageAccess from '../../hooks/useEinvoicingPageAccess';
import RemissionFormModal from '../../components/Einvoicing/RemissionFormModal';
import RemissionDetailsModal from '../../components/Einvoicing/RemissionDetailsModal';
import '../../styles/EinvoicingInvoicesPage.css';
import '../../styles/EinvoicingCompactTables.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

const STATUS_STYLE = {
  borrador: { color: '#475569', bg: '#f1f5f9', border: '#cbd5e1', label: 'Borrador', Icon: FileText },
  pendiente: { color: '#b45309', bg: 'rgba(217,119,6,0.08)', border: 'rgba(217,119,6,0.3)', label: 'Pendiente', Icon: Clock },
  autorizada: { color: '#15803d', bg: 'rgba(34,197,94,0.08)', border: 'rgba(34,197,94,0.3)', label: 'Autorizada', Icon: CheckCircle },
  rechazada: { color: '#b91c1c', bg: 'rgba(225,29,72,0.06)', border: 'rgba(225,29,72,0.25)', label: 'Rechazada', Icon: XCircle },
  error: { color: '#6b7280', bg: 'rgba(107,114,128,0.08)', border: 'rgba(107,114,128,0.3)', label: 'Error', Icon: AlertCircle },
};

const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'borrador', label: 'Borrador' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'autorizada', label: 'Autorizada' },
  { value: 'rechazada', label: 'Rechazada' },
  { value: 'error', label: 'Error' },
];

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function EinvoicingRemissionsPage({ ownerBusinessFilter = null } = {}) {
  const hasOwnerBusinessFilter = Boolean(ownerBusinessFilter);
  const {
    branches = [],
    activeBranchId,
    emissionPoints = [],
    activeEmissionPointId,
  } = useSession();
  const {
    canCreate,
    canUpdate,
    branchFilter,
    setBranchFilter,
    showBranchFilter,
  } = useEinvoicingPageAccess('einvoicing.remissions');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedRemission, setSelectedRemission] = useState(null);
  const [editingRemission, setEditingRemission] = useState(null);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/einvoicing/remissions', {
        params: {
          limit: 500,
          search,
          date: filterDate,
          status: statusFilter === 'all' ? '' : statusFilter,
          branch_id: (showBranchFilter || hasOwnerBusinessFilter) && branchFilter !== 'all'
            ? branchFilter
            : '',
        },
      });
      setItems(Array.isArray(response.data) ? response.data : []);
    } catch (loadError) {
      setError(loadError.response?.data?.error || loadError.message || 'Error al cargar guías');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [branchFilter, filterDate, hasOwnerBusinessFilter, search, showBranchFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (payload, emit) => {
    setSaving(true);
    setError('');
    try {
      const response = editingRemission
        ? await api.put(`/einvoicing/remissions/${editingRemission.id}`, payload)
        : await api.post('/einvoicing/remissions', payload);
      const remissionId = editingRemission?.id || response.data.id;
      if (emit) {
        await api.post(`/einvoicing/remissions/${remissionId}/emit`);
      }
      setShowCreateModal(false);
      setEditingRemission(null);
      setNotice(emit
        ? 'Guía creada/actualizada y enviada al SRI.'
        : 'Guía guardada como borrador.');
      await load();
    } catch (saveError) {
      setError(saveError.response?.data?.error || saveError.message || 'No se pudo guardar la guía');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async id => {
    setError('');
    try {
      const response = await api.get(`/einvoicing/remissions/${id}`);
      setEditingRemission(response.data);
      setShowCreateModal(true);
    } catch (editError) {
      setError(editError.response?.data?.error || editError.message || 'No se pudo cargar la guía');
    }
  };

  const handleEmit = async id => {
    setError('');
    try {
      await api.post(`/einvoicing/remissions/${id}/emit`);
      setNotice('Proceso de emisión actualizado.');
      await load();
    } catch (emitError) {
      setError(emitError.response?.data?.error || emitError.message || 'No se pudo emitir la guía');
    }
  };

  const handleDetail = async id => {
    setError('');
    try {
      const response = await api.get(`/einvoicing/remissions/${id}`);
      setSelectedRemission(response.data);
    } catch (detailError) {
      setError(detailError.response?.data?.error || detailError.message || 'No se pudo cargar el detalle');
    }
  };

  const handleDownload = async (id, type) => {
    setError('');
    try {
      const response = await api.get(`/einvoicing/remissions/${id}/${type}`, {
        responseType: 'blob',
      });
      const extension = type === 'pdf' ? 'pdf' : 'xml';
      downloadBlob(response.data, `guia-remision-${id}.${extension}`);
    } catch (downloadError) {
      setError(downloadError.response?.data?.error || downloadError.message || 'No se pudo descargar');
    }
  };

  const handleEmail = async id => {
    const email = window.prompt('Correo del destinatario');
    if (!email) return;
    setError('');
    try {
      await api.post(`/einvoicing/remissions/${id}/email`, { email });
      setNotice('Guía enviada por correo.');
    } catch (emailError) {
      setError(emailError.response?.data?.error || emailError.message || 'No se pudo enviar el correo');
    }
  };

  const clearFilters = () => {
    setSearch('');
    setFilterDate('');
    setStatusFilter('all');
    setBranchFilter('all');
  };

  const hasFilters = search.trim() !== '' ||
    filterDate !== '' ||
    statusFilter !== 'all' ||
    ((showBranchFilter || hasOwnerBusinessFilter) && branchFilter !== 'all');

  const toolbar = (
    <div className="einvoicing-remissions-toolbar reports-products-style-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control">
        <span className="filter-toolbar-control-label">Buscar guías</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar por guía, destinatario o RUC..."
          size="sm"
          className="compact-page-search"
          onClear={() => setSearch('')}
          autoFocus={false}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      {ownerBusinessFilter && (
        <OwnerBusinessFilter
          filter={ownerBusinessFilter}
          className="reports-products-style-filter-control"
          comboboxClassName="compact-page-filter"
        />
      )}
      {(showBranchFilter || hasOwnerBusinessFilter) && (
        <div className="filter-toolbar-control reports-products-style-filter-control">
          <span className="filter-toolbar-control-label">Sucursal</span>
          <CustomCombobox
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
      )}
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Fecha</span>
        <input
          type="date"
          value={filterDate}
          onChange={event => setFilterDate(event.target.value)}
          style={{ height: '32px', width: '100%', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-standard)', padding: '4px 8px' }}
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          filterable={false}
          size="sm"
        />
      </div>
      {hasFilters && (
        <IconTextButton variant="" size="sm" icon={<X size={14} />} onClick={clearFilters}>
          Limpiar
        </IconTextButton>
      )}
      {canCreate && (
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => setShowCreateModal(true)}
          >
            Nueva guía
          </IconTextButton>
        </ButtonGroup>
      )}
    </div>
  );

  const columns = [
    {
      accessor: 'number',
      label: 'N° GUÍA',
      render: item => <strong className="remission-number">{item.number || 'BORRADOR'}</strong>,
    },
    {
      accessor: 'emission_date',
      label: 'FECHA EMISIÓN',
      render: item => item.emission_date
        ? new Date(item.emission_date).toLocaleDateString('es-EC')
        : '—',
    },
    {
      accessor: 'fecha_inicio_transporte',
      label: 'INICIO TRANSPORTE',
      render: item => item.fecha_inicio_transporte
        ? new Date(item.fecha_inicio_transporte).toLocaleDateString('es-EC')
        : '—',
    },
    {
      accessor: 'fecha_fin_transporte',
      label: 'FIN TRANSPORTE',
      render: item => item.fecha_fin_transporte
        ? new Date(item.fecha_fin_transporte).toLocaleDateString('es-EC')
        : '—',
    },
    {
      accessor: 'destinatario',
      label: 'DESTINATARIO',
      render: item => (
        <div>
          <strong>{item.destinatario || '—'}</strong>
          {item.ruc_destinatario && <small className="remission-secondary">{item.ruc_destinatario}</small>}
        </div>
      ),
    },
    {
      accessor: 'direccion_destino',
      label: 'DIRECCIÓN DESTINO',
      render: item => item.direccion_destino || '—',
    },
    {
      accessor: 'transportista',
      label: 'TRANSPORTISTA',
      render: item => item.transportista || '—',
    },
    {
      accessor: 'placa',
      label: 'PLACA',
      render: item => item.placa || '—',
    },
    {
      accessor: 'motivo_traslado',
      label: 'MOTIVO',
      render: item => item.motivo_traslado || '—',
    },
    {
      accessor: 'status',
      label: 'ESTADO',
      align: 'center',
      render: item => {
        const status = STATUS_STYLE[item.status] || STATUS_STYLE.pendiente;
        const StatusIcon = status.Icon;
        return (
          <span
            className="remission-status"
            style={{ color: status.color, background: status.bg, borderColor: status.border }}
          >
            <StatusIcon size={11} />
            {status.label}
          </span>
        );
      },
    },
    {
      accessor: 'actions',
      label: 'ACCIONES',
      align: 'center',
      searchable: false,
      render: item => (
        <ButtonGroup>
          <IconTextButton
            variant="blue"
            size="sm"
            icon={<Eye size={13} />}
            onClick={() => handleDetail(item.id)}
          >
            Detalle
          </IconTextButton>
          {canUpdate && item.status === 'borrador' && (
            <IconTextButton
              variant="blue"
              size="sm"
              icon={<FileText size={13} />}
              onClick={() => handleEdit(item.id)}
            >
              Editar
            </IconTextButton>
          )}
          {canUpdate && ['borrador', 'pendiente', 'error'].includes(item.status) && (
            <IconTextButton
              variant="warning"
              size="sm"
              icon={<Send size={13} />}
              onClick={() => handleEmit(item.id)}
            >
              Emitir
            </IconTextButton>
          )}
          {item.status === 'autorizada' && item.signed_xml && (
            <>
              <IconTextButton
                variant="info"
                size="sm"
                icon={<Download size={13} />}
                onClick={() => handleDownload(item.id, 'pdf')}
              >
                PDF
              </IconTextButton>
              <IconTextButton
                variant="secondary"
                size="sm"
                icon={<FileText size={13} />}
                onClick={() => handleDownload(item.id, 'xml')}
              >
                XML
              </IconTextButton>
              {canUpdate && (
                <IconTextButton
                  variant="purple"
                  size="sm"
                  icon={<Mail size={13} />}
                  onClick={() => handleEmail(item.id)}
                >
                  Correo
                </IconTextButton>
              )}
            </>
          )}
        </ButtonGroup>
      ),
    },
  ];

  return (
    <PageTemplate
      title="Guías de Remisión"
      subtitle="Gestión tributaria y logística de guías de remisión"
      theme="business"
      error={error}
      onRetry={load}
      loading={loading}
      loadingContent={
        <TableSkeleton
          rows={5}
          columns={11}
          columnWidths={['0.9fr', '1fr', '1fr', '1fr', '1.4fr', '1.5fr', '1fr', '0.8fr', '1fr', '0.9fr', '0.8fr']}
          title="Guías de remisión"
          subtitle="Cargando guías..."
          toolbarWidth={170}
          className="einvoicing-table-skeleton"
        />
      }
    >
      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}
      <Table
        data={items}
        columns={columns}
        keyField="id"
        title="Guías de remisión"
        subtitle={`${items.length} ${items.length === 1 ? 'guía' : 'guías'}`}
        toolbar={toolbar}
        searchable={false}
        pagination
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 25, 50, 100]}
        onItemsPerPageChange={setItemsPerPage}
        loading={loading}
        emptyMessage="Sin guías de remisión"
        striped
        hoverable
        className="einvoicing-compact-table einvoicing-remissions-table"
        compact
      />

      <RemissionFormModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setEditingRemission(null);
        }}
        onSave={handleCreate}
        saving={saving}
        branches={branches}
        emissionPoints={emissionPoints}
        activeBranchId={activeBranchId}
        activeEmissionPointId={activeEmissionPointId}
        initialData={editingRemission}
      />

      <RemissionDetailsModal
        isOpen={Boolean(selectedRemission)}
        onClose={() => setSelectedRemission(null)}
        remission={selectedRemission}
      />
    </PageTemplate>
  );
}
