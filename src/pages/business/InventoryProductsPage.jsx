import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { FiCopy, FiPlus, FiRefreshCw, FiSearch, FiX } from 'react-icons/fi';
import { Edit2, Trash2 } from 'react-feather';
import { useSession } from '../../context/SessionContext';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import ProductModal from '../../components/ProductModal';
import ConfirmModal from '../../components/ConfirmModal';
import { useAlert } from '../../context/ConfirmContext';
import { useToast } from '../../components/Toast';
import { fetchWithAuth } from '../../config/api';
import { formatCurrency, calculatePVP, toNumber } from '../../utils/productUtils';
import { formatDecimalInput } from '../../utils/decimalInput';
import { ERROR_MESSAGES } from '../../constants/inventoryConstants';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import TableSkeleton from '../../components/General/TableSkeleton';
import '../../styles/General/Components/FilterToolbarLabels.css';

const isProductActive = (product) => (
  product?.is_active === true ||
  product?.is_active === 1 ||
  ['1', 'true'].includes(String(product?.is_active).toLowerCase())
);

const getProductCategoryValue = (product) => {
  const categoryId = product?.category_id;
  if (categoryId !== null && categoryId !== undefined && String(categoryId).trim()) {
    return String(categoryId);
  }

  const categoryName = String(product?.category_name || '').trim();
  return categoryName || 'uncategorized';
};

