// src/pages/PosRetailPage.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useConfirm, useAlert } from '../../context/ConfirmContext';
import { useSession } from '../../context/SessionContext';
import PageTemplate from '../../components/PageTemplate';
import {
  FiX, FiPlus, FiMinus, FiTrash2,
  FiCreditCard, FiPercent, FiTag,
  FiGrid, FiCheck, FiClock
} from 'react-icons/fi';
import { FaHandHoldingDollar } from 'react-icons/fa6';
import { FaMoneyBillTransfer } from 'react-icons/fa6';
import OpenDrawerButton from '../../components/OpenDrawerButton';
import { fetchWithAuth } from '../../config/api';
import { calculatePVP } from '../../utils/productUtils';
import { consultarDocumento } from '../../utils/ecuadorApi';
import { usePrinterService } from '../../services/usePrinterService';
import { waitForAuthorizedInvoice } from '../../services/invoiceAuthorization';
import { usePrintPermission } from '../../hooks/usePrintPermission';
import PrintModal from '../../components/POS/PrintModal';
import ActiveCashSessionBadge from '../../components/POS/ActiveCashSessionBadge';
import CreditPayment from '../../components/POS/CreditPayment';
import ProductPickerModal from '../../components/POS/ProductPickerModal';


// ── Componentes reutilizables ──
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';

