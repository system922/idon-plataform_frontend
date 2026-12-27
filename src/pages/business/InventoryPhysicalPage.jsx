import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import TableSkeleton from '../../components/General/TableSkeleton';


import {
  Plus,
  ArrowLeft,
  Check,
  AlertCircle,
  RotateCcw
} from 'react-feather';

import {
  FiCheckCircle, 
  FiX, 
  FiBox, 
  FiEye, 
  FiRefreshCw as FiRefreshCwIcon, 
  FiCalendar, 
  FiFileText,  
  FiUser,
  FiSearch,
  FiEdit2
} from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api'; 
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Modal from '../../components/General/Modal';
import Input from '../../components/General/Input';
import Checklist from '../../components/General/Checklist';
import CustomCombobox from '../../components/General/CustomCombobox';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── Componente de selector de fechas personalizadas ─────────────────────────
function DateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');

  const handleApply = () => {
    if (localStart && localEnd) {
      onApply(localStart, localEnd);
    }
  };

  return (
    <div className="report-date-range-picker">
      <div className="report-date-range-inputs">
        <input
          type="date"
          value={localStart}
          onChange={(e) => setLocalStart(e.target.value)}
          placeholder="Fecha inicial"
        />
        <span>a</span>
        <input
          type="date"
          value={localEnd}
          onChange={(e) => setLocalEnd(e.target.value)}
          placeholder="Fecha final"
        />
      </div>
      <div className="report-date-range-actions">
        <button onClick={onClose} className="report-btn-cancel">Cancelar</button>
        <button onClick={handleApply} className="report-btn-apply" disabled={!localStart || !localEnd}>
          Aplicar
        </button>
      </div>
    </div>
  );
}

