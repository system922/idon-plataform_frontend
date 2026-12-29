import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../context/SessionContext'; 
import PageTemplate from '../../components/PageTemplate';
import { useConfirm, useAlert } from '../../context/ConfirmContext';
import { FiRefreshCw as FiRefreshCwIcon, FiPlus, FiX, FiEye, FiPackage, FiCheck, FiTruck, FiSearch, FiCalendar, FiFilter, FiChevronDown } from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api'; 
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import {
  formatDecimalInput,
  normalizeDecimalInput,
  parseDecimalInput,
} from '../../utils/decimalInput';
import '../../styles/InventoryAdjustmentsPage.css';
import TableSkeleton from '../../components/General/TableSkeleton';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import SectionTabs from '../../components/General/SectionTabs';
import '../../styles/General/Components/FilterToolbarLabels.css';


const FALLBACK_ADJUSTMENT_TYPES = [
  { code: 'cust_return', label: 'Devolución de cliente', direction: 'IN', requiresNote: false },
  { code: 'count_gain', label: 'Ajuste positivo por conteo', direction: 'IN', requiresNote: false },
  { code: 'opening_stock', label: 'Ingreso inicial', direction: 'IN', requiresNote: false },
  { code: 'bonus_in', label: 'Bonificación recibida', direction: 'IN', requiresNote: false },
  { code: 'internal_return', label: 'Devolución de consumo interno', direction: 'IN', requiresNote: false },
  { code: 'other_in', label: 'Otra entrada', direction: 'IN', requiresNote: true },
  { code: 'waste_out', label: 'Merma / desperdicio', direction: 'OUT', requiresNote: false },
  { code: 'internal_use', label: 'Consumo interno', direction: 'OUT', requiresNote: false },
  { code: 'expired_out', label: 'Vencimiento / caducidad', direction: 'OUT', requiresNote: false },
  { code: 'theft_loss', label: 'Robo / pérdida', direction: 'OUT', requiresNote: false },
  { code: 'count_loss', label: 'Ajuste negativo por conteo', direction: 'OUT', requiresNote: false },
  { code: 'supplier_return', label: 'Devolución a proveedor', direction: 'OUT', requiresNote: false },
  { code: 'donation_out', label: 'Donación', direction: 'OUT', requiresNote: false },
  { code: 'other_out', label: 'Otra salida', direction: 'OUT', requiresNote: true }
];

const mergeAdjustmentTypes = (responseData) => {
  const serverTypes = Array.isArray(responseData)
    ? responseData
    : Array.isArray(responseData?.types) ? responseData.types : [];
  const typesByCode = new Map(FALLBACK_ADJUSTMENT_TYPES.map(type => [type.code, type]));
  const additionalCodes = [];

  serverTypes.forEach(type => {
    if (!type || typeof type.code !== 'string' || !['IN', 'OUT'].includes(type.direction)) return;
    const fallbackType = typesByCode.get(type.code);
    if (!fallbackType) additionalCodes.push(type.code);
    typesByCode.set(type.code, {
      ...fallbackType,
      ...type,
      label: typeof type.label === 'string' && type.label ? type.label : fallbackType?.label || type.code,
      requiresNote: typeof type.requiresNote === 'boolean'
        ? type.requiresNote
        : Boolean(fallbackType?.requiresNote)
    });
  });

  return [
    ...FALLBACK_ADJUSTMENT_TYPES.map(type => typesByCode.get(type.code)),
    ...additionalCodes.map(code => typesByCode.get(code))
  ];
};

const getInventoryLocationLabel = inventory => {
  const warehouseName = String(inventory?.warehouse_name || '').trim();
  if (!warehouseName) return 'Bodega no disponible';

  const warehouseType = String(inventory?.warehouse_type || '').toUpperCase();
  const branchName = String(inventory?.branch_name || '').trim();
  if (warehouseType === 'CENTRAL') {
    return `Bodega del negocio · ${warehouseName}`;
  }
  if (warehouseType === 'SUCURSAL') {
    return `Sucursal${branchName ? ` · ${branchName}` : ''} · ${warehouseName}`;
  }
  if (warehouseType === 'ADICIONAL') {
    return `Bodega adicional${branchName ? ` · ${branchName}` : ''} · ${warehouseName}`;
  }
  return warehouseName;
};

