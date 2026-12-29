import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import PageTemplate from '../../../components/PageTemplate';
import { useSession } from '../../../context/SessionContext';
import Modal from '../../../components/General/Modal';
import Input from '../../../components/General/Input';
import CustomCombobox from '../../../components/General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../../../components/General/Button';
import SearchInput from '../../../components/General/SearchInput';
import BranchFilter from '../../../components/General/BranchFilter';
import Table from '../../../components/General/Table';
import {
  fetchWithAuth
} from '../../../config/api';
import '../../../styles/General/Components/FilterToolbarLabels.css';
import { RetornablesSkeletonTable } from './RetornablesLoadingSkeleton';
import './RetornablesPages.css';

const EMPTY_FORM = {
  name: '',
  sku: '',
  guaranteePrice: '',
  productId: ''
};

export default function RetornablesCatalogPage() {
  const { branches = [], activeBranchId } = useSession();
  const [containers, setContainers] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingContainer, setEditingContainer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState(() =>
    String(activeBranchId || branches[0]?.id || '')
  );
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const productOptions = products.map(product => ({
    value: String(product.id),
    label: `${product.name || product.product_name || product.description} · $${Number(product.selling_price) || 0}`
  }));

  useEffect(() => {
    if (!branchFilter && (activeBranchId || branches[0]?.id)) {
      setBranchFilter(String(activeBranchId || branches[0].id));
    }
  }, [activeBranchId, branches, branchFilter]);

  const filteredContainers = containers.filter(container => {
    const term = search.trim().toLowerCase();
    return !term || [
      container.name,
      container.sku,
      container.product_name
    ].some(value => String(value || '').toLowerCase().includes(term));
  });

  const loadContainers = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchWithAuth(
        `/water-distribution/containers${branchFilter
          ? `?branch_id=${encodeURIComponent(branchFilter)}`
          : ''}`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || 'No se pudo cargar el catálogo');
      }
      setContainers(Array.isArray(data.data) ? data.data : []);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWithAuth('/productos')
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || data.error || 'No se pudieron cargar los productos');
        const rows = Array.isArray(data) ? data : data?.productos ?? data?.data ?? [];
        setProducts(rows);
      })
      .catch(loadError => setError(loadError.message));
  }, []);

  useEffect(() => {
    loadContainers();
  }, [branchFilter]);

  const setField = (field, value) => {
    setForm(current => ({ ...current, [field]: value }));
  };

  const handleSave = async () => {
    const payload = {
      name: form.name,
      sku: form.sku,
      guaranteePrice: Number(form.guaranteePrice),
      productId: form.productId
    };
    try {
      const response = await fetchWithAuth(
        editingContainer
          ? `/water-distribution/containers/${editingContainer.id}?branch_id=${encodeURIComponent(branchFilter || activeBranchId || '')}`
          : `/water-distribution/containers?branch_id=${encodeURIComponent(branchFilter || activeBranchId || '')}`,
        {
          method: editingContainer ? 'PUT' : 'POST',
          body: JSON.stringify({ ...payload, branch_id: branchFilter })
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || 'No se pudo guardar el envase');
      }
      await loadContainers();
      setForm(EMPTY_FORM);
      setEditingContainer(null);
      setIsModalOpen(false);
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  const handleEdit = container => {
    setEditingContainer(container);
    setForm({
      name: container.name || '',
      sku: container.sku || '',
      guaranteePrice: String(container.guarantee_price ?? container.guaranteePrice ?? ''),
      productId: String(container.product_id || '')
    });
    setIsModalOpen(true);
  };

  const handleDelete = async container => {
    try {
      const response = await fetchWithAuth(
        `/water-distribution/containers/${container.id}?branch_id=${encodeURIComponent(branchFilter)}`,
        { method: 'DELETE' }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || 'No se pudo desactivar el envase');
      }
      await loadContainers();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const openCreate = () => {
    setEditingContainer(null);
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const columns = [
    {
      accessor: 'name',
      label: 'Nombre del envase',
      render: container => <strong>{container.name}</strong>
    },
    {
      accessor: 'sku',
      label: 'SKU',
      render: container => <code>{container.sku}</code>
    },
    {
      accessor: 'product_name',
      label: 'Producto facturable',
      render: container => container.product_name || 'Sin asociar'
    },
    {
      accessor: 'stock_quantity',
      label: 'Stock del producto',
      align: 'right',
      render: container => Number(container.stock_quantity) || 0
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: container => (
        <ButtonGroup>
          <IconTextButton
            variant="blue"
            size="sm"
            icon={<Pencil size={13} />}
            onClick={() => handleEdit(container)}
          >
            Editar
          </IconTextButton>
          <IconTextButton
            variant="danger"
            size="sm"
            icon={<Trash2 size={13} />}
            onClick={() => handleDelete(container)}
          >
            Eliminar
          </IconTextButton>
        </ButtonGroup>
      )
    }
  ];

  const toolbar = (
    <div className="compact-page-toolbar retornables-catalog-toolbar">
      <div className="compact-page-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar envases</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar envase, SKU o producto..."
          size="sm"
          className="compact-page-search"
          onClear={() => setSearch('')}
          autoFocus={false}
        />
      </div>
      {branches.length > 1 && (
        <>
          <span className="filter-toolbar-intro">Filtrar por:</span>
          <div className="filter-toolbar-control">
            <span className="filter-toolbar-control-label">Sucursal</span>
            <BranchFilter
              value={branchFilter}
              onChange={setBranchFilter}
              includeAll={false}
              className="compact-page-filter"
            />
          </div>
        </>
      )}
      {search && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<X size={14} />}
          onClick={() => setSearch('')}
        >
          Limpiar
        </IconTextButton>
      )}
      <ButtonGroup>
        <IconTextButton
          variant="success"
          size="sm"
          icon={<Plus size={15} />}
          onClick={openCreate}
        >
          Nuevo envase
        </IconTextButton>
      </ButtonGroup>
    </div>
  );

  return (
    <PageTemplate
      title="Catálogo de Envases"
      subtitle="Asocia cada envase retornable a un producto existente; el inventario se controla en ese producto"
      theme="business"
      loading={loading}
      loadingContent={(
        <div className="retornables-page retornables-skeleton" aria-label="Cargando catálogo de envases" aria-busy="true">
          <RetornablesSkeletonTable columns={5} rows={6} toolbar={false} />
        </div>
      )}
      error={error}
      onRetry={loadContainers}
    >
      <div className="retornables-page">
        <Table
          data={filteredContainers}
          columns={columns}
          keyField="id"
          title="Envases registrados"
          subtitle={search
            ? `${filteredContainers.length} de ${containers.length} envases`
            : `${containers.length} ${containers.length === 1 ? 'envase registrado' : 'envases registrados'}`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={setItemsPerPage}
          loading={loading}
          emptyMessage={search
            ? 'No se encontraron envases para esta búsqueda.'
            : 'No hay envases registrados. Usa "Nuevo envase" para crear uno.'}
          compact={true}
          className="retornables-catalog-table compact-page-table"
        />

        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={editingContainer ? 'Editar Envase' : 'Nuevo Envase'}
          size="md"
          footer={
            <ButtonGroup>
              <IconTextButton variant="" onClick={() => {
                setIsModalOpen(false);
                setEditingContainer(null);
              }}>Cancelar</IconTextButton>
              <IconTextButton
                variant="success"
                icon={<Plus size={15} />}
                disabled={!form.name || !form.sku || form.guaranteePrice === '' || !form.productId}
                onClick={handleSave}
              >
                Guardar
              </IconTextButton>
            </ButtonGroup>
          }
        >
          <div className="retornables-form retornables-form--container">
            <Input
              size="sm"
              className="retornables-container-code"
              label="COD."
              value={form.sku}
              onChange={value => setField('sku', value)}
              placeholder="Ej. BID-20L"
              required
            />
            <Input
              size="sm"
              className="retornables-container-name"
              label="Nombre"
              value={form.name}
              onChange={value => setField('name', value)}
              placeholder="Ej. Bidón 20L"
              required
            />
            <label className="retornables-form-field retornables-container-product">
              <span>Producto que se factura al vender el envase</span>
              <CustomCombobox
                forceDropup={false}Costo unitario
                size="sm"
                value={form.productId}
                onChange={value => setField('productId', value)}
                options={productOptions}
                placeholder="Selecciona un producto existente"
                ariaLabel="Producto que se factura al vender el envase"
              />
            </label>
            <Input
              size="sm"
              className="retornables-container-price"
              label="Precio de Garantía"
              type="number"
              value={form.guaranteePrice}
              onChange={value => setField('guaranteePrice', value)}
              placeholder="0.00"
              required
            />
          </div>
        </Modal>
      </div>
    </PageTemplate>
  );
}