const ProductosPage = () => {
  const { user } = useSession();
  const { getPagePermissions } = useBusinessNavigation();
  const permissions = getPagePermissions('inventory', 'inventory.products');

  const [products, setProducts] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null); // null = nuevo, objeto = editar
  const [duplicating, setDuplicating] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loadError, setLoadError] = useState('');

  const { showToast, ToastContainer } = useToast();
  const alert = useAlert();

  // ── Carga de productos ──────────────────────────────────────────
  const loadProducts = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setRefreshing(true);
      setLoading(true);
    }
    setLoadError('');

    try {
      const res = await fetchWithAuth('/products?all=1');

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Error al cargar productos');
      }

      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : data?.productos ?? data?.products ?? data?.data ?? [];

      setProducts(list);
    } catch (error) {
      console.error('Error cargando productos:', error);
      setLoadError(error.message || 'Error al cargar productos');
      showToast(ERROR_MESSAGES.LOAD_PRODUCTS, 'error');
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [showToast]);

  useEffect(() => {
    loadProducts();
  }, []);

  useRealtimeSync('products', () => { void loadProducts({ silent: true }); });

  // ── Guardar producto ────────────────────────────────────────────────────
  const handleSaveProduct = useCallback(async (payload) => {
    if (editing ? !permissions.canEdit : !permissions.canCreate) return;
    if (saving) return;
    
    setSaving(true);
    try {
      const url = editing ? `/products/${editing.id}` : '/products';
      const method = editing ? 'PUT' : 'POST';
      
      const res = await fetchWithAuth(url, {
        method,
        body: JSON.stringify(payload),
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al guardar producto');
      }
      
      setModalOpen(false);
      setEditing(null);
      setDuplicating(null);
      showToast(editing ? 'Producto actualizado' : 'Producto creado', 'success');
    } catch (error) {
      showToast(error.message || ERROR_MESSAGES.SAVE_PRODUCT, 'error');
    } finally {
      setSaving(false);
    }
  }, [
    editing,
    loadProducts,
    showToast,
    saving,
    permissions.canEdit,
    permissions.canCreate,
  ]);

  // ── Eliminar producto ──────────────────────────────────────────────────
  const handleDeleteProduct = useCallback(async () => {
    if (!permissions.canDelete) return;
    if (!confirmDelete) return;
    const productName = confirmDelete.name || 'producto';
    setDeleting(true);
    try {
      const res = await fetchWithAuth(`/products/${confirmDelete.id}`, {
        method: 'DELETE',
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al eliminar producto');
      }
      
      setConfirmDelete(null);
      setDeleting(false);
      await alert.success(`Producto "${productName}" eliminado correctamente`, 'Producto Eliminado');
    } catch (error) {
      showToast(error.message || ERROR_MESSAGES.DELETE_PRODUCT, 'error');
    } finally {
      setDeleting(false);
    }
  }, [confirmDelete, loadProducts, showToast, alert, permissions.canDelete]);

  // ── Handlers para abrir/cerrar modal ──────────────────────────────────
  const handleOpenCreate = () => {
    if (!permissions.canCreate) return;
    setEditing(null);  // ⚠️ Asegurar que editing sea null para nuevo
    setDuplicating(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    if (!permissions.canEdit) return;
    setEditing(item);  // ⚠️ Pasar el objeto completo para edición
    setDuplicating(null);
    setModalOpen(true);
  };

  const handleOpenDuplicate = (item) => {
    if (!permissions.canCreate) return;
    setEditing(null);
    setDuplicating(item);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    // ⚠️ No resetear editing inmediatamente, esperar a que el modal se cierre
    setTimeout(() => {
      setEditing(null);
      setDuplicating(null);
    }, 300);
  };

  const categoryOptions = useMemo(() => {
    const categories = new Map();

    products.forEach((product) => {
      const value = getProductCategoryValue(product);
      const categoryId = product?.category_id;
      const label = String(product?.category_name || '').trim() ||
        (categoryId !== null && categoryId !== undefined && String(categoryId).trim()
          ? `Categoría ${categoryId}`
          : 'Sin categoría');
      categories.set(value, { label, value });
    });

    return [
      { label: 'Todas las categorías', value: 'all' },
      ...Array.from(categories.values()).sort((a, b) => a.label.localeCompare(b.label)),
    ];
  }, [products]);

  // ── Filtrado por búsqueda, categoría y estado ────────────────────────────
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    let result = products.filter((product) => {
      const matchesSearch = !query ||
        [product.code, product.barcode, product.name, product.category_name]
          .some((value) => String(value || '').toLowerCase().includes(query));
      const matchesCategory = selectedCategory === 'all' ||
        getProductCategoryValue(product) === selectedCategory;
      const active = isProductActive(product);
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'active' ? active : !active);

      return matchesSearch && matchesCategory && matchesStatus;
    });
    
    result = [...result].sort((a, b) => {
      if (isProductActive(a) && !isProductActive(b)) return -1;
      if (!isProductActive(a) && isProductActive(b)) return 1;
      return (a.name || '').localeCompare(b.name || '');
    });
    
    return result;
  }, [products, search, selectedCategory, statusFilter]);

  const hasActiveFilters = Boolean(
    search.trim() || selectedCategory !== 'all' || statusFilter !== 'all'
  );

  const clearFilters = () => {
    setSearch('');
    setSelectedCategory('all');
    setStatusFilter('all');
  };

  // ── Columnas ──────────────────────────────────────────────────────────
  const columns = [
    {
      accessor: 'barcode',
      label: 'CÓD. BARRAS',
      style: { width: '11%' },
      render: (item) => <span className="inventory-products-barcode">{item.barcode || '—'}</span>
    },
    {
      accessor: 'name',
      label: 'DESCRIPCIÓN',
      style: { width: '20%' },
      render: (item) => <span>{item.name}</span>
    },
    {
      accessor: 'category_name',
      label: 'CATEGORÍA',
      style: { width: '14%' },
      render: (item) => <span>{item.category_name || '—'}</span>
    },
    {
      accessor: 'pvp',
      label: 'PVP',
      style: { width: '7%' },
      render: (item) => {
        const pvp = calculatePVP(item);
        const iva = Number((pvp - toNumber(item.selling_price)).toFixed(2));
        return (
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(pvp)}</strong>
            {toNumber(item.is_taxable) > 0 && iva > 0 && (
              <small style={{ display: 'block', fontSize: 10, color: 'var(--text-muted)' }}>
                IVA {formatCurrency(iva)}
              </small>
            )}
          </div>
        );
      }
    },
    {
      accessor: 'unit_cost',
      label: 'COSTO',
      style: { width: '7%' },
      render: item => toNumber(item.unit_cost) > 0
        ? `$${formatDecimalInput(item.unit_cost)}`
        : '—'
    },
    {
      accessor: 'stock',
      label: 'STOCK',
      style: { width: '5%' },
      render: (item) => <span>{item.stock ?? 0}</span>
    },
    {
      accessor: 'is_active',
      label: 'ESTADO',
      style: { width: '8%' },
      render: (item) => (
        <span className={`${isProductActive(item) ? 'status-active' : 'status-inactive'}`}>
          {isProductActive(item) ? 'Activo' : 'Inactivo'}
        </span>
      )
    },
    {
      accessor: 'actions',
      label: 'ACCIONES',
      align: 'center',
      searchable: false,
      style: { width: '28%' },
      render: (item) => (
        <ButtonGroup className="inventory-products-row-actions">
          {permissions.canCreate && (
          <IconTextButton
            variant=""
            size="sm"
            inline={true}
            icon={<FiCopy size={12} />}
            onClick={() => handleOpenDuplicate(item)}
            title="Duplicar producto"
          >
            Duplicar
          </IconTextButton>
          )}
          {permissions.canEdit && (
          <IconTextButton
            variant="blue"
            size="sm"
            inline={true}
            icon={<Edit2 size={12} />}
            onClick={() => handleOpenEdit(item)}
            title="Editar producto"
          >
            Editar
          </IconTextButton>
          )}
          {permissions.canDelete && (
          <IconTextButton
            variant="danger"
            size="sm"
            inline={true}
            icon={<Trash2 size={12} />}
            onClick={() => setConfirmDelete({ id: item.id, name: item.name })}
            title="Eliminar producto"
          >
            Eliminar
          </IconTextButton>
          )}
        </ButtonGroup>
      )
    },
  ];

  // ── Render de fila con acciones ──────────────────────────────────────
  const renderRow = (item, index, visibleColumns = columns) => (
    <tr key={item.id || index} className={`table-row ${!isProductActive(item) ? 'users-row-inactive' : ''}`}>
      {visibleColumns.map((col, idx) => (
        <td
          key={idx}
          className={`table-cell ${col.accessor === 'actions' ? 'table-actions-cell' : ''}`}
          data-label={col.label}
          style={col.style}
        >
          {col.render ? col.render(item) : item[col.accessor]}
        </td>
      ))}
    </tr>
  );

  // ── Toolbar ────────────────────────────────────────────────────
  const toolbar = (
    <div className="inventory-products-toolbar">
      <div className="inventory-products-filter-control inventory-products-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar productos</span>
        <Input
          type="text"
          value={search}
          onChange={setSearch}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="inventory-products-search"
          aria-label="Buscar productos por código, nombre o categoría"
          placeholder="Buscar código, producto o categoría"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="inventory-products-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Categoría</span>
        <CustomCombobox
          forceDropup={false}
          options={categoryOptions}
          value={selectedCategory}
          onChange={setSelectedCategory}
          placeholder="Todas las categorías"
          ariaLabel="Categoría"
          filterable
          size="sm"
          className="inventory-products-filter-combobox"
        />
      </div>
      <div className="inventory-products-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={[
            { label: 'Todos los estados', value: 'all' },
            { label: 'Activos', value: 'active' },
            { label: 'Inactivos', value: 'inactive' },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          ariaLabel="Estado"
          size="sm"
          className="inventory-products-filter-combobox"
        />
      </div>
      {hasActiveFilters && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={clearFilters}
          className="inventory-products-clear-filters"
        >
          Limpiar
        </IconTextButton>
      )}
      {permissions.canCreate && (
        <div className="inventory-products-toolbar-actions">
          <ButtonGroup>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<FiPlus size={13} />}
              onClick={handleOpenCreate}
              disabled={saving || deleting}
              loading={saving || deleting}
            >
              Nuevo Producto
            </IconTextButton>
          </ButtonGroup>
        </div>
      )}
    </div>
  );

  // ── Botón de refrescar ──────────────────────────────────────────────────
  const refreshButton = (
    <button
      onClick={loadProducts}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  const isLoading = loading;
  const [itemsPerPage, setItemsPerPage] = useState(10);

  if (loading) {
    return (
      <PageTemplate
        title="Gestión de productos"
        subtitle="Administra los productos, incluyendo códigos, SKU, precios y stock."
        loading={false}
        error={loadError}
        onRetry={loadProducts}
        headerAction={refreshButton}
        theme="business"
        className="compact-page-template"
      >
        <TableSkeleton 
          rows={5}
          columns={7}
          title="Listado de productos"
          subtitle="Cargando productos..."
          columnWidths={['1fr', '2fr', '1.2fr', '0.8fr', '0.8fr', '0.8fr', '0.8fr']}
          toolbarWidth={160}
          showSearch={true}
        />
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Gestión de productos"
      subtitle="Administra los productos, incluyendo códigos, SKU, precios y stock."
      loading={isLoading}
      error={loadError}
      onRetry={loadProducts}
      headerAction={refreshButton}
      theme="business"
      className="compact-page-template"
    >
      <div className="productos-page">
        <ToastContainer />

        <Table
          className="inventory-products-table"
          data={filteredProducts}
          columns={columns}
          keyField="id"
          renderRow={renderRow}
          title="Listado de productos"
          subtitle={`${filteredProducts.length} ${filteredProducts.length === 1 ? 'producto' : 'productos'} registrados`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 15]}
          onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
          loading={isLoading}
          emptyMessage={hasActiveFilters ? 'No hay productos que coincidan con los filtros' : 'No hay productos registrados'}
          striped={true}
          hoverable={true}
          bordered={false}
          compact={false}
        />

        {/* ⚠️ PASAR editing CORRECTAMENTE */}
        <ProductModal
          isOpen={modalOpen}
          product={editing}  // ← editing es null para nuevo, objeto para editar
          initialProduct={duplicating}
          onSave={handleSaveProduct}
          onClose={handleCloseModal}
          isSaving={saving}
          canSave={editing ? permissions.canEdit : permissions.canCreate}
        />

        <ConfirmModal
          isOpen={!!confirmDelete}
          title="Eliminar producto"
          message={`¿Estás seguro de eliminar "${confirmDelete?.name || 'este producto'}"?`}
          danger
          confirmText="Eliminar"
          onConfirm={handleDeleteProduct}
          onCancel={() => setConfirmDelete(null)}
          isLoading={deleting}
        />
      </div>
    </PageTemplate>
  );
};

export default ProductosPage;