import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText } from 'lucide-react';
import PageTemplate from '../../../components/PageTemplate';
import OpenDrawerButton from '../../../components/OpenDrawerButton';
import CreditPayment from '../../../components/POS/CreditPayment';
import PrintModal from '../../../components/POS/PrintModal';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import Input from '../../../components/General/Input';
import { fetchWithAuth } from '../../../config/api';
import { usePrinterService } from '../../../services/usePrinterService';
import { usePrintPermission } from '../../../hooks/usePrintPermission';
import { waitForAuthorizedInvoice } from '../../../services/invoiceAuthorization';
import { formatCentsInput } from '../../../utils/amountInput';
import { FaHandHoldingDollar, FaMoneyBillTransfer } from 'react-icons/fa6';
import {
  FiCheck,
  FiClock,
  FiCreditCard,
  FiPercent,
  FiTag,
  FiX
} from 'react-icons/fi';
import './WaterPosPage.css';

const money = value => new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD'
}).format(Number(value) || 0);

const roundMoney = value => Math.round((Number(value) || 0) * 100) / 100;

function WaterRouteCheckoutSkeleton() {
  return (
    <div
      className="water-route-pos water-route-pos--checkout water-route-pos--loading"
      role="status"
      aria-label="Cargando cobro de ruta"
      aria-busy="true"
    >
      <span className="water-route-pos__skeleton water-route-pos__skeleton--back" aria-hidden="true" />
      <section className="water-route-pos__skeleton-card" aria-hidden="true">
        <header className="water-route-pos__skeleton-header">
          <span className="water-route-pos__skeleton water-route-pos__skeleton--title" />
          <span className="water-route-pos__skeleton water-route-pos__skeleton--drawer" />
        </header>
        <div className="water-route-pos__skeleton-customer">
          <span className="water-route-pos__skeleton" />
          <span className="water-route-pos__skeleton" />
          <span className="water-route-pos__skeleton" />
        </div>
        <div className="water-route-pos__skeleton-modes">
          <span className="water-route-pos__skeleton" />
          <span className="water-route-pos__skeleton" />
        </div>
        <div className="water-route-pos__skeleton-discounts">
          <span className="water-route-pos__skeleton" />
        </div>
        <div className="water-route-pos__skeleton-table">
          <div className="water-route-pos__skeleton-table-row water-route-pos__skeleton-table-row--head">
            {Array.from({ length: 6 }, (_, index) => (
              <span className="water-route-pos__skeleton" key={index} />
            ))}
          </div>
          {Array.from({ length: 2 }, (_, row) => (
            <div className="water-route-pos__skeleton-table-row" key={row}>
              {Array.from({ length: 6 }, (_, column) => (
                <span className="water-route-pos__skeleton" key={column} />
              ))}
            </div>
          ))}
        </div>
        <div className="water-route-pos__skeleton-totals">
          <div><span className="water-route-pos__skeleton" /><span className="water-route-pos__skeleton" /></div>
          <div><span className="water-route-pos__skeleton" /><span className="water-route-pos__skeleton" /></div>
          <div className="water-route-pos__skeleton-total"><span className="water-route-pos__skeleton" /><span className="water-route-pos__skeleton" /></div>
        </div>
        <div className="water-route-pos__skeleton-methods">
          {Array.from({ length: 4 }, (_, index) => (
            <span className="water-route-pos__skeleton" key={index} />
          ))}
        </div>
        <div className="water-route-pos__skeleton-cash">
          <span className="water-route-pos__skeleton" />
          <span className="water-route-pos__skeleton" />
        </div>
        <div className="water-route-pos__skeleton-actions">
          <span className="water-route-pos__skeleton" />
          <span className="water-route-pos__skeleton" />
        </div>
      </section>
    </div>
  );
}