export default function PosRetailPage() {
  const {
    user,
    selectedBusiness,
    activeBranchId,
    activeEmissionPointId,
    activeCashSession
  } = useSession();
  const effectiveBranchId = activeCashSession?.branch_id ??
    activeCashSession?.branchId ??
    activeBranchId;
  const effectiveEmissionPointId = activeCashSession?.emission_point_id ??
    activeCashSession?.emissionPointId ??
    activeEmissionPointId;
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const navigate = useNavigate();
  const location = useLocation();
  const canPrint = usePrintPermission('pos', 'pos.retail', 'create');
  const { print, openCashDrawer } = usePrinterService({ enabled: canPrint });
  const appliedCouponRef = useRef(null);
  const manualDiscountRef = useRef(null);
  const receivablePaymentKeyRef = useRef(null);
  const printResolveRef = useRef(null);
  const barcodeTimeoutRef = useRef(null);
  const receivableLoadRef = useRef(0);
  const handledReceivableStateRef = useRef(null);

  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showProductPickerModal, setShowProductPickerModal] = useState(false);
  const awaitPrintDecision = () => {
    if (!canPrint) return Promise.resolve(false);
    return new Promise(res => { printResolveRef.current = res; setShowPrintModal(true); });
  };

  const [toast, setToast] = useState({ message: '', type: '', visible: false });
  const toastTimerRef = useRef(null);

  const handlePrintDecision = (shouldPrint) => {
    setShowPrintModal(false);
    printResolveRef.current?.(shouldPrint);
    printResolveRef.current = null;
  };

  const hideToast = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message: '', type: '', visible: false });
  };

  // ── Catálogo ────────────────────────────────────────────────────────────────
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // ── Carrito ─────────────────────────────────────────────────────────────────
  const [cart, setCart] = useState([]);

  // ── Cliente ─────────────────────────────────────────────────────────────────
  const [clienteCedula, setClienteCedula] = useState('9999999999');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  const [clientApiLoading, setClientApiLoading] = useState(false);
  const [foundCliente, setFoundCliente] = useState(null);

  // ── Pago ────────────────────────────────────────────────────────────────────
  const [metodoPago, setMetodoPago] = useState('cash');
  const [modoPorCobrar, setModoPorCobrar] = useState(false);
  const [receivableToCollect, setReceivableToCollect] = useState(null);
  const [receivableOrder, setReceivableOrder] = useState(null);
  const [receivableOrderLoading, setReceivableOrderLoading] = useState(false);
  const [receivableOrderError, setReceivableOrderError] = useState('');
  const [receivablePaymentAmount, setReceivablePaymentAmount] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [amountPaidRaw, setAmountPaidRaw] = useState('');
  const [cardPaid, setCardPaid] = useState('');
  const [cardPaidRaw, setCardPaidRaw] = useState('');
  const [transferPaid, setTransferPaid] = useState('');
  const [transferPaidRaw, setTransferPaidRaw] = useState('');
  const [refCard, setRefCard] = useState('');
  const [refTransfer, setRefTransfer] = useState('');
  const [mixtoManual, setMixtoManual] = useState(new Set());
  const [mixtoActive, setMixtoActive] = useState(new Set());

  // ── Descuentos ──────────────────────────────────────────────────────────────
  const [availableDiscounts, setAvailableDiscounts] = useState([]);
  const [appliedDiscount, setAppliedDiscount] = useState(null);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [discountDetails, setDiscountDetails] = useState(null);
  const [totalConDescuento, setTotalConDescuento] = useState(0);
  const [subtotalConDescuento, setSubtotalConDescuento] = useState(0);
  const [ivaConDescuento, setIvaConDescuento] = useState(0);

  // ── Cupones ──────────────────────────────────────────────────────────────────
  const [showDiscounts, setShowDiscounts] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponPendingSelect, setCouponPendingSelect] = useState(false);
  const [pendingCoupon, setPendingCoupon] = useState(null);
  const [couponSelectedItemIds, setCouponSelectedItemIds] = useState([]);
  const [couponDiscountAmount, setCouponDiscountAmount] = useState(0);
  const [appliedCouponDiscount, setAppliedCouponDiscount] = useState(null);
  const [couponVersion, setCouponVersion] = useState(0);

  // ── Fiscal ──────────────────────────────────────────────────────────────────
  const [ivaRateGlobal, setIvaRateGlobal] = useState(15);
  const [currencySymbol, setCurrencySymbol] = useState('$');
  const [bizInfo, setBizInfo] = useState(null);

  // ── UI ──────────────────────────────────────────────────────────────────────
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [printLoading, setPrintLoading] = useState(false);
  const [processingCliente, setProcessingCliente] = useState(false);

  // ── Utilidades ──────────────────────────────────────────────────────────────
  const redondear = (valor) => Math.round(valor * 100) / 100;
  const fmt = (n) => `${currencySymbol}${redondear(parseFloat(n || 0)).toFixed(2)}`;
  const totalParaCobrar = receivableToCollect
    ? Number(receivablePaymentAmount) || 0
    : totalConDescuento;
  const receivableAmountIsValid = !receivableToCollect ||
    (totalParaCobrar > 0.01 &&
      totalParaCobrar <= Number(receivableToCollect.balance || 0) + 0.001);

  // ── Totales del carrito (originales) ──────────────────────────────────────
  const subtotalSinIVA = redondear(cart.reduce((s, i) => s + i.selling_price * i.quantity, 0));
  const ivaTotal = redondear(cart.reduce((s, i) => s + (i.iva_amount || 0), 0));
  const totalBruto = redondear(subtotalSinIVA + ivaTotal);

  // ── Descuentos: helpers ──────────────────────────────────────────────────────
  const getSubtotalByCategory = useCallback((cartItems, categoryId) =>
    redondear(cartItems.reduce((s, i) => i.category_id === categoryId ? s + i.selling_price * i.quantity : s, 0)), []);

  const getSubtotalByProduct = useCallback((cartItems, productId) =>
    redondear(cartItems.reduce((s, i) => i.product_id === productId ? s + i.selling_price * i.quantity : s, 0)), []);

  const getQuantityByProduct = useCallback((cartItems, productId) =>
    cartItems.reduce((s, i) => i.product_id === productId ? s + i.quantity : s, 0), []);

  const isDiscountApplicable = useCallback((discount, orderTotal, items) => {
    if (!discount.is_active || !discount.type || discount.value === undefined) return false;
    const now = new Date();
    if (discount.start_date && new Date(discount.start_date) > now) return false;
    if (discount.end_date && new Date(discount.end_date) < now) return false;
    if (discount.days_of_week?.length && !discount.days_of_week.includes(now.getDay())) return false;
    if (discount.start_time && discount.end_time) {
      const t = now.toTimeString().slice(0, 5);
      if (t < discount.start_time || t > discount.end_time) return false;
    }
    if (discount.applies_to === 'product') {
      if (!discount.product_id) return false;
      const pt = getSubtotalByProduct(items, discount.product_id);
      if (pt === 0) return false;
      if (discount.min_amount && pt < Number(discount.min_amount)) return false;
      if (discount.min_quantity && getQuantityByProduct(items, discount.product_id) < discount.min_quantity) return false;
      return true;
    }
    if (discount.applies_to === 'category') {
      if (!discount.category_id) return false;
      const ct = getSubtotalByCategory(items, discount.category_id);
      if (ct === 0) return false;
      if (discount.min_amount && ct < Number(discount.min_amount)) return false;
      return true;
    }
    if (discount.applies_to === 'order') {
      if (discount.min_amount && orderTotal < Number(discount.min_amount)) return false;
      return true;
    }
    return false;
  }, [getSubtotalByCategory, getSubtotalByProduct, getQuantityByProduct]);

  const calculateDiscountAmount = useCallback((discount, base, items) => {
    if (!discount || !discount.type || discount.value === undefined) return 0;
    let baseAmt = 0;
    if (discount.applies_to === 'product' && discount.product_id)
      baseAmt = getSubtotalByProduct(items, discount.product_id);
    else if (discount.applies_to === 'category' && discount.category_id)
      baseAmt = getSubtotalByCategory(items, discount.category_id);
    else baseAmt = base;

    let amount = 0;
    const v = Number(discount.value);
    if (discount.type === 'percentage') amount = baseAmt * (v / 100);
    else if (discount.type === 'fixed') {
      if (discount.applies_to === 'category' && String(discount.description || '').startsWith('__FPPU__')) {
        const catItems = items.filter(i => String(i.category_id) === String(discount.category_id));
        const baseTarget = v / (1 + ivaRateGlobal / 100);
        amount = catItems.reduce((s, item) => {
          const price = Number(item.selling_price) || 0;
          const qty = item.quantity || 1;
          const diff = price - baseTarget;
          return diff > 0 ? s + diff * qty : s;
        }, 0);
      } else {
        amount = Math.min(v, baseAmt);
      }
    }
    else if (discount.type === 'buy_x_get_y') {
      const minQ = discount.min_quantity || 2;
      const freeQ = discount.free_quantity || 1;
      amount = baseAmt * (freeQ / (minQ + freeQ));
    } else if (discount.type === 'bulk') {
      const qty = discount.applies_to === 'product' && discount.product_id
        ? getQuantityByProduct(items, discount.product_id)
        : items.reduce((s, i) => s + i.quantity, 0);
      if (qty >= (discount.min_quantity || 1)) amount = baseAmt * (v / 100);
    } else if (discount.type === 'coupon') {
      amount = Math.min(v, baseAmt);
    }
    if (discount.max_discount && amount > Number(discount.max_discount)) amount = Number(discount.max_discount);
    return redondear(Math.min(amount, baseAmt));
  }, [getSubtotalByCategory, getSubtotalByProduct, getQuantityByProduct, ivaRateGlobal]);

  // ── Recalcular totales con descuento (producto por producto) ──────────────
  useEffect(() => {
    const cartItems = cart.map(i => ({ ...i }));
    if (cartItems.length === 0) {
      setTotalConDescuento(0);
      setSubtotalConDescuento(0);
      setIvaConDescuento(0);
      setAppliedDiscount(null);
      setDiscountAmount(0);
      setDiscountDetails(null);
      setCouponDiscountAmount(0);
      setAppliedCouponDiscount(null);
      return;
    }

    let manualAmt = 0;
    let manualDisc = null;
    const sel = manualDiscountRef.current;
    if (sel) {
      const newAmt = calculateDiscountAmount(sel.discount, subtotalSinIVA, cartItems);
      if (newAmt > 0) {
        manualAmt = newAmt;
        manualDisc = sel.discount;
        setAppliedDiscount(sel.discount);
        setDiscountAmount(newAmt);
        setDiscountDetails({ name: sel.discount.name, type: sel.discount.type, value: sel.discount.value });
      } else {
        manualDiscountRef.current = null;
        setAppliedDiscount(null);
        setDiscountAmount(0);
        setDiscountDetails(null);
      }
    } else {
      setAppliedDiscount(null);
      setDiscountAmount(0);
      setDiscountDetails(null);
    }

    let couponAmt = 0;
    let couponDisc = null;
    if (appliedCouponRef.current) {
      const coupon = appliedCouponRef.current.discount;
      couponAmt = coupon.applies_to === 'category'
        ? appliedCouponRef.current.amount
        : calculateDiscountAmount(coupon, subtotalSinIVA, cartItems);
      couponAmt = redondear(Math.max(0, couponAmt));
      couponDisc = coupon;
      setCouponDiscountAmount(couponAmt);
      setAppliedCouponDiscount(coupon);
    } else {
      setCouponDiscountAmount(0);
      setAppliedCouponDiscount(null);
    }

    const descuentoTotal = redondear(manualAmt + couponAmt);
    if (descuentoTotal === 0) {
      setTotalConDescuento(totalBruto);
      setSubtotalConDescuento(subtotalSinIVA);
      setIvaConDescuento(ivaTotal);
      return;
    }

    const subtotalOriginal = cartItems.reduce((s, i) => s + i.selling_price * i.quantity, 0);
    if (subtotalOriginal === 0) {
      setTotalConDescuento(0);
      setSubtotalConDescuento(0);
      setIvaConDescuento(0);
      return;
    }

    let nuevoSubtotalTotal = 0;
    let nuevoIvaTotal = 0;
    cartItems.forEach(item => {
      const precio = item.selling_price;
      const qty = item.quantity;
      const subtotalItem = precio * qty;
      const descuentoItem = redondear(descuentoTotal * (subtotalItem / subtotalOriginal));
      const nuevoSubtotalItem = redondear(Math.max(0, subtotalItem - descuentoItem));
      const nuevoIvaItem = subtotalItem > 0
        ? redondear(item.iva_amount * (nuevoSubtotalItem / subtotalItem))
        : 0;
      nuevoSubtotalTotal += nuevoSubtotalItem;
      nuevoIvaTotal += nuevoIvaItem;
    });

    const nuevoTotal = redondear(nuevoSubtotalTotal + nuevoIvaTotal);
    setTotalConDescuento(nuevoTotal);
    setSubtotalConDescuento(nuevoSubtotalTotal);
    setIvaConDescuento(nuevoIvaTotal);
  }, [cart, subtotalSinIVA, ivaTotal, totalBruto, ivaRateGlobal, calculateDiscountAmount, couponVersion]);

  // ── Carga inicial ──────────────────────────────────────────────────────────
  useEffect(() => {
    loadProducts();
    loadDiscounts();
    loadFiscalConfig();
    loadBizInfo();
  }, [
    selectedBusiness,
    activeBranchId,
    activeCashSession?.branch_id,
    activeCashSession?.branchId
  ]);

  useEffect(() => {
    const account = location.state;
    if (!account?.fromReceivable || !account.receivableId ||
        handledReceivableStateRef.current === account) return;

    handledReceivableStateRef.current = account;
    const loadId = ++receivableLoadRef.current;
    const balance = Number(account.receivableBalance ?? account.receivableAmount ?? 0);
    setReceivableToCollect({
      id: account.receivableId,
      orderNumber: account.orderNumber || '',
      amount: Number(account.receivableAmount ?? balance),
      customerName: account.customerName || '',
      customerCedula: account.customerCedula || '',
      customerEmail: account.customerEmail || '',
      dueDate: account.receivableDueDate || '',
      balance,
      status: account.receivableStatus || 'pending',
    });
    setReceivablePaymentAmount(String(balance));
    setReceivableOrder(null);
    setReceivableOrderLoading(true);
    setReceivableOrderError('');
    setAmountPaid(balance.toFixed(2));
    setAmountPaidRaw(String(Math.round(balance * 100)));
    setCardPaid('');
    setCardPaidRaw('');
    setTransferPaid('');
    setTransferPaidRaw('');
    setRefCard('');
    setRefTransfer('');
    setMetodoPago('cash');
    setModoPorCobrar(false);
    setClienteCedula(account.customerCedula || '9999999999');
    setClienteNombre(account.customerName || '');
    setClienteEmail(account.customerEmail || '');
    setCart([]);
    setError('');
    setSuccess('');

    const loadReceivableOrder = async () => {
      try {
        if (!account.orderNumber) {
          throw new Error('La cuenta no tiene una orden asociada para mostrar sus productos.');
        }
        const orderScope = new URLSearchParams();
        const branchId = activeCashSession?.branch_id ||
          activeCashSession?.branchId ||
          activeBranchId;
        const emissionPointId = activeEmissionPointId ||
          activeCashSession?.emission_point_id ||
          activeCashSession?.emissionPointId;
        if (branchId) orderScope.set('branch_id', String(branchId));
        if (emissionPointId) orderScope.set('emission_point_id', String(emissionPointId));
        const scopeQuery = orderScope.toString();
        const response = await fetchWithAuth(
          `/pos-general/orders/by-number/${encodeURIComponent(account.orderNumber)}${scopeQuery ? `?${scopeQuery}` : ''}`
        );
        const result = await response.json();
        if (loadId !== receivableLoadRef.current) return;
        if (!response.ok) {
          throw new Error(result.error || 'No se pudo cargar el detalle de productos.');
        }
        const orderItems = (result.items || []).map(item => {
          const quantity = Number(item.quantity) || 1;
          const unitPrice = Number(item.unit_price) || 0;
          const taxAmount = Number(item.iva_amount) || 0;
          return {
            product_id: item.product_id || item.id,
            product_name: item.product_name || 'Producto',
            quantity,
            unit_price: unitPrice,
            tax_rate: Number(item.tax_rate) || 0,
            iva_amount: taxAmount,
            line_total: Number(item.line_total) || unitPrice * quantity + taxAmount,
          };
        });
        setReceivableOrder({
          ...result,
          items: orderItems,
          subtotal: Number(result.subtotal) || orderItems.reduce(
            (sum, item) => sum + item.unit_price * item.quantity,
            0
          ),
          tax_amount: Number(result.tax_amount ?? result.iva_amount) || orderItems.reduce(
            (sum, item) => sum + item.iva_amount,
            0
          ),
          total: Number(result.total) || Number(account.receivableAmount) || balance,
        });
      } catch (loadError) {
        if (loadId === receivableLoadRef.current) {
          setReceivableOrderError(loadError.message || 'No se pudo cargar el detalle de productos.');
        }
      } finally {
        if (loadId === receivableLoadRef.current) setReceivableOrderLoading(false);
      }
    };
    loadReceivableOrder();
    navigate(location.pathname, { replace: true, state: null });
  }, [
    activeBranchId,
    activeCashSession?.branchId,
    activeCashSession?.branch_id,
    activeCashSession?.emissionPointId,
    activeCashSession?.emission_point_id,
    activeEmissionPointId,
    location.pathname,
    location.state,
    navigate,
  ]);

  const loadProducts = async () => {
    try {
      const branchId = activeCashSession?.branch_id ||
        activeCashSession?.branchId ||
        activeBranchId;
      const branchQuery = branchId
        ? `?branch_id=${encodeURIComponent(branchId)}`
        : '';
      const res = await fetchWithAuth(`/productos${branchQuery}`);
      if (!res.ok) throw new Error(`Error HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : data?.productos ?? data?.data ?? [];
      const normalizedProducts = list.map(p => {
        const sellingPrice = Number(p.selling_price) || 0;
        const taxRatePct = typeof p.is_taxable === 'boolean'
          ? (p.is_taxable ? ivaRateGlobal : 0)
          : Number(p.is_taxable) || 0;
        const ivaAmount = p.is_active && taxRatePct > 0
          ? redondear(calculatePVP(p) - sellingPrice)
          : 0;
        return {
          ...p,
          selling_price: sellingPrice,
          tax_rate: taxRatePct,
          iva_amount: ivaAmount,
          stock: p.stock != null ? Number(p.stock) : null,
          category_id: p.category_id || null,
          code: p.code || p.barcode || p.sku || '',
          barcode: p.barcode || '',
          sku: p.sku || '',
        };
      });
      setProducts(normalizedProducts);
      const cats = [];
      const seen = new Set();
      list.forEach(p => {
        if (p.category_id && p.category_name && !seen.has(p.category_id)) {
          seen.add(p.category_id);
          cats.push({ id: p.category_id, name: p.category_name });
        }
      });
      setCategories(cats);
    } catch (error) {
      console.error('Error loading products:', error);
    }
  };

  const loadDiscounts = async () => {
    try {
      const res = await fetchWithAuth('/discounts');
      if (res.ok) {
        const data = await res.json();
        setAvailableDiscounts(
          (Array.isArray(data) ? data : []).filter(d => d?.id && d?.name && d?.is_active !== undefined && d?.type && d?.value !== undefined)
        );
      }
    } catch (error) {
      console.error('Error loading discounts:', error);
    }
  };

  const loadFiscalConfig = async () => {
    try {
      const res = await fetchWithAuth('/fiscal/config');
      if (res.ok) {
        const data = await res.json();
        if (data?.iva_rate) setIvaRateGlobal(Number(data.iva_rate));
        if (data?.currency_symbol) setCurrencySymbol(data.currency_symbol);
      }
    } catch (error) {
      console.error('Error loading fiscal config:', error);
    }
  };

  const loadBizInfo = async () => {
    try {
      const res = await fetchWithAuth('/settings/receipt-info');
      if (res.ok) setBizInfo(await res.json());
    } catch (error) {
      console.error('Error loading biz info:', error);
    }
  };

  // ── Filtro de productos ──────────────────────────────────────────────────────
  const filteredProducts = products.filter(p => {
    const hasAvailableStock = Number(p.stock) > 0;
    const matchCat = !selectedCategory || p.category_id === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      String(p.name || '').toLowerCase().includes(q) ||
      String(p.code || '').toLowerCase().includes(q) ||
      String(p.barcode || '').toLowerCase().includes(q) ||
      String(p.sku || '').toLowerCase().includes(q) ||
      String(p.category_name || '').toLowerCase().includes(q);
    return hasAvailableStock && matchCat && matchSearch;
  });

  // ── Carrito: operaciones ────────────────────────────────────────────────────
  const addToCart = (product, quantity = 1) => {
    const quantityToAdd = Number(quantity);
    if (!Number.isInteger(quantityToAdd) || quantityToAdd < 1) {
      alert.error('Ingrese una cantidad válida.', 'Cantidad inválida');
      return false;
    }

    const existing = cart.find(i => i.product_id === product.id);
    const requestedQuantity = (Number(existing?.quantity) || 0) + quantityToAdd;
    const stock = Number(product.stock);

    if (!Number.isFinite(stock) || stock <= 0) {
      alert.error(
        `"${product.name}" no tiene stock disponible en esta sucursal.`,
        'Stock insuficiente'
      );
      return false;
    }

    if (requestedQuantity > stock) {
      alert.error(
        `No se pueden agregar ${quantityToAdd} unidades de "${product.name}". Hay ${stock} disponibles y ya agregaste ${existing?.quantity || 0}.`,
        'Stock insuficiente'
      );
      return false;
    }

    setCart(prev => {
      const currentItem = prev.find(i => i.product_id === product.id);
      const unitPrice = product.selling_price;
      const taxPct = product.tax_rate;
      const unitIvaAmount = product.iva_amount;
      const newQuantity = (currentItem?.quantity || 0) + quantityToAdd;
      const subtotalBase = unitPrice * newQuantity;
      const ivaMonto = redondear(unitIvaAmount * newQuantity);
      const totalConIva = redondear(subtotalBase + ivaMonto);
      if (currentItem) {
        return prev.map(i => {
          if (i.product_id === product.id) {
            return {
              ...i,
              quantity: newQuantity,
              iva_amount: ivaMonto,
              line_total: totalConIva,
            };
          }
          return i;
        });
      }
      return [...prev, {
        product_id: product.id,
        product_name: product.name,
        selling_price: unitPrice,
        tax_rate: taxPct,
        unit_iva_amount: unitIvaAmount,
        category_id: product.category_id,
        code: product.code,
        quantity: quantityToAdd,
        iva_amount: ivaMonto,
        line_total: totalConIva,
      }];
    });
    setError('');
    return true;
  };

  const updateQty = (productId, delta) => {
    const item = cart.find(i => i.product_id === productId);
    if (!item) return;

    const newQuantity = Math.max(1, item.quantity + delta);
    const stock = Number(products.find(p => p.id === productId)?.stock);
    if (delta > 0 && (!Number.isFinite(stock) || newQuantity > stock)) {
      return alert.error(
        `No se puede agregar otra unidad de "${item.product_name}". Stock disponible: ${Number.isFinite(stock) ? stock : 0}.`,
        'Stock insuficiente'
      );
    }

    setCart(prev => prev.map(i => {
      if (i.product_id === productId) {
        const quantity = Math.max(1, i.quantity + delta);
        const newSubtotal = i.selling_price * quantity;
        const newIva = redondear((i.unit_iva_amount ?? i.selling_price * (i.tax_rate / 100)) * quantity);
        return {
          ...i,
          quantity,
          iva_amount: newIva,
          line_total: redondear(newSubtotal + newIva),
        };
      }
      return i;
    }));
  };

  const setQtyDirect = (productId, val) => {
    const n = parseInt(val, 10);
    if (!isNaN(n) && n > 0) {
      const item = cart.find(i => i.product_id === productId);
      const stock = Number(products.find(p => p.id === productId)?.stock);
      if (item && (!Number.isFinite(stock) || n > stock)) {
        return alert.error(
          `No se puede establecer ${n} unidades de "${item.product_name}". Stock disponible: ${Number.isFinite(stock) ? stock : 0}.`,
          'Stock insuficiente'
        );
      }

      setCart(prev => prev.map(i => {
        if (i.product_id === productId) {
          const newSubtotal = i.selling_price * n;
          const newIva = redondear((i.unit_iva_amount ?? i.selling_price * (i.tax_rate / 100)) * n);
          return {
            ...i,
            quantity: n,
            iva_amount: newIva,
            line_total: redondear(newSubtotal + newIva),
          };
        }
        return i;
      }));
    }
  };

  const removeFromCart = (productId) => {
    setCart(prev => prev.filter(i => i.product_id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setClienteCedula('9999999999');
    setClienteNombre('');
    setClienteEmail('');
    setFoundCliente(null);
    setMetodoPago('cash');
    setModoPorCobrar(false);
    setAmountPaid(''); setAmountPaidRaw('');
    setReceivablePaymentAmount('');
    setCardPaid(''); setCardPaidRaw('');
    setTransferPaid(''); setTransferPaidRaw('');
    setRefCard(''); setRefTransfer('');
    setMixtoManual(new Set()); setMixtoActive(new Set());
    setError(''); setSuccess('');
    appliedCouponRef.current = null;
    manualDiscountRef.current = null;
    setCouponCodeInput('');
    setCouponError('');
    setCouponPendingSelect(false);
    setPendingCoupon(null);
    setCouponSelectedItemIds([]);
    setCouponDiscountAmount(0);
    setAppliedCouponDiscount(null);
    setTotalConDescuento(0);
    setSubtotalConDescuento(0);
    setIvaConDescuento(0);
    setShowDiscounts(false);
  };

  // ── Cupones ──────────────────────────────────────────────────────────────────
  const aplicarCupon = () => {
    setCouponError('');
    const code = couponCodeInput.trim().toUpperCase();
    if (!code) { setCouponError('Ingrese el código del cupón'); return; }
    if (cart.length === 0) { setCouponError('Agrega productos al carrito primero'); return; }

    const coupon = availableDiscounts.find(d =>
      d.type === 'coupon' &&
      d.is_active &&
      ((d.code && d.code.toUpperCase() === code) || (d.name && d.name.toUpperCase() === code))
    );

    if (!coupon) { setCouponError('Código de cupón inválido o inactivo'); return; }

    const cartItems = cart.map(i => ({ ...i }));

    if (coupon.applies_to === 'category' && coupon.category_id) {
      const catItems = cartItems.filter(item => String(item.category_id) === String(coupon.category_id));
      if (catItems.length === 0) {
        const catName = coupon.category_name || 'la categoría del cupón';
        setCouponError(`No hay productos de "${catName}" en el carrito`);
        return;
      }
      setPendingCoupon(coupon);
      setCouponPendingSelect(true);
      setCouponSelectedItemIds([]);
      return;
    }

    if (coupon.applies_to === 'product' && coupon.product_id) {
      const enCarrito = cartItems.some(item => String(item.product_id) === String(coupon.product_id));
      if (!enCarrito) {
        const prodName = coupon.product_name || 'el producto del cupón';
        setCouponError(`Este cupón aplica solo si hay "${prodName}" en el carrito`);
        return;
      }
    }

    const newAmount = calculateDiscountAmount(coupon, subtotalSinIVA, cartItems);
    if (newAmount <= 0) { setCouponError('El cupón no aplica a este carrito'); return; }

    manualDiscountRef.current = null;
    appliedCouponRef.current = { discount: coupon, amount: newAmount };
    setCouponVersion(v => v + 1);
    setSuccess(`Cupón "${coupon.name}" aplicado: -${fmt(newAmount)}`);
    setTimeout(() => setSuccess(''), 3000);
  };

  const confirmarCuponCategoria = () => {
    if (couponSelectedItemIds.length === 0) { setCouponError('Selecciona al menos un ítem'); return; }
    const coupon = pendingCoupon;
    const pct = Number(coupon.value) / 100;

    const selectedTotal = cart
      .filter(item => couponSelectedItemIds.includes(item.product_id))
      .reduce((sum, item) => sum + item.selling_price * item.quantity, 0);

    const newAmount = redondear(selectedTotal * pct);
    if (newAmount <= 0) { setCouponError('El descuento resultó en 0'); return; }

    manualDiscountRef.current = null;
    appliedCouponRef.current = { discount: coupon, amount: newAmount };
    setCouponVersion(v => v + 1);
    setCouponPendingSelect(false);
    setPendingCoupon(null);
    setCouponSelectedItemIds([]);
    setCouponError('');
    setSuccess(`Cupón "${coupon.name}" aplicado: -${fmt(newAmount)}`);
    setTimeout(() => setSuccess(''), 3000);
  };

  const quitarCupon = () => {
    appliedCouponRef.current = null;
    setCouponCodeInput('');
    setCouponError('');
    setCouponPendingSelect(false);
    setPendingCoupon(null);
    setCouponSelectedItemIds([]);
    setCouponDiscountAmount(0);
    setAppliedCouponDiscount(null);
    setCouponVersion(v => v + 1);
  };

  // ── Escáner ────────────────────────────────────────────────────────────────
  const handleProductSearchChange = (value) => {
    setSearchQuery(value);
    const trimmed = value.trim();
    if (barcodeTimeoutRef.current) {
      clearTimeout(barcodeTimeoutRef.current);
      barcodeTimeoutRef.current = null;
    }
    if (trimmed.length > 3 && !trimmed.includes(' ')) {
      barcodeTimeoutRef.current = setTimeout(() => {
        const found = products.find(p =>
          p.code === trimmed || p.barcode === trimmed || p.sku === trimmed || String(p.id) === trimmed
        );
        if (found) {
          addToCart(found);
          setSearchQuery('');
        }
        barcodeTimeoutRef.current = null;
      }, 150);
    }
  };

  // ── Cliente ──────────────────────────────────────────────────────────────────
  const buscarClientePorDocumento = async (doc) => {
    if (!doc || (doc.length !== 10 && doc.length !== 13)) return;
    setClientApiLoading(true);
    try {
      const docType = doc.length === 13 ? 'ruc' : 'cedula';
      let clienteLocal = null;

      try {
        const res = await fetchWithAuth(
          `/customers/by-document?document_number=${encodeURIComponent(doc)}&document_type=${docType}`
        );
        if (res.ok) clienteLocal = await res.json();
      } catch (error) {
        console.error('Error buscando cliente en IDON:', error);
      }

      if (clienteLocal?.nombre || clienteLocal?.name) {
        setClienteNombre(clienteLocal.nombre || clienteLocal.name);
        setClienteEmail(clienteLocal.email || '');
        setFoundCliente({ ...clienteLocal, tipo: docType });
        return;
      }

      const clienteExterno = await consultarDocumento(doc);
      if (clienteExterno?.nombreFormateado) {
        setClienteNombre(clienteExterno.nombreFormateado);
        setClienteEmail(clienteExterno.email || '');
        setFoundCliente(clienteExterno);
      } else {
        setClienteNombre('');
        setClienteEmail('');
        setFoundCliente(null);
      }
    } catch (error) {
      console.error('Error buscando cliente:', error);
      setClienteNombre('');
      setClienteEmail('');
      setFoundCliente(null);
    } finally {
      setClientApiLoading(false);
    }
  };

  const guardarCliente = async (doc, nombre, email) => {
    if (processingCliente) return null;
    const tipo_documento = doc.length === 13 ? 'ruc' : 'cedula';
    try {
      setProcessingCliente(true);
      const check = await fetchWithAuth(
        `/customers/by-document?document_number=${encodeURIComponent(doc)}&document_type=${tipo_documento}`
      );
      if (check.ok) {
        const existe = await check.json();
        const existingCustomer = existe?.data || existe;
        if (existingCustomer?.id) return existingCustomer.id;
      }
      const res = await fetchWithAuth('/customers', {
        method: 'POST',
        body: JSON.stringify({ nombre, cedula: doc, email, tipo_documento }),
      });
      if (res.ok) {
        const createdCustomer = await res.json();
        return createdCustomer?.data?.id || createdCustomer?.id || null;
      }
      return null;
    } catch (error) {
      console.error('Error guardando cliente:', error);
      return null;
    } finally {
      setProcessingCliente(false);
    }
  };

  // ── Mixto ──────────────────────────────────────────────────────────────────
  const applyMixtoVals = (vals) => {
    setAmountPaid(vals.cash.toFixed(2)); setAmountPaidRaw(String(Math.round(vals.cash * 100)));
    setCardPaid(vals.card.toFixed(2)); setCardPaidRaw(String(Math.round(vals.card * 100)));
    setTransferPaid(vals.transfer.toFixed(2)); setTransferPaidRaw(String(Math.round(vals.transfer * 100)));
  };

  const handleMixtoField = (field, digits) => {
    const total = totalConDescuento;
    const value = parseInt(digits || '0', 10) / 100;
    const newManual = new Set(mixtoManual);
    if (value === 0) newManual.delete(field); else newManual.add(field);
    setMixtoManual(newManual);
    const vals = {
      cash: field === 'cash' ? value : (mixtoActive.has('cash') ? (parseFloat(amountPaid) || 0) : 0),
      card: field === 'card' ? value : (mixtoActive.has('card') ? (parseFloat(cardPaid) || 0) : 0),
      transfer: field === 'transfer' ? value : (mixtoActive.has('transfer') ? (parseFloat(transferPaid) || 0) : 0),
    };
    const autoFields = [...mixtoActive].filter(f => !newManual.has(f));
    if (autoFields.length === 1) {
      const af = autoFields[0];
      const manualSum = [...mixtoActive].filter(f => f !== af).reduce((s, f) => s + vals[f], 0);
      vals[af] = redondear(Math.max(0, total - manualSum));
    }
    applyMixtoVals(vals);
  };

  const toggleMixtoMetodo = (method) => {
    const total = totalConDescuento;
    const newActive = new Set(mixtoActive);
    const newManual = new Set(mixtoManual);
    const vals = { cash: parseFloat(amountPaid) || 0, card: parseFloat(cardPaid) || 0, transfer: parseFloat(transferPaid) || 0 };
    if (newActive.has(method)) {
      newActive.delete(method); newManual.delete(method); vals[method] = 0;
      const auto = [...newActive].filter(f => !newManual.has(f));
      if (auto.length === 1) {
        const af = auto[0];
        const ms = [...newActive].filter(f => newManual.has(f)).reduce((s, f) => s + vals[f], 0);
        vals[af] = redondear(Math.max(0, total - ms));
      }
    } else {
      newActive.add(method);
      const auto = [...newActive].filter(f => !newManual.has(f));
      if (auto.length === 1 && auto[0] === method) {
        const ms = [...newManual].reduce((s, f) => s + vals[f], 0);
        vals[method] = redondear(Math.max(0, total - ms));
      }
    }
    setMixtoManual(newManual); setMixtoActive(newActive); applyMixtoVals(vals);
  };

  // ── Emitir factura ──────────────────────────────────────────────────────────
  const FORMA_PAGO_MAP = { cash: '01', card: '19', transfer: '20', mixto: '01', credit: '20' };

  const prepararPayloadFactura = (items, cedula, nombre, method, email = null) => {
    const isCF = cedula === '9999999999' || cedula === '9999999999999';
    const tipoId = isCF ? '07' : (cedula.length === 13 ? '04' : '05');

    let subtotalOrig = 0, ivaSumado = 0;
    const itemsPayload = items.map(item => {
      const qty = Number(item.quantity) || 1;
      const precio = Number(item.unit_price) || Number(item.selling_price) || 0;
      const ivaPorcentaje = Number(item.tax_rate) || 0;
      const ivaMonto = Number(item.iva_amount) || 0;
      const itemSubtotal = redondear(precio * qty);
      subtotalOrig += itemSubtotal;
      ivaSumado += ivaMonto;
      return {
        code: item.code || 'PROD',
        description: item.product_name,
        qty,
        unit_price: precio,
        subtotal: itemSubtotal,
        iva_amount: ivaMonto,
        iva_rate_pct: ivaPorcentaje,
      };
    });

    if (!itemsPayload.length) return null;

    const descTotal = redondear((discountAmount || 0) + (couponDiscountAmount || 0));
    const nuevaBase2 = redondear(Math.max(0, subtotalOrig - descTotal));
    const r = subtotalOrig > 0 ? nuevaBase2 / subtotalOrig : 1;
    const ivaFact = redondear(ivaSumado * r);
    const totalFact = redondear(nuevaBase2 + ivaFact);

    const payload = {
      customer: {
        name: isCF ? 'CONSUMIDOR FINAL' : nombre,
        ruc: isCF ? '9999999999' : cedula,
        email: email || null,
        tipo_identificacion: tipoId,
        phone: null
      },
      items: itemsPayload.map(i => ({
        code: i.code,
        description: i.description,
        qty: i.qty,
        unit_price: i.unit_price,
        subtotal: redondear(i.subtotal * r).toFixed(2),
        iva_amount: redondear(i.iva_amount * r).toFixed(2),
        iva_rate_pct: i.iva_rate_pct,
      })),
      subtotal: nuevaBase2.toFixed(2),
      iva_amount: ivaFact.toFixed(2),
      total: totalFact.toFixed(2),
      forma_pago: FORMA_PAGO_MAP[method] || '01',
      descuento: descTotal.toFixed(2),
      iva_rate: ivaRateGlobal,
    };

    return payload;
  };

  // ── Imprimir ─────────────────────────────────────────────────────────────────
  const imprimirFactura = async (
    orderObj,
    cashReceived,
    cambio,
    invoiceData,
    openDrawer,
    paymentMethod,
    payments = []
  ) => {
    let printWithDrawer = openDrawer;
    const initialStatus = String(invoiceData?.status || '').toLowerCase();
    if (openDrawer && !['autorizada', 'authorized', 'autorizado'].includes(initialStatus)) {
      const drawerResult = await openCashDrawer();
      printWithDrawer = false;
      if (drawerResult?.success === false) {
        setError(`No se pudo abrir el cajón: ${drawerResult.error}`);
      }
    }
    const authorizedInvoice = await waitForAuthorizedInvoice(orderObj.id, invoiceData);
    const items = (orderObj.items || []).map(i => ({
      description: i.product_name,
      quantity: i.quantity,
      price: Number(i.unit_price) || Number(i.selling_price) || 0,
      total: (Number(i.unit_price) || Number(i.selling_price) || 0) * i.quantity,
    }));
    const printSub = subtotalConDescuento;
    const printIva = ivaConDescuento;
    const totalDescuentoImpresion = redondear(discountAmount + couponDiscountAmount);
    const printTotal = totalConDescuento;
    const esCash = paymentMethod === 'cash' || paymentMethod === 'mixto';
    const paymentBreakdown = paymentMethod === 'credit' ? null : payments.reduce((summary, payment) => {
      const normalizedMethod = String(payment.method || '').toLowerCase();
      const method = ['credit', 'credito', 'por_cobrar', 'account'].includes(normalizedMethod)
        ? 'credit'
        : normalizedMethod === 'cash'
          ? 'cash'
          : normalizedMethod === 'card'
            ? 'card'
            : 'other';
      summary[method] = redondear(
        (summary[method] || 0) + (Number(payment.amount) || 0)
      );
      return summary;
    }, {});
    const discountsPrint = [];
    if (discountAmount > 0 && appliedDiscount) discountsPrint.push({ name: appliedDiscount.name, amount: discountAmount });
    if (couponDiscountAmount > 0 && appliedCouponDiscount) discountsPrint.push({ name: `Cupón: ${appliedCouponDiscount.name}`, amount: couponDiscountAmount });
    const result = await print('printer_main', 'invoice', {
      bizInfo,
      customer: { name: clienteNombre || 'CONSUMIDOR FINAL', id: clienteCedula || '9999999999' },
      items,
      subtotal: printSub,
      discount: totalDescuentoImpresion,
      discounts: discountsPrint.length > 0 ? discountsPrint : null,
      tax: printIva,
      taxRate: ivaRateGlobal,
      total: printTotal,
      recibido: esCash ? cashReceived : 0,
      cambio: esCash ? Math.max(0, cambio) : 0,
      metodoPago: paymentMethod,
      invoice: {
        number: authorizedInvoice.invoice_number,
        auth_number: authorizedInvoice.auth_number,
        auth_date: authorizedInvoice.auth_date,
        date: new Date().toISOString(),
      },
      payment: paymentBreakdown,
    }, printWithDrawer);
    if (result?.success === false) {
      throw new Error(result.error || 'No se pudo imprimir la factura autorizada');
    }
  };

  // ── Procesar venta ──────────────────────────────────────────────────────────
  const procesarVentaPorCobrar = async (
    abonoInicial,
    metodoAbono,
    referencia,
    dueDate,
    paymentTermDays
  ) => {
    if (cart.length === 0) { setError('El carrito está vacío'); return; }

    const cedula = clienteCedula?.trim() || '';
    const nombre = clienteNombre?.trim() || '';
    if (!cedula || cedula === '9999999999' || cedula === '9999999999999' ||
        (cedula.length !== 10 && cedula.length !== 13) ||
        !nombre || nombre.toUpperCase() === 'CONSUMIDOR FINAL') {
      setError('Para registrar una cuenta por cobrar, ingrese un cliente real con cédula o RUC y nombre.');
      return;
    }

    const paidAmount = redondear(Number(abonoInicial) || 0);
    const creditAmount = redondear(totalConDescuento - paidAmount);
    if (paidAmount < 0 || creditAmount <= 0) {
      setError('El abono debe ser menor al total para dejar un saldo por cobrar.');
      return;
    }
    if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setError('Seleccione un plazo válido para calcular la fecha límite de pago.');
      return;
    }
    if (paidAmount > 0 && !['cash', 'card', 'transfer'].includes(metodoAbono)) {
      setError('Seleccione un método válido para registrar el abono.');
      return;
    }
    if (paidAmount > 0 && metodoAbono !== 'cash' && !referencia?.trim()) {
      setError('Ingrese la referencia del abono.');
      return;
    }

    setPrintLoading(true);
    setError('');
    setSuccess('');
    let orderNumberCreated = null;
    let printWarning = '';
    try {
      const customerId = await guardarCliente(cedula, nombre, clienteEmail?.trim() || null);
      if (!customerId) throw new Error('No se pudo guardar o encontrar el cliente para la cuenta por cobrar.');

      const itemsFormateados = cart.map(i => ({
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: i.quantity,
        unit_price: i.selling_price,
        tax_rate: i.tax_rate,
        iva_amount: i.iva_amount,
        line_total: i.line_total,
        code: i.code || 'PROD',
      }));
      const payments = [];
      if (paidAmount > 0) {
        payments.push({
          method: metodoAbono,
          amount: paidAmount,
          reference_number: referencia?.trim() || null,
        });
      }
      payments.push({ method: 'credit', amount: creditAmount });

      const orderResponse = await fetchWithAuth('/retail/orders', {
        method: 'POST',
        headers: {
          'Idempotency-Key': `retail-credit:${crypto.randomUUID()}`,
          ...(effectiveBranchId ? { 'X-Branch-Id': String(effectiveBranchId) } : {}),
          ...(effectiveEmissionPointId
            ? { 'X-Emission-Point-Id': String(effectiveEmissionPointId) }
            : {}),
        },
        body: JSON.stringify({
          items: itemsFormateados,
          cliente_id: customerId,
          customer_document_number: cedula,
          customer_name: nombre,
          customer_email: clienteEmail?.trim() || null,
          discount_id: appliedDiscount?.id || appliedCouponDiscount?.id || null,
          discount_amount: redondear(discountAmount + couponDiscountAmount),
          payment_method: paidAmount > 0 ? metodoAbono : 'credit',
          payments,
          amount_paid: paidAmount,
          due_date: dueDate,
          payment_term_days: paymentTermDays,
        }),
      });
      const order = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(order.error || 'No se pudo registrar la orden a crédito.');
      orderNumberCreated = order.order_number;
      if (!order.receivable) {
        throw new Error('La orden se registró, pero no se creó su cuenta por cobrar.');
      }

      const shouldOpenDrawer = paidAmount > 0 && metodoAbono === 'cash';
      const shouldPrint = await awaitPrintDecision();
      if (shouldPrint) {
        try {
          await imprimirFactura(
            order,
            paidAmount,
            0,
            order.invoice,
            shouldOpenDrawer,
            'credit',
            payments
          );
        } catch (printError) {
          console.error('Error al imprimir factura de venta a crédito:', printError);
          printWarning = `La cuenta por cobrar se registró, pero la factura no se pudo imprimir: ${printError.message}`;
        }
      } else if (shouldOpenDrawer) {
        await openCashDrawer();
      }

      const dueDateLabel = String(order.receivable.due_date || dueDate)
        .slice(0, 10)
        .split('-')
        .reverse()
        .join('/');
      clearCart();
      if (printWarning) setError(printWarning);
      setSuccess(
        paidAmount > 0
          ? `Abono de ${fmt(paidAmount)} registrado. Saldo pendiente: ${fmt(order.receivable.balance)}; vence ${dueDateLabel}. Orden #${order.order_number}.`
          : `Cuenta por cobrar registrada. Orden #${order.order_number}, vence ${dueDateLabel}.`
      );
    } catch (err) {
      setError(orderNumberCreated
        ? `${err.message} La orden #${orderNumberCreated} quedó pendiente; verifique antes de volver a procesarla.`
        : err.message || 'Error al registrar la cuenta por cobrar.');
    } finally {
      setPrintLoading(false);
    }
  };

  const procesarPagoCuenta = async () => {
    if (!receivableToCollect) return;
    if (receivableToCollect.status === 'paid' ||
        Number(receivableToCollect.balance || 0) <= 0) {
      setError('Esta cuenta ya está pagada.');
      return;
    }
    if (!receivableAmountIsValid) {
      setError('Ingrese un monto válido que no supere el saldo pendiente.');
      return;
    }

    const paymentAmount = redondear(Number(receivablePaymentAmount));
    const payments = [];
    let referenceNumber = null;
    if (metodoPago === 'cash') {
      const received = Number(amountPaid) || 0;
      if (received < paymentAmount - 0.005) {
        setError(`Monto recibido insuficiente. Debe recibir al menos ${fmt(paymentAmount)}.`);
        return;
      }
      payments.push({ method: 'cash', amount: paymentAmount });
    } else if (metodoPago === 'card' || metodoPago === 'transfer') {
      referenceNumber = metodoPago === 'card' ? refCard.trim() : refTransfer.trim();
      if (!referenceNumber) {
        setError(`Ingrese la referencia de ${metodoPago === 'card' ? 'la tarjeta' : 'la transferencia'}.`);
        return;
      }
      payments.push({
        method: metodoPago,
        amount: paymentAmount,
        reference_number: referenceNumber,
      });
    } else if (metodoPago === 'mixto') {
      const cashReceived = Number(amountPaid) || 0;
      const cardAmount = Number(cardPaid) || 0;
      const transferAmount = Number(transferPaid) || 0;
      const nonCashAmount = cardAmount + transferAmount;
      if (nonCashAmount > paymentAmount + 0.001) {
        setError('Tarjeta y transferencia no pueden superar el monto a pagar.');
        return;
      }
      if (cardAmount > 0 && !refCard.trim()) {
        setError('Ingrese la referencia de la tarjeta.');
        return;
      }
      if (transferAmount > 0 && !refTransfer.trim()) {
        setError('Ingrese la referencia de la transferencia.');
        return;
      }
      const cashApplied = redondear(Math.min(
        cashReceived,
        Math.max(0, paymentAmount - nonCashAmount)
      ));
      if (cashApplied + nonCashAmount < paymentAmount - 0.001) {
        setError(`Falta ${fmt(paymentAmount - cashApplied - nonCashAmount)} por cubrir.`);
        return;
      }
      if (cashApplied > 0) payments.push({ method: 'cash', amount: cashApplied });
      if (cardAmount > 0) {
        payments.push({ method: 'card', amount: cardAmount, reference_number: refCard.trim() });
      }
      if (transferAmount > 0) {
        payments.push({ method: 'transfer', amount: transferAmount, reference_number: refTransfer.trim() });
      }
      if (payments.length < 2) {
        setError('Seleccione al menos dos métodos para registrar un pago mixto.');
        return;
      }
      referenceNumber = payments
        .map(payment => payment.reference_number)
        .filter(Boolean)
        .join(', ') || null;
    } else {
      setError('Seleccione un método de pago válido.');
      return;
    }

    setPrintLoading(true);
    setError('');
    setSuccess('');
    try {
      const requestPayload = {
        amount: paymentAmount,
        payment_method: metodoPago,
        reference_number: referenceNumber,
        payments,
      };
      const payloadSignature = JSON.stringify(requestPayload);
      if (!receivablePaymentKeyRef.current ||
          receivablePaymentKeyRef.current.payload !== payloadSignature) {
        receivablePaymentKeyRef.current = {
          payload: payloadSignature,
          key: `receivable:${receivableToCollect.id}:${crypto.randomUUID()}`,
        };
      }
      const response = await fetchWithAuth(
        `/accounting-receivable/receivables/${receivableToCollect.id}/payments`,
        {
          method: 'POST',
          headers: {
            'Idempotency-Key': receivablePaymentKeyRef.current.key,
            ...(effectiveBranchId ? { 'X-Branch-Id': String(effectiveBranchId) } : {}),
            ...(effectiveEmissionPointId
              ? { 'X-Emission-Point-Id': String(effectiveEmissionPointId) }
              : {}),
          },
          body: JSON.stringify(requestPayload),
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'No se pudo registrar el pago de la cuenta.');
      }

      const updatedReceivable = result.data;
      receivablePaymentKeyRef.current = null;
      const newBalance = Number(updatedReceivable.balance) || 0;
      const newStatus = updatedReceivable.status || (newBalance <= 0.001 ? 'paid' : 'partial');
      setReceivableToCollect(current => ({
        ...current,
        balance: newBalance,
        status: newStatus,
      }));
      setReceivablePaymentAmount(newBalance > 0.001 ? newBalance.toFixed(2) : '0.00');
      if (newBalance <= 0.001) {
        setSuccess(`Cuenta #${receivableToCollect.orderNumber} pagada completamente.`);
        navigate('/app/accounting/accounting.receivable', { replace: true });
      } else {
        setSuccess(`Abono registrado. Saldo pendiente: ${fmt(newBalance)}.`);
      }
    } catch (paymentError) {
      setError(paymentError.message || 'Error al registrar el pago de la cuenta.');
    } finally {
      setPrintLoading(false);
    }
  };

  const procesarVenta = async () => {
    if (receivableToCollect) return;
    if (modoPorCobrar) return;
    if (cart.length === 0) { setError('El carrito está vacío'); return; }

    if (metodoPago === 'cash') {
      const paid = parseFloat(amountPaid) || 0;
      if (paid < totalParaCobrar - 0.005) {
        setError(`Monto insuficiente. Total: ${fmt(totalParaCobrar)}`);
        return;
      }
    }
    if (metodoPago === 'card' && !refCard) { setError('Ingrese la referencia de la tarjeta'); return; }
    if (metodoPago === 'transfer' && !refTransfer) { setError('Ingrese la referencia de la transferencia'); return; }
    if (metodoPago === 'mixto') {
      if (mixtoActive.size < 2) {
        setError('Seleccione al menos dos métodos de pago para cobrar como pago mixto.');
        return;
      }
      const faltanteMixto = redondear(Math.max(0, totalParaCobrar - ((parseFloat(amountPaid)||0)+(parseFloat(cardPaid)||0)+(parseFloat(transferPaid)||0))));
      if (faltanteMixto > 0.01) { setError(`Falta ${fmt(faltanteMixto)} por cubrir en el pago mixto`); return; }
      const pagosNoEfectivo = (parseFloat(cardPaid) || 0) + (parseFloat(transferPaid) || 0);
      if (pagosNoEfectivo > totalParaCobrar + 0.01) {
        setError('Los pagos con tarjeta y transferencia no pueden superar el total de la venta.');
        return;
      }
    }

    // 🔥 VALIDACIÓN DE CLIENTE PARA MONTOS ≥ 50.00
    if (totalConDescuento >= 50) {
      const cedula = clienteCedula?.trim() || '';
      const nombre = clienteNombre?.trim() || '';
      // Validar que no sea consumidor final
      if (cedula === '9999999999' || cedula === '9999999999999') {
        setError('Para montos mayores o iguales a $50.00 debe ingresar un número de cédula o RUC válido (no consumidor final).');
        return;
      }
      // Validar longitud (10 o 13 dígitos)
      if (cedula.length !== 10 && cedula.length !== 13) {
        setError('Para montos mayores o iguales a $50.00 debe ingresar un número de cédula (10 dígitos) o RUC (13 dígitos) válido.');
        return;
      }
      // Validar que el nombre no esté vacío ni sea "CONSUMIDOR FINAL"
      if (!nombre || nombre === '' || nombre.toUpperCase() === 'CONSUMIDOR FINAL') {
        setError('Para montos mayores o iguales a $50.00 debe ingresar el nombre completo del cliente.');
        return;
      }
      // Email no es obligatorio, pero si se ingresa, el input type="email" ya valida formato.
    }

    setPrintLoading(true);
    setError('');
    try {
      const cedula = clienteCedula?.trim() || '9999999999';
      const nombre = clienteNombre?.trim() || 'CONSUMIDOR FINAL';
      await guardarCliente(cedula, nombre, clienteEmail?.trim() || null);

      let paymentMethod = metodoPago;
      let payments = [];
      let debeAbrirCajon = false;
      let cashPaidAmt = 0;
      let cambioFinal = 0;

      if (metodoPago === 'cash') {
        cashPaidAmt = parseFloat(amountPaid) || 0;
        cambioFinal = redondear(Math.max(0, cashPaidAmt - totalParaCobrar));
        payments = [{ method: 'cash', amount: totalParaCobrar }];
        debeAbrirCajon = true;
      } else if (metodoPago === 'card') {
        payments = [{ method: 'card', amount: totalParaCobrar, reference_number: refCard }];
      } else if (metodoPago === 'transfer') {
        payments = [{ method: 'transfer', amount: totalParaCobrar, reference_number: refTransfer }];
      } else if (metodoPago === 'mixto') {
        const ca = parseFloat(amountPaid) || 0;
        const ka = parseFloat(cardPaid) || 0;
        const ta = parseFloat(transferPaid) || 0;
        const cashApplied = redondear(Math.min(ca, Math.max(0, totalParaCobrar - ka - ta)));
        if (cashApplied > 0) payments.push({ method: 'cash', amount: cashApplied });
        if (ca > 0) { debeAbrirCajon = true; cashPaidAmt = ca; }
        if (ka > 0) payments.push({ method: 'card', amount: ka, reference_number: refCard });
        if (ta > 0) payments.push({ method: 'transfer', amount: ta, reference_number: refTransfer });
        cambioFinal = redondear(Math.max(0, (ca + ka + ta) - totalParaCobrar));
      }

      const itemsFormateados = cart.map(i => ({
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: i.quantity,
        unit_price: i.selling_price,
        tax_rate: i.tax_rate,
        iva_amount: i.iva_amount,
        line_total: i.line_total,
        code: i.code || 'PROD',
      }));

      const invoicePayload = prepararPayloadFactura(
        itemsFormateados,
        cedula,
        nombre,
        paymentMethod,
        clienteEmail?.trim() || null
      );
      const ordenRes = await fetchWithAuth('/retail/orders', {
        method: 'POST',
        headers: {
          'Idempotency-Key': `retail:${crypto.randomUUID()}`,
          ...(effectiveBranchId
            ? { 'X-Branch-Id': String(effectiveBranchId) }
            : {}),
          ...(effectiveEmissionPointId
            ? { 'X-Emission-Point-Id': String(effectiveEmissionPointId) }
            : {})
        },
        body: JSON.stringify({
          items: itemsFormateados,
          subtotal: subtotalConDescuento,
          iva_amount: ivaConDescuento,
          total: totalConDescuento,
          customer_document_number: cedula,
          customer_name: nombre,
          discount_id: appliedDiscount?.id || appliedCouponDiscount?.id || null,
          discount_amount: redondear(discountAmount + couponDiscountAmount),
          payment_method: paymentMethod,
          payments,
          amount_paid: totalParaCobrar,
          invoice_payload: invoicePayload,
          reference_number: paymentMethod === 'card' ? refCard : paymentMethod === 'transfer' ? refTransfer : null,
        }),
      });
      const orden = await ordenRes.json();
      if (!ordenRes.ok) {
        throw new Error(orden.error || orden.message || `Error ${ordenRes.status} al registrar la venta`);
      }

      const ordenParaImprimir = {
        ...orden,
        items: itemsFormateados.map(i => ({ ...i, selling_price: i.unit_price })),
      };
      clearCart();
      setSuccess(`Venta completada${orden.invoice_pending ? ' · Factura en proceso' : ''}`);
      void (async () => {
        try {
          const shouldPrint = await awaitPrintDecision();
          if (shouldPrint) {
            await imprimirFactura(
              ordenParaImprimir,
              cashPaidAmt,
              cambioFinal,
              orden.invoice,
              debeAbrirCajon,
              paymentMethod,
              payments,
            );
          }
        } catch (printError) {
          console.error('Error al imprimir la venta retail confirmada:', printError);
          setError(`Venta registrada, pero no se imprimió la factura: ${printError.message}`);
        }
      })();
    } catch (err) {
      setError(err.message || 'Error al procesar la venta');
    } finally {
      setPrintLoading(false);
    }
  };

  const footer = (
    <ButtonGroup style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
      <IconTextButton variant="" onClick={() => handlePrintDecision(false)}><FiX size={15} /> No</IconTextButton>
      <IconTextButton variant="success" onClick={() => handlePrintDecision(true)}><FiCheck size={15} /> Sí, imprimir</IconTextButton>
    </ButtonGroup>
  );

  // ── RENDER ────────────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title={receivableToCollect ? 'Cobrar cuenta por cobrar' : 'POS retail'}
      subtitle={receivableToCollect
        ? 'Registra un abono a una cuenta existente'
        : 'Escanea o busca productos y cobra al instante'}
      className="pos-retail-template"
    >
      {receivableToCollect ? (
        <div className="retail-pos-wrapper">
          <div className="retail-pos-layout" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <div className="retail-cart-panel" style={{ width: '100%' }}>
              <div className="retail-cart-inner" style={{ display: 'flex', flexDirection: 'column' }}>
                <div className="rcp-header">
                  <div className="rcp-header-left">
                    <span className="rcp-title">Cuenta por cobrar · {receivableToCollect.orderNumber || 'Orden'}</span>
                    <ActiveCashSessionBadge session={activeCashSession} />
                  </div>
                </div>

                <div className="rcp-customer">
                  <div className="rcp-cx-row rcp-cx-row-single">
                    <div className="rcp-cx-doc">
                      <label>Cliente</label>
                      <strong>{receivableToCollect.customerName || '—'}</strong>
                    </div>
                    <div className="rcp-cx-doc">
                      <label>Cédula / RUC</label>
                      <strong>{receivableToCollect.customerCedula || '—'}</strong>
                    </div>
                    <div className="rcp-cx-doc">
                      <label>Email</label>
                      <strong>{receivableToCollect.customerEmail || '—'}</strong>
                    </div>
                    <div className="rcp-cx-doc">
                      <label>Vencimiento</label>
                      <strong>
                        {receivableToCollect.dueDate
                          ? String(receivableToCollect.dueDate).slice(0, 10)
                          : '—'}
                      </strong>
                    </div>
                  </div>
                </div>

                {error && <div className="rcp-msg rcp-msg-error">{error}</div>}
                {success && <div className="rcp-msg rcp-msg-success">{success}</div>}

                <div className="retail-cart-items">
                  {receivableOrderLoading ? (
                    <div className="rcp-empty">Cargando detalle de productos…</div>
                  ) : receivableOrder?.items?.length ? (
                    receivableOrder.items.map(item => (
                      <div key={item.product_id} className="rcp-item">
                        <div className="rcp-item-info">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="rcp-item-qty-badge">{item.quantity}×</span>
                            <span className="rcp-item-name">{item.product_name}</span>
                          </div>
                          <small>{fmt(item.unit_price)} c/u</small>
                        </div>
                        <span className="rcp-item-total">{fmt(item.line_total)}</span>
                      </div>
                    ))
                  ) : (
                    <div className="rcp-empty">
                      {receivableOrderError || 'La orden no tiene productos disponibles para mostrar.'}
                    </div>
                  )}
                  {receivableOrderError && receivableOrder?.items?.length > 0 && (
                    <div className="rcp-msg rcp-msg-error">{receivableOrderError}</div>
                  )}
                </div>

                <div className="rcp-bottom-section">
                  <div className="rcp-totals">
                    <div className="rcp-total-row">
                      <span>Subtotal</span>
                      <span>{fmt(receivableOrder?.subtotal ?? 0)}</span>
                    </div>
                    <div className="rcp-total-row">
                      <span>IVA</span>
                      <span>{fmt(receivableOrder?.tax_amount ?? 0)}</span>
                    </div>
                    <div className="rcp-total-grand">
                      <span>TOTAL DE LA ORDEN</span>
                      <span>{fmt(receivableOrder?.total ?? receivableToCollect.amount)}</span>
                    </div>
                    <div className="rcp-total-row pos-general-balance-row">
                      <span>Saldo pendiente</span>
                      <strong>{fmt(receivableToCollect.balance)}</strong>
                    </div>
                  </div>

                  <div className="rcp-payment">
                    <div style={{ maxWidth: 420, marginBottom: 16 }}>
                      <label htmlFor="receivable-payment-amount">Monto a pagar (abono o saldo total)</label>
                      <Input
                        id="receivable-payment-amount"
                        type="number"
                        min="0.01"
                        max={receivableToCollect.balance}
                        step="0.01"
                        value={receivablePaymentAmount}
                        disabled={printLoading || receivableToCollect.status === 'paid'}
                        onChange={setReceivablePaymentAmount}
                      />
                    </div>

                    <div className="rcp-methods">
                      {[
                        { key: 'cash', label: 'Efectivo', icon: <FaHandHoldingDollar size={16} /> },
                        { key: 'card', label: 'Tarjeta', icon: <FiCreditCard size={16} /> },
                        { key: 'transfer', label: 'Transferencia', icon: <FaMoneyBillTransfer size={16} /> },
                        { key: 'mixto', label: 'Mixto', icon: <FiGrid size={16} /> },
                      ].map(({ key, label, icon }) => (
                        <IconTextButton
                          key={key}
                          variant={metodoPago === key ? 'primary' : 'secondary'}
                          outline={metodoPago !== key}
                          disabled={printLoading || receivableToCollect.status === 'paid'}
                          onClick={() => setMetodoPago(key)}
                        >
                          {icon} {label}
                        </IconTextButton>
                      ))}
                    </div>

                    {metodoPago === 'cash' && (
                      <div className="rcp-cash-actions-row">
                        <div className="rcp-cash-field">
                          <label>Recibido</label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={amountPaid}
                            onChange={setAmountPaid}
                            disabled={printLoading}
                          />
                        </div>
                        <div className="rcp-cash-cambio">
                          <label>Cambio</label>
                          <span className="rcp-cambio-box">
                            {fmt(Math.max(0, (Number(amountPaid) || 0) - totalParaCobrar))}
                          </span>
                        </div>
                      </div>
                    )}

                    {(metodoPago === 'card' || metodoPago === 'transfer') && (
                      <div className="rcp-cash-actions-row">
                        <div className="rcp-cash-field rcp-ref">
                          <label>Referencia</label>
                          <Input
                            type="text"
                            value={metodoPago === 'card' ? refCard : refTransfer}
                            onChange={metodoPago === 'card' ? setRefCard : setRefTransfer}
                            placeholder="Número de referencia o comprobante"
                            disabled={printLoading}
                          />
                        </div>
                      </div>
                    )}

                    {metodoPago === 'mixto' && (
                      <div className="rcp-mixto-fields">
                        <div className="rcp-mixto-field">
                          <label>Efectivo recibido</label>
                          <Input type="number" min="0" step="0.01" value={amountPaid} onChange={setAmountPaid} disabled={printLoading} />
                        </div>
                        <div className="rcp-mixto-field">
                          <label>Tarjeta</label>
                          <Input type="number" min="0" step="0.01" value={cardPaid} onChange={setCardPaid} disabled={printLoading} />
                          {Number(cardPaid) > 0 && (
                            <Input type="text" value={refCard} onChange={setRefCard} placeholder="Referencia de tarjeta" disabled={printLoading} />
                          )}
                        </div>
                        <div className="rcp-mixto-field">
                          <label>Transferencia</label>
                          <Input type="number" min="0" step="0.01" value={transferPaid} onChange={setTransferPaid} disabled={printLoading} />
                          {Number(transferPaid) > 0 && (
                            <Input type="text" value={refTransfer} onChange={setRefTransfer} placeholder="Referencia de transferencia" disabled={printLoading} />
                          )}
                        </div>
                        <div className="rcp-cambio-ok">
                          Cambio: {fmt(Math.max(0, (Number(amountPaid) || 0) -
                            Math.min(Number(amountPaid) || 0, Math.max(0, totalParaCobrar -
                              (Number(cardPaid) || 0) - (Number(transferPaid) || 0)))))}
                        </div>
                      </div>
                    )}

                    <div className="rcp-payment-actions" style={{ justifyContent: 'space-between' }}>
                      <IconTextButton
                        variant=""
                        disabled={printLoading}
                        onClick={() => navigate('/app/accounting/accounting.receivable')}
                      >
                        Volver a cuentas por cobrar
                      </IconTextButton>
                      <IconTextButton
                        variant="success"
                        loading={printLoading}
                        disabled={printLoading || !receivableAmountIsValid || receivableToCollect.status === 'paid'}
                        onClick={procesarPagoCuenta}
                      >
                        <FiCheck size={18} /> Registrar abono {fmt(totalParaCobrar)}
                      </IconTextButton>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
      <div className="retail-pos-wrapper">
        <div className="retail-pos-layout">
          <div className="retail-cart-panel">
            <div className="retail-cart-inner" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="rcp-header">
                <div className="rcp-header-left">
                  <span className="rcp-title">Facturación</span>
                  <ActiveCashSessionBadge session={activeCashSession} />
                  {cart.length > 0 && <span className="rcp-count">{cart.reduce((s, i) => s + i.quantity, 0)} items</span>}
                </div>
                <div className="rcp-header-actions">
                  <IconTextButton
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setError('');
                      setShowProductPickerModal(true);
                    }}
                    disabled={printLoading}
                  >
                    <FiPlus size={16} /> Agregar productos
                  </IconTextButton>
                  {canPrint && (
                    <OpenDrawerButton
                      enabled
                      label={activeCashSession ? 'Abrir cajón' : 'Abrir Caja'}
                    />
                  )}
                </div>
              </div>

              <div className="rcp-customer">
                <div className="rcp-cx-row rcp-cx-row-single">
                  <div className="rcp-cx-doc">
                    <Input
                      type="text"
                      placeholder="Cédula / RUC"
                      value={clienteCedula}
                      onChange={(val) => {
                        const clean = val.replace(/\D/g, '').slice(0, 13);
                        setClienteCedula(clean);
                        if (clean.length === 10 || clean.length === 13) buscarClientePorDocumento(clean);
                        else if (clean.length < 10) { setClienteNombre(''); setClienteEmail(''); }
                      }}
                      onEnter={() => {
                        if (clienteCedula.length === 10 || clienteCedula.length === 13)
                          buscarClientePorDocumento(clienteCedula);
                      }}
                      className="rcp-input"
                      size="sm"
                      iconRight={clientApiLoading ? <div className="spinner-small" /> : null}
                    />
                    {clientApiLoading && <small aria-live="polite">Cargando datos...</small>}
                  </div>
                  <Input
                    type="text"
                    placeholder="Nombre del cliente"
                    value={clienteNombre}
                    onChange={setClienteNombre}
                    className="rcp-input rcp-input-flex"
                    size="sm"
                  />
                  <Input
                    type="email"
                    placeholder="Email"
                    value={clienteEmail}
                    onChange={setClienteEmail}
                    className="rcp-input rcp-input-flex"
                    size="sm"
                  />
                </div>
              </div>
              <div className="pos-retail-sale-mode-row">
                <div className="pos-general-sale-mode">
                  <IconTextButton
                    variant={!modoPorCobrar ? 'primary' : 'secondary'}
                    size="md"
                    className="pos-general-normal-mode"
                    onClick={() => setModoPorCobrar(false)}
                    outline={modoPorCobrar}
                    disabled={printLoading || cart.length === 0}
                  >
                    <FaHandHoldingDollar size={16} /> Normal
                  </IconTextButton>
                  <IconTextButton
                    variant={modoPorCobrar ? 'primary' : 'secondary'}
                    size="md"
                    className="pos-general-receivable-mode"
                    onClick={() => setModoPorCobrar(true)}
                    outline={!modoPorCobrar}
                    disabled={printLoading || cart.length === 0}
                  >
                    <FiClock size={16} /> Por Cobrar
                  </IconTextButton>
                </div>
              </div>

              {/* ─── SECCIÓN DE DESCUENTOS (CON ESTILOS INLINE) ─── */}
              <div className="retail-discounts-panel" style={{
                background: 'var(--bg-tertiary, #f8fafc)',
                border: '1px solid var(--border-color, #E2E8F0)',
                borderRadius: 'var(--radius-sm, var(--radius-standard))',
                marginBottom: '6px',
                marginTop: '3px',
                color: 'var(--text-primary, #1A202C)',
                overflow: 'hidden'
              }}>
                <div
                  className="retail-discounts-toggle"
                  onClick={() => setShowDiscounts(p => !p)}
                  style={{
                    fontSize: 'var(--font-size-sm, 13px)',
                    fontWeight: 'var(--font-weight-semibold, 600)',
                    padding: '6px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    borderBottom: showDiscounts ? '1px solid var(--border-color, #E2E8F0)' : 'none',
                    color: 'var(--text-primary, #1A202C)'
                  }}
                >
                  <FiPercent size={14} />
                  DESCUENTOS Y CUPONES
                  {(appliedDiscount || appliedCouponRef.current) && (
                    <span style={{ marginLeft: 'auto', fontSize: 'var(--font-size-xs, 11px)', color: 'var(--success, #10b981)', fontWeight: 'var(--font-weight-bold, 700)' }}>
                      -{fmt((discountAmount || 0) + (couponDiscountAmount || 0))}
                    </span>
                  )}
                  <span style={{
                    marginLeft: (appliedDiscount || appliedCouponRef.current) ? '0' : 'auto',
                    color: 'var(--text-muted, #94a3b8)',
                    fontSize: 'var(--font-size-sm, 12px)'
                  }}>
                    {showDiscounts ? '▲' : '▼'}
                  </span>
                </div>

                {showDiscounts && (
                  <div className="retail-discounts-content" style={{ padding: '7px 10px' }}>
                    {/* Descuentos disponibles */}
                    {availableDiscounts.filter(d => d.is_active && d.type !== 'coupon' && isDiscountApplicable(d, totalBruto, cart)).length > 0 && (
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                        gap: '5px',
                        marginBottom: '6px'
                      }}>
                        {availableDiscounts
                          .filter(d => d.is_active && d.type !== 'coupon' && isDiscountApplicable(d, totalBruto, cart))
                          .map(discount => {
                            const isSelected = appliedDiscount?.id === discount.id;
                            const isFPPU = discount.type === 'fixed' && discount.applies_to === 'category' &&
                              String(discount.description || '').startsWith('__FPPU__');
                            const discountLabel =
                              isFPPU ? `$${parseFloat(discount.value).toFixed(2)}/u FIJO` :
                              discount.type === 'percentage' ? `${discount.value}% DESC` :
                              discount.type === 'fixed' ? `$${parseFloat(discount.value).toFixed(2)} DESC` :
                              discount.type === 'buy_x_get_y' ? `COMPRA X LLEVA Y` :
                              discount.type === 'bulk' ? `${discount.value}% MAYOREO` :
                              `DESC`;
                            return (
                              <button
                                key={discount.id}
                                className="retail-discount-option"
                                onClick={() => {
                                  if (isSelected) {
                                    manualDiscountRef.current = null;
                                    setAppliedDiscount(null);
                                    setDiscountAmount(0);
                                    setDiscountDetails(null);
                                  } else {
                                    const newAmount = calculateDiscountAmount(discount, subtotalSinIVA, cart);
                                    manualDiscountRef.current = { discount, amount: newAmount };
                                    setAppliedDiscount(discount);
                                    setDiscountAmount(newAmount);
                                    setDiscountDetails({ name: discount.name, type: discount.type, value: discount.value });
                                  }
                                  setCouponVersion(v => v + 1);
                                }}
                                style={{
                                  padding: '5px 8px',
                                  borderRadius: 'var(--radius-sm, var(--radius-standard))',
                                  border: isSelected ? '2px solid var(--success, #10b981)' : '1px solid var(--border-color, #E2E8F0)',
                                  background: isSelected ? 'var(--success-bg, rgba(16,185,129,0.2))' : 'var(--bg-secondary, #ffffff)',
                                  color: isSelected ? 'var(--success, #10b981)' : 'var(--text-secondary, #4A5568)',
                                  cursor: 'pointer',
                                  fontSize: 'var(--font-size-xs, 11px)',
                                  fontWeight: 'var(--font-weight-semibold, 600)',
                                  transition: 'var(--transition-fast, all 0.15s ease)',
                                  textAlign: 'center',
                                  whiteSpace: 'normal'
                                }}
                                title={discount.name}
                                onMouseEnter={(e) => {
                                  if (!isSelected) {
                                    e.currentTarget.style.borderColor = 'var(--border-hover, #D1D5DB)';
                                    e.currentTarget.style.background = 'var(--bg-hover, rgba(249, 115, 22, 0.04))';
                                  }
                                }}
                                onMouseLeave={(e) => {
                                  if (!isSelected) {
                                    e.currentTarget.style.borderColor = 'var(--border-color, #E2E8F0)';
                                    e.currentTarget.style.background = 'var(--bg-secondary, #ffffff)';
                                  }
                                }}
                              >
                                <div>{discountLabel}</div>
                                <div style={{
                                  fontSize: 'var(--font-size-xs, 11px)',
                                  opacity: 0.8,
                                  marginTop: '1px'
                                }}>
                                  {discount.name}
                                </div>
                              </button>
                            );
                          })}
                      </div>
                    )}

                    {/* Cupón pendiente de selección por categoría */}
                    {couponPendingSelect && (
                      <div className="retail-coupon-pending" style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        marginBottom: '10px',
                        background: 'var(--bg-tertiary, rgba(0,0,0,0.05))',
                        borderRadius: 'var(--radius-sm, var(--radius-standard))',
                        padding: '7px'
                      }}>
                        <div style={{
                          fontSize: 'var(--font-size-sm, 12px)',
                          color: 'var(--warning, #f59e0b)',
                          fontWeight: 'var(--font-weight-semibold, 600)'
                        }}>
                          Cupón "{pendingCoupon?.name}" — selecciona qué ítem(s) reciben el {pendingCoupon?.value}% de descuento:
                        </div>
                        {cart
                          .filter(item => {
                            if (pendingCoupon?.applies_to === 'category') {
                              return pendingCoupon.category_id
                                ? String(item.category_id) === String(pendingCoupon.category_id)
                                : true;
                            }
                            return false;
                          })
                          .map(item => {
                            const checked = couponSelectedItemIds.includes(item.product_id);
                            const base = (Number(item.selling_price) || 0) * (Number(item.quantity) || 1);
                            const descItem = Math.round(base * (Number(pendingCoupon?.value) / 100) * 100) / 100;
                            return (
                              <div
                                key={item.product_id}
                                onClick={() => setCouponSelectedItemIds(prev => prev.includes(item.product_id) ? prev.filter(id => id !== item.product_id) : [...prev, item.product_id])}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '10px',
                                  cursor: 'pointer',
                                  padding: '5px 8px',
                                  borderRadius: 'var(--radius-sm, var(--radius-standard))',
                                  background: checked ? 'var(--purple-bg, rgba(99,102,241,0.15))' : 'var(--bg-secondary, rgba(255,255,255,0.04))',
                                  border: `1px solid ${checked ? 'var(--purple, #6366f1)' : 'var(--border-color, #E2E8F0)'}`
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  readOnly
                                  style={{
                                    accentColor: 'var(--purple, #6366f1)',
                                    width: 16,
                                    height: 16,
                                    cursor: 'pointer'
                                  }}
                                />
                                <span style={{
                                  flex: 1,
                                  fontSize: 'var(--font-size-base, 13px)',
                                  color: 'var(--text-primary, #1A202C)'
                                }}>
                                  {item.quantity}× {item.product_name}
                                </span>
                                <span style={{
                                  fontSize: 'var(--font-size-sm, 12px)',
                                  color: 'var(--text-muted, #94a3b8)'
                                }}>
                                  {fmt(base)}
                                </span>
                                {checked && (
                                  <span style={{
                                    fontSize: 'var(--font-size-sm, 12px)',
                                    color: 'var(--success, #10b981)',
                                    fontWeight: 'var(--font-weight-bold, 700)'
                                  }}>
                                    -{fmt(descItem)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        {couponError && (
                          <div style={{
                            color: 'var(--danger, #ef4444)',
                            fontSize: 'var(--font-size-xs, 11px)'
                          }}>
                            {couponError}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                          <ButtonGroup>
                            <IconTextButton
                              variant="success"
                              size="md"
                              icon={<FiCheck size={14} />}
                              onClick={confirmarCuponCategoria}
                              disabled={couponSelectedItemIds.length === 0}
                              style={{ flex: 1 }}
                            >
                              Aplicar ({couponSelectedItemIds.length} ítem{couponSelectedItemIds.length !== 1 ? 's' : ''})
                            </IconTextButton>
                            <IconTextButton
                              variant=""
                              size="md"
                              onClick={() => {
                                setCouponPendingSelect(false);
                                setPendingCoupon(null);
                                setCouponSelectedItemIds([]);
                                setCouponError('');
                              }}
                            >
                              Cancelar
                            </IconTextButton>
                          </ButtonGroup>
                        </div>
                      </div>
                    )}

                    {/* Cupones aplicados y/o input para nuevo cupón */}
                    <div className="retail-coupon-controls" style={{
                      borderTop: '1px solid var(--border-color, #E2E8F0)',
                      paddingTop: '6px'
                    }}>
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'flex-start',
                        gap: '6px'
                      }}>
                        {appliedCouponRef.current && (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            background: 'var(--success-bg, rgba(16,185,129,0.12))',
                            border: '1px solid var(--success, #10b981)',
                            borderRadius: 'var(--radius-sm, var(--radius-standard))',
                            padding: '5px 7px',
                            flexShrink: 0
                          }}>
                            <FiTag size={11} style={{ color: 'var(--success, #10b981)' }} />
                            <span style={{
                              fontSize: 'var(--font-size-sm, 12px)',
                              fontWeight: 'var(--font-weight-bold, 700)',
                              color: 'var(--success, #10b981)',
                              whiteSpace: 'nowrap'
                            }}>
                              {appliedCouponDiscount?.name || 'Cupón'}
                            </span>
                            <span style={{
                              fontSize: 'var(--font-size-xs, 11px)',
                              color: 'var(--success-light, #6ee7b7)',
                              whiteSpace: 'nowrap'
                            }}>
                              -{fmt(couponDiscountAmount)}
                            </span>
                            <IconTextButton
                              variant="danger"
                              size="sm"
                              icon={<FiX size={12} />}
                              onClick={quitarCupon}
                            >
                              Quitar
                            </IconTextButton>
                          </div>
                        )}

                        {!appliedCouponRef.current && !couponPendingSelect && (
                          <div style={{ flex: '1 1 160px', minWidth: '140px' }}>
                            <div style={{ display: 'flex', gap: '4px' }}>
                              <input
                                type="text"
                                className="retail-discount-input"
                                placeholder="Código de cupón"
                                value={couponCodeInput}
                                onChange={e => {
                                  setCouponCodeInput(e.target.value.toUpperCase());
                                  setCouponError('');
                                }}
                                onKeyPress={e => e.key === 'Enter' && aplicarCupon()}
                                style={{
                                  flex: 1,
                                  minWidth: 0,
                                  background: 'var(--bg-input, #ffffff)',
                                  border: `1px solid ${couponError ? 'var(--danger, #ef4444)' : 'var(--border-color, #E2E8F0)'}`,
                                  borderRadius: 'var(--radius-sm, var(--radius-standard))',
                                  color: 'var(--text-primary, #1A202C)',
                                  padding: '5px 8px',
                                  fontSize: 'var(--font-size-base, 13px)',
                                  outline: 'none'
                                }}
                                onFocus={(e) => {
                                  e.target.style.borderColor = 'var(--primary, #f97316)';
                                }}
                                onBlur={(e) => {
                                  e.target.style.borderColor = couponError ? 'var(--border-color, #ef4444)' : 'var(--border-color, #E2E8F0)';
                                }}
                              />
                              <ButtonGroup>
                                <IconTextButton
                                  variant="success"
                                  size="md"
                                  onClick={aplicarCupon}
                                >
                                  Aplicar
                                </IconTextButton>
                              </ButtonGroup>
                            </div>
                            {couponError && (
                              <div style={{
                                color: 'var(--danger, #ef4444)',
                                fontSize: 'var(--font-size-xs, 11px)',
                                marginTop: '3px'
                              }}>
                                {couponError}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {error   && <div className="rcp-msg rcp-msg-error">{error}</div>}
              {success && <div className="rcp-msg rcp-msg-success">{success}</div>}

              <div className="retail-cart-items">
                {cart.length === 0 ? (
                  <div className="rcp-empty">
                    <FiGrid size={32} style={{ opacity: 0.2, marginBottom: 8 }} />
                    <p>Escanea o selecciona productos del catálogo</p>
                  </div>
                ) : cart.map(item => (
                  <div key={item.product_id} className="rcp-item">
                    <div className="rcp-item-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="rcp-item-qty-badge">{item.quantity}x</span>
                        <span className="rcp-item-name">{item.product_name}</span>
                      </div>
                    </div>
                    <div className="rcp-item-controls">
                      <button className="rcp-qty-btn" onClick={() => updateQty(item.product_id, -1)}><FiMinus size={12} /></button>
                      <Input
                        type="number"
                        value={item.quantity}
                        onChange={(val) => setQtyDirect(item.product_id, val)}
                        size="sm"
                        className="rcp-qty-input"
                        min={4}
                      />
                      <button className="rcp-qty-btn" onClick={() => updateQty(item.product_id, 1)}><FiPlus size={12} /></button>
                    </div>
                    <span className="rcp-item-total">{fmt(item.line_total || (item.selling_price * item.quantity))}</span>
                    <IconTextButton
                      variant="danger"
                      size="sm"
                      icon={<FiTrash2 size={13} />}
                      onClick={() => removeFromCart(item.product_id)}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="rcp-bottom-section">
              {cart.length > 0 && (
                <div className="rcp-totals">
                  <div className="rcp-total-row"><span>Subtotal</span><span>{fmt(subtotalSinIVA)}</span></div>
                  {appliedDiscount && discountAmount > 0 && (
                    <div className="rcp-total-row rcp-discount">
                      <span><FiTag size={11} /> {appliedDiscount.name}</span>
                      <span>-{fmt(discountAmount)}</span>
                    </div>
                  )}
                  {appliedCouponDiscount && couponDiscountAmount > 0 && (
                    <div className="rcp-total-row rcp-discount">
                      <span><FiTag size={11} /> Cupón: {appliedCouponDiscount.name}</span>
                      <span>-{fmt(couponDiscountAmount)}</span>
                    </div>
                  )}
                  <div className="rcp-total-row"><span>IVA {ivaRateGlobal}%</span><span>{fmt(ivaConDescuento)}</span></div>
                  <div className="rcp-total-grand">
                    <span>TOTAL</span>
                    <span>{fmt(totalConDescuento)}</span>
                  </div>
                </div>
              )}

              {cart.length > 0 && !modoPorCobrar && (
                <div className="rcp-payment">
                  <div className="rcp-methods">
                    {[
                      { key: 'cash', label: 'Efectivo', icon: <FaHandHoldingDollar size={16} /> },
                      { key: 'card', label: 'Tarjeta', icon: <FiCreditCard size={16} /> },
                      { key: 'transfer', label: 'Transferencia', icon: <FaMoneyBillTransfer size={16} /> },
                      { key: 'mixto', label: 'Mixto', icon: <FiGrid size={16} /> },
                    ].map(({ key, label, icon }) => (
                      <IconTextButton
                        key={key}
                        variant={metodoPago === key ? 'primary' : 'secondary'}
                        size="md"
                        onClick={() => {
                          setMetodoPago(key);
                          if (key === 'mixto') {
                            setAmountPaidRaw(''); setAmountPaid('');
                            setCardPaidRaw(''); setCardPaid('');
                            setTransferPaidRaw(''); setTransferPaid('');
                            setMixtoManual(new Set()); setMixtoActive(new Set());
                          }
                        }}
                        outline={metodoPago !== key}
                      >
                        {icon} {label}
                      </IconTextButton>
                    ))}
                  </div>

                  {metodoPago === 'cash' && (
                    <div className="rcp-cash-actions-row">
                      <div className="rcp-cash-field">
                        <label>Recibido</label>
                        <Input
                          type="text"
                          inputMode="numeric"
                          value={amountPaid}
                          onChange={(val) => {
                            let d = val.replace(/\D/g, '');
                            if (!d) d = '0';
                            if (d.length > 8) d = d.slice(0, 8);
                            setAmountPaidRaw(d);
                            setAmountPaid((parseInt(d, 10) / 100).toFixed(2));
                          }}
                          placeholder="0.00"
                          size="sm"
                          className="rcp-cash-input"
                        />
                      </div>
                      <div className="rcp-cash-cambio">
                        <label>Cambio</label>
                        <span className="rcp-cambio-box">{fmt(redondear(Math.max(0, (parseFloat(amountPaid)||0) - totalParaCobrar)))}</span>
                      </div>
                      <ButtonGroup className="rcp-payment-actions">
                        <IconTextButton variant="" size="md" onClick={clearCart} disabled={printLoading}>
                          <FiX size={15} /> Limpiar
                        </IconTextButton>
                        <IconTextButton variant="success" size="md" onClick={procesarVenta} disabled={printLoading || cart.length === 0} loading={printLoading}>
                          <FiCheck size={18} /> Cobrar {fmt(totalParaCobrar)}
                        </IconTextButton>
                      </ButtonGroup>
                    </div>
                  )}
                  {(metodoPago === 'card' || metodoPago === 'transfer') && (
                    <div className="rcp-cash-actions-row">
                      <div className="rcp-cash-field rcp-ref">
                        <label>Referencia</label>
                        <Input
                          type="text"
                          value={metodoPago === 'card' ? refCard : refTransfer}
                          onChange={metodoPago === 'card' ? setRefCard : setRefTransfer}
                          placeholder="Número de referencia o comprobante"
                          size="sm"
                          className="rcp-payment-input"
                        />
                      </div>
                      <ButtonGroup className="rcp-payment-actions">
                        <IconTextButton variant="" size="md" onClick={clearCart} disabled={printLoading}>
                          <FiX size={15} /> Limpiar
                        </IconTextButton>
                        <IconTextButton variant="success" size="md" onClick={procesarVenta} disabled={printLoading || cart.length === 0} loading={printLoading}>
                          <FiCheck size={18} /> Cobrar {fmt(totalParaCobrar)}
                        </IconTextButton>
                      </ButtonGroup>
                    </div>
                  )}

                  {metodoPago === 'mixto' && (
                    <>
                      <div className="rcp-mixto">
                        <div className="rcp-mixto-toggles">
                          {[
                            { key: 'cash', label: 'Efectivo', icon: <FaHandHoldingDollar size={13} /> },
                            { key: 'card', label: 'Tarjeta', icon: <FiCreditCard size={13} /> },
                            { key: 'transfer', label: 'Transferencia', icon: <FaMoneyBillTransfer size={13} /> },
                          ].map(({ key, label, icon }) => (
                            <label
                              key={key}
                              className={`rcp-mixto-toggle${mixtoActive.has(key) ? ' active' : ''}`}
                            >
                              <input
                                type="checkbox"
                                checked={mixtoActive.has(key)}
                                onChange={() => toggleMixtoMetodo(key)}
                              />
                              {icon} <span>{label}</span>
                            </label>
                          ))}
                        </div>
                        {mixtoActive.size < 2 && (
                          <div className="rcp-mixto-validation" role="status">
                            Seleccione al menos dos métodos para usar pago mixto.
                          </div>
                        )}
                        <div className="rcp-mixto-fields">
                          {mixtoActive.has('cash') && (
                            <div className="rcp-mixto-field rcp-mixto-field-cash">
                              <label><FaHandHoldingDollar size={12} /> Efectivo</label>
                              <Input
                                type="text"
                                inputMode="numeric"
                                value={amountPaid}
                                onChange={(val) => {
                                  let d = val.replace(/\D/g, '');
                                  if (!d) d = '0';
                                  if (d.length > 8) d = d.slice(0, 8);
                                  handleMixtoField('cash', d);
                                }}
                                placeholder="0.00"
                                size="sm"
                                className="rcp-mixto-amount"
                              />
                            </div>
                          )}
                          {mixtoActive.has('card') && (
                            <div className="rcp-mixto-field rcp-mixto-field-reference">
                              <label><FiCreditCard size={12} /> Tarjeta</label>
                              <div className="rcp-mixto-field-inputs">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  value={cardPaid}
                                  onChange={(val) => {
                                    let d = val.replace(/\D/g, '');
                                    if (!d) d = '0';
                                    if (d.length > 8) d = d.slice(0, 8);
                                    handleMixtoField('card', d);
                                  }}
                                  placeholder="0.00"
                                  size="sm"
                                  className="rcp-mixto-amount"
                                />
                                <Input
                                  type="text"
                                  placeholder="Ref. tarjeta"
                                  value={refCard}
                                  onChange={setRefCard}
                                  size="sm"
                                  className="rcp-mixto-reference"
                                />
                              </div>
                            </div>
                          )}
                          {mixtoActive.has('transfer') && (
                            <div className="rcp-mixto-field rcp-mixto-field-reference">
                              <label><FaMoneyBillTransfer size={12} /> Transferencia</label>
                              <div className="rcp-mixto-field-inputs">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  value={transferPaid}
                                  onChange={(val) => {
                                    let d = val.replace(/\D/g, '');
                                    if (!d) d = '0';
                                    if (d.length > 8) d = d.slice(0, 8);
                                    handleMixtoField('transfer', d);
                                  }}
                                  placeholder="0.00"
                                  size="sm"
                                  className="rcp-mixto-amount"
                                />
                                <Input
                                  type="text"
                                  placeholder="Ref. transferencia"
                                  value={refTransfer}
                                  onChange={setRefTransfer}
                                  size="sm"
                                  className="rcp-mixto-reference"
                                />
                              </div>
                            </div>
                          )}
                          <ButtonGroup className="rcp-payment-actions">
                            <IconTextButton variant="" size="md" onClick={clearCart} disabled={printLoading}>
                              <FiX size={15} /> Limpiar
                            </IconTextButton>
                            <IconTextButton variant="success" size="md" inline={true} icon={<FiCheck size={18} />} onClick={procesarVenta} disabled={printLoading || cart.length === 0 || mixtoActive.size < 2} title={mixtoActive.size < 2 ? 'Seleccione al menos dos métodos de pago' : 'Cobrar'}>
                              Cobrar {fmt(totalParaCobrar)}
                            </IconTextButton>
                          </ButtonGroup>
                        </div>
                        {mixtoActive.size > 0 && (
                          (() => {
                            const faltanteMixto = redondear(Math.max(0, totalConDescuento - ((parseFloat(amountPaid)||0)+(parseFloat(cardPaid)||0)+(parseFloat(transferPaid)||0))));
                            const cambioMixto = redondear(Math.max(0, ((parseFloat(amountPaid)||0)+(parseFloat(cardPaid)||0)+(parseFloat(transferPaid)||0)) - totalConDescuento));
                            return (faltanteMixto > 0.01 || cambioMixto > 0.01) && (
                              <div className="rcp-mixto-summary">
                                {faltanteMixto > 0.01 && <span className="rcp-faltante">Falta: {fmt(faltanteMixto)}</span>}
                                {cambioMixto > 0.01 && <span className="rcp-cambio-ok">Cambio: {fmt(cambioMixto)}</span>}
                              </div>
                            );
                          })()
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
              {cart.length > 0 && modoPorCobrar && (
                <div className="pos-retail-credit-payment">
                  <CreditPayment
                    totalOrdenConDescuento={totalConDescuento}
                    printLoading={printLoading}
                    onPagarParcial={(amount, method, reference, dueDate, paymentTermDays) =>
                      procesarVentaPorCobrar(amount, method, reference, dueDate, paymentTermDays)}
                    onPagarCredito={(dueDate, paymentTermDays) =>
                      procesarVentaPorCobrar(0, 'cash', '', dueDate, paymentTermDays)}
                    onCancelar={() => setModoPorCobrar(false)}
                    fmt={fmt}
                    clienteCedula={clienteCedula}
                    clienteNombre={clienteNombre}
                    enableDueDate
                    compact
                    exclusiveDueDateSelection
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      )}

      <ProductPickerModal
        isOpen={showProductPickerModal && !receivableToCollect}
        onClose={() => setShowProductPickerModal(false)}
        searchQuery={searchQuery}
        onSearchChange={handleProductSearchChange}
        categories={categories}
        selectedCategory={selectedCategory}
        onCategoryChange={(value) => setSelectedCategory(value ? Number(value) : null)}
        products={filteredProducts}
        onAddProduct={addToCart}
        error={error}
        fmt={fmt}
        filterLayout="inventory"
      />

      <PrintModal
        isOpen={canPrint && showPrintModal}
        onPrint={handlePrintDecision}
        onClose={() => handlePrintDecision(false)}
      />

      {toast.visible && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            maxWidth: '400px',
            padding: '16px 20px',
            borderRadius: 'var(--radius-standard)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
            backgroundColor: toast.type === 'success' ? '#10b981' : toast.type === 'error' ? '#ef4444' : '#3b82f6',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontFamily: 'sans-serif',
            fontSize: '14px',
            fontWeight: '500',
            transition: 'all 0.3s ease',
            animation: 'slideIn 0.3s ease',
          }}
        >
          <span style={{ flex: 1 }}>{toast.message}</span>
          <button
            onClick={hideToast}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#fff',
              fontSize: '18px',
              cursor: 'pointer',
              lineHeight: 1,
              opacity: 0.8,
              padding: '0 4px',
            }}
          >
            ×
          </button>
        </div>
      )}
      
    </PageTemplate>
  );
}