export default function InventoryAdjustmentsPage() {
  const { user, activeBranchId } = useSession();
  const { getPagePermissions } = useBusinessNavigation();
  const permissions = getPagePermissions('inventory', 'inventory.adjustments');
  const navigate = useNavigate();
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [movements, setMovements] = useState([]);
  const [adjustmentTypes, setAdjustmentTypes] = useState(FALLBACK_ADJUSTMENT_TYPES);
  const [products, setProducts] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [rawMaterialsLoading, setRawMaterialsLoading] = useState(false);
  const [rawMaterialsError, setRawMaterialsError] = useState('');
  const [activeInventoryTab, setActiveInventoryTab] = useState('products');
  const [transferProducts, setTransferProducts] = useState([]);
  const [transferProductsLoading, setTransferProductsLoading] = useState(false);
  const [warehouses, setWarehouses] = useState([]);
  const [adjustmentWarehouses, setAdjustmentWarehouses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [closedInventories, setClosedInventories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showMovementsModal, setShowMovementsModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({
    from_warehouse_id: '',
    to_warehouse_id: '',
    product_id: '',
    quantity: '1'
  });
  const [selectedMovementItem, setSelectedMovementItem] = useState(null);
  const [selectedMovementInventoryType, setSelectedMovementInventoryType] = useState('product');
  const [productMovements, setProductMovements] = useState([]);
  const [movementLoading, setMovementLoading] = useState(false);
  const [movementSearch, setMovementSearch] = useState('');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [showDateDropdown, setShowDateDropdown] = useState(false);

  // Filtros para el modal de movimientos
  const [movementFilter, setMovementFilter] = useState({
    type: 'all',
    dateRange: 'all',
    startDate: '',
    endDate: ''
  });

  // Estado del modal de ajuste
  const [adjustmentMode, setAdjustmentMode] = useState('inventory');
  const [adjustmentTarget, setAdjustmentTarget] = useState('product');
  const [selectedInventory, setSelectedInventory] = useState(null);
  const [selectedInventoryType, setSelectedInventoryType] = useState('product');
  const [selectedItems, setSelectedItems] = useState([]);
  const transferProductsRequestRef = useRef(0);
  const realtimeRefreshTimerRef = useRef(null);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [isInventoryAdjusted, setIsInventoryAdjusted] = useState(false);
  const movementRequestRef = useRef(0);

  // Formulario manual
  const [form, setForm] = useState({
    product_id: '',
    raw_material_id: '',
    type: 'count_gain',
    quantity: '',
    unit_cost: '',
    warehouse_id: '',
    notes: '',
  });
  const adjustmentTypesByCode = useMemo(
    () => new Map(adjustmentTypes.map(type => [type.code, type])),
    [adjustmentTypes]
  );
  const selectedAdjustmentType = adjustmentTypesByCode.get(form.type);
  const isManualInbound = selectedAdjustmentType?.direction === 'IN';

  // ─── Opciones de período ───────────────────────────────────────────────────
  const dateOptions = useMemo(() => ([
    { value: 'all', label: 'Todo' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'quarter', label: 'Este trimestre' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' }
  ]), []);

  // ─── Opciones para categorías ─────────────────────────────────────────────
  const categoryOptions = useMemo(() => [
    { value: '', label: 'Todas las categorías' },
    ...categories.map(cat => ({ value: String(cat.id), label: cat.name }))
  ], [categories]);

  // ─── Cargar datos ──────────────────────────────────────────────────────
  const load = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError('');
      const branchId = activeBranchId ?? user?.branchId;
      const isOwner = user?.isOwner === true ||
        user?.is_owner === true ||
        String(user?.roleCode || user?.role || '').toLowerCase() === 'owner';
      const movementQuery = isOwner
        ? ''
        : branchId ? `?branch_id=${encodeURIComponent(branchId)}` : '';
      const [mv, closed, pr, cat, warehouseRes, adjustmentWarehouseRes] = await Promise.all([
        fetchWithAuth(`/inventory/movements${movementQuery}`), // ✅ SIN /api
        fetchWithAuth('/inventory/closed'), // ✅ SIN /api
        fetchWithAuth('/products'), // ✅ SIN /api
        fetchWithAuth('/categories'), // ✅ SIN /api
        fetchWithAuth('/inventory/warehouses'),
        fetchWithAuth('/inventory/warehouses?scope=adjustment'),
      ]);
      if (![mv, closed, pr, cat, warehouseRes, adjustmentWarehouseRes].every(response => response.ok)) {
        throw new Error('No se pudo cargar el inventario o las bodegas');
      }
      
      const [mvData, closedData, prData, catData, warehouseData, adjustmentWarehouseData] = await Promise.all([
        mv.json(),
        closed.json(),
        pr.json(),
        cat.json(),
        warehouseRes.json(),
        adjustmentWarehouseRes.json()
      ]);
      
      setMovements(Array.isArray(mvData) ? mvData : []);
      setClosedInventories(Array.isArray(closedData) ? closedData : []);
      setProducts(Array.isArray(prData) ? prData : []);
      setCategories(Array.isArray(catData) ? catData : []);
      const activeWarehouses = Array.isArray(warehouseData) ? warehouseData : [];
      setWarehouses(activeWarehouses);
      const branchAdjustmentWarehouses = (Array.isArray(adjustmentWarehouseData)
        ? adjustmentWarehouseData
        : []
      ).filter(warehouse =>
        warehouse.active !== false &&
        ['SUCURSAL', 'ADICIONAL'].includes(String(warehouse.type).toUpperCase()) &&
        branchId != null &&
        String(warehouse.branch_id ?? warehouse.branchId) === String(branchId)
      );
      setAdjustmentWarehouses(branchAdjustmentWarehouses);
      setForm(current => ({
        ...current,
        warehouse_id: branchAdjustmentWarehouses.some(
          warehouse => String(warehouse.id) === current.warehouse_id
        )
          ? current.warehouse_id
          : String(branchAdjustmentWarehouses[0]?.id || '')
      }));
    } catch (e) {
      setError(e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [activeBranchId, user?.branchId]);

  const loadRawMaterials = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setRawMaterialsLoading(true);
      setRawMaterialsError('');
      const response = await fetchWithAuth('/raw-materials');
      const responseData = await response.json();
      if (!response.ok) {
        throw new Error(responseData.error || responseData.message || 'No se pudieron cargar las materias primas');
      }
      const materials = Array.isArray(responseData) ? responseData : [];
      setRawMaterials(materials);
      if (materials.length === 0) setActiveInventoryTab('products');
    } catch (loadError) {
      setRawMaterialsError(loadError.message || 'No se pudieron cargar las materias primas');
    } finally {
      if (!silent) setRawMaterialsLoading(false);
    }
  }, []);

  const scheduleSilentReload = useCallback(() => {
    if (realtimeRefreshTimerRef.current) {
      clearTimeout(realtimeRefreshTimerRef.current);
    }
    realtimeRefreshTimerRef.current = setTimeout(() => {
      realtimeRefreshTimerRef.current = null;
      void load({ silent: true });
      void loadRawMaterials({ silent: true });
    }, 75);
  }, [load, loadRawMaterials]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { void loadRawMaterials(); }, [loadRawMaterials]);
  useEffect(() => {
    let cancelled = false;
    const loadAdjustmentTypes = async () => {
      try {
        const response = await fetchWithAuth('/inventory/adjustment-types');
        if (!response.ok) throw new Error('No se pudo cargar el catálogo de ajustes');
        const responseData = await response.json();
        if (!cancelled) setAdjustmentTypes(mergeAdjustmentTypes(responseData));
      } catch {
        if (!cancelled) setAdjustmentTypes(FALLBACK_ADJUSTMENT_TYPES);
      }
    };
    void loadAdjustmentTypes();
    return () => {
      cancelled = true;
    };
  }, []);
  useRealtimeSync(['inventory', 'movements', 'products'], scheduleSilentReload);
  useEffect(() => () => {
    if (realtimeRefreshTimerRef.current) {
      clearTimeout(realtimeRefreshTimerRef.current);
    }
  }, []);

  useEffect(() => {
    if (!showTransferModal || !transferForm.from_warehouse_id) {
      setTransferProducts([]);
      setTransferProductsLoading(false);
      return;
    }

    const requestId = ++transferProductsRequestRef.current;
    const loadTransferProducts = async () => {
      setTransferProductsLoading(true);
      try {
        const response = await fetchWithAuth(
          `/products?warehouse_id=${encodeURIComponent(transferForm.from_warehouse_id)}`
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || data.message || 'No se pudo cargar el stock de origen');
        }
        if (requestId === transferProductsRequestRef.current) {
          setTransferProducts(Array.isArray(data) ? data : []);
        }
      } catch (loadError) {
        if (requestId === transferProductsRequestRef.current) {
          setTransferProducts([]);
          setError(loadError.message);
        }
      } finally {
        if (requestId === transferProductsRequestRef.current) {
          setTransferProductsLoading(false);
        }
      }
    };

    loadTransferProducts();
  }, [showTransferModal, transferForm.from_warehouse_id]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // ─── Ver movimientos de un producto (Kardex) ────────────────────────────
  const viewProductMovements = (product) => {
    movementRequestRef.current += 1;
    setMovementLoading(false);
    setSelectedMovementItem(product);
    setSelectedMovementInventoryType('product');
    const productMoves = movements.filter(m => m.product_id === product.id);
    setProductMovements(productMoves);
    setMovementSearch('');
    setMovementFilter({ type: 'all', dateRange: 'all', startDate: '', endDate: '' });
    setShowMovementsModal(true);
  };

  const viewRawMaterialMovements = async (material) => {
    const requestId = movementRequestRef.current + 1;
    movementRequestRef.current = requestId;
    setSelectedMovementItem(material);
    setSelectedMovementInventoryType('raw_material');
    setProductMovements([]);
    setMovementSearch('');
    setMovementFilter({ type: 'all', dateRange: 'all', startDate: '', endDate: '' });
    setShowMovementsModal(true);
    setMovementLoading(true);

    try {
      const params = new URLSearchParams({
        inventory_type: 'raw_material',
        raw_material_id: String(material.id),
        limit: '500'
      });
      const branchId = activeBranchId ?? user?.branchId;
      const isOwner = user?.isOwner === true ||
        user?.is_owner === true ||
        String(user?.roleCode || user?.role || '').toLowerCase() === 'owner';
      if (!isOwner && branchId != null) {
        params.set('branch_id', String(branchId));
      }

      const response = await fetchWithAuth(`/inventory/movements?${params}`);
      const responseData = await response.json();
      if (!response.ok) {
        throw new Error(responseData.error || responseData.message || 'No se pudieron cargar los movimientos');
      }
      if (requestId !== movementRequestRef.current) return;
      setProductMovements(Array.isArray(responseData) ? responseData : []);
    } catch (movementError) {
      if (requestId !== movementRequestRef.current) return;
      setShowMovementsModal(false);
      setSelectedMovementItem(null);
      await alert.error(movementError.message || 'No se pudieron cargar los movimientos');
    } finally {
      if (requestId === movementRequestRef.current) {
        setMovementLoading(false);
      }
    }
  };

  // ─── Filtrar movimientos del modal ──────────────────────────────────────
  const filteredProductMovements = useMemo(() => {
    let filtered = productMovements;
    const term = movementSearch.trim().toLocaleLowerCase();

    if (term) {
      filtered = filtered.filter(movement => {
        const typeLabel = adjustmentTypesByCode.get(movement.type)?.label;
        return [movement.created_at, movement.type, typeLabel, movement.quantity, movement.unit_cost, movement.notes]
          .some(value => String(value ?? '').toLocaleLowerCase().includes(term));
      });
    }

    if (movementFilter.type === 'manual_in') {
      filtered = filtered.filter(movement =>
        adjustmentTypesByCode.get(movement.type)?.direction === 'IN' ||
        ['entrada', 'return'].includes(movement.type)
      );
    } else if (movementFilter.type === 'manual_out') {
      filtered = filtered.filter(movement =>
        adjustmentTypesByCode.get(movement.type)?.direction === 'OUT' ||
        ['salida', 'loss'].includes(movement.type)
      );
    } else if (movementFilter.type === 'purchases') {
      filtered = filtered.filter(movement => movement.type === 'purchase');
    } else if (movementFilter.type === 'sales') {
      filtered = filtered.filter(movement => ['venta', 'sale'].includes(movement.type));
    } else if (movementFilter.type === 'legacy_adjustments') {
      filtered = filtered.filter(movement => ['adjustment', 'adjustment_out'].includes(movement.type));
    }

    if (movementFilter.startDate) {
      const start = new Date(movementFilter.startDate);
      start.setHours(0, 0, 0, 0);
      filtered = filtered.filter(m => {
        const date = new Date(m.created_at);
        date.setHours(0, 0, 0, 0);
        return date >= start;
      });
    }

    if (movementFilter.endDate) {
      const end = new Date(movementFilter.endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter(m => {
        const date = new Date(m.created_at);
        return date <= end;
      });
    }

    return filtered;
  }, [productMovements, movementFilter, movementSearch, adjustmentTypesByCode]);

  // ─── Abrir modal de ajuste ──────────────────────────────────────────────
  const openModal = () => {
    setAdjustmentTarget('product');
    setAdjustmentMode('inventory');
    setSelectedInventory(null);
    setSelectedInventoryType('product');
    setSelectedItems([]);
    setInventoryItems([]);
    setIsInventoryAdjusted(false);
    setForm({
      product_id: '',
      raw_material_id: '',
      type: 'count_gain',
      quantity: '',
      unit_cost: '',
      warehouse_id: String(adjustmentWarehouses[0]?.id || ''),
      notes: ''
    });
    setError('');
    setShowModal(true);
  };

  const openRawMaterialAdjustment = (material = null) => {
    setAdjustmentTarget('raw_material');
    setAdjustmentMode('manual');
    setSelectedInventory(null);
    setSelectedInventoryType('raw_material');
    setSelectedItems([]);
    setInventoryItems([]);
    setIsInventoryAdjusted(false);
    setForm({
      product_id: '',
      raw_material_id: material ? String(material.id) : '',
      type: 'count_gain',
      quantity: '',
      unit_cost: '',
      warehouse_id: String(adjustmentWarehouses[0]?.id || ''),
      notes: ''
    });
    setError('');
    setShowModal(true);
  };

  // ─── Cargar items de un inventario seleccionado ──────────────────────
  const loadInventoryItems = async (inventoryId) => {
    try {
      const res = await fetchWithAuth(`/inventory/closed/${inventoryId}`); // ✅ SIN /api
      if (!res.ok) throw new Error('Error al cargar items');
      const data = await res.json();
      const inventoryType = data.inventory?.inventory_type || 'product';
      setSelectedInventoryType(inventoryType);
      setInventoryItems(data.items || []);
      
      const items = data.items || [];
      const allAdjusted = items.every(item => item.status === 'adjusted');
      const hasDifferences = items.some(item => item.difference !== 0);
      const hasPending = items.some(item => item.difference !== 0 && item.status !== 'adjusted');
      
      setIsInventoryAdjusted(allAdjusted && hasDifferences);
      
      if (allAdjusted && hasDifferences) {
        alert.warning(inventoryType === 'raw_material'
          ? 'Todas las materias primas de este inventario ya fueron ajustadas.'
          : 'Todos los productos de este inventario ya fueron ajustados.');
        setSelectedItems([]);
        return;
      }
      
      if (!hasDifferences) {
        alert.info('Este inventario no tiene diferencias para ajustar.');
        setSelectedItems([]);
        return;
      }
      
      const itemsWithDiff = items
        .filter(item => item.difference !== 0 && item.status !== 'adjusted')
        .map(item => inventoryType === 'raw_material' ? item.raw_material_id : item.product_id);
      setSelectedItems(itemsWithDiff);
      
    } catch (e) {
      alert.error(e.message);
    }
  };

  // ─── Aplicar ajustes de inventario ──────────────────────────────────────
  const applyInventoryAdjustments = async () => {
    if (!selectedInventory) {
      alert.warning('Selecciona un inventario');
      return;
    }

    if (selectedItems.length === 0) {
      alert.warning(`No hay ${selectedInventoryType === 'raw_material' ? 'materias primas' : 'productos'} pendientes para ajustar`);
      return;
    }

    const getInventoryItemId = item => (
      selectedInventoryType === 'raw_material' ? item.raw_material_id : item.product_id
    );
    const alreadyAdjusted = inventoryItems
      .filter(item => selectedItems.includes(getInventoryItemId(item)))
      .some(item => item.status === 'adjusted');

    if (alreadyAdjusted) {
      alert.warning('Algunos elementos seleccionados ya fueron ajustados.');
      const availableItems = inventoryItems
        .filter(item => item.difference !== 0 && item.status !== 'adjusted')
        .map(getInventoryItemId);
      setSelectedItems(availableItems);
      return;
    }

    const confirmed = await showConfirm({
      title: 'Aplicar ajustes de inventario',
      message: `¿Estás seguro de aplicar los ajustes de ${selectedItems.length} ${selectedInventoryType === 'raw_material' ? 'materia(s) prima(s)' : 'producto(s)'} del inventario #${String(selectedInventory).slice(0, 8)}? Esta acción no se puede deshacer.`,
      confirmText: 'Aplicar ajustes',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!confirmed) return;

    let result;
    setSaving(true);
    try {
      const res = await fetchWithAuth(`/inventory/closed/${selectedInventory}/apply`, { // ✅ SIN /api
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(selectedInventoryType === 'raw_material'
          ? { raw_material_ids: selectedItems }
          : { product_ids: selectedItems }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Error al aplicar ajustes');
      }

      result = await res.json();
    } catch (e) {
      alert.error(e.message);
      return;
    } finally {
      setSaving(false);
    }

    await alert.success(
      result.message || 'Ajustes aplicados correctamente',
      '✅ Ajuste aplicado'
    );

    if (selectedInventory) {
      await loadInventoryItems(selectedInventory);
    }
    await load();

    if (result.remaining === 0) {
      setShowModal(false);
      setSelectedInventory(null);
      setSelectedItems([]);
      setInventoryItems([]);
      setIsInventoryAdjusted(false);
    }
  };

  // ─── Guardar ajuste manual ──────────────────────────────────────────────
  const handleManualSave = async () => {
    const quantity = Number(form.quantity);
    const isRawMaterialAdjustment = adjustmentTarget === 'raw_material';
    const itemId = isRawMaterialAdjustment ? form.raw_material_id : form.product_id;
    const itemLabel = isRawMaterialAdjustment ? 'Materia prima' : 'Producto';
    if (!itemId || !form.type || !form.warehouse_id) {
      setError(`❌ ${itemLabel}, bodega, tipo y cantidad son requeridos`);
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError('La cantidad debe ser mayor que cero');
      return;
    }
    if (!selectedAdjustmentType) {
      setError('Selecciona un tipo de ajuste válido');
      return;
    }
    const notes = String(form.notes || '').trim();
    if ((isRawMaterialAdjustment || selectedAdjustmentType.requiresNote) && !notes) {
      setError('El motivo seleccionado requiere una nota');
      return;
    }
    const unitCost = form.unit_cost === '' ? null : parseDecimalInput(form.unit_cost);
    if (isManualInbound && unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) {
      setError('El costo unitario debe ser un número no negativo');
      return;
    }
    if (!adjustmentWarehouses.some(
      warehouse => String(warehouse.id) === String(form.warehouse_id)
    )) {
      setError('Selecciona una bodega activa de la sucursal actual');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const endpoint = isRawMaterialAdjustment
        ? `/raw-materials/${encodeURIComponent(itemId)}/movements`
        : '/inventory/movements';
      const body = isRawMaterialAdjustment
        ? {
            type: selectedAdjustmentType.code,
            quantity,
            ...(isManualInbound && unitCost !== null ? { unit_cost: unitCost } : {}),
            warehouse_id: Number(form.warehouse_id),
            reason: notes
          }
        : {
            product_id: itemId,
            type: selectedAdjustmentType.code,
            quantity,
            ...(isManualInbound && unitCost !== null ? { unit_cost: unitCost } : {}),
            warehouse_id: form.warehouse_id,
            notes
          };
      const res = await fetchWithAuth(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const responseData = await res.json();
      if (!res.ok) {
        throw new Error(responseData.error || responseData.message || 'Error al guardar');
      }
      setShowModal(false);
      setForm({
        product_id: '',
        raw_material_id: '',
        type: 'count_gain',
        quantity: '',
        unit_cost: '',
        warehouse_id: String(adjustmentWarehouses[0]?.id || ''),
        notes: ''
      });
      scheduleSilentReload();
    } catch (e) {
      setError(e.message);
      alert.error(e.message);
      return;
    } finally {
      setSaving(false);
    }

    await alert.success(
      isRawMaterialAdjustment
        ? 'Ajuste de materia prima registrado correctamente'
        : 'Ajuste manual registrado correctamente',
      isRawMaterialAdjustment ? 'Ajuste de materia prima' : 'Ajuste manual registrado'
    );
  };

  const transferSourceStock = Number(
    transferProducts.find(
      product => String(product.id) === String(transferForm.product_id)
    )?.stock || 0
  );

  const handleTransfer = async () => {
    const quantity = Number(transferForm.quantity);
    const sourceProduct = transferProducts.find(
      product => String(product.id) === String(transferForm.product_id)
    );
    if (!transferForm.from_warehouse_id || !transferForm.to_warehouse_id ||
        transferForm.from_warehouse_id === transferForm.to_warehouse_id ||
        !transferForm.product_id || !Number.isFinite(quantity) || quantity <= 0) {
      alert.warning('Completa bodegas distintas, producto y cantidad válida');
      return;
    }
    if (!sourceProduct || transferSourceStock <= 0) {
      alert.warning('El producto no tiene stock disponible en la bodega de origen');
      return;
    }
    if (quantity > transferSourceStock) {
      alert.warning(`La cantidad supera el stock de origen (${transferSourceStock})`);
      return;
    }

    let successMessage;
    setSaving(true);
    try {
      const response = await fetchWithAuth('/stock-transfers', {
        method: 'POST',
        body: JSON.stringify({
          from_warehouse_id: Number(transferForm.from_warehouse_id),
          to_warehouse_id: Number(transferForm.to_warehouse_id),
          items: [{
            item_type: 'product',
            product_id: transferForm.product_id,
            quantity
          }]
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo completar la transferencia');
      successMessage = `Transferencia ${result.transfer.transfer_number} completada`;
      setShowTransferModal(false);
      setTransferForm(current => ({ ...current, product_id: '', quantity: '1' }));
      scheduleSilentReload();
    } catch (e) {
      alert.error(e.message);
      return;
    } finally {
      setSaving(false);
    }

    await alert.success(successMessage);
  };

  // ─── Toggle selección de items ──────────────────────────────────────────
  const toggleItemSelection = (itemId) => {
    setSelectedItems(prev =>
      prev.includes(itemId)
        ? prev.filter(id => id !== itemId)
        : [...prev, itemId]
    );
  };

  const selectAllItems = () => {
    const allIds = inventoryItems
      .filter(item => item.difference !== 0 && item.status !== 'adjusted')
      .map(item => selectedInventoryType === 'raw_material' ? item.raw_material_id : item.product_id);
    setSelectedItems(allIds);
  };

  const deselectAllItems = () => {
    setSelectedItems([]);
  };

  // ─── Obtener último movimiento de un producto ──────────────────────────
  const getLastMovement = (productId) => {
    const productMoves = movements.filter(m => m.product_id === productId);
    if (productMoves.length === 0) return null;
    return productMoves.reduce((latest, current) => {
      return new Date(current.created_at) > new Date(latest.created_at) ? current : latest;
    });
  };

  // ─── Obtener nombre de categoría ──────────────────────────────────────
  const getCategoryName = (categoryId) => {
    const cat = categories.find(c => c.id === categoryId);
    return cat ? cat.name : 'Sin categoría';
  };

  // ─── Limpiar filtros ──────────────────────────────────────────────────────
  const handleClearFilters = () => {
    setSearch('');
    setSelectedCategory('');
  };

  // ─── Columnas de la tabla de productos ──────────────────────────────────
  const productColumns = [
    {
      accessor: 'code',
      label: 'Cód. Barra',
      render: (item) => (
        <span>{item.barcode || '—'}</span>
      ),
    },
    {
      accessor: 'name',
      label: 'Descripción',
      render: (item) => (
        <div className="product-description">
          <div className="product-name">{item.name}</div>
        </div>
      ),
    },
    {
      accessor: 'category_id',
      label: 'Categoría',
      render: (item) => (
        <span>{getCategoryName(item.category_id)}</span>
      ),
    },
    {
      accessor: 'stock',
      label: 'Stock',
      align: 'center',
      render: (item) => (
        <span className={`product-stock ${item.stock <= item.min_stock ? 'low' : ''}`}>
          {item.stock || 0}
        </span>
      ),
    },
    {
      accessor: 'last_movement',
      label: 'Último movimiento',
      align: 'center',
      render: (item) => {
        const last = getLastMovement(item.id);
        if (!last) return <span className="product-no-movement">Sin movimientos</span>;
        return (
          <span className="product-last-movement">
            {new Date(last.created_at).toLocaleDateString('es-EC', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </span>
        );
      }
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => {
        const count = movements.filter(m => m.product_id === item.id).length;
        return (
          <IconTextButton
            variant="info"
            size="sm"
            inline={true}
            icon={<FiEye size={14} />}
            onClick={() => viewProductMovements(item)}
            title={`Ver movimientos (${count})`}
          >
            Ver más
          </IconTextButton>
        );
      },
    },
  ];

  const rawMaterialColumns = [
    {
      accessor: 'code',
      label: 'Código',
      render: item => <span>{item.barcode || item.code || item.sku || '—'}</span>,
    },
    {
      accessor: 'name',
      label: 'Descripción',
      render: item => (
        <div className="product-description">
          <div className="product-name">{item.name}</div>
        </div>
      ),
    },
    {
      accessor: 'unit',
      label: 'Unidad',
      render: item => <span>{item.unit || '—'}</span>,
    },
    {
      accessor: 'stock',
      label: 'Stock',
      align: 'center',
      render: item => {
        const stock = Number(item.stock) || 0;
        const minStock = Number(item.min_stock) || 0;
        return (
          <span className={`product-stock ${stock <= minStock ? 'low' : ''}`}>
            {stock}
          </span>
        );
      },
    },
    {
      accessor: 'min_stock',
      label: 'Stock mínimo',
      align: 'center',
      render: item => <span>{Number(item.min_stock) || 0}</span>,
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: item => (
        <ButtonGroup>
          <IconTextButton
            variant="info"
            size="sm"
            inline={true}
            icon={<FiEye size={14} />}
            onClick={() => void viewRawMaterialMovements(item)}
            title={`Ver movimientos de ${item.name}`}
          >
            Ver más
          </IconTextButton>
          <IconTextButton
            variant="success"
            size="sm"
            inline={true}
            icon={<FiPlus size={14} />}
            onClick={() => openRawMaterialAdjustment(item)}
            disabled={!permissions.canCreate || saving}
            title={`Ajustar ${item.name}`}
          >
            Ajustar
          </IconTextButton>
        </ButtonGroup>
      ),
    },
  ];

  // ─── Columnas para el modal de movimientos (Kardex) ──────────────────────
  const movementTypeConfig = {
    entrada: { label: 'Entrada', direction: 'in', color: '#22c55e', bg: 'rgba(34,197,94,0.1)' },
    production_in: { label: 'Entrada', direction: 'in', color: '#22c55e', bg: 'rgba(34,197,94,0.1)' },
    purchase: { label: 'Entrada', direction: 'in', color: '#22c55e', bg: 'rgba(34,197,94,0.1)' },
    return: { label: 'Devolución', direction: 'in', color: '#22c55e', bg: 'rgba(34,197,94,0.1)' },
    transfer_in: { label: 'Transferencia', direction: 'in', color: '#22c55e', bg: 'rgba(34,197,94,0.1)' },
    salida: { label: 'Salida', direction: 'out', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    production: { label: 'Consumo en producción', direction: 'out', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    venta: { label: 'Venta', direction: 'out', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
    sale: { label: 'Venta', direction: 'out', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
    transfer_out: { label: 'Transferencia', direction: 'out', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    loss: { label: 'Pérdida', direction: 'out', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    adjustment_out: { label: 'Salida', direction: 'out', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    production_out: { label: 'Salida de producción', direction: 'out', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    adjustment: { label: 'Ajuste', direction: 'adjustment', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
    ...Object.fromEntries(adjustmentTypes.map(type => [
      type.code,
      type.direction === 'IN'
        ? { label: type.label, direction: 'in', color: '#22c55e', bg: 'rgba(34,197,94,0.1)' }
        : { label: type.label, direction: 'out', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' }
    ]))
  };
  const movementColumns = [
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: (item) => (
        <span className="movement-date">
          {item.created_at ? new Date(item.created_at).toLocaleString('es-EC', { 
            dateStyle: 'medium', 
            timeStyle: 'short' 
          }) : '—'}
        </span>
      )
    },
    ...(selectedMovementInventoryType === 'raw_material'
      ? [{
          accessor: 'warehouse_name',
          label: 'Bodega',
          render: item => (
            <span>
              {item.warehouse_name
                ? `${item.warehouse_type === 'CENTRAL' ? 'Central · ' : ''}${item.warehouse_name}${item.branch_name ? ` · ${item.branch_name}` : ''}`
                : 'Sin bodega registrada'}
            </span>
          )
        }]
      : []),
    {
      accessor: 'type',
      label: 'Tipo',
      render: (item) => {
        const cfg = movementTypeConfig[item.type] || {
          label: 'Movimiento',
          color: '#f59e0b',
          bg: 'rgba(245,158,11,0.1)'
        };
        return (
          <span className="movement-type-badge" style={{ background: cfg.bg, color: cfg.color }}>
            {cfg.label}
          </span>
        );
      }
    },
    {
      accessor: 'quantity',
      label: 'Cantidad',
      render: (item) => {
        const quantity = Number(item.quantity) || 0;
        const direction = movementTypeConfig[item.type]?.direction;
        const isAdjustment = direction === 'adjustment';
        const isIncoming = direction === 'in' || (!direction && quantity > 0);
        const isOutgoing = direction === 'out' || (!direction && quantity < 0);
        const sign = isAdjustment
          ? quantity > 0 ? '+' : quantity < 0 ? '−' : '±'
          : isIncoming ? '+' : isOutgoing ? '−' : '±';
        const color = isAdjustment
          ? quantity > 0 ? '#22c55e' : quantity < 0 ? '#ef4444' : '#f59e0b'
          : isIncoming ? '#22c55e' : isOutgoing ? '#ef4444' : '#f59e0b';

        return (
          <span className="movement-quantity" style={{ color }}>
            {sign}{Math.abs(quantity)}
          </span>
        );
      }
    },
    {
      accessor: 'unit_cost',
      label: 'Costo unit.',
      render: (item) => (
        <span className="movement-cost">
          {item.unit_cost !== null && item.unit_cost !== undefined
            ? `$${formatDecimalInput(item.unit_cost)}`
            : '—'}
        </span>
      )
    },
    {
      accessor: 'notes',
      label: 'Notas',
      render: (item) => (
        <span className="movement-notes" title={item.notes}>
          {item.notes || '—'}
        </span>
      )
    },
  ];

  // ─── Opciones para combobox ────────────────────────────────────────────
  const productOptions = products.map(p => ({
    label: `${p.name}${p.code ? ` (${p.code})` : ''}`,
    value: p.id,
  }));
  const rawMaterialOptions = rawMaterials.map(material => ({
    label: `${material.name}${material.code ? ` (${material.code})` : ''} — stock total: ${Number(material.stock) || 0} ${material.unit || ''}`.trim(),
    value: String(material.id),
  }));
  const manualSelectedProduct = products.find(
    product => String(product.id) === String(form.product_id)
  );
  const manualSelectedRawMaterial = rawMaterials.find(
    material => String(material.id) === String(form.raw_material_id)
  );

  const transferProductOptions = transferProducts.map(product => {
    const stock = Number(product.stock || 0);
    return {
      label: `${product.name}${product.code ? ` (${product.code})` : ''} — stock: ${stock}`,
      value: product.id,
      disabled: stock <= 0
    };
  });

  const typeOptions = [
    { label: 'Entradas (+stock)', value: '__adjustment_group_in__', disabled: true },
    ...adjustmentTypes
      .filter(type => type.direction === 'IN')
      .map(type => ({ label: type.label, value: type.code })),
    { label: 'Salidas (−stock)', value: '__adjustment_group_out__', disabled: true },
    ...adjustmentTypes
      .filter(type => type.direction === 'OUT')
      .map(type => ({ label: type.label, value: type.code }))
  ];

  const movementTypeOptions = [
    { label: 'Todos', value: 'all' },
    { label: 'Entradas manuales', value: 'manual_in' },
    { label: 'Salidas manuales', value: 'manual_out' },
    { label: 'Compras', value: 'purchases' },
    { label: 'Ventas', value: 'sales' },
    { label: 'Ajustes legacy', value: 'legacy_adjustments' },
  ];

  const inventoryOptions = useMemo(() => {
    return closedInventories
      .filter(inv => {
        if ((inv.inventory_type || 'product') !== adjustmentTarget) return false;
        const items = inv.items || [];
        const hasPending = items.some(item => item.difference !== 0 && item.status !== 'adjusted');
        return hasPending;
      })
      .map(inv => {
        const items = inv.items || [];
        const pendingCount = items.filter(item => item.difference !== 0 && item.status !== 'adjusted').length;
        const totalDiff = items.filter(item => item.difference !== 0).length;
        const itemLabel = adjustmentTarget === 'raw_material' ? 'materias primas' : 'productos';
        const inventoryName = inv.name || `Inventario #${String(inv.id).slice(0, 8)}`;
        const closedDate = inv.closed_date ? new Date(inv.closed_date).toLocaleDateString() : '—';
        
        return {
          label: `${inventoryName} · ${closedDate} · ${getInventoryLocationLabel(inv)} (${pendingCount} ${itemLabel} pendientes de ${totalDiff})`,
          value: String(inv.id),
        };
      });
  }, [closedInventories, adjustmentTarget]);

  const selectedClosedInventory = useMemo(
    () => closedInventories.find(inv => String(inv.id) === String(selectedInventory)) || null,
    [closedInventories, selectedInventory]
  );

  // ─── Toolbar ─────────────────────────────────────────────────────────────
  const toolbar = (
    <div className={`inventory-adjustments-toolbar${activeInventoryTab === 'raw_materials' ? ' inventory-adjustments-toolbar--raw-materials' : ''}${activeInventoryTab === 'raw_materials' && permissions.canCreate ? ' inventory-adjustments-toolbar--raw-materials-with-actions' : ''}`}>
      <div className="inventory-adjustments-filter-control inventory-adjustments-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">
          Buscar {activeInventoryTab === 'products' ? 'productos' : 'materias primas'}
        </span>
        <Input
          type="text"
          value={search}
          onChange={setSearch}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="inventory-adjustments-search-input"
          aria-label={`Buscar ${activeInventoryTab === 'products' ? 'productos' : 'materias primas'} por nombre o código`}
          placeholder="Buscar por nombre o código"
        />
      </div>

      {activeInventoryTab === 'products' && (
        <>
          <span className="filter-toolbar-intro">Filtrar por:</span>
          <div className="inventory-adjustments-filter-control filter-toolbar-control">
            <span className="filter-toolbar-control-label">Categoría</span>
            <CustomCombobox
              forceDropup={false}
              options={categoryOptions}
              value={selectedCategory || ''}
              onChange={setSelectedCategory}
              placeholder="Todas las categorías"
              ariaLabel="Categoría"
              filterable
              size="sm"
              className="inventory-adjustments-filter-combobox"
            />
          </div>
        </>
      )}

      {(search.trim() || selectedCategory) && (
        <IconTextButton
          variant=""
          size="md"
          icon={<FiX size={14} />}
          onClick={handleClearFilters}
          className="inventory-adjustments-clear-filters"
        >
          Limpiar filtros
        </IconTextButton>
      )}

      {activeInventoryTab === 'products' && (
        <ButtonGroup className="inventory-adjustments-toolbar-actions">
          {permissions.canEdit && <IconTextButton
            variant="blue"
            size="sm"
            icon={<FiTruck size={13} />}
            onClick={() => {
              const centralId = String(warehouses.find(
                warehouse => String(warehouse.type).toUpperCase() === 'CENTRAL'
              )?.id || '');
              const branchId = String(warehouses.find(
                warehouse => String(warehouse.type).toUpperCase() === 'SUCURSAL'
              )?.id || '');
              setTransferForm(current => ({
                ...current,
                from_warehouse_id: current.from_warehouse_id || centralId,
                to_warehouse_id: current.to_warehouse_id || branchId
              }));
              setShowTransferModal(true);
            }}
            disabled={saving || warehouses.length < 2}
          >
            Transferir stock
          </IconTextButton>}
          {permissions.canCreate && <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={13} />}
            onClick={openModal}
            disabled={saving}
            loading={saving}
          >
            Nuevo ajuste
          </IconTextButton>}
        </ButtonGroup>
      )}
      {activeInventoryTab === 'raw_materials' && permissions.canCreate && (
        <ButtonGroup className="inventory-adjustments-toolbar-actions">
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={13} />}
            onClick={() => openRawMaterialAdjustment()}
            disabled={saving}
            loading={saving}
          >
            Nuevo ajuste
          </IconTextButton>
        </ButtonGroup>
      )}
    </div>
  );

  // ─── Botón de refrescar ──────────────────────────────────────────────────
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

  // ─── Filtrar productos ──────────────────────────────────────────────────
  const filteredProducts = useMemo(() => {
    let result = products;
    
    const term = search.trim().toLocaleLowerCase();
    if (term) {
      result = result.filter(product =>
        [
          product.name,
          product.code,
          product.barcode,
          product.product_code,
          product.description,
        ].some(value => String(value ?? '').toLocaleLowerCase().includes(term))
      );
    }
    
    if (selectedCategory) {
      result = result.filter(p => String(p.category_id) === selectedCategory);
    }
    
    return result;
  }, [products, search, selectedCategory]);

  const filteredRawMaterials = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return rawMaterials;
    return rawMaterials.filter(material =>
      [
        material.name,
        material.code,
        material.barcode,
        material.sku,
        material.description,
      ].some(value => String(value ?? '').toLocaleLowerCase().includes(term))
    );
  }, [rawMaterials, search]);

  // ─── Estadísticas ──────────────────────────────────────────────────────
  const stats = activeInventoryTab === 'products'
    ? [
        { label: 'Total productos', value: products.length },
        { label: 'Con movimientos', value: products.filter(p => movements.some(m => m.product_id === p.id)).length },
        { label: 'Sin movimientos', value: products.filter(p => !movements.some(m => m.product_id === p.id)).length },
        { label: 'Stock bajo', value: products.filter(p => p.stock <= p.min_stock).length },
      ]
    : [
        { label: 'Total materias primas', value: rawMaterials.length },
        { label: 'Con existencias', value: rawMaterials.filter(material => Number(material.stock) > 0).length },
        { label: 'Sin existencias', value: rawMaterials.filter(material => Number(material.stock) <= 0).length },
        { label: 'Stock bajo', value: rawMaterials.filter(material =>
          Number(material.stock) <= Number(material.min_stock || 0)
        ).length },
      ];
  const showRawMaterialsTab = rawMaterials.length > 0 || Boolean(rawMaterialsError);

  // ─── Modal Footer ──────────────────────────────────────────────────────
  const modalFooter = (
    <>
      {error && <div className="modal-error-text">⚠️ {error}</div>}
      <ButtonGroup>
        <IconTextButton
          variant=""
          size="md"
          icon={<FiX size={14} />}
          onClick={() => {
            setShowModal(false);
            setSelectedInventory(null);
            setSelectedInventoryType(adjustmentTarget);
            setSelectedItems([]);
            setInventoryItems([]);
            setIsInventoryAdjusted(false);
            setError('');
          }}
          disabled={saving}
        >
          Cancelar
        </IconTextButton>
        {adjustmentMode === 'inventory' ? (
          <IconTextButton
            variant="success"
            size="md"
            icon={<FiCheck size={14} />}
            onClick={applyInventoryAdjustments}
            disabled={
              !permissions.canEdit ||
              saving ||
              !selectedInventory ||
              selectedItems.length === 0 ||
              isInventoryAdjusted
            }
            loading={saving}
          >
            Aplicar ({selectedItems.length})
          </IconTextButton>
        ) : (
          <IconTextButton
            variant="success"
            size="md"
            icon={<FiPlus size={14} />}
            onClick={handleManualSave}
            disabled={
              !permissions.canCreate ||
              saving ||
              !(adjustmentTarget === 'raw_material' ? form.raw_material_id : form.product_id) ||
              !form.type ||
              !form.quantity
            }
            loading={saving}
          >
            Guardar
          </IconTextButton>
        )}
      </ButtonGroup>
    </>
  );
  

  const [itemsPerPage, setItemsPerPage] = useState(10);

  if (loading) {
    return (
      <PageTemplate
        title="Ajustes de inventario"
        subtitle="Kardex de productos y materias primas, ajustes de stock"
        loading={false}
        error={error}
        onRetry={handleRefresh}
        theme="business"
        className="compact-page-template"
        headerAction={refreshButton}
      >
        <TableSkeleton 
          rows={5}
          columns={6}
          title="Kardex de Productos"
          subtitle="Cargando productos..."
          columnWidths={['1.2fr', '2.2fr', '1.2fr', '0.8fr', '1.5fr', '0.8fr']}
          toolbarWidth={160}
          showSearch={true}
        />
      </PageTemplate>
    );
  }

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Ajustes de inventario"
      subtitle="Kardex de productos y materias primas, ajustes de stock"
      loading={loading}
      error={error}
      onRetry={handleRefresh}
      theme="business"
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="adjustments-page">
        {showRawMaterialsTab && (
          <SectionTabs
            items={[
              { id: 'products', label: `Productos (${products.length})` },
              {
                id: 'raw_materials',
                label: rawMaterials.length
                  ? `Materias primas (${rawMaterials.length})`
                  : 'Materias primas',
              },
            ]}
            activeKey={activeInventoryTab}
            onChange={tab => {
              setActiveInventoryTab(tab);
              setSelectedCategory('');
            }}
            ariaLabel="Tipo de inventario"
            idPrefix="inventory-adjustments"
          />
        )}

        <section
          className="rd-kpi-strip"
          aria-label={activeInventoryTab === 'products' ? 'Resumen de productos' : 'Resumen de materias primas'}
        >
          {stats.map(stat => (
            <div key={stat.label} className="rd-kpi">
              <div className="rd-kpi-label">{stat.label}</div>
              <div className="rd-kpi-value">{stat.value}</div>
            </div>
          ))}
        </section>

        {activeInventoryTab === 'products' ? (
          <Table
            data={filteredProducts}
            columns={productColumns}
            keyField="id"
            title="Kardex de Productos"
            subtitle={`${filteredProducts.length} ${filteredProducts.length === 1 ? 'producto' : 'productos'}`}
            toolbar={toolbar}
            searchable={false}
            pagination={true}
            itemsPerPage={itemsPerPage}
            itemsPerPageOptions={[10, 15]}
            onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
            loading={loading}
            emptyMessage={search || selectedCategory
              ? 'No hay productos que coincidan con los filtros'
              : 'No hay productos registrados'}
            striped={true}
            hoverable={true}
            bordered={false}
            compact={false}
            className="inventory-adjustments-table"
          />
        ) : (
          <>
            {rawMaterialsError && (
              <div
                className="inventory-adjustments-raw-materials-error"
                role="alert"
              >
                <span>{rawMaterialsError}</span>
                <IconTextButton
                  variant=""
                  size="sm"
                  icon={<FiRefreshCwIcon size={13} />}
                  onClick={() => void loadRawMaterials()}
                  loading={rawMaterialsLoading}
                  disabled={rawMaterialsLoading}
                >
                  Reintentar
                </IconTextButton>
              </div>
            )}
            {rawMaterialsLoading && rawMaterials.length === 0 ? (
              <TableSkeleton
                rows={5}
                columns={5}
                title="Inventario de materias primas"
                subtitle="Cargando materias primas..."
                showSearch={true}
              />
            ) : rawMaterials.length > 0 ? (
              <Table
                data={filteredRawMaterials}
                columns={rawMaterialColumns}
                keyField="id"
                title="Inventario de materias primas"
                subtitle={`${filteredRawMaterials.length} ${filteredRawMaterials.length === 1 ? 'materia prima' : 'materias primas'}`}
                toolbar={toolbar}
                searchable={false}
                pagination={true}
                itemsPerPage={itemsPerPage}
                itemsPerPageOptions={[10, 15]}
                onItemsPerPageChange={setItemsPerPage}
                loading={rawMaterialsLoading}
                emptyMessage={search
                  ? 'No hay materias primas que coincidan con la búsqueda'
                  : 'No hay materias primas registradas'}
                striped={true}
                hoverable={true}
                bordered={false}
                compact={false}
                className="inventory-adjustments-table"
              />
            ) : null}
          </>
        )}

        {/* Modal de movimientos del producto (Kardex) */}
        <Modal
          closeOnOverlayClick={false}
          isOpen={showMovementsModal}
          onClose={() => {
          movementRequestRef.current += 1;
          setShowMovementsModal(false);
          setSelectedMovementItem(null);
          setProductMovements([]);
          setMovementSearch('');
          setMovementLoading(false);
          setMovementFilter({ type: 'all', dateRange: 'all', startDate: '', endDate: '' });
          }}
          title={`Kardex - ${selectedMovementItem?.name || ''}`}
          size="xl"
          className="movements-modal"
        >
          <div className="movements-modal-body">
            {/* Información del artículo */}
            <div className="movements-product-info">
              <div className="movements-product-detail">
                <span className="movements-product-label">
                  {selectedMovementInventoryType === 'raw_material' ? 'Código:' : 'Cód. barra:'}
                </span>
                <span className="movements-product-value">
                  {selectedMovementItem?.barcode || selectedMovementItem?.code || '—'}
                </span>
              </div>
              <div className="movements-product-detail">
                <span className="movements-product-label">
                  {selectedMovementInventoryType === 'raw_material' ? 'Unidad:' : 'Categoría:'}
                </span>
                <span className="movements-product-value">
                  {selectedMovementInventoryType === 'raw_material'
                    ? selectedMovementItem?.unit || '—'
                    : getCategoryName(selectedMovementItem?.category_id)}
                </span>
              </div>
              <div className="movements-product-detail">
                <span className="movements-product-label">Stock actual:</span>
                <span className="movements-product-value movements-product-stock">
                  {selectedMovementItem?.stock || 0}
                </span>
              </div>
              <div className="movements-product-detail">
                <span className="movements-product-label">Total movimientos:</span>
                <span className="movements-product-value">{filteredProductMovements.length}</span>
              </div>
            </div>

            {/* Filtros del modal */}
            <div className="movements-filters">
              <div className="movements-search-control filter-toolbar-control">
                <span className="filter-toolbar-control-label">Buscar movimientos</span>
                <Input
                  type="text"
                  value={movementSearch}
                  onChange={setMovementSearch}
                  size="sm"
                  icon={<FiSearch size={14} />}
                  clearable
                  className="movements-search-input"
                  aria-label="Buscar movimientos"
                  placeholder="Buscar por fecha, tipo, cantidad o notas"
                />
              </div>

              <div className="movements-type-control filter-toolbar-control">
                <span className="filter-toolbar-control-label">Tipo</span>
                <CustomCombobox forceDropup={false}
                  options={movementTypeOptions}
                  value={movementFilter.type}
                  onChange={(value) => setMovementFilter(f => ({ ...f, type: value }))}
                  placeholder="Todos los tipos"
                  dropup={true}
                  filterable={false}
                  size="sm"
                />
              </div>

              <div className="movements-date-control filter-toolbar-control">
                <span className="filter-toolbar-control-label">Fecha</span>
                <div className="report-dropdown">
                  <button
                    onClick={() => setShowDateDropdown(!showDateDropdown)}
                    className="report-date-btn"
                  >
                    <FiCalendar size={14} />
                    {movementFilter.dateRange === 'custom'
                      ? 'Personalizado'
                      : dateOptions.find(o => o.value === movementFilter.dateRange)?.label || 'Todo'}
                    <FiChevronDown size={12} />
                  </button>
                  {showDateDropdown && (
                    <div className="report-dropdown-menu">
                      {dateOptions.map(option => (
                        <button
                          key={option.value}
                          onClick={() => {
                            setMovementFilter(f => ({
                              ...f,
                              dateRange: option.value,
                              startDate: '',
                              endDate: ''
                            }));
                            setShowDateDropdown(false);
                          }}
                          className={movementFilter.dateRange === option.value ? 'active' : ''}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Fechas personalizadas */}
                {movementFilter.dateRange === 'custom' && (
                  <div className="movements-filter-group movements-custom-date-range">
                    <input
                      type="date"
                      value={movementFilter.startDate}
                      onChange={(e) => setMovementFilter(f => ({ ...f, startDate: e.target.value }))}
                      className="movements-filter-date"
                      aria-label="Desde"
                    />
                    <span className="movements-filter-separator">—</span>
                    <input
                      type="date"
                      value={movementFilter.endDate}
                      onChange={(e) => setMovementFilter(f => ({ ...f, endDate: e.target.value }))}
                      className="movements-filter-date"
                      aria-label="Hasta"
                    />
                  </div>
                )}
              </div>

              {/* Botón limpiar filtros */}
              {(movementSearch.trim() || movementFilter.type !== 'all' || movementFilter.dateRange !== 'all' || movementFilter.startDate || movementFilter.endDate) && (
                <IconTextButton
                  variant=""
                  size="sm"
                  icon={<FiX size={14} />}
                  type="button"
                  onClick={() => {
                    setMovementSearch('');
                    setMovementFilter({ type: 'all', dateRange: 'all', startDate: '', endDate: '' });
                  }}
                  className="movements-filter-clear"
                >
                  Limpiar filtros
                </IconTextButton>
              )}
            </div>

            {/* ✅ Tabla de movimientos con componente Table */}
            <Table
              data={filteredProductMovements}
              columns={movementColumns}
              keyField="id"
              searchable={false}
              pagination={true}
              itemsPerPage={itemsPerPage}
              itemsPerPageOptions={[10, 15]}
              onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
              loading={movementLoading}
              striped={true}
              hoverable={true}
              bordered={false}
              compact={true}
              emptyMessage="No hay movimientos que coincidan con los filtros"
            />
          </div>
        </Modal>

        {/* Modal de ajustes */}
        <Modal
          closeOnOverlayClick={false}
          isOpen={showModal}
          onClose={() => {
          setShowModal(false);
          setSelectedInventory(null);
          setSelectedItems([]);
          setInventoryItems([]);
          setIsInventoryAdjusted(false);
          setError('');
          }}
          title={adjustmentTarget === 'raw_material'
            ? 'Nuevo ajuste de materia prima'
            : 'Nuevo ajuste de inventario'}
          size="md"
          className={`adjustments-modal${adjustmentMode === 'manual' ? ' adjustments-manual-modal' : ''}`}
          footer={modalFooter}
        >
          <div className="adjustments-modal-body">
            {/* Selector de modo */}
            <div className="adjustments-mode-selector">
              <button
                className={`adjustments-mode-btn ${adjustmentMode === 'inventory' ? 'active' : ''}`}
                onClick={() => {
                  setAdjustmentMode('inventory');
                  setSelectedInventory(null);
                  setSelectedInventoryType(adjustmentTarget);
                  setInventoryItems([]);
                  setSelectedItems([]);
                  setIsInventoryAdjusted(false);
                  setError('');
                }}
              >
                <FiPackage size={14} /> Desde inventario cerrado
              </button>
              <button
                className={`adjustments-mode-btn ${adjustmentMode === 'manual' ? 'active' : ''}`}
                onClick={() => {
                  setAdjustmentMode('manual');
                  setSelectedInventory(null);
                  setSelectedInventoryType(adjustmentTarget);
                  setInventoryItems([]);
                  setSelectedItems([]);
                  setIsInventoryAdjusted(false);
                  setError('');
                }}
              >
                <FiPlus size={14} /> Ajuste manual
              </button>
            </div>

            {adjustmentMode === 'inventory' ? (
              <div className="adjustments-inventory-mode">
                <div className="adjustments-form-group">
                  <label>Tipo de inventario *</label>
                  <CustomCombobox
                    forceDropup={false}
                    options={[
                      { value: 'product', label: 'Productos' },
                      { value: 'raw_material', label: 'Materias primas' },
                    ]}
                    value={adjustmentTarget}
                    onChange={value => {
                      setAdjustmentTarget(value);
                      setSelectedInventory(null);
                      setSelectedInventoryType(value);
                      setInventoryItems([]);
                      setSelectedItems([]);
                      setIsInventoryAdjusted(false);
                      setError('');
                    }}
                    placeholder="Seleccionar tipo"
                    ariaLabel="Tipo de inventario"
                    filterable={false}
                    size="md"
                  />
                </div>

                <div className="adjustments-form-group">
                  <label>Seleccionar inventario *</label>
                  <CustomCombobox forceDropup={false}
                    options={inventoryOptions}
                    value={selectedInventory ? String(selectedInventory) : ''}
                    onChange={(value) => {
                      setSelectedInventory(value);
                      setSelectedInventoryType(adjustmentTarget);
                      if (value) {
                        loadInventoryItems(value);
                      } else {
                        setInventoryItems([]);
                        setSelectedItems([]);
                        setIsInventoryAdjusted(false);
                      }
                    }}
                    placeholder="Seleccionar inventario cerrado..."
                    filterable={true}
                    size="md"
                  />
                </div>

                {selectedInventory && (
                  <div className="adjustments-inventory-location" role="status">
                    <span>El ajuste se aplicará en:</span>
                    <strong>{getInventoryLocationLabel(selectedClosedInventory)}</strong>
                  </div>
                )}

                {inventoryItems.length > 0 && (
                  <>
                    <div className="adjustments-items-actions">
                      <span className="adjustments-items-count">
                        {inventoryItems.filter(i => i.difference !== 0 && i.status !== 'adjusted').length} {adjustmentTarget === 'raw_material' ? 'materias primas' : 'productos'} pendientes
                      </span>
                      {isInventoryAdjusted && (
                        <span className="adjustments-already-adjusted-badge">
                          ✅ Todos ajustados
                        </span>
                      )}
                      <div className="adjustments-items-buttons">
                        <button className="adjustments-items-select-all" onClick={selectAllItems}>
                          Seleccionar todos
                        </button>
                        <button className="adjustments-items-deselect-all" onClick={deselectAllItems}>
                          Deseleccionar
                        </button>
                      </div>
                    </div>

                    <div className="adjustments-items-list">
                      {inventoryItems
                        .filter(item => item.difference !== 0)
                        .map(item => {
                          const isAdjusted = item.status === 'adjusted';
                          const itemId = selectedInventoryType === 'raw_material'
                            ? item.raw_material_id
                            : item.product_id;
                          const isSelected = selectedItems.includes(itemId);
                          return (
                            <label 
                              key={item.id} 
                              className={`adjustments-item ${isAdjusted ? 'adjusted' : ''}`}
                              style={{ 
                                opacity: isAdjusted ? 0.5 : 1,
                                cursor: isAdjusted ? 'not-allowed' : 'pointer'
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {
                                  if (!isAdjusted) {
                                    toggleItemSelection(itemId);
                                  }
                                }}
                                disabled={isAdjusted}
                              />
                              <span className="adjustments-item-name">{item.product_name}</span>
                              <span className="adjustments-item-stock">
                                {item.system_stock}{item.unit ? ` ${item.unit}` : ''} → {item.counted_stock}{item.unit ? ` ${item.unit}` : ''}
                              </span>
                              <span className={`adjustments-item-diff ${item.difference > 0 ? 'positive' : 'negative'}`}>
                                {item.difference > 0 ? '+' : ''}{item.difference}
                              </span>
                              {isAdjusted && (
                                <span className="adjustments-item-badge">✅ Ajustado</span>
                              )}
                            </label>
                          );
                        })}
                    </div>
                  </>
                )}

                {selectedInventory && inventoryItems.length === 0 && (
                  <div className="adjustments-no-items">
                    No hay {adjustmentTarget === 'raw_material' ? 'materias primas' : 'productos'} con diferencias en este inventario.
                  </div>
                )}
              </div>
            ) : (
              <div className="adjustments-manual-mode">
                <div className="adjustments-form-group">
                  <label>Bodega *</label>
                  <CustomCombobox forceDropup={false}
                    options={adjustmentWarehouses.map(warehouse => ({
                      value: String(warehouse.id),
                      label: `${warehouse.type === 'CENTRAL' ? 'Central' : warehouse.type === 'SUCURSAL' ? 'Sucursal' : 'Adicional'} · ${warehouse.name}`
                    }))}
                    value={form.warehouse_id}
                    onChange={(value) => setForm(f => ({ ...f, warehouse_id: value }))}
                    placeholder="Seleccionar bodega..."
                    filterable
                    size="sm"
                  />
                </div>
                <div className="adjustments-manual-product-row">
                  <div className="adjustments-form-group">
                    <label>{adjustmentTarget === 'raw_material' ? 'Materia prima *' : 'Producto *'}</label>
                    <CustomCombobox forceDropup={false}
                      options={adjustmentTarget === 'raw_material' ? rawMaterialOptions : productOptions}
                      value={adjustmentTarget === 'raw_material' ? form.raw_material_id : form.product_id}
                      onChange={(value) => setForm(f => ({
                        ...f,
                        [adjustmentTarget === 'raw_material' ? 'raw_material_id' : 'product_id']: value
                      }))}
                      placeholder={adjustmentTarget === 'raw_material'
                        ? 'Seleccionar materia prima...'
                        : 'Seleccionar producto...'}
                      filterable={true}
                      size="sm"
                    />
                  </div>
                  <div className="adjustments-form-group">
                    <label>{adjustmentTarget === 'raw_material' ? 'Stock total actual' : 'Stock actual'}</label>
                    <Input
                      type="text"
                      value={adjustmentTarget === 'raw_material'
                        ? (manualSelectedRawMaterial ? String(manualSelectedRawMaterial.stock ?? 0) : '')
                        : (manualSelectedProduct ? String(manualSelectedProduct.stock ?? 0) : '')}
                      readOnly
                      placeholder="—"
                      aria-label="Stock actual"
                      size="sm"
                    />
                  </div>
                </div>

                <div className="adjustments-form-row adjustments-manual-details-row">
                  <div className="adjustments-form-group">
                    <label>Tipo *</label>
                    <CustomCombobox forceDropup={false}
                      options={typeOptions}
                      value={form.type}
                      onChange={(value) => {
                        const nextType = adjustmentTypesByCode.get(value);
                        setForm(f => ({
                          ...f,
                          type: value,
                          unit_cost: nextType?.direction === 'IN' ? f.unit_cost : ''
                        }));
                        setError('');
                      }}
                      placeholder="Seleccionar tipo..."
                      filterable={false}
                      size="sm"
                    />
                  </div>
                  <div className="adjustments-form-group">
                    <label>Cantidad *</label>
                    <Input
                      type="number"
                      min={adjustmentTarget === 'raw_material' ? '0.001' : '1'}
                      step={adjustmentTarget === 'raw_material' ? 'any' : '1'}
                      value={form.quantity}
                      onChange={(value) => setForm(f => ({ ...f, quantity: value }))}
                      placeholder="0"
                      size="sm"
                    />
                  </div>
                  {isManualInbound && (
                    <div className="adjustments-form-group">
                      <label>Costo unitario (opcional)</label>
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={form.unit_cost}
                        onChange={value => setForm(f => ({
                          ...f,
                          unit_cost: normalizeDecimalInput(value, 5)
                        }))}
                        placeholder="0.00000"
                        size="sm"
                      />
                    </div>
                  )}
                </div>

                <div className="adjustments-form-group">
                  <label>Notas / Motivo{adjustmentTarget === 'raw_material' || selectedAdjustmentType?.requiresNote ? ' *' : ''}</label>
                  <Input
                    type="textarea"
                    value={form.notes}
                    onChange={(value) => {
                      setForm(f => ({ ...f, notes: value }));
                      setError('');
                    }}
                    placeholder="Ej: Recepción de proveedor, consumo interno, merma..."
                    size="sm"
                    rows={2}
                  />
                </div>

                <div className="adjustments-form-info">
                  <span className="adjustments-form-info-icon">ℹ️</span>
                  <span className="adjustments-form-info-text">
                    Este ajuste modificará el stock de {adjustmentTarget === 'raw_material'
                      ? 'la materia prima'
                      : 'el producto'} seleccionado.
                    {selectedAdjustmentType?.direction === 'IN'
                      ? ' Aumentará el stock.'
                      : selectedAdjustmentType?.direction === 'OUT'
                        ? ' Disminuirá el stock.'
                        : ''}
                  </span>
                </div>
              </div>
            )}
          </div>
        </Modal>
        <Modal
          closeOnOverlayClick={false}
          isOpen={showTransferModal}
          onClose={() => setShowTransferModal(false)}
          title="Transferir stock entre bodegas"
          size="md"
          footer={
            <ButtonGroup>
              <IconTextButton
                variant=""
                onClick={() => setShowTransferModal(false)}
                disabled={saving}
              >
                Cancelar
              </IconTextButton>
              <IconTextButton
                variant="success"
                icon={<FiTruck size={14} />}
                onClick={handleTransfer}
                disabled={saving || !transferForm.from_warehouse_id || !transferForm.to_warehouse_id || !transferForm.product_id}
                loading={saving}
              >
                Transferir
              </IconTextButton>
            </ButtonGroup>
          }
        >
          <div className="adjustments-modal-body">
            <div className="adjustments-form-row">
              <div className="adjustments-form-group">
                <label>Bodega de origen *</label>
                <CustomCombobox forceDropup={false}
                  options={warehouses.map(warehouse => ({
                    value: String(warehouse.id),
                    label: `${warehouse.type === 'CENTRAL' ? 'Central' : warehouse.type === 'SUCURSAL' ? 'Sucursal' : 'Adicional'} · ${warehouse.name}`
                  }))}
                  value={transferForm.from_warehouse_id}
                  onChange={value => setTransferForm(current => ({
                    ...current,
                    from_warehouse_id: value,
                    product_id: ''
                  }))}
                  placeholder="Seleccionar origen..."
                  dropup={false}
                  filterable
                  size="sm"
                />
              </div>
              <div className="adjustments-form-group">
                <label>Bodega de destino *</label>
                <CustomCombobox forceDropup={false}
                  options={warehouses
                    .filter(warehouse => String(warehouse.id) !== transferForm.from_warehouse_id)
                    .map(warehouse => ({
                      value: String(warehouse.id),
                      label: `${warehouse.type === 'CENTRAL' ? 'Central' : warehouse.type === 'SUCURSAL' ? 'Sucursal' : 'Adicional'} · ${warehouse.name}`
                    }))}
                  value={transferForm.to_warehouse_id}
                  onChange={value => setTransferForm(current => ({ ...current, to_warehouse_id: value }))}
                  placeholder="Seleccionar destino..."
                  dropup={false}
                  filterable
                  size="sm"
                />
              </div>
            </div>
            <div className="adjustments-form-row adjustments-transfer-product-row">
              <div className="adjustments-form-group">
                <label>Producto *</label>
                <CustomCombobox forceDropup={false}
                  options={transferProductOptions}
                  value={transferForm.product_id}
                  onChange={value => setTransferForm(current => ({ ...current, product_id: value }))}
                  placeholder={
                    transferProductsLoading
                      ? 'Cargando stock de origen...'
                      : 'Seleccionar producto...'
                  }
                  dropup={false}
                  filterable
                  size="sm"
                  disabled={transferProductsLoading || transferProducts.length === 0}
                />
              </div>
              <div className="adjustments-form-group">
                <label>Cantidad *</label>
                <Input
                  type="number"
                  min="0.001"
                  step="0.001"
                  max={transferSourceStock || undefined}
                  value={transferForm.quantity}
                  onChange={value => setTransferForm(current => ({ ...current, quantity: value }))}
                  size="sm"
                />
              </div>
            </div>
          </div>
        </Modal>
      </div>
    </PageTemplate>
  );
}