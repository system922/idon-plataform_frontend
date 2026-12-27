import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useSession } from '../../context/SessionContext';
import { FiPlus, FiSave, FiEdit2, FiTrash2, FiPrinter, FiSearch, FiRefreshCw, FiCalendar, FiX, FiEye } from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import { useConfirm } from '../../context/ConfirmContext';
import { usePrinterService } from '../../services/usePrinterService';
import { usePrintPermission } from '../../hooks/usePrintPermission';
import AddItemModal from '../../components/AddItemModal';
import EditItemModal from '../../components/EditItemModal';
import ItemsList from '../../components/ItemsList';
import { fetchWithAuth } from '../../config/api';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import CustomCombobox from '../../components/General/CustomCombobox';
import Input from '../../components/General/Input';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import Modal from '../../components/General/Modal';
import Checklist from '../../components/General/Checklist';
import '../../styles/General/Components/FilterToolbarLabels.css';

const fmt = (n) => `$${parseFloat(n || 0).toFixed(2)}`;

// --- Función para obtener fecha actual de Ecuador ---
const getEcuadorDate = () => {
  const now = new Date();
  const ecuadorDate = new Date(now.getTime() - (5 * 60 * 60 * 1000));
  return ecuadorDate.toISOString().split('T')[0];
};

// --- Función para obtener precio actual de un producto ---
const getProductPrice = async (productId) => {
  try {
    const res = await fetchWithAuth(`/products/${productId}`);
    if (res.ok) {
      const product = await res.json();
      return Number(product.selling_price) || Number(product.price) || 0;
    }
    return 0;
  } catch {
    return 0;
  }
};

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