export default function InventoryPhysicalPage() {
  const { user, activeBranchId } = useSession();
  const { getPagePermissions } = useBusinessNavigation();
  const pagePermissions = getPagePermissions('inventory', 'inventory.physical');
  const canOpenInventory = pagePermissions.canView || pagePermissions.canEdit;
  const navigate = useNavigate();
  const { showConfirm } = useConfirm();
  const alert = useAlert();

  const [inventories, setInventories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const [active, setActive] = useState(null);
  const [items, setItems] = useState([]);
  const [countDrafts, setCountDrafts] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedRawMaterials, setSelectedRawMaterials] = useState([]);
  const [inventoryType, setInventoryType] = useState('product');
  const [editingInventory, setEditingInventory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryStatusFilter, setInventoryStatusFilter] = useState('');
  const [inventoryTypeFilter, setInventoryTypeFilter] = useState('');
  const [searchItem, setSearchItem] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  
  // Filtros de fecha
  const [dateRange, setDateRange] = useState('all');
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  
  // Modal de detalle de inventario
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailInventory, setDetailInventory] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  
  // Reconteo
  const [showRecountModal, setShowRecountModal] = useState(false);
  const [recountReason, setRecountReason] = useState('');
  const [recountSaving, setRecountSaving] = useState(false);
  
  // Formulario de creación
  const [inventoryName, setInventoryName] = useState('');

  // ── Opciones de fecha ──────────────────────────────────────────────
  const dateOptions = useMemo(() => ([
    { value: 'all', label: 'Todo' },
    { value: 'today', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'custom', label: 'Personalizado' }
  ]), []);

  // ── Obtener usuario actual ──────────────────────────────────────────────
  useEffect(() => {
    const getUser = async () => {
      try {
        const res = await fetchWithAuth('/auth/me');
        if (res.ok) {
          const data = await res.json();
          setCurrentUser(data);
          setIsOwner(data?.role === 'owner' || data?.isOwner === true);
        }
      } catch (e) {
        console.error('Error obteniendo usuario:', e);
      }
    };
    getUser();
  }, []);

  // ── Carga inicial ──────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, catRes, warehouseRes, rawMaterialsRes] = await Promise.all([
        fetchWithAuth('/inventory/physical'),
        fetchWithAuth('/categories'),
        fetchWithAuth('/inventory/warehouses?scope=physical'),
        fetchWithAuth('/raw-materials'),
      ]);
      if (!invRes.ok || !catRes.ok || !warehouseRes.ok || !rawMaterialsRes.ok) {
        throw new Error('Error cargando inventarios, categorías, materias primas o bodegas');
      }
      const [inv, cat, warehouseData, rawMaterialsData] = await Promise.all([
        invRes.json(),
        catRes.json(),
        warehouseRes.json(),
        rawMaterialsRes.json(),
      ]);
      const inventoryList = Array.isArray(inv) ? inv : [];
      setInventories(inventoryList);
      if (!inventoryList.some(inventory => inventory.inventory_type === 'raw_material')) {
        setInventoryTypeFilter('');
      }
      setCategories(Array.isArray(cat) ? cat : []);
      setRawMaterials(Array.isArray(rawMaterialsData) ? rawMaterialsData : []);
      const branchId = activeBranchId ?? user?.branchId;
      const accessibleWarehouses = (Array.isArray(warehouseData) ? warehouseData : []).filter(
        warehouse =>
          warehouse.active !== false &&
          ['CENTRAL', 'SUCURSAL', 'ADICIONAL'].includes(String(warehouse.type).toUpperCase())
      );
      setWarehouses(accessibleWarehouses);
      const preferredWarehouse = accessibleWarehouses.find(
        warehouse => branchId != null &&
          String(warehouse.branch_id ?? warehouse.branchId) === String(branchId)
      ) || accessibleWarehouses.find(
        warehouse => String(warehouse.type).toUpperCase() === 'CENTRAL'
      ) || accessibleWarehouses[0];
      setSelectedWarehouse(current => (
        accessibleWarehouses.some(warehouse => String(warehouse.id) === current)
          ? current
          : String(preferredWarehouse?.id || '')
      ));
    } catch (err) {
      setError('Error cargando inventarios');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, user?.branchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const resetInventoryForm = () => {
    setModalOpen(false);
    setSelectedCategories([]);
    setSelectedRawMaterials([]);
    setInventoryType('product');
    setSelectedWarehouse(String(warehouses[0]?.id || ''));
    setInventoryName('');
    setEditingInventory(null);
  };

  // ── Crear o editar inventario ─────────────────────────────────────
  const saveInventory = async () => {
    if (editingInventory ? !pagePermissions.canEdit : !pagePermissions.canCreate) return;
    if (!editingInventory && !selectedWarehouse) {
      alert.warning('Selecciona una bodega para el conteo');
      return;
    }
    if (inventoryType === 'product' && !selectedCategories.length) {
      alert.warning('Selecciona al menos una categoría');
      return;
    }
    if (inventoryType === 'raw_material' && !selectedRawMaterials.length) {
      alert.warning('Selecciona al menos una materia prima');
      return;
    }
    try {
      const payload = {
        inventory_type: editingInventory?.inventory_type || inventoryType,
        ...(inventoryType === 'raw_material'
          ? { raw_material_ids: selectedRawMaterials }
          : { categories: selectedCategories }),
        name: inventoryName.trim()
          || editingInventory?.name
          || `Inventario ${new Date().toLocaleDateString()}`,
        ...(!editingInventory ? { warehouse_id: Number(selectedWarehouse) } : {}),
      };
      
      const res = await fetchWithAuth(
        editingInventory ? `/inventory/physical/${editingInventory.id}` : '/inventory/physical',
        {
          method: editingInventory ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al guardar el inventario');
      }
      const wasEditing = Boolean(editingInventory);
      resetInventoryForm();
      await alert.success(
        wasEditing ? 'Inventario actualizado correctamente' : 'Inventario creado correctamente',
        wasEditing ? 'Inventario actualizado' : 'Creación de Inventario Exitosa'
      );
      await loadData();
    } catch (e) {
      alert.error(e.message);
    }
  };

  const openEditInventory = async (inventory) => {
    if (
      !pagePermissions.canEdit ||
      inventory.status !== 'open' ||
      Number(inventory.counted_items || 0) > 0
    ) return;

    try {
      const res = await fetchWithAuth(`/inventory/physical/${inventory.id}`);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al cargar el inventario');
      }
      const data = await res.json();
      const inventoryData = data.inventory || inventory;
      if ((data.items || []).some(item => item.status !== 'pending')) {
        await loadData();
        alert.warning('No se puede editar un inventario que ya tiene elementos contados');
        return;
      }

      setEditingInventory(inventoryData);
      setInventoryType(inventoryData.inventory_type || 'product');
      setInventoryName(inventoryData.name || '');
      setSelectedWarehouse(String(inventoryData.warehouse_id || ''));
      setSelectedCategories(Array.isArray(data.categories) ? data.categories.map(Number) : []);
      setSelectedRawMaterials(Array.isArray(data.raw_material_ids) ? data.raw_material_ids : []);
      setModalOpen(true);
    } catch (e) {
      alert.error(e.message);
    }
  };

  // ── Abrir inventario ──────────────────────────────────────────────
  const openInventory = async (inv) => {
    if (!canOpenInventory) return;
    setLoading(true);
    try {
      const res = await fetchWithAuth(`/inventory/physical/${inv.id}`);
      if (!res.ok) throw new Error('Error al abrir inventario');
      const data = await res.json();
      setActive(data.inventory || inv);
      setItems(data.items || []);
      setCountDrafts({});
      setSearchItem('');
      setSelectedCategoryFilter('');
    } catch (e) {
      alert.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Ver detalle de inventario (modal) ────────────────────────────
  const viewDetailInventory = async (inv) => {
    try {
      setLoading(true);
      const res = await fetchWithAuth(`/inventory/physical/${inv.id}`);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(
          errorData.error ||
          errorData.message ||
          `Error al cargar detalle (HTTP ${res.status})`
        );
      }
      const data = await res.json();
      setDetailInventory(data.inventory || inv);
      setDetailItems(data.items || []);
      setShowDetailModal(true);
    } catch (e) {
      alert.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Abrir modal de reconteo ──────────────────────────────────────
  const handleOpenRecount = () => {
    if (!pagePermissions.canEdit) return;
    setRecountReason('');
    setShowRecountModal(true);
  };

  // ── Guardar reconteo y reabrir inventario ──────────────────────────
  const handleSaveRecount = async () => {
    if (!pagePermissions.canEdit) return;
    if (!recountReason.trim()) {
      alert.warning('Debes escribir el motivo del reconteo');
      return;
    }

    setRecountSaving(true);
    try {
      const res = await fetchWithAuth(`/inventory/physical/${detailInventory.id}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: recountReason }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al reabrir inventario');
      }

      const data = await res.json();
      
      setShowRecountModal(false);
      setShowDetailModal(false);
      setRecountReason('');
      
      await loadData();
      
      // Abrir el inventario reabierto
      const updatedInv = inventories.find(i => i.id === detailInventory.id);
      if (updatedInv) {
        await openInventory(updatedInv);
      }
      
      await alert.success(
        `Inventario reabierto para reconteo. Motivo: ${recountReason}`,
        'Reapertura de Inventario Exitosa'
      );
    } catch (e) {
      alert.error(e.message || 'Error al iniciar reconteo');
    } finally {
      setRecountSaving(false);
    }
  };

  // ── Ver inventario cerrado (solo owner) ────────────────────────
  const viewClosedInventory = (inv) => {
    navigate(`/business/inventory/physical/${inv.id}/view`);
  };

  // ── Actualizar conteo ─────────────────────────────────────────────
  const updateItem = async (id, value) => {
    if (!pagePermissions.canEdit || active?.status === 'closed') return false;
    const isRawMaterialInventory = active?.inventory_type === 'raw_material';
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      (isRawMaterialInventory
        ? Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-7
        : !Number.isSafeInteger(value))
    ) return false;
    try {
      const res = await fetchWithAuth(`/inventory/physical/${active.id}/items/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ counted_stock: value }),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al actualizar');
      }
      setItems((prev) =>
        prev.map((i) =>
          i.id === id
            ? {
                ...i,
                counted_stock: value,
                difference: isRawMaterialInventory
                  ? Math.round((value - Number(i.system_stock)) * 1000) / 1000
                  : value - Number(i.system_stock),
                status: 'counted',
              }
            : i
        )
      );
      return true;
    } catch (e) {
      alert.error(e.message);
      return false;
    }
  };

  const clearCountDraft = (id) => {
    setCountDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleCountBlur = async (item) => {
    const draft = countDrafts[item.id];
    if (draft === undefined) return;
    const isRawMaterialInventory = active?.inventory_type === 'raw_material';
    const validDraft = isRawMaterialInventory
      ? /^\d+(?:\.\d{1,3})?$/.test(draft)
      : /^\d+$/.test(draft);
    if (!draft || !validDraft) {
      clearCountDraft(item.id);
      return;
    }

    if (await updateItem(item.id, Number(draft))) {
      clearCountDraft(item.id);
    }
  };

  // ── Cerrar inventario ─────────────────────────────────────────────
  const closeInventory = async () => {
    if (!pagePermissions.canEdit) return;
    if (items.some((i) => i.status === 'pending')) {
      alert.warning(`Debes completar todas las ${active?.inventory_type === 'raw_material' ? 'materias primas' : 'productos'} antes de cerrar`);
      return;
    }

    const confirmed = await showConfirm({
      title: 'Cerrar inventario',
      message: '¿Estás seguro de cerrar este inventario? Esta acción no se puede deshacer.',
      confirmText: 'Cerrar',
      cancelText: 'Cancelar',
      danger: false,
    });
    if (!confirmed) return;

    setSaving(true);
    try {
      const res = await fetchWithAuth(`/inventory/physical/${active.id}/close`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'X-Business-Id': localStorage.getItem('businessId') || ''
        },
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al cerrar inventario');
      }

      const result = await res.json();
      
      setSaving(false);
      await alert.success(
        result.message || 'Inventario guardado correctamente.',
        'Inventario Guardado'
      );
      
      setActive(null);
      loadData();
    } catch (e) {
      alert.error(e.message || 'Error al cerrar inventario');
    } finally {
      setSaving(false);
    }
  };

  // ── Función para formatear fecha+hora de cierre ──
  const formatClosedDateTime = useCallback((inventory) => {
    if (inventory?.status !== 'closed') return '—';
    if (!inventory?.closed_date || !inventory?.closed_time) return '—';

    try {
      let year, month, day, hours, minutes, seconds;

      // Extraer fecha (maneja Date o string)
      if (inventory.closed_date instanceof Date) {
        year = inventory.closed_date.getFullYear();
        month = inventory.closed_date.getMonth() + 1;
        day = inventory.closed_date.getDate();
      } else {
        const dateStr = String(inventory.closed_date).split('T')[0];
        const [y, m, d] = dateStr.split('-').map(Number);
        year = y;
        month = m;
        day = d;
      }

      // Extraer hora (maneja Date o string)
      if (inventory.closed_time instanceof Date) {
        hours = inventory.closed_time.getHours();
        minutes = inventory.closed_time.getMinutes();
        seconds = inventory.closed_time.getSeconds();
      } else {
        const timeStr = String(inventory.closed_time).split('.')[0];
        const [h, m, s] = timeStr.split(':').map(Number);
        hours = h;
        minutes = m;
        seconds = s || 0;
      }

      const dateObj = new Date(year, month - 1, day, hours, minutes, seconds);
      if (!isNaN(dateObj)) {
        return dateObj.toLocaleString();
      }
      // fallback seguro
      return `${String(inventory.closed_date)} ${String(inventory.closed_time)}`;
    } catch {
      return '—';
    }
  }, []);

  // ── Calcular progreso ─────────────────────────────────────────────
  const pending = items.filter((i) => i.status === 'pending').length;
  const counted = items.filter((i) => i.status === 'counted').length;
  const progress = items.length ? Math.round((counted / items.length) * 100) : 0;

  // ── Filtrar items ──────────────────────────────────────────────────
  const filteredItems = useMemo(() => {
    let result = items;

    const query = searchItem.trim().toLowerCase();
    if (query) {
      result = result.filter((item) =>
        [item.product_name, item.product_code, item.product_barcode, item.product_description, item.unit]
          .some((value) => String(value || '').toLowerCase().includes(query))
      );
    }
    
    if (selectedCategoryFilter && active?.inventory_type !== 'raw_material') {
      result = result.filter(i => String(i.category_id) === selectedCategoryFilter);
    }
    
    return result;
  }, [items, searchItem, selectedCategoryFilter, active?.inventory_type]);

  // ── Filtrar inventarios ────────────────────────────────────────────
  const hasRawMaterialInventories = inventories.some(
    inventory => inventory.inventory_type === 'raw_material'
  );
  const filteredInventories = useMemo(() => {
    let result = inventories;

    const query = inventorySearch.trim().toLowerCase();
    if (query) {
      result = result.filter((inventory) =>
        [
          inventory.name,
          inventory.id,
          inventory.warehouse_name,
          inventory.created_by_name,
          inventory.closed_by_name,
        ].some((value) => String(value || '').toLowerCase().includes(query))
      );
    }

    if (inventoryStatusFilter) {
      result = result.filter((inventory) => inventory.status === inventoryStatusFilter);
    }

    if (hasRawMaterialInventories && inventoryTypeFilter) {
      result = result.filter(inventory =>
        (inventory.inventory_type || 'product') === inventoryTypeFilter
      );
    }
    
    if (dateRange === 'today') {
      const today = new Date().toISOString().split('T')[0];
      result = result.filter(inv => 
        inv.created_at?.split('T')[0] === today
      );
    } else if (dateRange === 'week') {
      const now = new Date();
      const weekAgo = new Date(now);
      weekAgo.setDate(weekAgo.getDate() - 7);
      const weekAgoStr = weekAgo.toISOString().split('T')[0];
      result = result.filter(inv => 
        inv.created_at?.split('T')[0] >= weekAgoStr
      );
    } else if (dateRange === 'month') {
      const now = new Date();
      const monthAgo = new Date(now);
      monthAgo.setMonth(monthAgo.getMonth() - 1);
      const monthAgoStr = monthAgo.toISOString().split('T')[0];
      result = result.filter(inv => 
        inv.created_at?.split('T')[0] >= monthAgoStr
      );
    } else if (dateRange === 'custom' && customStartDate && customEndDate) {
      result = result.filter(inv => 
        inv.created_at?.split('T')[0] >= customStartDate &&
        inv.created_at?.split('T')[0] <= customEndDate
      );
    }
    
    return result;
  }, [
    inventories,
    inventorySearch,
    inventoryStatusFilter,
    inventoryTypeFilter,
    hasRawMaterialInventories,
    dateRange,
    customStartDate,
    customEndDate
  ]);

  // ── Opciones para categorías ──────────────────────────────────────
  const categoryFilterOptions = useMemo(() => {
    const uniqueCategories = new Map();
    items.forEach(item => {
      if (item.category_id && !uniqueCategories.has(String(item.category_id))) {
        uniqueCategories.set(String(item.category_id), {
          value: String(item.category_id),
          label: item.category_name || 'Sin categoría'
        });
      }
    });
    return [
      { value: '', label: 'Todas las categorías' },
      ...Array.from(uniqueCategories.values())
    ];
  }, [items]);

  // ── Columnas para la tabla de inventarios ──────────────────────
  const inventoryColumns = [
    {
      accessor: 'name',
      label: 'Descripción',
      render: (item) => (
        <span>{item.name || `Inventario #${String(item.id).slice(0, 8)}`}</span>
      ),
    },
    {
      accessor: 'inventory_type',
      label: 'Tipo',
      render: (item) => (
        <small className={`physical-inventory-type-badge ${item.inventory_type === 'raw_material' ? 'raw-material' : ''}`}>
          {item.inventory_type === 'raw_material' ? 'Materias primas' : 'Productos'}
        </small>
      ),
    },
    {
      accessor: 'warehouse_name',
      label: 'Bodega',
      render: (item) => <span>{item.warehouse_name || 'Inventario histórico'}</span>,
    },
    {
      accessor: 'status',
      label: 'Estado',
      render: (item) => {
        const isOpen = item.status === 'open';
        return (
          <span className={`inventory-status-badge ${isOpen ? 'open' : 'closed'}`}>
            {isOpen ? 'Abierto' : 'Cerrado'}
          </span>
        );
      },
    },
    {
      accessor: 'created_by_name',
      label: 'Creado por',
      render: (item) => (
        <span>{item.created_by_name || '—'}</span>
      ),
    },
    {
      accessor: 'created_at',
      label: 'Fecha Creación',
      render: (item) => (
        <span>{new Date(item.created_at).toLocaleString()}</span>
      ),
    },
    {
      accessor: 'closed_by_name',
      label: 'Finalizado por',
      render: (item) => {
        if (item.status === 'open') return <span className="inventory-no-action">—</span>;
        return <span>{item.closed_by_name || '—'}</span>;
      },
    },
    {
      accessor: 'closed_date',
      label: 'Fecha Finalización',
      render: (item) => <span>{formatClosedDateTime(item)}</span>,
    },
    {
      accessor: 'total_items',
      label: 'Contados / total',
      align: 'center',
      render: (item) => (
        <span>
          {item.counted_items || 0}/{item.total_items || 0}
        </span>
      ),
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => {
        return (
          <div className="inventory-actions-cell">
            {pagePermissions.canView && (
              <IconTextButton
                variant="info"
                size="sm"
                inline={true}
                icon={<FiEye size={14} />}
                onClick={(e) => {
                  e.stopPropagation();
                  viewDetailInventory(item);
                }}
                title="Ver detalle"
              >
                Ver
              </IconTextButton>
            )}
            {item.status === 'open' &&
              pagePermissions.canEdit &&
              Number(item.counted_items || 0) === 0 && (
                <IconTextButton
                  variant="blue"
                  size="sm"
                  inline={true}
                  icon={<FiEdit2 size={14} />}
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditInventory(item);
                  }}
                  title="Editar nombre y categorías"
                >
                  Editar
                </IconTextButton>
              )}
            {item.status === 'open' && canOpenInventory && (
              <IconTextButton
                variant="purple"
                size="sm"
                inline={true}
                icon={<FiBox size={14} />}
                onClick={(e) => {
                  e.stopPropagation();
                  openInventory(item);
                }}
                title="Abrir inventario"
              >
                Abrir
              </IconTextButton>
            )}
          </div>
        );
      },
    },
  ];

  // ── Columnas para el modal de detalle ────────────────────────────
  const detailColumns = [
    {
      accessor: 'product_code',
      label: 'Código',
      render: (item) => <span>{item.product_code || '—'}</span>,
    },
    {
      accessor: 'product_name',
      label: detailInventory?.inventory_type === 'raw_material' ? 'Materia prima' : 'Producto',
      render: (item) => <span>{item.product_name}</span>,
    },
    {
      accessor: detailInventory?.inventory_type === 'raw_material' ? 'unit' : 'category_name',
      label: detailInventory?.inventory_type === 'raw_material' ? 'Unidad' : 'Categoría',
      render: (item) => (
        <span>{detailInventory?.inventory_type === 'raw_material' ? item.unit || '—' : item.category_name || 'Sin categoría'}</span>
      ),
    },
    {
      accessor: 'system_stock',
      label: 'Stock Sistema',
      align: 'center',
      render: (item) => <span>{item.system_stock}</span>,
    },
    {
      accessor: 'counted_stock',
      label: 'Stock Contado',
      align: 'center',
      render: (item) => (
        <span>{item.counted_stock || 0}</span>
      ),
    },
    {
      accessor: 'difference',
      label: 'Diferencia',
      align: 'center',
      render: (item) => {
        const diff = item.difference || 0;
        const className = diff > 0 ? 'diff-positive' : diff < 0 ? 'diff-negative' : 'diff-zero';
        return <span className={className}>{diff > 0 ? `+${diff}` : diff}</span>;
      },
    },
    {
      accessor: 'status',
      label: 'Estado',
      align: 'center',
      render: (item) => (
        <span className={`item-status-badge item-status-${item.status}`}>
          {item.status === 'adjusted' ? 'Ajustado' : item.status === 'counted' ? 'Contado' : 'Pendiente'}
        </span>
      ),
    },
  ];

  // ── Columnas para la tabla de conteo ────────────────────────────
  const itemsColumns = [
    {
      accessor: 'code',
      label: 'Código',
      render: (item) => (
        <span>{item.product_code || '—'}</span>
      ),
    },
    {
      accessor: 'barcode',
      label: 'Código Barras',
      render: (item) => (
        <span>{item.product_barcode || '—'}</span>
      ),
    },
    {
      accessor: 'name',
      label: active?.inventory_type === 'raw_material' ? 'Materia prima' : 'Producto',
      render: (item) => (
        <div className="product-cell">
          <div className="product-info">
            <span>{item.product_name}</span>
          </div>
        </div>
      ),
    },
    {
      accessor: 'description',
      label: 'Descripción',
      render: (item) => (
        <span>{item.product_description || '—'}</span>
      ),
    },
    {
      accessor: 'category_name',
      label: active?.inventory_type === 'raw_material' ? 'Unidad' : 'Categoría',
      render: (item) => (
        <span>{active?.inventory_type === 'raw_material' ? item.unit || '—' : item.category_name || 'Sin categoría'}</span>
      ),
    },
    {
      accessor: 'counted_stock',
      label: 'Cantidad contada',
      align: 'center',
      render: (item) => (
        <Input
          type="number"
          min="0"
          step={active?.inventory_type === 'raw_material' ? '0.001' : '1'}
          value={
            countDrafts[item.id]
            ?? (
              item.status === 'pending' || item.counted_stock == null
                ? ''
                : Number(item.counted_stock)
            )
          }
          onChange={(val) => {
            const validDraft = active?.inventory_type === 'raw_material'
              ? /^\d*(?:\.\d{0,3})?$/.test(val)
              : /^\d*$/.test(val);
            if (validDraft) {
              setCountDrafts((prev) => ({ ...prev, [item.id]: val }));
            }
          }}
          onBlur={() => handleCountBlur(item)}
          size="sm"
          disabled={!pagePermissions.canEdit || active?.status === 'closed'}
          aria-label={`Cantidad contada de ${item.product_name || (active?.inventory_type === 'raw_material' ? 'materia prima' : 'producto')}`}
        />
      ),
    },
    {
      accessor: 'status',
      label: 'Estado',
      align: 'center',
      render: (item) => (
        <span className={`item-status-badge item-status-${item.status}`}>
          {item.status === 'counted' ? 'Contado' : 'Pendiente'}
        </span>
      ),
    },
  ];

  const hasInventoryFilters = Boolean(
    inventorySearch.trim() ||
    inventoryStatusFilter ||
    inventoryTypeFilter ||
    dateRange !== 'all'
  );
  const hasItemFilters = Boolean(searchItem.trim() || selectedCategoryFilter);

  // ── Limpiar filtros ──────────────────────────────────────────────────
  const clearInventoryFilters = () => {
    setInventorySearch('');
    setInventoryStatusFilter('');
    setInventoryTypeFilter('');
    setDateRange('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setShowCustomDate(false);
    setShowDateDropdown(false);
  };

  const clearItemFilters = () => {
    setSearchItem('');
    setSelectedCategoryFilter('');
  };

  // ── Manejar cambio de rango de fecha ──────────────────────────────
  const handleDateRangeChange = (value) => {
    setDateRange(value);
    setShowDateDropdown(false);
    if (value === 'custom') {
      setShowCustomDate(true);
    } else {
      setShowCustomDate(false);
      setCustomStartDate('');
      setCustomEndDate('');
    }
  };

  const handleApplyCustomDate = (start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
    setShowCustomDate(false);
    setShowDateDropdown(false);
  };

  // ── Toolbar de la tabla de inventarios ──────────────────────────
  const inventoryToolbar = (
    <div className={`physical-inventory-toolbar${hasRawMaterialInventories ? ' physical-inventory-toolbar--with-type' : ''}`}>
      <div className="physical-inventory-filter-control physical-inventory-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar inventarios</span>
        <Input
          type="text"
          value={inventorySearch}
          onChange={setInventorySearch}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="physical-inventory-search"
          aria-label="Buscar inventarios por nombre, bodega o usuario"
          placeholder="Buscar inventario, bodega o usuario"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      {hasRawMaterialInventories && (
        <div className="physical-inventory-filter-control filter-toolbar-control">
          <span className="filter-toolbar-control-label">Tipo</span>
          <CustomCombobox
            forceDropup={false}
            options={[
              { value: '', label: 'Todos los tipos' },
              { value: 'product', label: 'Productos' },
              { value: 'raw_material', label: 'Materias primas' },
            ]}
            value={inventoryTypeFilter}
            onChange={setInventoryTypeFilter}
            placeholder="Todos los tipos"
            ariaLabel="Tipo de inventario"
            filterable={false}
            size="sm"
            className="physical-inventory-filter-combobox"
          />
        </div>
      )}
      <div className="physical-inventory-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Fecha</span>
        <CustomCombobox
          forceDropup={false}
          options={dateOptions}
          value={dateRange}
          onChange={handleDateRangeChange}
          placeholder="Seleccionar período"
          ariaLabel="Período"
          filterable={false}
          size="sm"
          className="physical-inventory-filter-combobox"
        />
      </div>
      <div className="physical-inventory-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={[
            { value: '', label: 'Todos los estados' },
            { value: 'open', label: 'Abiertos' },
            { value: 'closed', label: 'Cerrados' },
          ]}
          value={inventoryStatusFilter}
          onChange={setInventoryStatusFilter}
          placeholder="Todos los estados"
          ariaLabel="Estado"
          filterable={false}
          size="sm"
          className="physical-inventory-filter-combobox"
        />
      </div>
      {hasInventoryFilters && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={clearInventoryFilters}
          className="physical-inventory-clear-filters"
        >
          Limpiar
        </IconTextButton>
      )}
      {pagePermissions.canCreate && (
        <div className="physical-inventory-toolbar-actions">
          <ButtonGroup>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => setModalOpen(true)}
            >
              Nuevo Inventario
            </IconTextButton>
          </ButtonGroup>
        </div>
      )}
    </div>
  );

  // ── Toolbar para conteo de items ────────────────────────────────
  const itemsToolbar = (
    <div className={`physical-items-toolbar${active?.inventory_type === 'raw_material' ? ' physical-items-toolbar--raw-materials' : ''}`}>
      <div className="physical-items-filter-control physical-items-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">
          Buscar {active?.inventory_type === 'raw_material' ? 'materias primas' : 'productos'}
        </span>
        <Input
          type="text"
          value={searchItem}
          onChange={setSearchItem}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="physical-items-search"
          aria-label={`Buscar ${active?.inventory_type === 'raw_material' ? 'materias primas' : 'productos'} por nombre o código`}
          placeholder={`Buscar por ${active?.inventory_type === 'raw_material' ? 'materia prima' : 'producto'}, código o descripción`}
        />
      </div>
      {active?.inventory_type !== 'raw_material' && (
        <>
          <span className="filter-toolbar-intro">Filtrar por:</span>
          <div className="physical-items-filter-control filter-toolbar-control">
            <span className="filter-toolbar-control-label">Categoría</span>
            <CustomCombobox
              forceDropup={false}
              options={categoryFilterOptions}
              value={selectedCategoryFilter || ''}
              onChange={setSelectedCategoryFilter}
              placeholder="Todas las categorías"
              ariaLabel="Categoría"
              filterable={true}
              size="sm"
              className="physical-items-filter-combobox"
            />
          </div>
        </>
      )}
      {hasItemFilters && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={clearItemFilters}
          className="physical-items-clear-filters"
        >
          Limpiar
        </IconTextButton>
      )}
      {pagePermissions.canEdit && (
        <div className="physical-items-toolbar-actions">
          <ButtonGroup>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<Check size={14} />}
              onClick={closeInventory}
              disabled={items.length === 0 || pending > 0 || saving}
              loading={saving}
            >
              {saving ? 'Guardando...' : 'Guardar y cerrar'}
            </IconTextButton>
          </ButtonGroup>
        </div>
      )}
    </div>
  );

  // ── Botón de refrescar ──────────────────────────────────────────────────
  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCwIcon size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  // ── Opciones para categorías del filtro ─────────────────────────
  const categoryOptions = useMemo(() => [
    { value: '', label: 'Todas las categorías' },
    ...categories.map(cat => ({ value: String(cat.id), label: cat.name }))
  ], [categories]);

  const [itemsPerPage, setItemsPerPage] = useState(10);

  if (loading) {
    return (
      <PageTemplate
        title="Inventario físico"
        subtitle="Conteo y ajuste de stock"
        loading={false}
        error={error}
        onRetry={handleRefresh}
        theme="business"
        className="compact-page-template"
        headerAction={refreshButton}
      >
        <TableSkeleton 
          rows={5}
          columns={8}
          title="Inventarios Registrados"
          subtitle="Cargando inventarios..."
          columnWidths={['2fr', '0.8fr', '1.2fr', '1.5fr', '1.2fr', '1.5fr', '0.8fr', '1fr']}
          toolbarWidth={460}
          showSearch={false}
        />
      </PageTemplate>
    );
  }

  // ─── Render ────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Inventario físico"
      subtitle="Conteo y ajuste de stock"
      loading={loading}
      error={error}
      onRetry={handleRefresh}
      theme="business"
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="inventory-page">
        {/* ── LISTA DE INVENTARIOS ── */}
        {!active && (
          <div className="inventory-list-container">
            <Table
              className="physical-inventory-table"
              data={filteredInventories}
              columns={inventoryColumns}
              keyField="id"
              title="Inventarios Registrados"
              subtitle={`${filteredInventories.length} ${filteredInventories.length === 1 ? 'Inventario' : 'Inventarios'} registrados`}
              toolbar={inventoryToolbar}
              searchable={false}
              pagination={true}
              itemsPerPage={itemsPerPage}
              itemsPerPageOptions={[10, 15]}
              onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
              emptyMessage={hasInventoryFilters
                ? 'No hay inventarios que coincidan con los filtros'
                : 'No hay inventarios registrados'}
              striped={false}
              hoverable={true}
              onRowClick={(row) => (
                canOpenInventory && row.status !== 'closed' && openInventory(row)
              )}
            />
          </div>
        )}

        {/* ── DETALLE DEL INVENTARIO ABIERTO ── */}
        {active && (
          <>
            <div className="detail-header">
              <ButtonGroup>
                <IconTextButton
                  variant=""
                  size="sm"
                  icon={<ArrowLeft size={14} />}
                  onClick={() => setActive(null)}
                >
                  Volver
                </IconTextButton>
                <div className="detail-info">
                  <span className="detail-date">#{String(active.id).slice(0, 8)}</span>
                  <span className="detail-date">{active.name || 'Sin nombre'}</span>
                  <span className="detail-date">
                    {new Date(active.created_at).toLocaleString()}
                  </span>
                </div>
              </ButtonGroup>

              <div className="progress-container">
                <div className="progress-stats">
                  <FiCheckCircle size={14} className="progress-icon" />
                  <span className="progress-count">{counted}</span>
                  <span className="progress-total">
                    / {items.length} {active.inventory_type === 'raw_material' ? 'materias primas' : 'productos'} contados
                  </span>
                </div>
                <div className="progress-bar-wrapper">
                  <div
                    className={`progress-bar ${
                      progress === 100 ? 'progress-bar-green' : 'progress-bar-purple'
                    }`}
                    style={{ width: `${Math.max(progress, 2)}%` }}
                  />
                </div>
                <span
                  className={`progress-percentage ${
                    progress === 100 ? 'progress-percentage-green' : 'progress-percentage-gray'
                  }`}
                >
                  {progress}%
                </span>
              </div>
            </div>

            {/* ── TABLA DE CONTEO CON COMPONENTE TABLE ── */}
            <Table
              className="physical-items-table"
              data={filteredItems}
              columns={itemsColumns}
              keyField="id"
              title={`Contar ${active.inventory_type === 'raw_material' ? 'materias primas' : 'productos'}`}
              subtitle={`${filteredItems.length} ${filteredItems.length === 1
                ? (active.inventory_type === 'raw_material' ? 'materia prima' : 'producto')
                : (active.inventory_type === 'raw_material' ? 'materias primas' : 'productos')}`}
              toolbar={itemsToolbar}
              pagination={true}
              itemsPerPage={15}
              searchable={false}
              emptyMessage={
                hasItemFilters
                  ? `No hay ${active.inventory_type === 'raw_material' ? 'materias primas' : 'productos'} que coincidan con los filtros`
                  : `No hay ${active.inventory_type === 'raw_material' ? 'materias primas' : 'productos'} en este inventario`
              }
              striped={true}
              hoverable={true}
              bordered={false}
              compact={false}
            />
          </>
        )}

        {/* ── MODAL DE DETALLE DE INVENTARIO ── */}
        <Modal
          closeOnOverlayClick={false}
          isOpen={showDetailModal}
          onClose={() => {
          setShowDetailModal(false);
          setDetailInventory(null);
          setDetailItems([]);
          }}
          title={`Detalle de ${detailInventory?.name || 'Inventario'}  (${detailInventory?.status === 'open' ? 'Abierto' : 'Cerrado'})`}
          size="xl"
          className="inventory-detail-modal"
          footer={
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="sm"
                onClick={() => {
                setShowDetailModal(false);
                setDetailInventory(null);
                setDetailItems([]);
                }}
              >
                Cerrar
              </IconTextButton>
              {detailInventory?.status === 'closed' && pagePermissions.canEdit && (
                <IconTextButton
                  variant="warning"
                  size="sm"
                  onClick={handleOpenRecount}
                  icon={<RotateCcw size={14} />}
                >
                  Reconteo
                </IconTextButton>
              )}
              {detailInventory?.status === 'open' && canOpenInventory && pagePermissions.canEdit && (
                <IconTextButton
                  variant="success"
                  size="sm"
                  onClick={() => {
                    setShowDetailModal(false);
                    if (detailInventory) {
                      openInventory(detailInventory);
                    }
                  }}
                  icon={<FiBox size={14} />}
                >
                  Ir a contar
                </IconTextButton>
              )}
            </ButtonGroup>
          }
        >
          <div className="detail-modal-content">
            {/* Cabecera con información del inventario */}
            <div className="detail-modal-header">
              <div className="detail-modal-info-grid">
                {/* Creado por */}
                <div className="detail-modal-field">
                  <div className="detail-modal-label">
                    <FiUser size={14} />
                    <span>Creado por</span>
                  </div>
                  <span className="detail-modal-value" style={{ color: '#1a2332', fontWeight: 500 }}>
                    {detailInventory?.created_by_name || '—'}
                  </span>
                </div>
                
                {/* Fecha creación */}
                <div className="detail-modal-field">
                  <div className="detail-modal-label">
                    <FiCalendar size={14} />
                    <span>Fecha creación</span>
                  </div>
                  <span className="detail-modal-value" style={{ color: '#1a2332', fontWeight: 500 }}>
                    {detailInventory?.created_at ? new Date(detailInventory.created_at).toLocaleString() : '—'}
                  </span>
                </div>
                
                {/* Finalizado por (solo si está cerrado) */}
                {detailInventory?.status === 'closed' && (
                  <div className="detail-modal-field">
                    <div className="detail-modal-label">
                      <FiUser size={14} />
                      <span>Contado Por</span>
                    </div>
                    <span className="detail-modal-value" style={{ color: '#1a2332', fontWeight: 500 }}>
                      {detailInventory?.closed_by_name || '—'}
                    </span>
                  </div>
                )}
                
                {/* Fecha finalización (solo si está cerrado) */}
                {detailInventory?.status === 'closed' && (
                  <div className="detail-modal-field">
                    <div className="detail-modal-label">
                      <FiCalendar size={14} />
                      <span>Fecha finalización</span>
                    </div>
                    <span className="detail-modal-value" style={{ color: '#1a2332', fontWeight: 500 }}>
                      {formatClosedDateTime(detailInventory)}
                    </span>
                  </div>
                )}
                
                {/* Estado del conteo */}
                <div className="detail-modal-field">
                  <div className="detail-modal-label">
                    <FiCheckCircle size={14} />
                    <span>Conteo</span>
                  </div>
                  <span className="detail-modal-value" style={{ color: '#1a2332', fontWeight: 500 }}>
                    {detailItems.filter(i => i.status === 'counted' || i.status === 'adjusted').length} / {detailItems.length}
                  </span>
                </div>

                <div className="detail-modal-field">
                  <div className="detail-modal-label">
                    <FiBox size={14} />
                    <span>Bodega</span>
                  </div>
                  <span className="detail-modal-value" style={{ color: '#1a2332', fontWeight: 500 }}>
                    {detailInventory?.warehouse_name || '—'}
                  </span>
                </div>
                
                {/* Notas (si existen) */}
                {detailInventory?.notes && (
                  <div className="detail-modal-field detail-modal-field--wide">
                    <div className="detail-modal-label">
                      <FiFileText size={14} />
                      <span>Notas</span>
                    </div>
                    <span className="detail-modal-value" style={{ color: '#1a2332', fontWeight: 500 }}>{detailInventory.notes}</span>
                  </div>
                )}
              </div>
            </div>
            
            {/* Tabla de productos */}
            <Table
              data={detailItems}
              columns={detailColumns}
              keyField="id"
              title={detailInventory?.inventory_type === 'raw_material' ? 'Materias primas' : 'Productos'}
              subtitle={`${detailItems.length} ${detailInventory?.inventory_type === 'raw_material' ? 'materias primas' : 'productos'}`}
              pagination={true}
              itemsPerPage={10}
              searchable={true}
              searchPlaceholder={detailInventory?.inventory_type === 'raw_material'
                ? 'Buscar materia prima...'
                : 'Buscar producto...'}
              emptyMessage={`No hay ${detailInventory?.inventory_type === 'raw_material' ? 'materias primas' : 'productos'} en este inventario`}
              striped={true}
              hoverable={true}
              bordered={false}
              rowClassName={item => {
                if (item.status !== 'counted' && item.status !== 'adjusted') return '';
                const difference = Number(item.difference);
                if (!Number.isFinite(difference)) return '';
                return difference === 0
                  ? 'inventory-detail-row--correct'
                  : 'inventory-detail-row--difference';
              }}
              className="detail-modal-table"
              compact={true}
            />
            
          </div>
        </Modal>

        {/* ── MODAL DE RECONTEO ── */}
        <Modal
          closeOnOverlayClick={false}
          isOpen={showRecountModal}
          onClose={() => {
          setShowRecountModal(false);
          setRecountReason('');
          }}
          title="Reconteo de inventario"
          size="xl"
          className="recount-modal"
          footer={
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="sm"
                onClick={() => {
                setShowRecountModal(false);
                setRecountReason('');
                }}
              >
                Cancelar
              </IconTextButton>
              <IconTextButton
                variant="warning"
                onClick={handleSaveRecount}
                disabled={!recountReason.trim() || recountSaving}
                loading={recountSaving}
                icon={<RotateCcw size={14} />}
              >
                {recountSaving ? 'Reabriendo...' : 'Reabrir para Reconteo'}
              </IconTextButton>
            </ButtonGroup>
          }
        >
          <div className="recount-modal-body">
            <div className="recount-modal-icon">
              <RotateCcw size={30} />
            </div>
            <p className="recount-modal-title">
              ¿Reabrir inventario para reconteo?
            </p>
            <p className="recount-modal-subtitle">
              El inventario se reabrirá para permitir corregir los conteos.
              Esta acción registrará el motivo y el usuario que lo realizó.
            </p>
            <div className="recount-modal-field">
              <label>Motivo del reconteo *</label>
              <Input
                type="textarea"
                value={recountReason}
                onChange={setRecountReason}
                placeholder="Ej: Error en el conteo anterior, productos mal contados, etc."
                size="md"
                rows={3}
              />
            </div>
          </div>
        </Modal>

        {/* ── MODAL DE FECHAS PERSONALIZADAS ── */}
        {showCustomDate && (
          <div className="report-modal-overlay" onClick={() => setShowCustomDate(false)}>
            <div className="report-modal-box" onClick={e => e.stopPropagation()}>
              <div className="report-modal-header">
                <h2>Seleccionar fechas</h2>
                <button type="button" onClick={() => setShowCustomDate(false)} className="report-modal-close">×</button>
              </div>
              <div className="report-modal-body">
                <DateRangePicker
                  startDate={customStartDate}
                  endDate={customEndDate}
                  onApply={handleApplyCustomDate}
                  onClose={() => setShowCustomDate(false)}
                />
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL NUEVO INVENTARIO ── */}
        {(pagePermissions.canCreate || pagePermissions.canEdit) && (
          <Modal
            isOpen={modalOpen}
            onClose={resetInventoryForm}
            title={editingInventory ? 'Editar inventario físico' : 'Nuevo inventario físico'}
            size="md"
            className="inventory-modal"
            footer={
              <ButtonGroup>
                <IconTextButton
                  variant=""
                  size="sm"
                  onClick={resetInventoryForm}
                >
                  Cancelar
                </IconTextButton>
                <IconTextButton
                  variant="primary"
                  size="sm"
                  onClick={saveInventory}
                  disabled={
                    (inventoryType === 'raw_material'
                      ? selectedRawMaterials.length === 0
                      : selectedCategories.length === 0) ||
                    (!editingInventory && (!selectedWarehouse || warehouses.length === 0))
                  }
                >
                  {editingInventory ? 'Modificar inventario' : <><Plus size={14} /> Crear inventario</>}
                </IconTextButton>
              </ButtonGroup>
            }
          >
            <div className="inventory-modal-body">
              <div className={`inventory-modal-location-row${rawMaterials.length > 0 || inventoryType === 'raw_material' ? '' : ' inventory-modal-location-row--single'}`}>
                {(rawMaterials.length > 0 || inventoryType === 'raw_material') && (
                  <div className="inventory-modal-field">
                    <label>Tipo de inventario *</label>
                    <CustomCombobox
                      forceDropup={false}
                      options={[
                        { value: 'product', label: 'Productos' },
                        ...(rawMaterials.length > 0 || inventoryType === 'raw_material'
                          ? [{ value: 'raw_material', label: 'Materias primas' }]
                          : [])
                      ]}
                      value={inventoryType}
                      onChange={value => {
                        setInventoryType(value);
                        if (value === 'raw_material' && selectedRawMaterials.length === 0) {
                          setSelectedRawMaterials(rawMaterials.map(material => String(material.id)));
                        }
                      }}
                      placeholder="Seleccionar tipo"
                      filterable={false}
                      size="sm"
                      disabled={Boolean(editingInventory)}
                    />
                  </div>
                )}
                <div className="inventory-modal-field">
                  <label>Bodega del conteo *</label>
                  <CustomCombobox forceDropup={false}
                    options={warehouses.map(warehouse => ({
                      value: String(warehouse.id),
                      label: `${warehouse.type === 'CENTRAL' ? 'Bodega del negocio' : warehouse.type === 'SUCURSAL' ? 'Sucursal' : 'Adicional'}${warehouse.branch_name ? ` · ${warehouse.branch_name}` : ''} · ${warehouse.name}`
                    }))}
                    value={selectedWarehouse}
                    onChange={setSelectedWarehouse}
                    placeholder="Seleccionar bodega"
                    filterable
                    size="sm"
                    disabled={Boolean(editingInventory)}
                  />
                </div>
              </div>
              <div className="inventory-modal-field">
                <label>Descripción del inventario</label>
                <Input
                  type="text"
                  value={inventoryName}
                  onChange={setInventoryName}
                  placeholder="Ej: Inventario de agosto 2026"
                  maxLength={150}
                  size="sm"
                />
              </div>

              <p className="modal-subtitle">
                {inventoryType === 'raw_material'
                  ? 'Selecciona las materias primas que deseas incluir en el conteo físico.'
                  : 'Selecciona las categorías que deseas incluir en el conteo físico.'}
              </p>
              {inventoryType === 'raw_material' ? (
                rawMaterials.length === 0 ? (
                  <div className="modal-empty">
                    <AlertCircle size={32} className="modal-empty-icon" />
                    <p>No hay materias primas activas para inventariar</p>
                  </div>
                ) : (
                  <Checklist
                    items={rawMaterials.map(material => ({
                      id: String(material.id),
                      label: `${material.name}${material.code ? ` · ${material.code}` : ''} · ${material.unit}`
                    }))}
                    value={selectedRawMaterials}
                    onChange={setSelectedRawMaterials}
                    mode="simple"
                    variant="compact"
                    showIcons={true}
                    selectAll={true}
                  />
                )
              ) : categories.length === 0 ? (
                <div className="modal-empty">
                  <AlertCircle size={32} className="modal-empty-icon" />
                  <p>No hay categorías registradas</p>
                </div>
              ) : (
                <Checklist
                  items={categories.map((c) => ({ id: c.id, label: c.name }))}
                  value={selectedCategories}
                  onChange={setSelectedCategories}
                  mode="simple"
                  variant="compact"
                  showIcons={true}
                  selectAll={true}
                />
              )}
            </div>
          </Modal>
        )}
      </div>
    </PageTemplate>
  );
}