export default function WaterPosPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const canPrint = usePrintPermission(
    'activos_retornables',
    'activos_retornables.rutas',
    'create'
  );
  const { print } = usePrinterService({ enabled: canPrint });
  const receivableState = location.state?.fromReceivable && location.state?.receivableId
    ? location.state
    : null;
  const routeId = useMemo(
    () => new URLSearchParams(window.location.search).get('routeId') || '',
    []
  );
  const [receivableAccount, setReceivableAccount] = useState(() => receivableState
    ? {
      ...receivableState,
      balance: Number(receivableState.receivableBalance ?? receivableState.receivableAmount) || 0
    }
    : null);
  const [receivablePaymentAmount, setReceivablePaymentAmount] = useState(() =>
    receivableState
      ? String(Number(receivableState.receivableBalance ?? receivableState.receivableAmount) || '')
      : ''
  );
  const [receivableOrder, setReceivableOrder] = useState(null);
  const [checkout, setCheckout] = useState(null);
  const [saleMode, setSaleMode] = useState('normal');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [mixedPayments, setMixedPayments] = useState({ cash: '', card: '', transfer: '' });
  const [availableDiscounts, setAvailableDiscounts] = useState([]);
  const [appliedDiscount, setAppliedDiscount] = useState(null);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [discountsExpanded, setDiscountsExpanded] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [discountError, setDiscountError] = useState('');
  const [ivaRate, setIvaRate] = useState(15);
  const [billingDocument, setBillingDocument] = useState('');
  const [billingName, setBillingName] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saleOrderId, setSaleOrderId] = useState('');
  const [saleDetails, setSaleDetails] = useState(null);
  const [invoicePending, setInvoicePending] = useState(false);
  const printResolveRef = useRef(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const awaitPrintDecision = () => {
    if (!canPrint) return Promise.resolve(false);
    return new Promise(resolve => {
      printResolveRef.current = resolve;
      setShowPrintModal(true);
    });
  };

  const handlePrintDecision = shouldPrint => {
    setShowPrintModal(false);
    printResolveRef.current?.(shouldPrint);
    printResolveRef.current = null;
  };

  const loadCheckout = async () => {
    if (!routeId) {
      if (!receivableState) setLoading(false);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await fetchWithAuth(
        `/water-distribution/routes/${encodeURIComponent(routeId)}/checkout`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo cargar la ruta');
      setCheckout(data.data);
      setBillingDocument(data.data?.route?.customer_document_number || '');
      setBillingName(data.data?.route?.customer_name || '');
      setBillingEmail(data.data?.route?.customer_email || '');
      if (data.data?.sale?.order_id) setSaleOrderId(data.data.sale.order_id);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  };

  const loadDiscounts = async () => {
    try {
      const response = await fetchWithAuth('/discounts');
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudieron cargar los descuentos');
      const discounts = Array.isArray(data) ? data : data?.discounts || data?.data || [];
      setAvailableDiscounts(discounts.filter(discount =>
        discount?.id && discount?.name && discount?.type && discount?.is_active !== undefined
      ));
      setDiscountError('');
    } catch (loadError) {
      setDiscountError(loadError.message);
    }
  };

  const loadFiscalConfig = async () => {
    try {
      const response = await fetchWithAuth('/fiscal/config');
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo cargar la configuración fiscal');
      const rate = Number(data?.iva_rate);
      if (Number.isFinite(rate) && rate >= 0) setIvaRate(rate);
    } catch (loadError) {
      setDiscountError(current => current || loadError.message);
    }
  };

  useEffect(() => {
    if (routeId || !receivableState) loadCheckout();
    if (!receivableState) {
      loadDiscounts();
      loadFiscalConfig();
    }
  }, [routeId, receivableState]);

  useEffect(() => {
    if (!receivableState) return;
    let active = true;
    const balance = Number(receivableState.receivableBalance ?? receivableState.receivableAmount) || 0;
    setReceivableAccount({ ...receivableState, balance });
    setReceivablePaymentAmount(balance > 0 ? String(balance) : '');
    setReceivableOrder(null);
    setLoading(true);
    setError('');

    const loadOrder = async () => {
      try {
        if (!receivableState.orderNumber) {
          throw new Error('La cuenta no tiene un número de orden asociado.');
        }
        const response = await fetchWithAuth(
          `/pos-general/orders/by-number/${encodeURIComponent(receivableState.orderNumber)}`
        );
        const order = await response.json();
        if (!response.ok) {
          throw new Error(order.error || 'No se pudo cargar la orden de la cuenta.');
        }

        const orderItems = (order.items || []).map(item => {
          const quantity = Number(item.quantity) || 0;
          const unitPrice = Number(item.unit_price) || 0;
          const taxAmount = Number(item.iva_amount) || 0;
          const itemSubtotal = roundMoney(unitPrice * quantity);
          return {
            product_id: item.product_id || item.id,
            product_name: item.product_name || 'Producto',
            product_code: item.code || '',
            quantity,
            unit_price: unitPrice,
            tax_rate: Number(item.tax_rate) || 0,
            subtotal: itemSubtotal,
            tax_amount: taxAmount,
            total: Number(item.line_total) || roundMoney(itemSubtotal + taxAmount)
          };
        });
        if (!orderItems.length) {
          throw new Error('La orden asociada a esta cuenta no contiene productos.');
        }

        const orderSubtotal = roundMoney(orderItems.reduce((sum, item) => sum + item.subtotal, 0));
        const itemTax = roundMoney(orderItems.reduce((sum, item) => sum + item.tax_amount, 0));
        const orderDiscount = Math.min(Number(order.discount_amount) || 0, orderSubtotal);
        const netSubtotal = roundMoney(Math.max(0, orderSubtotal - orderDiscount));
        const taxScale = orderSubtotal > 0 ? netSubtotal / orderSubtotal : 1;
        const calculatedTax = roundMoney(itemTax * taxScale);
        const expectedTotal = Number(receivableState.receivableAmount) || netSubtotal + calculatedTax;
        const orderTax = order.tax_amount === null || order.tax_amount === undefined
          ? calculatedTax
          : Number(order.tax_amount) || 0;

        if (!active) return;
        setReceivableOrder({
          ...order,
          subtotal: orderSubtotal,
          discount_amount: orderDiscount,
          tax_amount: orderTax,
          total: expectedTotal,
          items: orderItems
        });
        setBillingDocument(order.customer_document_number || receivableState.customerCedula || '');
        setBillingName(order.customer_name || receivableState.customerName || '');
        setBillingEmail(order.customer_email || receivableState.customerEmail || '');
      } catch (loadError) {
        if (active) setError(loadError.message || 'No se pudo cargar la orden de la cuenta.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadOrder();
    return () => {
      active = false;
    };
  }, [receivableState]);

  const items = receivableAccount
    ? receivableOrder?.items || []
    : checkout?.items || [];
  const subtotal = Number(receivableAccount
    ? receivableOrder?.subtotal
    : checkout?.subtotal) || 0;
  const taxAmount = Number(receivableAccount
    ? receivableOrder?.tax_amount
    : checkout?.taxAmount) || 0;
  const discountableItems = items.filter(item => !item.is_container_sale);
  const discountableSubtotal = discountableItems.reduce(
    (sum, item) => sum + (
      Number(item.subtotal) ||
      Number(item.unit_price) * Number(item.quantity) ||
      0
    ),
    0
  );
  const discountableTaxAmount = discountableItems.reduce(
    (sum, item) => sum + (Number(item.tax_amount) || 0),
    0
  );
  const getTargetItems = discount => {
    if (discount?.applies_to === 'product') {
      return discountableItems.filter(item => String(item.product_id) === String(discount.product_id));
    }
    if (discount?.applies_to === 'category') {
      return discountableItems.filter(item => String(item.category_id) === String(discount.category_id));
    }
    if (discount?.applies_to === 'products_list') {
      let productIds = [];
      const description = String(discount.description || '');
      if (description.startsWith('__MULTIPRODUCT__')) {
        try {
          const parsed = JSON.parse(description.slice('__MULTIPRODUCT__'.length));
          productIds = Array.isArray(parsed) ? parsed.map(item => String(item.id)) : [];
        } catch {
          productIds = [];
        }
      }
      return discountableItems.filter(item => productIds.includes(String(item.product_id)));
    }
    return discount?.applies_to === 'order' ? discountableItems : [];
  };
  const isDiscountApplicable = discount => {
    if (!discount?.is_active || discount.customer_segment && discount.customer_segment !== 'all') return false;
    if (!['percentage', 'fixed', 'bulk', 'buy_x_get_y', 'coupon'].includes(discount.type)) return false;
    if (Number(discount.usage_limit) > 0 &&
        Number(discount.used_count || 0) >= Number(discount.usage_limit)) return false;
    const now = new Date();
    if (discount.start_date && new Date(discount.start_date) > now) return false;
    if (discount.end_date && new Date(discount.end_date) < now) return false;
    if (discount.days_of_week?.length && !discount.days_of_week.includes(now.getDay())) return false;
    const currentTime = now.toTimeString().slice(0, 5);
    if (discount.start_time && currentTime < String(discount.start_time).slice(0, 5)) return false;
    if (discount.end_time && currentTime > String(discount.end_time).slice(0, 5)) return false;
    if (discount.type === 'buy_x_get_y' &&
        (discount.reward_product_id || discount.applies_to !== 'category' || Number(discount.value) <= 0)) {
      return false;
    }
    const targetItems = getTargetItems(discount);
    const targetSubtotal = targetItems.reduce(
      (sum, item) => sum + Number(item.unit_price) * Number(item.quantity),
      0
    );
    const targetQuantity = targetItems.reduce((sum, item) => sum + Number(item.quantity), 0);
    return targetSubtotal > 0 &&
      targetSubtotal >= (Number(discount.min_amount) || 0) &&
      targetQuantity >= (Number(discount.min_quantity) || 0);
  };
  const calculateDiscountAmount = discount => {
    const targetItems = getTargetItems(discount);
    const targetSubtotal = targetItems.reduce(
      (sum, item) => sum + Number(item.unit_price) * Number(item.quantity),
      0
    );
    const targetQuantity = targetItems.reduce((sum, item) => sum + Number(item.quantity), 0);
    const value = Number(discount?.value) || 0;
    let amount = 0;
    if (discount?.type === 'percentage' ||
        (discount?.type === 'bulk' && targetQuantity >= (Number(discount.min_quantity) || 1))) {
      amount = targetSubtotal * value / 100;
    } else if (discount?.type === 'fixed') {
      if (discount.applies_to === 'category' &&
          String(discount.description || '').startsWith('__FPPU__')) {
        const targetPrice = value / (1 + ivaRate / 100);
        amount = targetItems.reduce((sum, item) =>
          sum + Math.max(0, Number(item.unit_price) - targetPrice) * Number(item.quantity), 0);
      } else {
        amount = Math.min(value, targetSubtotal);
      }
    } else if (discount?.type === 'coupon') {
      amount = discount.applies_to === 'category' || discount.applies_to === 'products_list'
        ? targetSubtotal * value / 100
        : Math.min(value, targetSubtotal);
    } else if (discount?.type === 'buy_x_get_y') {
      let freeUnits = Math.floor(targetQuantity / (Number(discount.min_quantity) || 2)) *
        (Number(discount.free_quantity) || 1);
      for (const item of [...targetItems].sort((a, b) => Number(a.unit_price) - Number(b.unit_price))) {
        const units = Math.min(freeUnits, Number(item.quantity));
        amount += Number(item.unit_price) * units * value / 100;
        freeUnits -= units;
        if (freeUnits <= 0) break;
      }
    }
    if (Number(discount?.max_discount) > 0) {
      amount = Math.min(amount, Number(discount.max_discount));
    }
    return roundMoney(Math.min(amount, targetSubtotal));
  };
  const rawDiscountEntries = [
    appliedDiscount && { discount: appliedDiscount, code: null },
    appliedCoupon && { discount: appliedCoupon.discount, code: appliedCoupon.code }
  ].filter(Boolean).map(entry => ({
    ...entry,
    amount: calculateDiscountAmount(entry.discount)
  }));
  const requestedDiscountTotal = rawDiscountEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const cappedDiscountTotal = Math.min(discountableSubtotal, requestedDiscountTotal);
  const discountScale = requestedDiscountTotal > 0 ? cappedDiscountTotal / requestedDiscountTotal : 1;
  let allocatedDiscountTotal = 0;
  const discountEntries = rawDiscountEntries.map((entry, index) => {
    const isLast = index === rawDiscountEntries.length - 1;
    const amount = isLast
      ? roundMoney(cappedDiscountTotal - allocatedDiscountTotal)
      : roundMoney(entry.amount * discountScale);
    allocatedDiscountTotal += amount;
    return { ...entry, amount };
  });
  const discountAmount = roundMoney(discountEntries.reduce((sum, entry) => sum + entry.amount, 0));
  const discountedSubtotal = roundMoney(Math.max(0, subtotal - discountAmount));
  const discountedTax = discountableSubtotal > 0
    ? roundMoney(Math.max(0, taxAmount - discountableTaxAmount * (discountAmount / discountableSubtotal)))
    : taxAmount;
  const discountToDisplay = receivableAccount
    ? Number(receivableOrder?.discount_amount) || 0
    : discountAmount;
  const taxToDisplay = receivableAccount ? taxAmount : discountedTax;
  const total = receivableAccount
    ? Number(receivableAccount.receivableAmount ?? receivableOrder?.total) || 0
    : roundMoney(discountedSubtotal + discountedTax);
  const alreadyCollected = receivableAccount
    ? receivableAccount.status === 'paid' || Number(receivableAccount.balance) <= 0
    : Boolean(checkout?.sale);
  const saleIsPending = checkout?.sale?.status === 'pending';
  const targetPaymentAmount = receivableAccount
    ? Number(receivablePaymentAmount) || 0
    : total;
  const paymentTotal = paymentMethod === 'mixed'
    ? Object.values(mixedPayments).reduce((sum, amount) => sum + (Number(amount) || 0), 0)
    : targetPaymentAmount;
  const mixedHasReference = mixedPayments.card > 0 || mixedPayments.transfer > 0;
  const cashChange = roundMoney(Math.max(0, (Number(cashReceived) || 0) - targetPaymentAmount));
  const paymentIsValid = receivableAccount
    ? targetPaymentAmount > 0 &&
      targetPaymentAmount <= Number(receivableAccount.balance) + 0.001 &&
      (paymentMethod === 'mixed'
        ? Math.abs(paymentTotal - targetPaymentAmount) <= 0.01 &&
          (!mixedHasReference || paymentReference.trim())
        : (paymentMethod !== 'cash' || (Number(cashReceived) || 0) >= targetPaymentAmount) &&
          (!['card', 'transfer'].includes(paymentMethod) || paymentReference.trim()))
    : Math.abs(paymentTotal - total) <= 0.01 &&
      (paymentMethod !== 'cash' || (Number(cashReceived) || 0) >= total) &&
      (!['card', 'transfer'].includes(paymentMethod) || paymentReference.trim()) &&
      (paymentMethod !== 'mixed' || !mixedHasReference || paymentReference.trim());

  const applyCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    setCouponError('');
    if (!code) {
      setCouponError('Ingresa el código del cupón.');
      return;
    }
    const coupon = availableDiscounts.find(discount =>
      discount.type === 'coupon' &&
      ((discount.code && String(discount.code).toUpperCase() === code) ||
        String(discount.name).toUpperCase() === code)
    );
    if (!coupon || !isDiscountApplicable(coupon) || calculateDiscountAmount(coupon) <= 0) {
      setCouponError('El cupón no es válido o no aplica a los productos de esta ruta.');
      return;
    }
    setAppliedCoupon({ discount: coupon, code: coupon.code || '' });
  };

  const emitInvoice = async (orderId, saleData, paymentTermDays = null) => {
    const sourceItems = saleData?.items?.length ? saleData.items : checkout?.items || [];
    const invoiceSubtotal = Number(saleData?.subtotal ?? subtotal);
    const invoiceDiscount = Number(saleData?.discountAmount ?? discountAmount);
    const invoiceTax = Number(saleData?.taxAmount ?? discountedTax);
    const netSubtotal = roundMoney(Math.max(0, invoiceSubtotal - invoiceDiscount));
    const items = sourceItems.map(item => {
      const quantity = Number(item.quantity) || 0;
      const unitPrice = Number(item.unitPrice ?? item.unit_price) || 0;
      return {
        code: item.code || item.product_code || 'PROD',
        description: item.productName || item.product_name || 'Producto',
        qty: quantity,
        unit_price: unitPrice,
        subtotal: Number(item.subtotal ?? unitPrice * quantity),
        iva_amount: Number(item.taxAmount ?? item.tax_amount) || 0,
        iva_rate_pct: Number(item.taxRate ?? item.tax_rate) || 0
      };
    });
    const documentNumber = billingDocument.trim() || '9999999999';
    const isConsumerFinal = documentNumber === '9999999999';
    try {
      const response = await fetchWithAuth('/einvoicing/invoices/emit', {
        method: 'POST',
        body: JSON.stringify({
          order_id: orderId,
          customer: {
            name: isConsumerFinal ? 'CONSUMIDOR FINAL' : billingName.trim() || 'Consumidor final',
            ruc: documentNumber,
            email: billingEmail.trim() || null,
            tipo_identificacion: documentNumber.length === 13
              ? '04'
              : documentNumber.length === 10
                ? '05'
                : '07'
          },
          items,
          discount_mode: 'water_pos',
          subtotal: netSubtotal.toFixed(2),
          iva_amount: invoiceTax.toFixed(2),
          total: Number(saleData?.total ?? total).toFixed(2),
          descuento: invoiceDiscount.toFixed(2),
          ...(paymentTermDays ? {
            plazo: paymentTermDays,
            tiempo: 'Dias'
          } : {}),
          forma_pago: paymentMethod === 'credit'
            ? '20'
            : paymentMethod === 'card'
              ? '19'
              : paymentMethod === 'transfer'
                ? '20'
                : '01'
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo emitir la factura');

      const shouldPrint = await awaitPrintDecision();
      if (!shouldPrint) {
        const status = String(data.status || '').toLowerCase();
        const isAuthorized = ['autorizada', 'authorized', 'autorizado'].includes(status);
        setInvoicePending(!isAuthorized);
        setNotice(isAuthorized
          ? `Ruta cobrada. Factura ${data.invoice_number} autorizada; impresión omitida.`
          : 'Ruta cobrada. Factura emitida; impresión omitida.');
        return;
      }

      let authorizedInvoice;
      try {
        authorizedInvoice = await waitForAuthorizedInvoice(orderId, data);
      } catch (authorizationError) {
        setInvoicePending(true);
        setNotice(`Ruta cobrada. La factura no está autorizada por el SRI y no se imprimió: ${authorizationError.message}`);
        return;
      }

      const receiptInfoResponse = await fetchWithAuth('/settings/receipt-info');
      if (!receiptInfoResponse.ok) {
        throw new Error('No se pudieron cargar los datos del emisor para imprimir la factura.');
      }
      const bizInfo = await receiptInfoResponse.json();
      const printItems = items.map(item => ({
        description: item.description,
        quantity: item.qty,
        price: item.unit_price,
        total: item.subtotal
      }));
      const printResult = await print('printer_main', 'invoice', {
        bizInfo,
        invoice: {
          number: authorizedInvoice.invoice_number,
          auth_number: authorizedInvoice.auth_number,
          auth_date: authorizedInvoice.auth_date,
          date: new Date().toISOString()
        },
        customer: {
          name: isConsumerFinal ? 'CONSUMIDOR FINAL' : billingName.trim() || 'Consumidor final',
          id: documentNumber
        },
        items: printItems,
        subtotal_15: netSubtotal,
        subtotal_0: 0,
        discount: invoiceDiscount,
        tax: invoiceTax,
        taxRate: ivaRate / 100,
        total: Number(saleData?.total ?? total).toFixed(2)
      });
      if (printResult?.success === false) {
        throw new Error(printResult.error || 'No se pudo imprimir la factura autorizada.');
      }
      setInvoicePending(false);
      setNotice(`Ruta cobrada. Factura ${authorizedInvoice.invoice_number} autorizada e impresa.`);
    } catch (invoiceError) {
      setInvoicePending(true);
      setNotice(`Ruta cobrada. La factura no se imprimió: ${invoiceError.message}`);
    }
  };

  const collect = async creditPayment => {
    const isCredit = Boolean(creditPayment);
    if (!checkout?.route?.id || (!isCredit && !paymentIsValid)) return;
    if (isCredit && (!creditPayment.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(creditPayment.dueDate))) {
      setError('Selecciona un plazo válido para la cuenta por cobrar.');
      return;
    }
    if (isCredit && (creditPayment.paidAmount < 0 || creditPayment.paidAmount > total)) {
      setError('El abono no puede superar el total de la ruta.');
      return;
    }
    if (isCredit && creditPayment.paidAmount > 0 &&
        creditPayment.method !== 'cash' && !creditPayment.reference?.trim()) {
      setError('Ingresa la referencia del abono.');
      return;
    }
    const payments = isCredit
      ? []
      : paymentMethod === 'mixed'
        ? Object.entries(mixedPayments)
          .filter(([, amount]) => Number(amount) > 0)
          .map(([method, amount]) => ({
            method,
            amount: Number(amount),
            reference_number: method === 'cash' ? null : paymentReference.trim()
          }))
        : [{
          method: paymentMethod,
          amount: total,
          reference_number: paymentMethod === 'cash' ? null : paymentReference.trim()
        }];
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetchWithAuth('/water-distribution/sales', {
        method: 'POST',
        body: JSON.stringify({
          routeId,
          customerId: checkout.route.customer_id,
          productId: items[0]?.product_id,
          cart: items.map(item => ({
            action: 'liquid',
            productId: item.product_id,
            quantity: Number(item.quantity)
          })),
          discounts: discountEntries.map(entry => ({
            id: entry.discount.id,
            amount: entry.amount,
            code: entry.code
          })),
          discountAmount,
          ivaRate,
          paymentMethod: isCredit ? 'credit' : paymentMethod,
          payments,
          saleMode: isCredit ? 'credit' : 'normal',
          paidAmount: isCredit ? creditPayment.paidAmount : 0,
          dueDate: isCredit ? creditPayment.dueDate : null,
          paymentTermDays: isCredit ? creditPayment.paymentTermDays : null,
          initialPaymentMethod: isCredit ? creditPayment.method : null,
          initialPaymentReference: isCredit ? creditPayment.reference : null
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo cobrar la ruta');
      const sale = data.data;
      const orderId = sale?.sale?.order_id;
      if (!orderId) throw new Error('El cobro se registró sin devolver la orden asociada.');
      setSaleOrderId(orderId);
      const invoicePaymentTermDays = isCredit
        ? creditPayment.paymentTermDays
        : null;
      const invoiceSaleDetails = {
        ...sale,
        paymentTermDays: invoicePaymentTermDays
      };
      setSaleDetails(invoiceSaleDetails);
      setCheckout(current => ({
        ...current,
        sale: {
          id: sale.sale.id,
          order_id: orderId,
          total: sale.total,
          created_at: sale.sale.created_at,
          status: sale.receivable?.status || sale.sale.status
        }
      }));
      if (sale.idempotent) {
        setNotice('Esta ruta ya fue cobrada. No se generó un segundo cobro.');
      } else if (isCredit) {
        setNotice(sale.receivable?.balance > 0
          ? `Cuenta por cobrar registrada. Saldo pendiente: ${money(sale.receivable.balance)}.`
          : `Abono registrado por ${money(creditPayment.paidAmount)}.`);
        await emitInvoice(orderId, invoiceSaleDetails, invoicePaymentTermDays);
      } else {
        await emitInvoice(orderId, invoiceSaleDetails);
      }
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const collectReceivable = async () => {
    if (!receivableAccount || !paymentIsValid) return;
    const amount = targetPaymentAmount;
    const payments = paymentMethod === 'mixed'
      ? Object.entries(mixedPayments)
        .filter(([, value]) => Number(value) > 0)
        .map(([method, value]) => ({
          method,
          amount: Number(value),
          reference_number: method === 'cash' ? null : paymentReference.trim()
        }))
      : [{
        method: paymentMethod,
        amount,
        reference_number: paymentMethod === 'cash' ? null : paymentReference.trim()
      }];

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetchWithAuth(
        `/accounting-receivable/receivables/${encodeURIComponent(receivableAccount.receivableId)}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount,
            payment_method: paymentMethod,
            reference_number: paymentMethod === 'cash' || paymentMethod === 'mixed'
              ? null
              : paymentReference.trim(),
            payments,
            update_order: true
          })
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'No se pudo registrar el pago de la cuenta.');
      }

      const updatedReceivable = data.data;
      const balance = Number(updatedReceivable.balance) || 0;
      setReceivableAccount(current => ({
        ...current,
        balance,
        status: updatedReceivable.status
      }));
      setReceivablePaymentAmount(balance > 0 ? balance.toFixed(2) : '');
      setCashReceived('');
      setPaymentReference('');
      setMixedPayments({ cash: '', card: '', transfer: '' });
      setPaymentMethod('cash');
      setNotice(balance <= 0
        ? `Cuenta #${receivableAccount.orderNumber || receivableAccount.invoiceNumber || receivableAccount.receivableId} pagada completamente.`
        : `Abono registrado. Saldo pendiente: ${money(balance)}.`);
    } catch (paymentError) {
      setError(paymentError.message);
    } finally {
      setSaving(false);
    }
  };

  const retryInvoice = async () => {
    if (!saleOrderId) return;
    setSaving(true);
    await emitInvoice(saleOrderId, saleDetails, saleDetails?.paymentTermDays);
    setSaving(false);
  };

  return (
    <PageTemplate
      theme="business"
      className="pos-retail-template pos-general-template"
      loading={loading}
      loadingContent={routeId ? <WaterRouteCheckoutSkeleton /> : null}
      error={error}
      onRetry={loadCheckout}
    >
      <div className={`water-route-pos${routeId ? ' water-route-pos--checkout' : ''}`}>
        <IconTextButton
          variant=""
          icon={<ArrowLeft size={16} />}
          onClick={() => navigate(receivableAccount
            ? '/app/accounting/accounting.receivable'
            : '/app/activos_retornables/activos_retornables.rutas')}
          size="sm"
        >
          {receivableAccount ? 'Volver a cuentas por cobrar' : 'Volver a rutas'}
        </IconTextButton>

        {!routeId && !checkout && !receivableAccount && (
          <section className="water-route-pos__empty" role="status">
            <FileText size={28} aria-hidden="true" />
            <h2>Punto de venta de rutas</h2>
            <p>
              Selecciona <strong>Cobrar</strong> en una ruta liquidada para cargar aquí
              sus productos, cantidades y total.
            </p>
          </section>
        )}

        {receivableAccount && receivableOrder && (
          <div className="retail-pos-wrapper pos-general-wrapper">
            <div className="retail-pos-layout pos-general-layout pos-general-collecting">
              <section className="retail-cart-panel pos-general-cart-panel mob-active">
                <div className="pos-general-cart-content">
                  <div className="rcp-header">
                    <div className="rcp-header-left">
                      <span className="rcp-title">
                        Cuenta por cobrar · Orden #{receivableAccount.orderNumber || receivableOrder.order_number}
                      </span>
                    </div>
                    {canPrint && <OpenDrawerButton enabled />}
                  </div>
                  {notice && <p className="water-distribution-notice" role="status">{notice}</p>}

                  <div className="rcp-customer">
                    <div className="rcp-cx-row rcp-cx-row-single">
                      <div className="rcp-cx-doc">
                        <Input
                          type="text"
                          placeholder="Cédula / RUC"
                          value={billingDocument}
                          maxLength={13}
                          className="rcp-input"
                          size="md"
                          disabled
                        />
                      </div>
                      <Input
                        type="text"
                        placeholder="Nombre"
                        value={billingName}
                        className="rcp-input rcp-input-flex"
                        size="sm"
                        disabled
                      />
                      <Input
                        type="email"
                        placeholder="Correo electrónico"
                        value={billingEmail}
                        className="rcp-input rcp-input-flex"
                        size="md"
                        disabled
                      />
                    </div>
                  </div>

                  <div className="retail-cart-items pos-general-cart-items water-route-pos__products">
                    <div className="retornables-table-wrap">
                      <table className="retornables-table">
                        <thead>
                          <tr>
                            <th>Producto</th>
                            <th>Cantidad</th>
                            <th>Precio unitario</th>
                            <th>Subtotal</th>
                            <th>IVA</th>
                            <th>Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {receivableOrder.items.map((item, index) => (
                            <tr key={`${item.product_id}-${item.unit_price}-${index}`}>
                              <td><strong>{item.product_name}</strong></td>
                              <td>{item.quantity}</td>
                              <td>{money(item.unit_price)}</td>
                              <td>{money(item.subtotal)}</td>
                              <td>{money(item.tax_amount)}</td>
                              <td>{money(item.total)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {alreadyCollected ? (
                  <div className="water-route-pos__paid" role="status">
                    <CheckCircle2 size={20} />
                    <span>Esta cuenta ya está pagada.</span>
                  </div>
                ) : (
                  <div className="rcp-bottom-section pos-general-bottom-section">
                    <div className="rcp-totals">
                      <div className="rcp-total-row">
                        <span>Subtotal</span><span>{money(subtotal)}</span>
                      </div>
                      {discountToDisplay > 0 && (
                        <div className="rcp-total-row rcp-discount">
                          <span>Descuento</span><span>-{money(discountToDisplay)}</span>
                        </div>
                      )}
                      <div className="rcp-total-row">
                        <span>IVA</span><span>{money(taxToDisplay)}</span>
                      </div>
                      <div className="rcp-total-grand">
                        <span>Total de la orden</span><span>{money(total)}</span>
                      </div>
                      <div className="pos-general-receivable-payment-row">
                        <div className="rcp-total-row pos-general-balance-row">
                          <span>Saldo por cobrar</span>
                          <strong>{money(receivableAccount.balance)}</strong>
                        </div>
                        <div className="pos-general-receivable-amount">
                          <label>
                            Monto a cobrar
                            <Input
                              type="number"
                              min="0.01"
                              max={receivableAccount.balance}
                              step="0.01"
                              value={receivablePaymentAmount}
                              onChange={setReceivablePaymentAmount}
                              disabled={alreadyCollected}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="rcp-payment">
                      <div className="rcp-methods" role="group" aria-label="Forma de pago">
                        <IconTextButton
                          variant={paymentMethod === 'cash' ? 'primary' : 'secondary'}
                          outline={paymentMethod !== 'cash'}
                          className="rcp-method-btn"
                          onClick={() => setPaymentMethod('cash')}
                        >
                          Efectivo
                        </IconTextButton>
                        <IconTextButton
                          variant={paymentMethod === 'card' ? 'primary' : 'secondary'}
                          outline={paymentMethod !== 'card'}
                          className="rcp-method-btn"
                          icon={<FiCreditCard />}
                          onClick={() => setPaymentMethod('card')}
                        >
                          Tarjeta
                        </IconTextButton>
                        <IconTextButton
                          variant={paymentMethod === 'transfer' ? 'primary' : 'secondary'}
                          outline={paymentMethod !== 'transfer'}
                          className="rcp-method-btn"
                          icon={<FaMoneyBillTransfer />}
                          onClick={() => setPaymentMethod('transfer')}
                        >
                          Transferencia
                        </IconTextButton>
                        <IconTextButton
                          variant={paymentMethod === 'mixed' ? 'primary' : 'secondary'}
                          outline={paymentMethod !== 'mixed'}
                          className="rcp-method-btn"
                          onClick={() => setPaymentMethod('mixed')}
                        >
                          Mixto
                        </IconTextButton>
                      </div>

                      {paymentMethod === 'cash' && (
                        <div className="rcp-cash-actions-row">
                          <div className="rcp-cash-field">
                            <label htmlFor="water-receivable-cash-received">Recibido</label>
                            <Input
                              id="water-receivable-cash-received"
                              type="money"
                              inputMode="numeric"
                              value={cashReceived}
                              onChange={value => setCashReceived(formatCentsInput(value))}
                              size="sm"
                            />
                          </div>
                          <div className="rcp-cash-cambio">
                            <label>Cambio</label>
                            <strong>{money(cashChange)}</strong>
                          </div>
                        </div>
                      )}

                      {paymentMethod === 'mixed' && (
                        <div className="water-route-pos__mixed">
                          {['cash', 'card', 'transfer'].map(method => (
                            <label key={method}>
                              <span>
                                {method === 'cash' ? 'Efectivo' : method === 'card' ? 'Tarjeta' : 'Transferencia'}
                              </span>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={mixedPayments[method]}
                                onChange={value => setMixedPayments(current => ({
                                  ...current,
                                  [method]: value
                                }))}
                                size="sm"
                              />
                            </label>
                          ))}
                        </div>
                      )}

                      {(paymentMethod === 'card' || paymentMethod === 'transfer' ||
                        (paymentMethod === 'mixed' && mixedHasReference)) && (
                        <div className="rcp-cash-field water-route-pos__reference">
                          <label htmlFor="water-receivable-reference">Referencia</label>
                          <Input
                            id="water-receivable-reference"
                            value={paymentReference}
                            onChange={setPaymentReference}
                            placeholder="Ingrese la referencia"
                            size="sm"
                          />
                        </div>
                      )}

                      <ButtonGroup>
                        <IconTextButton
                          variant="success"
                          disabled={saving || !paymentIsValid}
                          loading={saving}
                          icon={<FiCheck size={16} />}
                          onClick={collectReceivable}
                        >
                          {saving
                            ? 'Procesando...'
                            : `${targetPaymentAmount >= Number(receivableAccount.balance) - 0.01 ? 'Cobrar' : 'Abonar'} ${money(targetPaymentAmount)}`}
                        </IconTextButton>
                        <IconTextButton
                          variant=""
                          disabled={saving}
                          icon={<FiX size={15} />}
                          onClick={() => navigate('/app/accounting/accounting.receivable')}
                        >
                          Cancelar
                        </IconTextButton>
                      </ButtonGroup>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {checkout && (
          <div className="retail-pos-wrapper pos-general-wrapper">
            <div className="retail-pos-layout pos-general-layout pos-general-collecting">
              <section className="retail-cart-panel pos-general-cart-panel mob-active">
                <div className="pos-general-cart-content">
                  <div className="rcp-header">
                    <div className="rcp-header-left">
                      <span className="rcp-title">
                        Facturación Ruta del {String(checkout.route.route_date || '').slice(0, 10)}
                      </span>
                    </div>
                    {canPrint && <OpenDrawerButton enabled />}
                  </div>
                  {notice && <p className="water-distribution-notice" role="status">{notice}</p>}

                  <div className="rcp-customer">
                    <div className="rcp-cx-row rcp-cx-row-single">
                      <div className="rcp-cx-doc">
                        <Input
                          type="text"
                          placeholder="Cédula / RUC"
                          value={billingDocument}
                          onChange={value => setBillingDocument(value.replace(/\D/g, '').slice(0, 13))}
                          maxLength={13}
                          className="rcp-input"
                          size="md"
                          disabled={alreadyCollected}
                        />
                      </div>
                      <Input
                        type="text"
                        placeholder="Nombre"
                        value={billingName}
                        onChange={setBillingName}
                        className="rcp-input rcp-input-flex"
                        size="sm"
                        disabled={alreadyCollected}
                      />
                      <Input
                        type="email"
                        placeholder="Correo electrónico"
                        value={billingEmail}
                        onChange={setBillingEmail}
                        className="rcp-input rcp-input-flex"
                        size="md"
                        disabled={alreadyCollected}
                      />
                    </div>
                  </div>

                  {!alreadyCollected && (
                    <>
                      <div className="pos-general-sale-mode water-route-pos__sale-mode">
                        <IconTextButton
                          variant={saleMode === 'normal' ? 'primary' : 'secondary'}
                          size="md"
                          className="pos-general-normal-mode"
                          onClick={() => setSaleMode('normal')}
                          outline={saleMode !== 'normal'}
                          disabled={saving}
                        >
                          <FaHandHoldingDollar size={16} /> Normal
                        </IconTextButton>
                        <IconTextButton
                          variant={saleMode === 'credit' ? 'primary' : 'secondary'}
                          size="md"
                          className="pos-general-receivable-mode"
                          onClick={() => setSaleMode('credit')}
                          outline={saleMode !== 'credit'}
                          disabled={saving}
                        >
                          <FiClock size={16} /> Por Cobrar
                        </IconTextButton>
                      </div>

                      <div className="pos-general-discounts">
                        <div
                          className={`pos-general-discounts-toggle${discountsExpanded ? ' expanded' : ''}`}
                          role="button"
                          tabIndex={0}
                          aria-expanded={discountsExpanded}
                          onClick={() => setDiscountsExpanded(current => !current)}
                          onKeyDown={event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setDiscountsExpanded(current => !current);
                            }
                          }}
                        >
                          <FiPercent size={14} /> DESCUENTOS Y CUPONES
                          {discountAmount > 0 && (
                            <span className="pos-general-discount-amount">-{money(discountAmount)}</span>
                          )}
                          <span className="pos-general-discount-chevron">
                            {discountsExpanded ? '▲' : '▼'}
                          </span>
                        </div>
                        {discountsExpanded && (
                          <div className="water-route-pos__discount-content">
                            {discountError && <p className="water-route-pos__discount-error">{discountError}</p>}
                            <div className="water-route-pos__discount-options">
                              {availableDiscounts
                                .filter(discount => discount.type !== 'coupon' && isDiscountApplicable(discount))
                                .map(discount => {
                                  const selected = appliedDiscount?.id === discount.id;
                                  const label = discount.type === 'percentage' || discount.type === 'bulk'
                                    ? `${discount.value}%`
                                    : discount.type === 'fixed'
                                      ? money(discount.value)
                                      : 'Compra X, lleva Y';
                                  return (
                                    <button
                                      type="button"
                                      key={discount.id}
                                      className={`water-route-pos__discount-option${selected ? ' is-selected' : ''}`}
                                      aria-pressed={selected}
                                      onClick={() => setAppliedDiscount(selected ? null : discount)}
                                    >
                                      <strong>{label}</strong>
                                      <span>{discount.name}</span>
                                    </button>
                                  );
                                })}
                              {availableDiscounts.filter(discount =>
                                discount.type !== 'coupon' && isDiscountApplicable(discount)
                              ).length === 0 && (
                                <span className="water-route-pos__discount-empty">
                                  No hay descuentos disponibles para los productos de esta ruta.
                                </span>
                              )}
                            </div>
                            {appliedDiscount && (
                              <div className="water-route-pos__discount-applied">
                                <span>
                                  {appliedDiscount.name}: -{money(
                                    discountEntries.find(entry => entry.discount.id === appliedDiscount.id)?.amount || 0
                                  )}
                                </span>
                                <button type="button" onClick={() => setAppliedDiscount(null)}>Quitar</button>
                              </div>
                            )}
                            <div className="water-route-pos__coupon">
                              {appliedCoupon ? (
                                <div className="water-route-pos__discount-applied">
                                  <span>
                                    {appliedCoupon.discount.name}: -{money(
                                      discountEntries.find(entry => entry.discount.id === appliedCoupon.discount.id)?.amount || 0
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAppliedCoupon(null);
                                      setCouponCode('');
                                      setCouponError('');
                                    }}
                                  >
                                    Quitar
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <Input
                                    value={couponCode}
                                    onChange={value => {
                                      setCouponCode(value.toUpperCase());
                                      setCouponError('');
                                    }}
                                    onEnter={applyCoupon}
                                    placeholder="Código de cupón"
                                    aria-label="Código de cupón"
                                    className="rcp-input rcp-input-flex"
                                    size="sm"
                                  />
                                  <IconTextButton
                                    variant="success"
                                    size="sm"
                                    icon={<FiTag size={14} />}
                                    onClick={applyCoupon}
                                  >
                                    Aplicar
                                  </IconTextButton>
                                </>
                              )}
                              {couponError && (
                                <span className="water-route-pos__discount-error">{couponError}</span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="retail-cart-items pos-general-cart-items water-route-pos__products">
                    <div className="retornables-table-wrap">
                      <table className="retornables-table">
                        <thead>
                          <tr>
                            <th>Producto</th>
                            <th>Cantidad</th>
                            <th>Precio unitario</th>
                            <th>Subtotal</th>
                            <th>IVA</th>
                            <th>Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(checkout.items || []).map((item, index) => (
                            <tr key={`${item.product_id}-${item.unit_price}-${index}`}>
                              <td><strong>{item.product_name}</strong></td>
                              <td>{Number(item.quantity) || 0}</td>
                              <td>{money(item.unit_price)}</td>
                              <td>{money(item.subtotal)}</td>
                              <td>{money(item.tax_amount)}</td>
                              <td>{money(item.total)}</td>
                            </tr>
                          ))}
                          {(checkout.items || []).length === 0 && (
                            <tr><td colSpan="6">Esta ruta no tiene productos pendientes de cobro.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {alreadyCollected ? (
                  <div className="water-route-pos__paid" role="status">
                    <CheckCircle2 size={20} />
                    <span>
                      {saleIsPending ? 'Cuenta por cobrar registrada' : 'Ruta cobrada'} por {money(checkout.sale.total)}.
                    </span>
                    {invoicePending && (
                      <IconTextButton
                        variant="blue"
                        disabled={saving}
                        icon={<FileText size={15} />}
                        onClick={retryInvoice}
                      >
                        Reintentar factura
                      </IconTextButton>
                    )}
                  </div>
                ) : (
                  <div className="rcp-bottom-section pos-general-bottom-section">
                    <div className="rcp-totals">
                      <div className="rcp-total-row">
                        <span>Subtotal</span><span>{money(subtotal)}</span>
                      </div>
                      {discountAmount > 0 && (
                        <div className="rcp-total-row rcp-discount">
                          <span>Descuento</span><span>-{money(discountAmount)}</span>
                        </div>
                      )}
                      <div className="rcp-total-row">
                        <span>IVA</span><span>{money(discountedTax)}</span>
                      </div>
                      <div className="rcp-total-grand">
                        <span>Total</span><span>{money(total)}</span>
                      </div>
                    </div>

                    <div className={`rcp-payment${saleMode === 'normal' ? ' water-route-pos__payment-layout' : ''}${saleMode === 'normal' && paymentMethod === 'cash' ? ' water-route-pos__cash-payment' : ''}`}>
                      {saleMode === 'credit' ? (
                        <CreditPayment
                          totalOrdenConDescuento={total}
                          printLoading={saving}
                          onPagarParcial={(paidAmount, method, reference, dueDate, paymentTermDays) => collect({
                            paidAmount,
                            method,
                            reference,
                            dueDate,
                            paymentTermDays
                          })}
                          onPagarCredito={(dueDate, paymentTermDays) => collect({
                            paidAmount: 0,
                            method: null,
                            reference: null,
                            dueDate,
                            paymentTermDays
                          })}
                          onCancelar={() => setSaleMode('normal')}
                          fmt={money}
                          clienteCedula={billingDocument}
                          clienteNombre={billingName}
                          enableDueDate
                          compact
                        />
                      ) : (
                        <>
                          <div className="rcp-methods" role="group" aria-label="Forma de pago">
                            <IconTextButton
                              variant="secondary"
                              outline
                              className={`rcp-method-btn${paymentMethod === 'cash' ? ' active' : ''}`}
                              aria-pressed={paymentMethod === 'cash'}
                              onClick={() => setPaymentMethod('cash')}
                            >
                              Efectivo
                            </IconTextButton>
                            <IconTextButton
                              variant="secondary"
                              outline
                              className={`rcp-method-btn${paymentMethod === 'card' ? ' active' : ''}`}
                              aria-pressed={paymentMethod === 'card'}
                              icon={<FiCreditCard />}
                              onClick={() => setPaymentMethod('card')}
                            >
                              Tarjeta
                            </IconTextButton>
                            <IconTextButton
                              variant="secondary"
                              outline
                              className={`rcp-method-btn${paymentMethod === 'transfer' ? ' active' : ''}`}
                              aria-pressed={paymentMethod === 'transfer'}
                              icon={<FaMoneyBillTransfer />}
                              onClick={() => setPaymentMethod('transfer')}
                            >
                              Transferencia
                            </IconTextButton>
                            <IconTextButton
                              variant="secondary"
                              outline
                              className={`rcp-method-btn${paymentMethod === 'mixed' ? ' active' : ''}`}
                              aria-pressed={paymentMethod === 'mixed'}
                              onClick={() => setPaymentMethod('mixed')}
                            >
                              Mixto
                            </IconTextButton>
                          </div>

                          {paymentMethod === 'cash' && (
                            <div className="rcp-cash-actions-row">
                              <div className="rcp-cash-field">
                                <label htmlFor="water-route-cash-received">Recibido</label>
                                <Input
                                  id="water-route-cash-received"
                                  type="money"
                                  inputMode="numeric"
                                  value={cashReceived}
                                  onChange={value => setCashReceived(formatCentsInput(value))}
                                  size="sm"
                                />
                              </div>
                              <div className="rcp-cash-cambio">
                                <label>Cambio</label>
                                <strong>{money(cashChange)}</strong>
                              </div>
                            </div>
                          )}

                          {paymentMethod === 'mixed' && (
                            <div className={`water-route-pos__mixed${mixedHasReference ? ' has-reference' : ''}`}>
                              {['cash', 'card', 'transfer'].map(method => (
                                <label key={method}>
                                  <span>
                                    {method === 'cash' ? 'Efectivo' : method === 'card' ? 'Tarjeta' : 'Transferencia'}
                                  </span>
                                  <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={mixedPayments[method]}
                                    onChange={value => setMixedPayments(current => ({
                                      ...current,
                                      [method]: value
                                    }))}
                                    size="sm"
                                  />
                                </label>
                              ))}
                              {mixedHasReference && (
                                <label>
                                  <span>Referencia</span>
                                  <Input
                                    id="water-route-payment-reference"
                                    value={paymentReference}
                                    onChange={setPaymentReference}
                                    placeholder="Referencia de tarjeta o transferencia"
                                    size="sm"
                                  />
                                </label>
                              )}
                              <div className="water-route-pos__mixed-total">
                                <span>Recibido</span>
                                <strong>{money(paymentTotal)}</strong>
                              </div>
                            </div>
                          )}

                          {paymentMethod !== 'cash' && paymentMethod !== 'mixed' && (
                            <div className="rcp-cash-field water-route-pos__reference">
                              <label htmlFor="water-route-payment-reference">Referencia</label>
                              <Input
                                id="water-route-payment-reference"
                                value={paymentReference}
                                onChange={setPaymentReference}
                                placeholder="Ingrese la referencia"
                                size="sm"
                              />
                            </div>
                          )}
                          <ButtonGroup>
                            <IconTextButton
                              variant="success"
                              disabled={saving || total <= 0 || !paymentIsValid}
                              icon={<FiCheck size={16} />}
                              onClick={() => collect()}
                            >
                              {saving ? 'Procesando...' : `Cobrar ${money(total)}`}
                            </IconTextButton>
                            <IconTextButton
                              variant=""
                              disabled={saving}
                              icon={<FiX size={15} />}
                              onClick={() => navigate('/app/activos_retornables/activos_retornables.rutas')}
                            >
                              Cancelar
                            </IconTextButton>
                          </ButtonGroup>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
      <PrintModal
        isOpen={canPrint && showPrintModal}
        onPrint={handlePrintDecision}
        onClose={() => handlePrintDecision(false)}
      />
    </PageTemplate>
  );
}