export default function OrdersHistoryPage() {
  const { user, activeBranchId, activeEmissionPointId, activeCashSession, selectedBusiness } = useSession();
  const canPrint = usePrintPermission('orders', 'orders.history', 'create');
  const isSavingRef = useRef(false);
  const loadRequestRef = useRef(0);
  const { print } = usePrinterService({ enabled: canPrint });
  const { showConfirm } = useConfirm();

  // ─── Obtener businessId de forma robusta ──────────────────────────────────
  const getBusinessId = useCallback(
    () => selectedBusiness?.id || user?.businessId || null,
    [selectedBusiness?.id, user?.businessId]
  );

  const businessId = getBusinessId();

  // Estado principal
  const [orders, setOrders] = useState([]);
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [editItems, setEditItems] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [guardando, setGuardando] = useState(false);

  // Estado para modales
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [showEditItemModal, setShowEditItemModal] = useState(false);
  const [productoSeleccionado, setProductoSeleccionado] = useState(null);
  const [cantidadItem, setCantidadItem] = useState(1);
  const [notasItem, setNotasItem] = useState('');
  const [itemEditando, setItemEditando] = useState(null);
  const [extrasItem, setExtrasItem] = useState([]);

  // Estado para dividir orden
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [selectedSplitItems, setSelectedSplitItems] = useState([]);
  const [isSplitting, setIsSplitting] = useState(false);

  // Estado para filtros de fecha
  const [dateRange, setDateRange] = useState('all');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  // Opciones de fecha
  const dateOptions = useMemo(() => ([
    { value: 'all', label: 'Todas las fechas' },
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
    { value: 'custom', label: 'Personalizado' }
  ]), []);

  // ── Carga inicial ─────────────────────────────────────────────────────────
  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++loadRequestRef.current;
    if (!businessId) {
      setOrders([]);
      setLoadingOrders(false);
      return;
    }

    if (!silent) setLoadingOrders(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      const role = String(user?.roleCode || user?.role || '').toLowerCase();
      const hasBusinessWideAccess = user?.isOwner === true ||
        user?.is_owner === true ||
        String(user?.userType || '').toLowerCase() === 'owner' ||
        ['admin', 'administrator', 'administrador', 'business_admin', 'business-administrator', 'admin_business'].includes(role);
      if (!hasBusinessWideAccess) {
        const branchId = activeCashSession?.branch_id ?? activeCashSession?.branchId ?? activeBranchId;
        const emissionPointId = activeCashSession?.emission_point_id ??
          activeCashSession?.emissionPointId ?? activeEmissionPointId;
        if (branchId) params.set('branch_id', String(branchId));
        if (emissionPointId) params.set('emission_point_id', String(emissionPointId));
      }

      const response = await fetchWithAuth(`/ordenes?${params.toString()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      let ordersArray = Array.isArray(data) ? data : (data?.data || data?.ordenes || data?.orders);

      if (!Array.isArray(ordersArray)) {
        throw new Error('La respuesta no contiene un array de órdenes');
      }

      // Filtrar por fecha
      let filtered = ordersArray;

      if (dateRange === 'day') {
        const today = getEcuadorDate();
        filtered = ordersArray.filter(order => {
          const fecha = order.sale_date || order.created_at;
          if (!fecha) return false;
          const orderDate = new Date(fecha).toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
          return orderDate === today;
        });
      } else if (dateRange === 'week') {
        const now = new Date();
        const weekAgo = new Date(now);
        weekAgo.setDate(weekAgo.getDate() - 7);
        filtered = ordersArray.filter(order => {
          const fecha = order.sale_date || order.created_at;
          if (!fecha) return false;
          const orderDate = new Date(fecha);
          return orderDate >= weekAgo && orderDate <= now;
        });
      } else if (dateRange === 'month') {
        const now = new Date();
        const monthAgo = new Date(now);
        monthAgo.setMonth(monthAgo.getMonth() - 1);
        filtered = ordersArray.filter(order => {
          const fecha = order.sale_date || order.created_at;
          if (!fecha) return false;
          const orderDate = new Date(fecha);
          return orderDate >= monthAgo && orderDate <= now;
        });
      } else if (dateRange === 'custom' && customStartDate && customEndDate) {
        const start = new Date(customStartDate);
        const end = new Date(customEndDate);
        end.setHours(23, 59, 59, 999);
        filtered = ordersArray.filter(order => {
          const fecha = order.sale_date || order.created_at;
          if (!fecha) return false;
          const orderDate = new Date(fecha);
          return orderDate >= start && orderDate <= end;
        });
      }

      if (requestId === loadRequestRef.current) setOrders(filtered);
    } catch (err) {
      if (requestId === loadRequestRef.current) {
        setError(`Error al cargar órdenes: ${err.message}`);
        setTimeout(() => setError(''), 3000);
        setOrders([]);
      }
    } finally {
      if (requestId === loadRequestRef.current) setLoadingOrders(false);
    }
  }, [
    businessId, statusFilter, dateRange, customStartDate, customEndDate,
    user, activeBranchId, activeEmissionPointId, activeCashSession, selectedBusiness,
  ]);

  const loadProductos = useCallback(async () => {
    if (!businessId) return;
    try {
      const res = await fetchWithAuth('/products');
      const data = await res.json();
      const productosList = Array.isArray(data) ? data : data?.productos ?? data?.data ?? [];

      // Transformar productos igual que en TakeOrderPageNew
      const productosTransformados = productosList.map(p => {
        const precioSinIva = Number(p.selling_price) || 0;
        const ivaPorcentaje = Number(p.is_taxable) || 0;          
        const ivaPorUnidad = Number(p.tax_rate); 
        const precioConIva = Number(p.precioSinIva + p.ivaPorUnidad);
        return {
          ...p,
          selling_price: precioSinIva,
          is_taxable: ivaPorcentaje,
          tax_rate: ivaPorUnidad,
          tax_percent: ivaPorcentaje,
          price: precioConIva,
        };
      });

      setProductos(productosTransformados);
    } catch (err) {
      setError('Error al cargar productos');
      setTimeout(() => setError(''), 3000);
    }
  }, [businessId]);

  const loadCategorias = useCallback(async () => {
    if (!businessId) return;
    try {
      const res = await fetchWithAuth('/categories');
      const data = await res.json();
      setCategorias(Array.isArray(data) ? data : []);
    } catch (err) {
      setError('Error al cargar categorías');
      setTimeout(() => setError(''), 3000);
    }
  }, [businessId]);

  // ── useEffect para carga inicial ──────────────────────────────────────────
  useEffect(() => {
    if (businessId) {
      loadOrders();
      loadProductos();
      loadCategorias();
    } else {
      setLoadingOrders(false);
    }
  }, [businessId, loadOrders, loadProductos, loadCategorias]);

  useRealtimeSync('orders', () => { void loadOrders({ silent: true }); });

  // ── Enriquecer items con precios, is_taxable ─────────────────────────────
  const enrichOrderItemsWithPrices = async (order) => {
    if (!order || !order.items) return order;

    const enrichedItems = await Promise.all(order.items.map(async (item) => {
      const producto = productos.find(p => p.id === item.product_id);

      if (producto) {
        return {
          ...item,
          unit_price: Number(producto.selling_price) || Number(producto.price) || 0,
          selling_price: Number(producto.selling_price) || Number(producto.price) || 0,
          price: Number(producto.selling_price) || Number(producto.price) || 0,
          tax_rate: Number(producto.tax_rate) || 0,
          is_taxable: Number(producto.is_taxable) || 0,
          extras: item.extras || [],
        };
      }

      try {
        const price = await getProductPrice(item.product_id);
        return {
          ...item,
          unit_price: price,
          selling_price: price,
          price: price,
          tax_rate: item.tax_rate || 0,
          is_taxable: item.is_taxable || 0,
          extras: item.extras || [],
        };
      } catch {
        return {
          ...item,
          unit_price: item.unit_price || item.selling_price || 0,
          selling_price: item.selling_price || item.unit_price || 0,
          price: item.selling_price || item.unit_price || 0,
          tax_rate: item.tax_rate || 0,
          is_taxable: item.is_taxable || 0,
          extras: item.extras || [],
        };
      }
    }));

    return {
      ...order,
      items: enrichedItems,
    };
  };

  // ── Seleccionar orden ─────────────────────────────────────────────────────
  const handleSelectOrder = async (order) => {
    if (editMode && selectedOrder?.id === order.id) return;

    if (editMode) {
      setEditMode(false);
      setEditItems([]);
      setSelectedOrder(null);
    }

    try {
      const res = await fetchWithAuth(`/ordenes/${order.id}`);
      const fresh = res.ok ? await res.json() : order;
      const merged = { ...order, ...fresh, items: fresh.items || order.items || [] };
      const enrichedOrder = await enrichOrderItemsWithPrices(merged);
      setSelectedOrder(enrichedOrder);
    } catch {
      const enrichedOrder = await enrichOrderItemsWithPrices(order);
      setSelectedOrder(enrichedOrder);
    }
  };

  // ── Editar orden ─── SIN RECALCULAR (usar valores guardados) ──────────────
  const handleEditOrder = async (order) => {
    console.log('handleEditOrder iniciado para orden:', order.id);
    let fresh = order;
    try {
      const res = await fetchWithAuth(`/ordenes/${order.id}`);
      if (res.ok) {
        const data = await res.json();
        fresh = { ...order, ...data, items: data.items || order.items || [] };
      }
    } catch {}
    const enrichedOrder = await enrichOrderItemsWithPrices(fresh);
    setSelectedOrder(enrichedOrder);
    setEditMode(true);

    const rawItems = enrichedOrder.items || [];
    const grouped = [];
    rawItems.forEach(dbItem => {
      const notes = dbItem.notes || dbItem.notas || '';
      if (notes.startsWith('__EXT__:')) {
        if (grouped.length > 0) {
          // Extra: tomar valores tal como vienen, sin recalcular
          const extraPrice = Number(dbItem.selling_price) || Number(dbItem.unit_price) || 0;
          const extraTaxRate = Number(dbItem.tax_rate) || 0; // monto (solo referencia)
          const extraQty = dbItem.quantity || 1;
          const extraSubtotal = Number(dbItem.subtotal_base) || Math.round((extraPrice * extraQty) * 100) / 100;
          const extraIva = Number(dbItem.iva_amount) || Math.round((extraPrice * (extraTaxRate / 100) * extraQty) * 100) / 100;
          const extraLineTotal = Number(dbItem.line_total) || Math.round((extraSubtotal + extraIva) * 100) / 100;

          console.log(`📦 Extra procesado: ${dbItem.product_name} | subtotal_base: ${extraSubtotal}, iva_amount: ${extraIva}, line_total: ${extraLineTotal}`);

          grouped[grouped.length - 1].extras.push({
            id: dbItem.product_id,
            product_id: dbItem.product_id,
            name: dbItem.product_name,
            selling_price: extraPrice,
            tax_rate: extraTaxRate,
            is_taxable: Number(dbItem.is_taxable) || extraTaxRate,
            subtotal_base: extraSubtotal,
            iva_amount: extraIva,
            line_total: extraLineTotal,
            price: extraPrice,
          });
        }
      } else {
        // Ítem principal: usar valores guardados, solo calcular si vienen nulos
        const quantity = dbItem.quantity || 1;
        const unitPrice = Number(dbItem.selling_price) || Number(dbItem.unit_price) || 0;
        const taxRate = Number(dbItem.tax_rate) || 0; // monto (no usado para cálculo)
        const taxPercent = Number(dbItem.is_taxable) || 0; // porcentaje (para cálculos si faltan campos)
        let subtotalBase = Number(dbItem.subtotal_base);
        let ivaAmount = Number(dbItem.iva_amount);
        let lineTotal = Number(dbItem.line_total);

        // Si falta algún campo, calcularlo (por si acaso)
        if (isNaN(subtotalBase) || subtotalBase === 0) {
          subtotalBase = Math.round((unitPrice * quantity) * 100) / 100;
        }
        if (isNaN(ivaAmount) || ivaAmount === 0) {
          const ivaUnit = Math.round((unitPrice * (taxPercent / 100)) * 100) / 100;
          ivaAmount = Math.round((ivaUnit * quantity) * 100) / 100;
        }
        if (isNaN(lineTotal) || lineTotal === 0) {
          lineTotal = Math.round((subtotalBase + ivaAmount) * 100) / 100;
        }

        console.log(`📦 Ítem principal: ${dbItem.product_name} | subtotal_base: ${subtotalBase}, iva_amount: ${ivaAmount}, line_total: ${lineTotal}`);

        grouped.push({
          id: dbItem.id || (Date.now() + Math.random()),
          nombre: dbItem.product_name,
          product_name: dbItem.product_name,
          product_id: dbItem.product_id,
          cantidad: quantity,
          quantity: quantity,
          selling_price: unitPrice,
          tax_rate: taxRate,
          is_taxable: taxPercent,
          subtotal_base: subtotalBase,
          iva_amount: ivaAmount,
          line_total: lineTotal,
          iva: ivaAmount,
          total: lineTotal,
          notas: notes,
          extras: [],
        });
      }
    });

    setEditItems(grouped);
  };

  // ── Cancelar edición ─────────────────────────────────────────────────────
  const handleCancelEdit = () => {
    setEditMode(false);
    setEditItems([]);
    setSelectedOrder(null);
    setSuccess('Edición cancelada');
    setTimeout(() => setSuccess(''), 2000);
  };

  // ── Actualizar ──────────────────────────────────────────────────────────
  const handleRefresh = () => {
    loadOrders();
    if (selectedOrder && !editMode) {
      handleSelectOrder(selectedOrder);
    }
    setSuccess('Órdenes actualizadas');
    setTimeout(() => setSuccess(''), 3000);
  };

  // ── Reimprimir ────────────────────────────────────────────────────────────
  const handlePrintOriginalOrder = async (order) => {
    if (!canPrint) return;
    let items = Array.isArray(order.items) ? order.items : [];

    if (items.length === 0) {
      try {
        const res = await fetchWithAuth(`/ordenes/${order.id}`);
        if (res.ok) {
          const data = await res.json();
          const fetched = data.order || data.pedido || data;
          items = fetched.items || fetched.pedido?.items || data.items || [];
        }
      } catch (e) {}
    }

    const result = await print('printer_ticket', 'comanda', {
      comanda: { number: order.order_number || order.id },
      table: order.mesa_numero ?? order.numero_mesa,
      items,
      notes: order.notas || order.notes || '',
    });

    if (result?.success === false) {
      setError(result.error || 'Error al reimprimir — verifica que QZ Tray esté activo');
      setTimeout(() => setError(''), 4000);
    }
  };

  // ── Eliminar ──────────────────────────────────────────────────────────────
  const handleDeleteOrder = async (orderId) => {
    if (!await showConfirm({
      title: 'Confirmar eliminación',
      message: `¿Seguro que deseas eliminar la orden?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;
    try {
      const res = await fetchWithAuth(`/ordenes/${orderId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al eliminar');
      setSuccess('Orden eliminada correctamente');
      setTimeout(() => setSuccess(''), 3000);
      setSelectedOrder(null);
    } catch (err) {
      setError('Error al eliminar orden');
      setTimeout(() => setError(''), 3000);
    }
  };

  // ── Separar productos por unidad ────────────────────────────────────────
  const separarProductosPorUnidad = async () => {
    if (!editMode) {
      setError('Primero debes entrar en modo edición');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const itemsConMultiplesUnidades = editItems.filter(item =>
      !item._remove && (item.cantidad || item.quantity || 1) > 1
    );

    if (itemsConMultiplesUnidades.length === 0) {
      setError('No hay productos con cantidad mayor a 1 para separar');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const confirmar = await showConfirm(
      `¿Separar ${itemsConMultiplesUnidades.length} producto(s) en unidades individuales?`
    );

    if (!confirmar) return;

    const nuevosItems = [];
    editItems.forEach(item => {
      if (item._remove) return;
      const cantidad = item.cantidad || item.quantity || 1;
      if (cantidad > 1) {
        const precioUnitario = item.selling_price || 0;
        const taxRate = item.tax_rate || 0;
        const subtotalUnit = Math.round((precioUnitario * 1) * 100) / 100;
        const ivaUnit = Math.round((precioUnitario * (taxRate / 100)) * 100) / 100;
        const ivaTotal = Math.round((ivaUnit * 1) * 100) / 100;
        const lineTotal = Math.round((subtotalUnit + ivaTotal) * 100) / 100;
        for (let i = 0; i < cantidad; i++) {
          nuevosItems.push({
            ...item,
            id: Date.now() + i + Math.random(),
            cantidad: 1,
            quantity: 1,
            subtotal: subtotalUnit,
            line_total: lineTotal,
            precio: precioUnitario,
            unit_price: precioUnitario,
            subtotal_base: subtotalUnit,
            iva_amount: ivaTotal,
            _separado: true,
          });
        }
      } else {
        nuevosItems.push(item);
      }
    });

    setEditItems(nuevosItems);
    setSuccess(`${itemsConMultiplesUnidades.length} producto(s) separados en ${nuevosItems.length} unidades`);
    setTimeout(() => setSuccess(''), 3000);
  };

  // ── Dividir orden ────────────────────────────────────────────────────────
  const abrirDividirOrden = () => {
    setSelectedSplitItems([]);
    setShowSplitModal(true);
  };

  // 🔹 Usa valores precalculados
  const confirmarDivision = async (selectedItemIds) => {
    if (!selectedItemIds || selectedItemIds.length === 0) {
      setError('Selecciona al menos un producto para la nueva orden');
      setTimeout(() => setError(''), 3000);
      setGuardando(false);
      return;
    }

    const activeEditItems = editItems.filter(i => !i._remove);

    if (selectedItemIds.length === activeEditItems.length) {
      setError('Debes dejar al menos un producto en la orden original');
      setTimeout(() => setError(''), 3000);
      setGuardando(false);
      return;
    }

    const itemsParaNueva = activeEditItems.filter(i => selectedItemIds.includes(i.id));
    const itemsQueQuedan = activeEditItems.filter(i => !selectedItemIds.includes(i.id));

    try {
      setIsSplitting(true);
      setGuardando(true);

      const toItems = (list) => list.flatMap(item => {
        const quantity = item.quantity || item.cantidad || 1;
        const base = {
          product_id: item.product_id,
          product_name: item.nombre || item.product_name || 'Producto',
          quantity: quantity,
          unit_price: item.selling_price || 0,
          tax_rate: item.tax_rate || 0,
          subtotal_base: item.subtotal_base || 0,
          iva_amount: item.iva_amount || 0,
          line_total: item.line_total || 0,
          notes: item.notas || null,
        };

        const extras = (item.extras || []).map(e => ({
          product_id: e.id || e.product_id,
          product_name: e.name || 'Extra',
          quantity: quantity,
          unit_price: e.selling_price || 0,
          tax_rate: e.tax_rate || 0,
          subtotal_base: e.subtotal_base || 0,
          iva_amount: e.iva_amount || 0,
          line_total: e.line_total || 0,
          notes: `__EXT__: + ${e.name}${e.nota ? ': ' + e.nota : ''}`,
        }));

        return [base, ...extras];
      });

      const calcTotals = (list) => {
        const subtotal = list.reduce((s, i) => s + (i.subtotal_base || 0), 0);
        const iva = list.reduce((s, i) => s + (i.iva_amount || 0), 0);
        return { subtotal, iva, total: subtotal + iva };
      };

      const nuevaTotals = calcTotals(itemsParaNueva);
      const quedaTotals = calcTotals(itemsQueQuedan);

      const resNueva = await fetchWithAuth('/ordenes', {
        method: 'POST',
        body: JSON.stringify({
          mesa_numero: selectedOrder.mesa_numero,
          mesa_id: selectedOrder.mesa_id,
          order_type: selectedOrder.order_type || 'dine_in',
          items: toItems(itemsParaNueva),
          subtotal: nuevaTotals.subtotal,
          tax_amount: nuevaTotals.iva,
          total: nuevaTotals.total,
          notas: `División de #${selectedOrder.order_number || selectedOrder.id.slice(0, 8)}`,
        }),
      });

      if (!resNueva.ok) {
        const d = await resNueva.json();
        throw new Error(d.error || 'Error al crear nueva orden');
      }

      const resOriginal = await fetchWithAuth(`/ordenes/${selectedOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          items: toItems(itemsQueQuedan),
          subtotal: quedaTotals.subtotal,
          tax_amount: quedaTotals.iva,
          total: quedaTotals.total,
        }),
      });

      if (!resOriginal.ok) throw new Error('Error al actualizar orden original');

      setEditItems(itemsQueQuedan);
      setSelectedSplitItems([]);
      setShowSplitModal(false);
      setSuccess(`Orden dividida. Nueva orden creada con ${itemsParaNueva.length} producto(s)`);
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError(err.message || 'Error al dividir la orden');
      setTimeout(() => setError(''), 4000);
    } finally {
      setIsSplitting(false);
      setGuardando(false);
    }
  };

  // ── Editar item ──────────────────────────────────────────────────────────
  const abrirEditarItem = (item) => {
    console.log('✏️ Abriendo edición de item:', item);
    setItemEditando(item);
    // Cargar producto seleccionado con sus datos (sin recalcular)
    const producto = productos.find(p => p.id === item.product_id);
    if (producto) {
      setProductoSeleccionado({
        ...producto,
        selling_price: Number(producto.selling_price) || 0,
        tax_rate: Number(producto.tax_rate) || 0,
        is_taxable: Number(producto.is_taxable) || 0,
      });
    } else {
      setProductoSeleccionado({
        id: item.product_id,
        name: item.nombre || item.product_name,
        selling_price: item.selling_price || 0,
        price: item.selling_price || 0,
        tax_rate: item.tax_rate || 0,
        is_taxable: item.tax_rate || 0,
      });
    }
    setCantidadItem(item.cantidad || item.quantity || 1);
    setNotasItem(item.notas || '');
    setExtrasItem((item.extras || []).map(e => ({
      ...e,
      selling_price: Number(e.selling_price) || 0,
      tax_rate: Number(e.tax_rate) || 0,
      is_taxable: Number(e.is_taxable) || Number(e.tax_rate) || 0,
      subtotal_base: Number(e.subtotal_base) || 0,
      iva_amount: Number(e.iva_amount) || 0,
      line_total: Number(e.line_total) || 0,
    })));
    setShowEditItemModal(true);
  };

  // ── Guardar edición de item ─────────────────────────────────────────────
  const guardarEdicionItem = () => {
    if (guardando) return;
    if (!productoSeleccionado || cantidadItem <= 0) {
      setError('Selecciona un producto y cantidad válida');
      setTimeout(() => setError(''), 3000);
      return;
    }
    const sellingPrice = Number(productoSeleccionado.selling_price || productoSeleccionado.price) || 0;
    const taxRate = Number(productoSeleccionado.is_taxable) || 0; // porcentaje
    const cantidad = parseInt(cantidadItem, 10);

    // Calcular subtotal, IVA y total (como en TakeOrderPageNew)
    const subtotalBase = Math.round((sellingPrice * cantidad) * 100) / 100;
    const ivaUnit = Math.round((sellingPrice * (taxRate / 100)) * 100) / 100;
    const ivaTotal = Math.round((ivaUnit * cantidad) * 100) / 100;
    const lineTotal = Math.round((subtotalBase + ivaTotal) * 100) / 100;

    const extrasConFormato = extrasItem.map(e => {
      const price = Number(e.selling_price) || 0;
      const percent = Number(e.is_taxable) || Number(e.tax_rate) || 0;
      const extraIvaUnit = Math.round((price * (percent / 100)) * 100) / 100;
      const extraSubtotal = Math.round((price * cantidad) * 100) / 100;
      const extraIvaTotal = Math.round((extraIvaUnit * cantidad) * 100) / 100;
      const extraLineTotal = Math.round((extraSubtotal + extraIvaTotal) * 100) / 100;
      return {
        ...e,
        selling_price: price,
        tax_rate: percent,
        is_taxable: percent,
        subtotal_base: extraSubtotal,
        iva_amount: extraIvaTotal,
        line_total: extraLineTotal,
      };
    });

    console.log('💾 Guardando edición de item:', {
      nombre: productoSeleccionado.name,
      cantidad,
      subtotalBase,
      ivaTotal,
      lineTotal,
      extras: extrasConFormato
    });

    setEditItems(prev => prev.map(item => item.id === itemEditando.id ? {
      ...itemEditando,
      nombre: productoSeleccionado.name,
      product_name: productoSeleccionado.name,
      product_id: productoSeleccionado.id,
      cantidad,
      quantity: cantidad,
      selling_price: sellingPrice,
      tax_rate: taxRate,
      subtotal_base: subtotalBase,
      iva_amount: ivaTotal,
      line_total: lineTotal,
      iva: ivaTotal,
      total: lineTotal,
      notas: notasItem,
      extras: extrasConFormato,
      _modified: true,
    } : item));

    setShowEditItemModal(false);
    setItemEditando(null);
    setProductoSeleccionado(null);
    setCantidadItem(1);
    setNotasItem('');
    setExtrasItem([]);
    setSuccess('Producto modificado');
    setTimeout(() => setSuccess(''), 2000);
  };

  // ── Agregar item en edición ─────────────────────────────────────────────
  const agregarItem = () => {
    if (!productoSeleccionado || cantidadItem <= 0) {
      setError('Selecciona un producto y cantidad válida');
      setTimeout(() => setError(''), 3000);
      return;
    }
    const sellingPrice = Number(productoSeleccionado.selling_price || productoSeleccionado.price) || 0;
    const taxRate = Number(productoSeleccionado.is_taxable) || 0;
    const cantidad = parseInt(cantidadItem, 10);

    const subtotalBase = Math.round((sellingPrice * cantidad) * 100) / 100;
    const ivaUnit = Math.round((sellingPrice * (taxRate / 100)) * 100) / 100;
    const ivaTotal = Math.round((ivaUnit * cantidad) * 100) / 100;
    const lineTotal = Math.round((subtotalBase + ivaTotal) * 100) / 100;

    const extrasConFormato = extrasItem.map(e => {
      const price = Number(e.selling_price) || 0;
      const percent = Number(e.is_taxable) || Number(e.tax_rate) || 0;
      const extraIvaUnit = Math.round((price * (percent / 100)) * 100) / 100;
      const extraSubtotal = Math.round((price * cantidad) * 100) / 100;
      const extraIvaTotal = Math.round((extraIvaUnit * cantidad) * 100) / 100;
      const extraLineTotal = Math.round((extraSubtotal + extraIvaTotal) * 100) / 100;
      return {
        ...e,
        selling_price: price,
        tax_rate: percent,
        is_taxable: percent,
        subtotal_base: extraSubtotal,
        iva_amount: extraIvaTotal,
        line_total: extraLineTotal,
      };
    });

    console.log('➕ Agregando item:', {
      nombre: productoSeleccionado.name,
      cantidad,
      subtotalBase,
      ivaTotal,
      lineTotal,
      extras: extrasConFormato
    });

    setEditItems(prev => [...prev, {
      id: Date.now(),
      nombre: productoSeleccionado.name,
      product_name: productoSeleccionado.name,
      product_id: productoSeleccionado.id,
      cantidad,
      quantity: cantidad,
      selling_price: sellingPrice,
      tax_rate: taxRate,
      subtotal_base: subtotalBase,
      iva_amount: ivaTotal,
      line_total: lineTotal,
      iva: ivaTotal,
      total: lineTotal,
      notas: notasItem,
      extras: extrasConFormato,
      _added: true,
    }]);

    setShowAddItemModal(false);
    setProductoSeleccionado(null);
    setCantidadItem(1);
    setNotasItem('');
    setExtrasItem([]);
    setSuccess('Producto agregado');
    setTimeout(() => setSuccess(''), 2000);
  };

  // ── Guardar cambios editados ─────────────────────────────────────────────
  const handleSaveEdit = async () => {
    if (guardando || isSavingRef.current) return;

    const originalItems = selectedOrder.items || [];
    const remainingItems = editItems.filter(i => !i._remove);

    const removedItems = originalItems.filter(orig =>
      !remainingItems.some(curr => curr.id === orig.id)
    );
    const addedItems = remainingItems.filter(curr => curr._added);
    const modifiedItems = remainingItems.filter(curr => curr._modified);

    const hasChanges = removedItems.length > 0 || addedItems.length > 0 || modifiedItems.length > 0;

    if (!hasChanges) {
      setError('No hay cambios para guardar');
      setTimeout(() => setError(''), 3000);
      return;
    }

    try {
      isSavingRef.current = true;
      setGuardando(true);

      const itemsToSend = remainingItems.flatMap(item => {
        const quantity = item.quantity || item.cantidad || 1;
        const base = {
          product_id: item.product_id,
          product_name: item.nombre || item.product_name || 'Producto',
          quantity: quantity,
          unit_price: item.selling_price || 0,
          tax_rate: item.tax_rate || 0,
          subtotal_base: item.subtotal_base || 0,
          iva_amount: item.iva_amount || 0,
          line_total: item.line_total || 0,
          notes: item.notas || null,
        };

        const extras = (item.extras || []).map(e => ({
          product_id: e.id || e.product_id,
          product_name: e.name || 'Extra',
          quantity: quantity,
          unit_price: e.selling_price || 0,
          tax_rate: e.tax_rate || 0,
          subtotal_base: e.subtotal_base || 0,
          iva_amount: e.iva_amount || 0,
          line_total: e.line_total || 0,
          notes: `__EXT__: + ${e.name}${e.nota ? ': ' + e.nota : ''}`,
        }));

        return [base, ...extras];
      });

      // Usar los valores precalculados
      const editSubtotal = remainingItems.reduce((s, item) => {
        let total = s + (item.subtotal_base || 0);
        if (item.extras && item.extras.length > 0) {
          total += item.extras.reduce((es, e) => es + (e.subtotal_base || 0), 0);
        }
        return total;
      }, 0);

      const editIva = remainingItems.reduce((s, item) => {
        let total = s + (item.iva_amount || 0);
        if (item.extras && item.extras.length > 0) {
          total += item.extras.reduce((es, e) => es + (e.iva_amount || 0), 0);
        }
        return total;
      }, 0);
      const editTotal = editSubtotal + editIva;

      console.log('💾 Guardando cambios editados:', { editSubtotal, editIva, editTotal, itemsToSend });

      const res = await fetchWithAuth(`/ordenes/${selectedOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          items: itemsToSend,
          subtotal: editSubtotal,
          tax_amount: editIva,
          total: editTotal,
        }),
      });

      if (!res.ok) throw new Error('Error al actualizar orden');

      const orderSnapshot = { ...selectedOrder };

      setEditMode(false);
      setEditItems([]);
      setSelectedOrder(null);
      setSuccess('Orden guardada correctamente');
      setTimeout(() => setSuccess(''), 4000);

      if (canPrint && await showConfirm('¿Deseas imprimir la comanda modificada?', {
        title: 'Imprimir comanda',
        danger: false,
        confirmText: 'Imprimir',
        cancelText: 'No imprimir',
      })) {
        const tipoOrden = orderSnapshot.order_type === 'dine_in' ? 'LOCAL'
          : orderSnapshot.order_type === 'take_away' ? 'LLEVAR' : 'DELIVERY';
        const printResult = await print('printer_ticket', 'comanda-mod', {
          mesa: orderSnapshot.mesa_numero,
          orden: orderSnapshot.order_number || orderSnapshot.id.slice(0, 8),
          tipoOrden,
          items: remainingItems,
        });
        if (printResult?.success === false) {
          setError('⚠️ No se pudo imprimir — verifica que QZ Tray esté activo');
          setTimeout(() => setError(''), 4000);
        }
      }
    } catch (err) {
      setError('Error al guardar cambios');
      setTimeout(() => setError(''), 3000);
    } finally {
      setGuardando(false);
      isSavingRef.current = false;
    }
  };

  // ── Totales editados ──────────────────────────────────────────────────────
  const activeEditItems = editItems.filter(i => !i._remove);
  const editSubtotal = useMemo(() => {
    const total = activeEditItems.reduce((s, item) => {
      let total = s + (item.subtotal_base || 0);
      if (item.extras && item.extras.length > 0) {
        total += item.extras.reduce((es, e) => es + (e.subtotal_base || 0), 0);
      }
      return total;
    }, 0);
    console.log('🧮 editSubtotal calculado:', total, 'activeEditItems:', activeEditItems);
    return total;
  }, [activeEditItems]);

  const editIva = useMemo(() => {
    const total = activeEditItems.reduce((s, item) => {
      let total = s + (item.iva_amount || 0);
      if (item.extras && item.extras.length > 0) {
        total += item.extras.reduce((es, e) => es + (e.iva_amount || 0), 0);
      }
      return total;
    }, 0);
    console.log('🧮 editIva calculado:', total, 'activeEditItems:', activeEditItems);
    return total;
  }, [activeEditItems]);

  const editTotal = editSubtotal + editIva;

  // ── Filtros ──────────────────────────────────────────────────────────────
  const filteredOrders = orders.filter(order => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return true;

    const mesaStr = order.mesa_numero?.toString() || '';
    const ordenStr = order.order_number?.toString() || '';

    return mesaStr.toLowerCase().includes(search) ||
          ordenStr.toLowerCase().includes(search);
  });

  const estadosDisponibles = [
    { value: 'active', label: 'Activas' },
    { value: 'pending', label: 'Pendientes' },
    { value: 'sent', label: 'En preparación' },
    { value: 'completed', label: 'Listas para mesa' },
    { value: 'cancelled', label: 'Canceladas' },
    { value: 'paid', label: 'Pagadas' },
    { value: '', label: 'Todos los estados' },
  ];

  const STATUS_LABEL = {
    pending: 'Pendiente',
    sent: 'En cocina',
    completed: 'Lista ✓',
    paid: 'Pagada',
    cancelled: 'Cancelada',
    draft: 'Borrador',
  };

  // ── Handlers para filtros de fecha ──────────────────────────────────────
  const handleDateRangeChange = useCallback((value) => {
    setDateRange(value);
    if (value !== 'custom') {
      setShowCustomDate(false);
      setCustomStartDate('');
      setCustomEndDate('');
    }
    if (value === 'custom') {
      setShowCustomDate(true);
    }
  }, []);

  const handleApplyCustomDate = useCallback((start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
    setDateRange('custom');
    setShowCustomDate(false);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchTerm('');
    setStatusFilter('active');
    setDateRange('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setShowCustomDate(false);
  }, []);

  // ── Columnas de la tabla ──────────────────────────────────────────────────
  const columns = [
    { key: 'mesa', label: 'MESA' },
    { key: 'orden', label: 'ORDEN' },
    { key: 'estado', label: 'ESTADO' },
    { key: 'items', label: 'ITEMS', align: 'center' },
    { key: 'acciones', label: 'ACCIONES', align: 'center' },
  ];

  // ── Render personalizado para cada fila ──────────────────────────────────
  const renderRow = (item) => {
    const orderNumber = item.order_number || item.id.slice(0, 8);
    const match = String(orderNumber).match(/\d+$/);
    const displayNumber = match ? match[0] : orderNumber;

    return (
      <tr
        key={item.id}
        className={`table-row ${selectedOrder?.id === item.id ? 'selected' : ''}`}
        onClick={() => handleSelectOrder(item)}
        style={{ cursor: 'pointer' }}
      >
        <td className="table-cell" data-label="MESA">
          {item.mesa_numero != null ? `Mesa ${item.mesa_numero}` : 'S/Mesa'}
        </td>
        <td className="table-cell" data-label="ORDEN">
          <small>#{displayNumber}</small>
        </td>
        <td className="table-cell" data-label="ESTADO">
          <span>
            {STATUS_LABEL[item.status] || item.status || '—'}
          </span>
        </td>
        <td className="table-cell" data-label="ITEMS" style={{ textAlign: 'center' }}>
          {item.items?.filter(i => !(i.notes || '').startsWith('__EXT__:')).length || 0}
        </td>
        <td className="table-cell table-actions-cell">
          <ButtonGroup>
            <IconTextButton
              variant="blue"
              size="sm"
              inline={true}
              icon={<FiEdit2 size={12} />}
              onClick={(e) => {
                e.stopPropagation();
                handleEditOrder(item);
              }}
              disabled={editMode}
              title="Editar orden"
            >
              Editar
            </IconTextButton>
            <IconTextButton
              variant="danger"
              size="sm"
              inline={true}
              icon={<FiTrash2 size={12} />}
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteOrder(item.id);
              }}
              title="Eliminar orden"
            >
              Eliminar
            </IconTextButton>
            {canPrint && <IconTextButton
              variant=""
              size="sm"
              inline={true}
              icon={<FiPrinter size={12} />}
              onClick={(e) => {
                e.stopPropagation();
                handlePrintOriginalOrder(item);
              }}
              title="Reimprimir comanda"
            >
              Imprimir
            </IconTextButton>}
          </ButtonGroup>
        </td>
      </tr>
    );
  };

  // ── Preparar items para el Checklist de división ────────────────────────
  const splitChecklistItems = activeEditItems.map(item => ({
    id: item.id,
    label: item.nombre || item.product_name || 'Producto sin nombre',
    badge: `x${item.cantidad || item.quantity || 1}`,
    _item: item,
  }));

  // ── Render personalizado para cada item del checklist ──────────────────
  const renderSplitItem = (item) => {
    const originalItem = item._item;
    const subtotal = originalItem.subtotal_base || 0;
    const iva = originalItem.iva_amount || 0;
    const total = subtotal + iva;
    const hasExtras = (originalItem.extras || []).length > 0;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
          <span style={{ fontWeight: 500 }}>{item.label}</span>
          <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
            {fmt(total)}
          </span>
        </div>
        {hasExtras && (
          <div style={{ fontSize: '0.8rem', color: '#6ee7b7', marginTop: '2px' }}>
            + {originalItem.extras.map(e => e.name).join(', ')}
          </div>
        )}
        {originalItem.notas && (
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
            {originalItem.notas}
          </div>
        )}
      </div>
    );
  };

  // ── Calcular total de items seleccionados para división ─────────────────
  const selectedSplitTotal = useMemo(() => {
    const selectedItems = activeEditItems.filter(item =>
      selectedSplitItems.includes(item.id)
    );
    return selectedItems.reduce((sum, item) => {
      const subtotal = item.subtotal_base || 0;
      const iva = item.iva_amount || 0;
      return sum + subtotal + iva;
    }, 0);
  }, [selectedSplitItems, activeEditItems]);

  const allItemsSelected = selectedSplitItems.length === activeEditItems.length;
  const someItemsSelected = selectedSplitItems.length > 0;

  // ── Footer del modal de división ────────────────────────────────────────
  const splitModalFooter = (
    <ButtonGroup
      style={{
        display: 'flex',
        gap: 'var(--space-2)',
        justifyContent: 'flex-end',
      }}
    >
      <IconTextButton
        variant=""
        size="md"
        onClick={() => {
          setShowSplitModal(false);
          setGuardando(false);
          setIsSplitting(false);
        }}
        disabled={isSplitting}
      >
        Cancelar
      </IconTextButton>
      <IconTextButton
        variant="success"
        size="md"
        onClick={() => confirmarDivision(selectedSplitItems)}
        disabled={
          isSplitting ||
          selectedSplitItems.length === 0 ||
          selectedSplitItems.length === activeEditItems.length
        }
      >
        {isSplitting ? 'Creando orden...' : `Crear Nueva Orden (${selectedSplitItems.length})`}
      </IconTextButton>
    </ButtonGroup>
  );

  const [itemsPerPage, setItemsPerPage] = useState(5);

  const hasActiveFilters = searchTerm.trim() !== '' ||
    statusFilter !== 'active' ||
    dateRange !== 'all' ||
    customStartDate !== '' ||
    customEndDate !== '';

  // ─── Toolbar ─────────────────────────────────────────────────────────────
  const toolbar = useMemo(() => (
    <div className="orders-history-toolbar">
      <div className="orders-history-filter-control orders-history-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar órdenes</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="orders-history-search"
          aria-label="Buscar órdenes"
          placeholder="Buscar..."
        />
      </div>

      <span className="filter-toolbar-intro orders-history-filter-intro">Filtrar por:</span>

      <div className="orders-history-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Período</span>
        <CustomCombobox
          forceDropup={false}
            options={dateOptions}
            value={dateRange}
            onChange={handleDateRangeChange}
            placeholder="Todas las fechas"
            filterable={false}
            size="sm"
            className="orders-history-filter-combobox"
        />
      </div>

      <div className="orders-history-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
            options={estadosDisponibles}
            value={statusFilter}
            onChange={setStatusFilter}
            placeholder="Todos los estados"
            filterable={false}
            size="sm"
            className="orders-history-filter-combobox"
        />
      </div>

      {hasActiveFilters && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={handleClearFilters}
          className="orders-history-clear-filters"
        >
          Limpiar
        </IconTextButton>
      )}
    </div>
  ), [
    dateRange,
    statusFilter,
    searchTerm,
    customStartDate,
    customEndDate,
    hasActiveFilters,
    handleDateRangeChange,
    handleClearFilters,
    dateOptions,
    estadosDisponibles,
  ]);

  // Botón de refrescar
  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={loadingOrders}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={loadingOrders ? 'spinning' : ''} />
      <span>{loadingOrders ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Historial de órdenes"
      subtitle={`${filteredOrders.length} orden${filteredOrders.length !== 1 ? 'es' : ''} encontradas`}
      theme="business"
      loading={loadingOrders}
      loadingContent={
        <TableSkeleton
          rows={5}
          columns={7}
          title="Historial de órdenes"
          subtitle="Cargando órdenes..."
          toolbarWidth={150}
          columnWidths={['1fr', '1.2fr', '1.5fr', '1fr', '1fr', '0.8fr', '1fr']}
        />
      }
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="takeorder-shell">
        {error && (
          <div className="alert alert-error">
            <FiX size={16} />
            {error}
          </div>
        )}
        {success && (
          <div className="alert alert-success">
            <FiRefreshCw size={16} />
            {success}
          </div>
        )}

        <div className="order-grid_1">
          {/* Panel Izquierdo - Lista de órdenes */}
          <section className="card card-soft orders-list" style={{
              maxHeight: '100vh',
              display: 'flex',
              flexDirection: 'column',
              flex: '0 0 100%',
              minWidth: '0',
              maxWidth: '100%',
            }}>

            {/* Contenedor con scroll para la tabla */}
            <Table
                data={filteredOrders}
                columns={columns}
                keyField="id"
                loading={loadingOrders}
                emptyMessage={`No hay órdenes para los filtros seleccionados`}
                searchable={false}
                pagination={true}
                itemsPerPage={itemsPerPage}
                itemsPerPageOptions={[5]}
                onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
                renderRow={renderRow}
                onRowClick={(item) => handleSelectOrder(item)}
                hoverable={true}
                striped={true}
                compact={false}
                toolbar={toolbar}
                className="orders-history-table"
              />

          </section>

          {/* Panel Derecho - Detalle de orden */}
          <section className="card card-soft order-detail" style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
            <div className="card-head">
              <h3>
                Detalle de Orden
                {selectedOrder && (() => {
                  const orderNumber = selectedOrder.order_number || selectedOrder.id.slice(0, 8);
                  const match = String(orderNumber).match(/\d+$/);
                  return `: #${match ? match[0] : orderNumber}`;
                })()}
                {editMode && (
                  <span
                    className="edit-badge"
                    style={{
                      marginLeft: 'var(--space-2)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-muted)',
                      padding: '2px 10px',
                      fontSize: 'var(--font-xs)',
                      fontWeight: 600,
                    }}
                  >
                    (Modo edición)
                  </span>
                )}
              </h3>
            </div>

            {selectedOrder ? (
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
                {editMode && (
                  <div className="edit-actions-bar" style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)', flexWrap: 'wrap' }}>
                    <IconTextButton
                      variant="success"
                      size="sm"
                      icon={<FiPlus size={14} />}
                      onClick={() => setShowAddItemModal(true)}
                    >
                      Agregar producto
                    </IconTextButton>
                    <IconTextButton
                      variant=""
                      size="sm"
                      onClick={separarProductosPorUnidad}
                      title="Convertir productos con cantidad > 1 en items individuales"
                    >
                      Separar por unidad
                    </IconTextButton>
                    <IconTextButton
                      variant="info"
                      size="sm"
                      onClick={abrirDividirOrden}
                      title="Dividir esta orden en dos órdenes separadas"
                    >
                      Dividir orden
                    </IconTextButton>
                  </div>
                )}

                <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
                  <ItemsList
                    items={editMode
                      ? activeEditItems
                      : (() => {
                          const grupos = [];
                          (selectedOrder.items || []).forEach(dbItem => {
                            const notes = dbItem.notes || dbItem.notas || '';
                            if (notes.startsWith('__EXT__:')) {
                              if (grupos.length > 0) grupos[grupos.length - 1].extras.push({
                                id: dbItem.product_id,
                                name: dbItem.product_name,
                                selling_price: dbItem.selling_price,
                                tax_rate: dbItem.tax_rate,
                              });
                            } else {
                              grupos.push({
                                id: dbItem.id,
                                nombre: dbItem.product_name,
                                product_name: dbItem.product_name,
                                product_id: dbItem.product_id,
                                cantidad: dbItem.quantity || 1,
                                quantity: dbItem.quantity || 1,
                                selling_price: Number(dbItem.selling_price) || 0,
                                tax_rate: Number(dbItem.tax_rate) || 0,
                                notas: dbItem.notes || '',
                                extras: [],
                              });
                            }
                          });
                          return grupos;
                        })()
                    }
                    standardActionButtons
                    eliminarItem={editMode
                      ? (itemId) => setEditItems(prev => prev.map(it => it.id === itemId ? { ...it, _remove: true } : it))
                      : () => {}
                    }
                    abrirEditarItem={editMode ? abrirEditarItem : () => {}}
                  />
                </div>

                <div className="summary-sticky" style={{ marginTop: 'var(--space-3)', paddingTop: 'var(--space-3)', borderTop: '1px solid rgba(255,255,255,0.05)', flexShrink: 0 }}>
                  <div className="summary-row" style={{ display: 'flex', justifyContent: 'space-between', padding: 'var(--space-1) 0', fontSize: 'var(--font-sm)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Subtotal:</span>
                    <span>{fmt(editMode ? editSubtotal : (selectedOrder.subtotal || 0))}</span>
                  </div>
                  <div className="summary-row" style={{ display: 'flex', justifyContent: 'space-between', padding: 'var(--space-1) 0', fontSize: 'var(--font-sm)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>IVA:</span>
                    <span>{fmt(editMode ? editIva : (selectedOrder.tax_amount || 0))}</span>
                  </div>
                  <div className="summary-total" style={{ display: 'flex', justifyContent: 'space-between', padding: 'var(--space-2) 0', fontSize: 'var(--font-lg)', fontWeight: 700, borderTop: '1px solid rgba(255,255,255,0.05)', marginTop: 'var(--space-1)' }}>
                    <span>TOTAL:</span>
                    <span>{fmt(editMode ? editTotal : (selectedOrder.total || 0))}</span>
                  </div>
                </div>

                {editMode && (
                  <ButtonGroup>
                    <IconTextButton
                      variant=""
                      size="md"
                      icon={<FiX size={14} />}
                      onClick={handleCancelEdit}
                    >
                      Cancelar
                    </IconTextButton>
                    <IconTextButton
                      variant="success"
                      size="md"
                      icon={<FiSave size={14} />}
                      onClick={handleSaveEdit}
                      disabled={guardando}
                    >
                      {guardando ? 'Guardando...' : 'Guardar Cambios'}
                    </IconTextButton>
                  </ButtonGroup>
                )}
              </div>
            ) : (
              <div className="empty-panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 200, color: 'var(--text-muted)', flex: 1 }}>
                <p>Selecciona una orden para ver, editar o imprimir</p>
              </div>
            )}
          </section>
        </div>

        {/* MODAL DIVIDIR ORDEN */}
        <Modal
          closeOnOverlayClick={false}
          isOpen={showSplitModal}
          onClose={() => setShowSplitModal(false)}
          title="Dividir Orden"
          size="sm"
          footer={splitModalFooter}
        >
          <div style={{ padding: 'var(--space-2) 0' }}>
            {/* Información de la orden */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 'var(--space-3)',
              padding: 'var(--space-2) var(--space-3)',
              background: 'rgba(255,255,255,0.03)',
              borderRadius: 'var(--radius-standard)',
            }}>
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Mesa {selectedOrder?.mesa_numero || 'Sin mesa'}
                </span>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Orden #{selectedOrder?.order_number || selectedOrder?.id?.slice(0, 8)}
                </span>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  {activeEditItems.length} producto(s)
                </span>
              </div>
            </div>

            {/* Instrucciones */}
            <p style={{
              color: 'var(--text-muted)',
              fontSize: '0.9rem',
              marginBottom: 'var(--space-3)',
              padding: 'var(--space-2)',
              background: 'rgba(104,66,254,0.05)',
              borderRadius: 'var(--radius-standard)',
              border: '1px solid rgba(104,66,254,0.1)',
            }}>
              Selecciona los productos que deseas mover a la nueva orden.
              Debes dejar al menos un producto en la orden original.
            </p>

            {/* Checklist de productos */}
            <Checklist
              items={splitChecklistItems}
              value={selectedSplitItems}
              onChange={setSelectedSplitItems}
              mode="simple"
              variant="default"
              maxHeight={350}
              selectAll={true}
              renderItem={renderSplitItem}
              emptyMessage="No hay productos para dividir"
            />

            {/* Resumen de selección */}
            {someItemsSelected && (
              <div style={{
                marginTop: 'var(--space-3)',
                padding: 'var(--space-2) var(--space-3)',
                background: allItemsSelected
                  ? 'rgba(239,68,68,0.1)'
                  : 'rgba(104,66,254,0.1)',
                border: `1px solid ${
                  allItemsSelected
                    ? 'rgba(239,68,68,0.2)'
                    : 'rgba(104,66,254,0.2)'
                }`,
                borderRadius: 'var(--radius-standard)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <span style={{
                  color: allItemsSelected ? 'var(--text-muted)' : 'var(--text-muted)'
                }}>
                  {allItemsSelected
                    ? 'Debes dejar al menos un producto en la orden original'
                    : `${selectedSplitItems.length} producto(s) seleccionado(s) → Nueva orden`
                  }
                </span>
                <strong style={{ color: allItemsSelected ? 'var(--text-muted)' : 'var(--text-muted)' }}>
                  {fmt(selectedSplitTotal)}
                </strong>
              </div>
            )}
          </div>
        </Modal>

        <AddItemModal
          showAddItemModal={showAddItemModal}
          setShowAddItemModal={setShowAddItemModal}
          productos={productos}
          productoSeleccionado={productoSeleccionado}
          setProductoSeleccionado={setProductoSeleccionado}
          cantidadItem={cantidadItem}
          setCantidadItem={setCantidadItem}
          notasItem={notasItem}
          setNotasItem={setNotasItem}
          agregarItem={agregarItem}
          categorias={categorias}
          extrasItem={extrasItem}
          setExtrasItem={setExtrasItem}
        />

        <EditItemModal
          showEditItemModal={showEditItemModal}
          setShowEditItemModal={setShowEditItemModal}
          productos={productos}
          productoSeleccionado={productoSeleccionado}
          setProductoSeleccionado={setProductoSeleccionado}
          cantidadItem={cantidadItem}
          setCantidadItem={setCantidadItem}
          notasItem={notasItem}
          setNotasItem={setNotasItem}
          guardarEdicionItem={guardarEdicionItem}
          categorias={categorias}
          extrasItem={extrasItem}
          setExtrasItem={setExtrasItem}
        />

        {/* Modal de fechas personalizadas */}
        {showCustomDate && (
          <Modal
            closeOnOverlayClick={false}
            isOpen={true}
            onClose={() => setShowCustomDate(false)}
            title="Seleccionar fechas"
            size="sm"
          >
            <DateRangePicker
              startDate={customStartDate}
              endDate={customEndDate}
              onApply={handleApplyCustomDate}
              onClose={() => setShowCustomDate(false)}
            />
          </Modal>
        )}
      </div>
    </PageTemplate>
  );
}