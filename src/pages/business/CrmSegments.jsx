import { useState, useEffect, useCallback, useMemo } from 'react';
import PageTemplate from '../../components/PageTemplate';
import '../../styles/General/Components/FilterToolbarLabels.css';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Modal from '../../components/General/Modal';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import { RefreshCw, Users, Plus, X } from 'react-feather';
import { fetchWithAuth } from '../../config/apiBase_';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import '../../styles/CrmSegments.css';
import { useSession } from '../../context/SessionContext';

// Modal para crear segmento personalizado
function CustomSegmentModal({ onClose, onSave, saving }) {
  const [form, setForm] = useState({
    name: '',
    description: '',
    color: '#6842fe',
    conditions: {
      min_spent: '',
      max_spent: '',
      min_orders: '',
      max_orders: '',
      min_avg_ticket: '',
      max_avg_ticket: '',
      days_inactive: '',
      days_active: ''
    }
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setCondition = (k, v) => setForm(f => ({ ...f, conditions: { ...f.conditions, [k]: v } }));

  const canSave = form.name.trim();

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Crear segmento personalizado"
      size="md"
      footer={
        <ButtonGroup>
          <IconTextButton
            variant=""
            size="md"
            icon={<X size={14} />}
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </IconTextButton>
          <IconTextButton
            variant="success"
            size="md"
            icon={<Plus size={14} />}
            onClick={() => onSave(form)}
            disabled={saving || !canSave}
            loading={saving}
          >
            {saving ? 'Guardando...' : 'Crear segmento'}
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="crm-segment-form">
        <p className="crm-segment-form-description">
          Define tus propios criterios de segmentación.
        </p>
          <div className="form-group">
            <label>Nombre del segmento *</label>
            <input
              type="text"
              value={form.name}
              onChange={e => set('name', e.target.value)}
              placeholder="Ej: Clientes Premium"
            />
          </div>

          <div className="form-group">
            <label>Descripción</label>
            <textarea
              value={form.description}
              onChange={e => set('description', e.target.value)}
              rows={2}
              placeholder="Descripción del segmento"
            />
          </div>

          <div className="form-group">
            <label>Color</label>
            <input
              type="color"
              value={form.color}
              onChange={e => set('color', e.target.value)}
              style={{ width: 60, height: 40, padding: 4, cursor: 'pointer' }}
            />
          </div>

          <div className="conditions-section">
            <h4>Condiciones de segmentación</h4>
            
            <div className="form-row">
              <div className="form-group">
                <label>Gasto mínimo ($)</label>
                <input
                  type="number"
                  value={form.conditions.min_spent}
                  onChange={e => setCondition('min_spent', e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="form-group">
                <label>Gasto máximo ($)</label>
                <input
                  type="number"
                  value={form.conditions.max_spent}
                  onChange={e => setCondition('max_spent', e.target.value)}
                  placeholder="Sin límite"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Órdenes mínimas</label>
                <input
                  type="number"
                  value={form.conditions.min_orders}
                  onChange={e => setCondition('min_orders', e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="form-group">
                <label>Órdenes máximas</label>
                <input
                  type="number"
                  value={form.conditions.max_orders}
                  onChange={e => setCondition('max_orders', e.target.value)}
                  placeholder="Sin límite"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Ticket promedio mínimo ($)</label>
                <input
                  type="number"
                  value={form.conditions.min_avg_ticket}
                  onChange={e => setCondition('min_avg_ticket', e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="form-group">
                <label>Ticket promedio máximo ($)</label>
                <input
                  type="number"
                  value={form.conditions.max_avg_ticket}
                  onChange={e => setCondition('max_avg_ticket', e.target.value)}
                  placeholder="Sin límite"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Días desde última compra (inactivos)</label>
                <input
                  type="number"
                  value={form.conditions.days_inactive}
                  onChange={e => setCondition('days_inactive', e.target.value)}
                  placeholder="30"
                />
              </div>
              <div className="form-group">
                <label>Días desde última compra (activos)</label>
                <input
                  type="number"
                  value={form.conditions.days_active}
                  onChange={e => setCondition('days_active', e.target.value)}
                  placeholder="7"
                />
              </div>
            </div>
          </div>
      </div>
    </Modal>
  );
}

// Modal para ver clientes del segmento
function SegmentCustomersModal({ segment, branchId, onClose }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const limit = 10;

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(limit),
        branch_id: branchId
      });
      if (search.trim()) params.set('search', search.trim());
      const response = await fetchWithAuth(`/crm/segments/${segment.id}/customers?${params}`);
      const data = await response.json();
      if (data.success) {
        setCustomers(data.data);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (err) {

    } finally {
      setLoading(false);
    }
  }, [currentPage, search, segment.id, branchId]);

  useEffect(() => {
    const timer = setTimeout(loadCustomers, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [loadCustomers, search]);

  const formatCurrency = (value) => `$${parseFloat(value || 0).toFixed(2)}`;

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={segment.name}
      size="xl"
      footer={
        <ButtonGroup>
          <IconTextButton
            variant=""
            size="md"
            icon={<X size={14} />}
            onClick={onClose}
          >
            Cerrar
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="segment-customers-modal-content">
        <p className="segment-customers-modal-summary">
          {segment.description} · {segment.count} clientes
        </p>
          <div className="compact-page-toolbar segments-modal-toolbar">
            <SearchInput
              value={search}
              onChange={value => {
                setSearch(value);
                setCurrentPage(1);
              }}
              placeholder="Buscar cliente, email o documento..."
              size="sm"
              className="compact-page-search"
              onClear={() => {
                setSearch('');
                setCurrentPage(1);
              }}
              autoFocus={false}
            />
            {search && (
              <IconTextButton
                variant="secondary"
                size="sm"
                icon={<X size={14} />}
                onClick={() => {
                  setSearch('');
                  setCurrentPage(1);
                }}
              >
                Limpiar
              </IconTextButton>
            )}
          </div>
          {loading ? (
            <div className="loading-state">Cargando clientes...</div>
          ) : customers.length === 0 ? (
            <div className="empty-state">
              {search ? 'No hay clientes que coincidan con la búsqueda' : 'No hay clientes en este segmento'}
            </div>
          ) : (
            <table className="customers-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Contacto</th>
                  <th>Órdenes</th>
                  <th>Total gastado</th>
                  <th>Ticket promedio</th>
                </tr>
              </thead>
              <tbody>
                {customers.map(customer => (
                  <tr key={customer.id}>
                    <td>
                      <div className="customer-cell">
                        <div className="customer-avatar-small">
                          {customer.name?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                        <div>
                          <div className="customer-name">{customer.name}</div>
                          <div className="customer-since">
                            Desde: {new Date(customer.created_at).toLocaleDateString('es-EC')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {customer.email && <div className="contact-item">{customer.email}</div>}
                      {customer.phone && <div className="contact-item">{customer.phone}</div>}
                      {!customer.email && !customer.phone && <span className="no-contact">Sin contacto</span>}
                    </td>
                    <td className="center">{customer.total_orders}</td>
                    <td className="center spent">{formatCurrency(customer.total_spent)}</td>
                    <td className="center">{formatCurrency(customer.avg_ticket)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {totalPages > 1 && (
            <div className="pagination">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>
                Anterior
              </button>
              <span>Página {currentPage} de {totalPages}</span>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>
                Siguiente
              </button>
            </div>
          )}
      </div>
    </Modal>
  );
}

// Componente principal
export default function CrmSegments() {
  const { getPagePermissions } = useBusinessNavigation();
  const permissions = getPagePermissions('crm', 'crm.segments');
  const { branches = [] } = useSession();
  const [segments, setSegments] = useState([]);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [selectedSegment, setSelectedSegment] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notification, setNotification] = useState(null);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);

  const showNotification = (msg, type = 'info') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const loadSegments = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await fetchWithAuth(
        `/crm/segments?branch_id=${encodeURIComponent(branchFilter)}`
      );
      const data = await response.json();
      if (data.success) {
        setSegments(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (err) {
      setError(err.message);
      showNotification('Error al cargar segmentos', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    loadSegments();
  }, [loadSegments]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadSegments();
    showNotification('Actualizando segmentos...', 'info');
  };

  const handleCreateSegment = async (form) => {
    if (saving) return; // Prevention of double submit
    try {
      setSaving(true);
      const response = await fetchWithAuth('/crm/segments/custom', {
        method: 'POST',
        body: JSON.stringify(form)
      });
      const data = await response.json();
      if (data.success) {
        setSegments(prev => [...prev, data.data]);
        setShowModal(false);
        showNotification('Segmento creado exitosamente', 'success');
      } else {
        throw new Error(data.error);
      }
    } catch (err) {
      showNotification(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (value) => `$${parseFloat(value || 0).toFixed(2)}`;
  const searchTerm = search.trim().toLowerCase();
  const filteredSegments = segments.filter(segment =>
    !searchTerm ||
    `${segment.name || ''} ${segment.description || ''}`.toLowerCase().includes(searchTerm)
  );

  const columns = [
    {
      accessor: 'name',
      label: 'Segmento',
      render: (segment) => (
        <div className="crm-segment-name-cell">
          <span
            className="crm-segment-icon"
            style={{ backgroundColor: `${segment.color || '#6842fe'}20`, color: segment.color || '#6842fe' }}
            aria-hidden="true"
          >
            {segment.icon || '🎯'}
          </span>
          <span className="crm-segment-copy">
            <strong className="crm-segment-title">{segment.name}</strong>
            <span className="crm-segment-description">
              {segment.description || 'Sin descripción'}
            </span>
          </span>
        </div>
      )
    },
    {
      accessor: 'is_custom',
      label: 'Tipo',
      render: (segment) => segment.is_custom ? 'Personalizado' : 'Automático'
    },
    {
      accessor: 'count',
      label: 'Clientes',
      align: 'center',
      render: (segment) => Number(segment.count || 0).toLocaleString('es-EC')
    },
    {
      accessor: 'avg_spent',
      label: 'Gasto promedio',
      align: 'center',
      render: (segment) => formatCurrency(segment.avg_spent)
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (segment) => (
        <ButtonGroup>
          <IconTextButton
            variant="info"
            size="sm"
            inline
            icon={<Users size={14} />}
            onClick={() => setSelectedSegment(segment)}
          >
            Ver clientes
          </IconTextButton>
        </ButtonGroup>
      )
    }
  ];

  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar crm-segments-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control">
        <span className="filter-toolbar-control-label">Buscar segmentos</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar segmento..."
          size="sm"
          className="compact-page-search"
          onClear={() => setSearch('')}
          autoFocus={false}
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
          className="compact-page-search"
          ariaLabel="Sucursal"
        />
      </div>
      {(search || branchFilter !== 'all') && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<X size={14} />}
          onClick={() => {
            setSearch('');
            setBranchFilter('all');
          }}
        >
          Limpiar
        </IconTextButton>
      )}
      {permissions.canCreate && (
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => setShowModal(true)}
          >
            Nuevo segmento
          </IconTextButton>
        </ButtonGroup>
      )}
    </div>
  );

  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <RefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  return (
    <PageTemplate
      title="Segmentación de Clientes"
      subtitle="Grupos de clientes según su comportamiento"
      loading={loading}
      loadingContent={
        <TableSkeleton
          rows={5}
          columns={5}
          title="Segmentos de clientes"
          subtitle="Cargando segmentos..."
          toolbarWidth={180}
        />
      }
      error={error}
      onRetry={loadSegments}
      className="compact-page-template"
      headerAction={
        <div className="header-actions">
          {refreshButton}
        </div>
      }
    >
      {notification && (
        <div className={`segments-notification ${notification.type}`}>
          {notification.msg}
        </div>
      )}

      <Table
        data={filteredSegments}
        columns={columns}
        keyField="id"
        title="Segmentos de clientes"
        subtitle={`${filteredSegments.length} ${filteredSegments.length === 1 ? 'segmento' : 'segmentos'}`}
        toolbar={toolbar}
        searchable={false}
        className="compact-page-table"
        pagination
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 15, 25]}
        onItemsPerPageChange={setItemsPerPage}
        loading={loading}
        emptyMessage={search
          ? 'No hay segmentos que coincidan con la búsqueda'
          : 'No hay segmentos registrados'}
        striped
        hoverable
        bordered={false}
        compact
      />

      {showModal && (
        <CustomSegmentModal
          onClose={() => setShowModal(false)}
          onSave={handleCreateSegment}
          saving={saving}
        />
      )}

      {selectedSegment && (
        <SegmentCustomersModal
          segment={selectedSegment}
          branchId={branchFilter}
          onClose={() => setSelectedSegment(null)}
        />
      )}
    </PageTemplate>
  );
}