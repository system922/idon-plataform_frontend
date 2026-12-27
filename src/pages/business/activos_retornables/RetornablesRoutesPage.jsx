import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  FileText,
  PackagePlus,
  Pencil,
  Route,
  Truck,
  X
} from 'lucide-react';
import { FiLock, FiUnlock } from 'react-icons/fi';
import PageTemplate from '../../../components/PageTemplate';
import { useSession } from '../../../context/SessionContext';
import Modal from '../../../components/General/Modal';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import CustomCombobox from '../../../components/General/CustomCombobox';
import SearchInput from '../../../components/General/SearchInput';
import BranchFilter from '../../../components/General/BranchFilter';
import Table from '../../../components/General/Table';
import ReportPdfButton from '../../../components/ReportPdfGenerator';
import ReportExcelButton from '../../../components/ReportExcelGenerator';
import { useAlert } from '../../../components/ConfirmContext';
import { fetchWithAuth } from '../../../config/api';
import { formatCentsInput } from '../../../utils/amountInput';
import '../../../styles/General/Components/FilterToolbarLabels.css';
import RetornablesDateRangeModal from './RetornablesDateRangeModal';
import {
  RetornablesSkeletonRouteForm,
  RetornablesSkeletonTable
} from './RetornablesLoadingSkeleton';
import './RetornablesPages.css';

const EMPTY_SETTLEMENT = {
  quantityReturned: '',
  quantitySold: '',
  quantityLoaned: '',
  quantityLost: '',
  quantityBroken: '',
  quantityDecommissioned: '',
  lostReason: '',
  brokenReason: '',
  decommissionedReason: '',
  observation: ''
};

const DELIVERY_TYPE_LABELS = {
  full: 'Entrega completa',
  refill: 'Recarga con retorno de envase',
  return: 'Devolución de envases'
};

const readRows = data => Array.isArray(data) ? data : data?.data ?? [];
const liquidReturnKey = item => `${item.containerId}:${item.productId}`;
const money = value => new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD'
}).format(Number(value) || 0);
const formatUnitPriceInput = value => {
  if (value == null || value === '') return '';
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue.toFixed(2) : '';
};
const dateTime = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('es-EC');
};
const PAYMENT_METHOD_LABELS = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
  mixed: 'Mixto'
};
const ROUTE_DATE_OPTIONS = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'day', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Este trimestre' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' }
];
const ROUTE_STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'open', label: 'Abierta' },
  { value: 'settled', label: 'Liquidada' },
  { value: 'charged', label: 'Cobrada' },
  { value: 'cancelled', label: 'Cancelada' }
];
const SPANISH_MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];
const fmtCurrency = value => `$${(Number(value) || 0).toFixed(2)}`;
const toBusinessDateKey = date => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  const day = parts.find(part => part.type === 'day')?.value;
  return `${year}-${month}-${day}`;
};
const toDateKey = date => date.toISOString().slice(0, 10);
const getRouteDateKey = route => {
  const routeDate = String(route.route_date || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(routeDate)) return routeDate;
  if (!route.opened_at) return '';
  const openedAt = new Date(route.opened_at);
  return Number.isNaN(openedAt.getTime()) ? '' : toBusinessDateKey(openedAt);
};
const formatRouteDate = value => {
  if (!value) return '—';
  const date = String(value).slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
};
const SPANISH_SHORT_MONTHS = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
];
const SPANISH_SHORT_DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const formatDateSpanish = value => {
  if (!value) return '';
  const dateValue = String(value);
  const dateOnly = /^(\d{4}-\d{2}-\d{2})/.exec(dateValue);
  const date = new Date(dateOnly ? `${dateOnly[1]}T00:00:00` : dateValue);
  if (Number.isNaN(date.getTime())) return dateValue;
  const day = String(date.getDate()).padStart(2, '0');
  return `${SPANISH_SHORT_DAYS[date.getDay()]}, ${day} ${SPANISH_SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};
const formatDateTime = value => {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return formatRouteDate(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};
const getRouteStatusLabel = route => {
  if (route.status === 'cancelled') return 'Cancelada';
  if (route.has_sale || route.status === 'closed' || route.status === 'charged') return 'Cobrada';
  if (route.status === 'settled') return 'Liquidada';
  return 'Abierta';
};

const routeSummaryColumns = [
  { label: 'Fecha', key: 'date', align: 'center', width: 16, formatter: formatDateSpanish },
  { label: 'Distribuidor', key: 'distributor_name', align: 'left', width: 24 },
  { label: 'Sucursal / Bodega', key: 'branch_name', align: 'left', width: 18 },
  { label: 'Estado', key: 'status', align: 'center', width: 12 },
  { label: 'Apertura', key: 'opened_at', align: 'center', width: 18, formatter: formatDateTime },
  { label: 'Liquidación', key: 'settled_at', align: 'center', width: 18, formatter: formatDateTime },
  { label: 'Entregas', key: 'deliveries_count', align: 'right', width: 10, numFmt: '#,##0', total: true },
  { label: 'Envases enviados', key: 'sent_containers', align: 'right', width: 14, numFmt: '#,##0', total: true },
  { label: 'Envases devueltos', key: 'returned_containers', align: 'right', width: 14, numFmt: '#,##0', total: true },
  { label: 'Total líquido ($)', key: 'total_liquid', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  { label: 'Total facturado ($)', key: 'total_billed', align: 'right', width: 16, numFmt: '"$"#,##0.00', total: true },
];
const routeDetailSummaryColumns = [
  { label: 'Fecha', key: 'date', align: 'center', width: 16, formatter: formatDateSpanish },
  { label: 'Distribuidor', key: 'distributor_name', align: 'left', width: 24 },
  { label: 'Sucursal / Bodega', key: 'branch_name', align: 'left', width: 18 },
  { label: 'Estado', key: 'status', align: 'center', width: 12 },
  { label: 'Apertura', key: 'opened_at', align: 'center', width: 18, formatter: formatDateTime },
  { label: 'Liquidación', key: 'settled_at', align: 'center', width: 18, formatter: formatDateTime },
];
const deliveriesColumns = [
  { label: 'N°', key: 'index', align: 'center', width: 6 },
  { label: 'Tipo', key: 'delivery_type', align: 'left', width: 16 },
  { label: 'Fecha/Hora', key: 'delivered_at', align: 'center', width: 18, formatter: formatDateTime },
  { label: 'Bodega', key: 'warehouse_name', align: 'left', width: 16 },
  { label: 'Producto líquido', key: 'liquid_product_name', align: 'left', width: 22 },
  { label: 'Envase', key: 'container_name', align: 'left', width: 18 },
  { label: 'Líquido entregado', key: 'liquid_quantity', align: 'right', width: 12, numFmt: '#,##0', total: true },
  { label: 'Por cobrar', key: 'liquid_to_charge', align: 'right', width: 12, numFmt: '#,##0', total: true },
  { label: 'Envases entregados', key: 'containers_delivered', align: 'right', width: 14, numFmt: '#,##0', total: true },
  { label: 'Precio unitario', key: 'unit_price', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'Total', key: 'total', align: 'right', width: 12, numFmt: '"$"#,##0.00', total: true },
];
const liquidationColumns = [
  { label: 'Envase', key: 'container_name', align: 'left', width: 24 },
  { label: 'Enviados', key: 'sent', align: 'right', width: 10, numFmt: '#,##0', total: true },
  { label: 'Devueltos', key: 'returned', align: 'right', width: 10, numFmt: '#,##0', total: true },
  { label: 'Vendidos', key: 'sold', align: 'right', width: 10, numFmt: '#,##0', total: true },
  { label: 'Prestados', key: 'loaned', align: 'right', width: 10, numFmt: '#,##0', total: true },
  { label: 'Perdidos', key: 'lost', align: 'right', width: 10, numFmt: '#,##0', total: true },
  { label: 'Rotos', key: 'broken', align: 'right', width: 10, numFmt: '#,##0', total: true },
  { label: 'Baja', key: 'discarded', align: 'right', width: 10, numFmt: '#,##0', total: true },
];
const liquidSummaryColumns = [
  { label: 'Concepto', key: 'concept', align: 'left', width: 40 },
  { label: 'Unidades', key: 'units', align: 'right', width: 14, numFmt: '#,##0' },
];
const posPaymentColumns = [
  { label: 'Orden POS', key: 'order_number', align: 'left', width: 18 },
  { label: 'Estado', key: 'status', align: 'center', width: 14 },
  { label: 'Fecha', key: 'date', align: 'center', width: 18, formatter: formatDateTime },
  { label: 'Subtotal', key: 'subtotal', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'Descuento', key: 'discount', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'IVA', key: 'iva', align: 'right', width: 10, numFmt: '"$"#,##0.00' },
  { label: 'Total', key: 'total', align: 'right', width: 12, numFmt: '"$"#,##0.00', total: true },
];
const posItemsColumns = [
  { label: 'Producto', key: 'product_name', align: 'left', width: 28 },
  { label: 'Cantidad', key: 'quantity', align: 'right', width: 10, numFmt: '#,##0' },
  { label: 'Precio', key: 'price', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'IVA', key: 'iva', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'Total', key: 'total', align: 'right', width: 12, numFmt: '"$"#,##0.00', total: true },
];
const posPaymentsListColumns = [
  { label: 'Método', key: 'method', align: 'left', width: 18 },
  { label: 'Monto', key: 'amount', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
  { label: 'Estado', key: 'status', align: 'center', width: 14 },
];
const invoiceSummaryColumns = [
  { label: 'Número', key: 'invoice_number', align: 'left', width: 18 },
  { label: 'Estado SRI', key: 'sri_status', align: 'center', width: 14 },
  { label: 'Cliente', key: 'client_name', align: 'left', width: 24 },
  { label: 'Identificación', key: 'client_id', align: 'left', width: 14 },
  { label: 'Emisión', key: 'issued_at', align: 'center', width: 18, formatter: formatDateTime },
  { label: 'Autorización', key: 'authorization', align: 'left', width: 24 },
  { label: 'Subtotal', key: 'subtotal', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'Descuento', key: 'discount', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'IVA', key: 'iva', align: 'right', width: 10, numFmt: '"$"#,##0.00' },
  { label: 'Total', key: 'total', align: 'right', width: 12, numFmt: '"$"#,##0.00', total: true },
  { label: 'Clave de acceso', key: 'access_key', align: 'left', width: 32 },
];
const invoiceItemsColumns = [
  { label: 'Detalle', key: 'description', align: 'left', width: 30 },
  { label: 'Cantidad', key: 'quantity', align: 'right', width: 10, numFmt: '#,##0' },
  { label: 'Precio', key: 'price', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'Subtotal', key: 'subtotal', align: 'right', width: 12, numFmt: '"$"#,##0.00' },
  { label: 'IVA', key: 'iva', align: 'right', width: 10, numFmt: '"$"#,##0.00' },
  { label: 'Total', key: 'total', align: 'right', width: 12, numFmt: '"$"#,##0.00', total: true },
];

const buildRouteDeliveriesSections = groups => groups.flatMap(group => group.deliveries);
const buildRouteLiquidationSections = groups => groups.flatMap(group => group.liquidation);
const buildRoutePosSections = groups => groups.flatMap(group => group.pos);
const buildRouteInvoiceSections = groups => groups.flatMap(group => group.invoices);

const mapRouteDeliveryRows = details => {
  let index = 0;
  return (details.deliveries || []).flatMap(delivery => {
    const items = delivery.items?.length ? delivery.items : [{}];
    return items.map(item => {
      index += 1;
      return {
        index,
        delivery_type: DELIVERY_TYPE_LABELS[delivery.deliveryType] || delivery.deliveryType || '',
        delivered_at: delivery.createdAt || '',
        warehouse_name: delivery.warehouseName || '',
        liquid_product_name: item.productName || '',
        container_name: item.containerName || '',
        liquid_quantity: Number(item.liquidQuantity) || 0,
        liquid_to_charge: Number(item.liquidQuantityToCollect) || 0,
        containers_delivered: Number(item.containerIssued) || 0,
        unit_price: Number(item.unitPrice) || 0,
        total: Number(item.lineTotal) || 0,
      };
    });
  });
};

const mapRouteContainerRows = details => {
  const containers = details.containers?.length
    ? details.containers
    : details.route?.items || [];
  return containers.map(item => ({
    container_name: item.containerName || '',
    sent: Number(item.quantitySent) || 0,
    returned: Number(item.quantityReturned) || 0,
    sold: Number(item.quantitySold) || 0,
    loaned: Number(item.quantityLoaned) || 0,
    lost: Number(item.quantityLost) || 0,
    broken: Number(item.quantityBroken) || 0,
    discarded: Number(item.quantityDecommissioned) || 0,
  }));
};

const getRouteLiquidTotals = details => (details.deliveries || [])
  .flatMap(delivery => delivery.items || [])
  .reduce((totals, item) => ({
    delivered: totals.delivered + (Number(item.liquidQuantity) || 0),
    returned: totals.returned + (Number(item.liquidQuantityReturned) || 0),
    chargeable: totals.chargeable + (Number(item.liquidQuantityToCollect) || 0),
  }), { delivered: 0, returned: 0, chargeable: 0 });

const buildRouteSections = (details, branchName) => {
  const route = details.route || {};
  const distributor = route.customer_name || '';
  const date = route.route_date || '';
  const routeBranchName = branchName || route.branch_name || route.branchName || route.branch?.name || '';
  const routeTitle = `${formatDateSpanish(date)} · ${distributor}${routeBranchName ? ` · ${routeBranchName}` : ''}`;
  const liquidTotals = getRouteLiquidTotals(details);
  const containerRows = mapRouteContainerRows(details);
  const deliveryRows = mapRouteDeliveryRows(details);
  const charge = details.charge;
  const invoice = details.invoice;
  if (!deliveryRows.length) {
    deliveryRows.push({
      index: '',
      delivery_type: 'Sin entregas registradas',
      delivered_at: '',
      warehouse_name: '',
      liquid_product_name: '',
      container_name: '',
      liquid_quantity: '',
      liquid_to_charge: '',
      containers_delivered: '',
      unit_price: '',
      total: '',
    });
  }
  if (!containerRows.length) {
    containerRows.push({
      container_name: 'Sin liquidación registrada',
      sent: '',
      returned: '',
      sold: '',
      loaned: '',
      lost: '',
      broken: '',
      discarded: '',
    });
  }
  const sections = [
    {
      title: `RUTA ${routeTitle}`,
      columns: routeDetailSummaryColumns,
      rows: [{
        date,
        distributor_name: distributor,
        branch_name: routeBranchName,
        status: getRouteStatusLabel(route),
        opened_at: route.opened_at || '',
        settled_at: route.settled_at || '',
      }],
      showTotals: false,
    },
    {
      title: `RUTA ${routeTitle}`,
      columns: deliveriesColumns,
      rows: deliveryRows,
      showTotals: true,
    },
    {
      title: `LIQUIDACIÓN · ${formatDateSpanish(date)} · ${distributor}`,
      columns: liquidationColumns,
      rows: containerRows,
      showTotals: true,
    },
    {
      title: `LIQUIDACIÓN · ${formatDateSpanish(date)} · ${distributor} · LÍQUIDO`,
      columns: liquidSummaryColumns,
      rows: [
        { concept: 'Líquido entregado', units: liquidTotals.delivered },
        { concept: 'Líquido devuelto lleno no vendido', units: liquidTotals.returned },
        { concept: 'Líquido vendido / por cobrar', units: liquidTotals.chargeable },
      ],
      showTotals: false,
    },
    {
      title: `COBRO EN POS · ${formatDateSpanish(date)} · ${distributor}`,
      columns: posPaymentColumns,
      rows: [{
        order_number: charge?.orderNumber || '',
        status: charge?.saleStatus || charge?.orderStatus || (charge ? '' : 'Sin cobro registrado'),
        date: charge?.orderCreatedAt || charge?.saleCreatedAt || '',
        subtotal: charge ? Number(charge.subtotal) || 0 : '',
        discount: charge ? Number(charge.discountAmount) || 0 : '',
        iva: charge ? Number(charge.taxAmount) || 0 : '',
        total: charge ? Number(charge.total ?? charge.saleTotal) || 0 : '',
      }],
      showTotals: false,
    },
  ];

  if (charge?.items?.length) {
    sections.push({
      title: `ITEMS POS · ${formatDateSpanish(date)} · ${distributor}`,
      columns: posItemsColumns,
      rows: charge.items.map(item => ({
        product_name: item.productName || item.code || '',
        quantity: Number(item.quantity) || 0,
        price: Number(item.unitPrice) || 0,
        iva: Number(item.taxAmount) || 0,
        total: Number(item.lineTotal) || 0,
      })),
      showTotals: true,
    });
  }
  if (charge?.payments?.length) {
    sections.push({
      title: `PAGOS POS · ${formatDateSpanish(date)} · ${distributor}`,
      columns: posPaymentsListColumns,
      rows: charge.payments.map(payment => ({
        method: PAYMENT_METHOD_LABELS[payment.method] || payment.method || '',
        amount: Number(payment.amount) || 0,
        status: payment.status || '',
      })),
      showTotals: true,
    });
  }
  if (charge?.discounts?.length) {
    sections.push({
      title: `DESCUENTOS POS · ${formatDateSpanish(date)} · ${distributor}`,
      columns: [
        { label: 'Descuento', key: 'name', align: 'left', width: 24 },
        { label: 'Código', key: 'code', align: 'left', width: 18 },
        { label: 'Tipo', key: 'type', align: 'center', width: 14 },
        { label: 'Monto', key: 'amount', align: 'right', width: 14, numFmt: '"$"#,##0.00', total: true },
      ],
      rows: charge.discounts.map(discount => ({
        name: discount.name || '',
        code: discount.code || '',
        type: discount.type || '',
        amount: Number(discount.amount) || 0,
      })),
      showTotals: true,
    });
  }

  sections.push({
    title: `FACTURA ELECTRÓNICA · ${formatDateSpanish(date)} · ${distributor}`,
    columns: invoiceSummaryColumns,
    rows: [{
      invoice_number: invoice?.invoiceNumber || '',
      sri_status: invoice?.status || (invoice ? '' : 'Sin factura emitida'),
      client_name: invoice?.customerName || '',
      client_id: invoice?.customerDocument || '',
      issued_at: invoice?.emissionDate || '',
      authorization: invoice?.authorizationNumber || '',
      subtotal: invoice ? Number(invoice.subtotal) || 0 : '',
      discount: invoice ? Number(invoice.discountAmount) || 0 : '',
      iva: invoice ? Number(invoice.taxAmount) || 0 : '',
      total: invoice ? Number(invoice.total) || 0 : '',
      access_key: invoice?.accessKey || '',
    }],
    showTotals: false,
  });
  if (Array.isArray(invoice?.items) && invoice.items.length) {
    sections.push({
      title: `DETALLE FACTURA · ${formatDateSpanish(date)} · ${distributor}`,
      columns: invoiceItemsColumns,
      rows: invoice.items.map(item => {
        const quantity = Number(item.qty ?? item.quantity) || 0;
        const price = Number(item.unit_price ?? item.unitPrice ?? item.price) || 0;
        const subtotal = Number(item.subtotal) || 0;
        const iva = Number(item.iva_amount ?? item.taxAmount ?? item.iva) || 0;
        const total = item.total ?? item.line_total ?? item.lineTotal;
        return {
          description: item.description || item.productName || item.code || '',
          quantity,
          price,
          subtotal,
          iva,
          total: total == null ? subtotal + iva : Number(total) || 0,
        };
      }),
      showTotals: true,
    });
  }

  return sections;
};

function getDateRangeFromPeriod(period, customStartDate, customEndDate) {
  if (period === 'custom') {
    return { from: customStartDate || null, to: customEndDate || null };
  }
  if (period === 'all') return { from: null, to: null };

  const [year, month, day] = toBusinessDateKey(new Date()).split('-').map(Number);
  const from = new Date(Date.UTC(year, month - 1, day));
  const to = new Date(from);

  if (period === 'week') {
    const weekday = from.getUTCDay();
    from.setUTCDate(from.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
    to.setTime(from.getTime());
    to.setUTCDate(from.getUTCDate() + 6);
  } else if (period === 'month') {
    from.setUTCDate(1);
    to.setUTCMonth(to.getUTCMonth() + 1, 0);
  } else if (period === 'quarter') {
    from.setUTCMonth(Math.floor((month - 1) / 3) * 3, 1);
    to.setUTCMonth(from.getUTCMonth() + 3, 0);
  } else if (period === 'year') {
    from.setUTCMonth(0, 1);
    to.setUTCMonth(11, 31);
  }

  return { from: toDateKey(from), to: toDateKey(to) };
}

export default function RetornablesRoutesPage() {
  const navigate = useNavigate();
  const { user, branches = [], activeBranchId } = useSession();
  const alert = useAlert();
  const deliveryKey = useRef(null);
  const settingsInitialized = useRef(false);
  const routeDetailsContentRef = useRef(null);
  const routeReportDetailsCache = useRef(new Map());
  const [routes, setRoutes] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [containers, setContainers] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [returnWarehouseId, setReturnWarehouseId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [containerId, setContainerId] = useState('');
  const [productId, setProductId] = useState('');
  const [defaultContainerId, setDefaultContainerId] = useState('');
  const [isRouteFormLocked, setIsRouteFormLocked] = useState(true);
  const [mode, setMode] = useState('full');
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [settlementRoute, setSettlementRoute] = useState(null);
  const [deliveriesRoute, setDeliveriesRoute] = useState(null);
  const [editingDelivery, setEditingDelivery] = useState(null);
  const hasDeliveryEditChanges = editingDelivery && (
    Number(editingDelivery.quantity) !== Number(editingDelivery.initialQuantity) ||
    Number(editingDelivery.unitPrice) !== Number(editingDelivery.initialUnitPrice)
  );
  const [routeDetailsRoute, setRouteDetailsRoute] = useState(null);
  const [routeDeliveries, setRouteDeliveries] = useState([]);
  const [routeDetails, setRouteDetails] = useState(null);
  const [detailedRoutes, setDetailedRoutes] = useState([]);
  const [loadingDetailedRoutes, setLoadingDetailedRoutes] = useState(false);
  const [routeReportError, setRouteReportError] = useState('');
  const [routeSearch, setRouteSearch] = useState('');
  const [routeDateRange, setRouteDateRange] = useState('all');
  const [routeStatus, setRouteStatus] = useState('all');
  const [branchFilter, setBranchFilter] = useState(() =>
    String(activeBranchId || branches[0]?.id || '')
  );
  const [routeStartDate, setRouteStartDate] = useState('');
  const [routeEndDate, setRouteEndDate] = useState('');
  const [showRouteCustomDate, setShowRouteCustomDate] = useState(false);
  const [routeItemsPerPage, setRouteItemsPerPage] = useState(10);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);
  const [loadingRouteDetails, setLoadingRouteDetails] = useState(false);
  const [settlement, setSettlement] = useState({});
  const [liquidReturns, setLiquidReturns] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const settlementInFlightRef = useRef(false);

  useEffect(() => {
    if (!branchFilter && (activeBranchId || branches[0]?.id)) {
      setBranchFilter(String(activeBranchId || branches[0].id));
    }
  }, [activeBranchId, branches, branchFilter]);

  const setRouteDetailsSectionsOpen = open => {
    routeDetailsContentRef.current
      ?.querySelectorAll('.water-route-detail-accordion')
      .forEach(section => {
        section.open = open;
      });
  };

  const ensureActiveBranch = async () => {
    if (branchFilter && String(branchFilter) === String(activeBranchId)) return true;
    await alert.error('Para registrar o modificar una ruta, selecciona primero esa sucursal como sucursal activa.');
    return false;
  };

  const loadRoutesAndCatalogs = async () => {
    setLoading(true);
    setError('');
    routeReportDetailsCache.current.clear();
    try {
      const branchQuery = branchFilter
        ? `?branch_id=${encodeURIComponent(branchFilter)}`
        : '';
      const [routesResponse, optionsResponse, warehousesResponse] =
        await Promise.all([
          fetchWithAuth(`/water-distribution/routes${branchQuery}`),
          fetchWithAuth(`/water-distribution/route-options${branchQuery}`),
          fetchWithAuth(`/water-distribution/warehouses?scope=routes${branchFilter
            ? `&branch_id=${encodeURIComponent(branchFilter)}`
            : ''}`),
        ]);
      const [routesData, optionsData, warehousesData] = await Promise.all([
        routesResponse.json(),
        optionsResponse.json(),
        warehousesResponse.json(),
      ]);
      if (!routesResponse.ok) throw new Error(routesData.message || routesData.error || 'No se pudieron cargar las rutas');
      if (!optionsResponse.ok) throw new Error(optionsData.message || optionsData.error || 'No se pudieron cargar los distribuidores y productos');
      if (!warehousesResponse.ok) throw new Error(warehousesData.message || warehousesData.error || 'No se pudieron cargar las bodegas');

      const warehouseRows = readRows(warehousesData).filter(item =>
        item.active !== false && String(item.type || '').toUpperCase() === 'SUCURSAL'
      );
      const routeOptions = optionsData.data || {};
      const productRows = (Array.isArray(routeOptions.products) ? routeOptions.products : [])
        .filter(item => item.is_active !== false);
      const settings = routeOptions.settings || {};
      const defaultProduct = productRows.find(item =>
        String(item.id) === String(settings.default_product_id)
      );
      const waterProduct = defaultProduct || productRows.find(item => {
        const label = [item.name, item.product_name, item.description, item.sku, item.code]
          .filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        return label.includes('agua') &&
          !label.includes('envase') &&
          (label.includes('recarga') || label.includes('bidon') || label.includes('botellon'));
      });

      setRoutes(readRows(routesData));
      setCustomers((Array.isArray(routeOptions.customers) ? routeOptions.customers : [])
        .filter(customer => customer.is_active !== false));
      setWarehouses(warehouseRows);
      setProducts(productRows);
      setWarehouseId(current =>
        warehouseRows.some(warehouse => String(warehouse.id) === current)
          ? current
          : String(warehouseRows[0]?.id || '')
      );
      setReturnWarehouseId(current =>
        warehouseRows.some(warehouse => String(warehouse.id) === current)
          ? current
          : String(warehouseRows[0]?.id || '')
      );
      if (!settingsInitialized.current) {
        setProductId(String(waterProduct?.id || ''));
        setUnitPrice(formatUnitPriceInput(waterProduct?.selling_price));
        setDefaultContainerId(settings.default_container_id
          ? String(settings.default_container_id)
          : '');
        settingsInitialized.current = true;
      }
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  };

  const loadContainers = async selectedWarehouseId => {
    if (!selectedWarehouseId ||
        !warehouses.some(warehouse => String(warehouse.id) === String(selectedWarehouseId))) {
      setContainers([]);
      return;
    }
    try {
      const response = await fetchWithAuth(
        `/water-distribution/containers?warehouseId=${encodeURIComponent(selectedWarehouseId)}&branch_id=${encodeURIComponent(branchFilter)}`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo cargar el stock de la bodega');
      const availableContainers = readRows(data).filter(container => container.active !== false);
      setContainers(availableContainers);
      setContainerId(current => {
        if (current && availableContainers.some(container => String(container.id) === current)) {
          return current;
        }
        const defaultContainer = availableContainers.find(
          container => String(container.id) === defaultContainerId
        );
        return String((defaultContainer || availableContainers[0])?.id || '');
      });
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  useEffect(() => {
    loadRoutesAndCatalogs();
  }, [branchFilter]);

  useEffect(() => {
    loadContainers(warehouseId);
  }, [warehouseId, defaultContainerId, branchFilter, warehouses]);

  const selectedContainer = useMemo(
    () => containers.find(item => String(item.id) === String(containerId)),
    [containers, containerId]
  );
  const selectedProduct = useMemo(
    () => products.find(item => String(item.id) === String(productId)),
    [products, productId]
  );
  const needsLiquid = mode !== 'return';
  const canLockRouteForm = Boolean(
    warehouseId &&
    containerId &&
    (!needsLiquid || productId)
  );
  const distributorOptions = useMemo(
    () => customers.map(customer => ({
      value: String(customer.id),
      label: customer.name || '',
      searchText: customer.document_number || ''
    })),
    [customers]
  );
  const warehouseOptions = useMemo(
    () => warehouses.map(warehouse => ({
      value: String(warehouse.id),
      label: `${warehouse.name || ''} · ${warehouse.type || ''}`
    })),
    [warehouses]
  );
  const movementOptions = [
    { value: 'full', label: 'Entrega completa (envase + líquido)' },
    { value: 'refill', label: 'Recarga con retorno de envase' },
    { value: 'return', label: 'Devolución de envases' }
  ];
  const containerOptions = useMemo(
    () => containers.map(container => ({
      value: String(container.id),
      label: container.name || ''
    })),
    [containers]
  );
  const productOptions = useMemo(
    () => products.map(product => ({
      value: String(product.id),
      label: product.name || product.product_name || product.description || ''
    })),
    [products]
  );

  const clearDeliveryKey = () => {
    deliveryKey.current = null;
  };

  const openRouteDeliveries = async route => {
    setDeliveriesRoute(route);
    setEditingDelivery(null);
    setRouteDeliveries([]);
    setLoadingDeliveries(true);
    try {
      const response = await fetchWithAuth(
        `/water-distribution/routes/${encodeURIComponent(route.id)}/deliveries?branch_id=${encodeURIComponent(branchFilter)}`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudieron cargar las entregas');
      setRouteDeliveries(Array.isArray(data.data?.deliveries) ? data.data.deliveries : []);
      return true;
    } catch (loadError) {
      setDeliveriesRoute(null);
      await alert.error(loadError.message || 'No se pudieron cargar las entregas.');
      return false;
    } finally {
      setLoadingDeliveries(false);
    }
  };

  const startDeliveryEdit = async delivery => {
    if (delivery.items?.length !== 1) {
      await alert.error('Esta entrega no tiene un único detalle que se pueda editar.');
      return;
    }
    const item = delivery.items[0];
    const quantity = String(delivery.deliveryType === 'return'
      ? item.containerReturned
      : item.liquidQuantity);
    const unitPrice = formatUnitPriceInput(item.unitPrice);
    setEditingDelivery({
      deliveryId: delivery.id,
      quantity,
      unitPrice,
      initialQuantity: quantity,
      initialUnitPrice: unitPrice
    });
  };

  const submitDeliveryEdit = async event => {
    event.preventDefault();
    if (!deliveriesRoute || !editingDelivery) return;
    if (!await ensureActiveBranch()) return;

    const delivery = routeDeliveries.find(item => item.id === editingDelivery.deliveryId);
    const isContainerReturn = delivery?.deliveryType === 'return';
    const numericQuantity = Number(editingDelivery.quantity);
    const numericUnitPrice = Number(editingDelivery.unitPrice);
    if (!Number.isSafeInteger(numericQuantity) || numericQuantity <= 0 || numericQuantity > 9999 ||
        (!isContainerReturn && (!Number.isFinite(numericUnitPrice) || numericUnitPrice <= 0))) {
      await alert.error('Ingresa una cantidad entera entre 1 y 9999 y un precio válido.');
      return;
    }

    setSaving(true);
    try {
      const body = { quantity: numericQuantity };
      if (!isContainerReturn) body.unitPrice = numericUnitPrice;
      const response = await fetchWithAuth(
        `/water-distribution/routes/${encodeURIComponent(deliveriesRoute.id)}/deliveries/${encodeURIComponent(editingDelivery.deliveryId)}?branch_id=${encodeURIComponent(branchFilter)}`,
        {
          method: 'PUT',
          body: JSON.stringify(body)
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo editar la entrega');

      const routeAfterEdit = data.data?.reopened
        ? { ...deliveriesRoute, status: 'open', settled_at: null }
        : deliveriesRoute;
      setEditingDelivery(null);
      await loadRoutesAndCatalogs();
      const deliveriesReloaded = await openRouteDeliveries(routeAfterEdit);
      if (!deliveriesReloaded) return;
      setSaving(false);
      await alert.success(data.data?.reopened
        ? 'Entrega corregida. La ruta fue reabierta; vuelve a liquidarla antes de cobrar.'
        : 'Entrega corregida correctamente.');
    } catch (saveError) {
      await alert.error(saveError.message || 'No se pudo editar la entrega.');
    } finally {
      setSaving(false);
    }
  };

  const fetchRouteDetails = useCallback(async route => {
    const cacheKey = `${branchFilter}:${route.id}`;
    const cachedDetails = routeReportDetailsCache.current.get(cacheKey);
    if (cachedDetails) return cachedDetails;

    const isSettled = route.status === 'settled';
    const endpoint = isSettled ? 'details' : 'deliveries';
    const request = (async () => {
      const response = await fetchWithAuth(
        `/water-distribution/routes/${encodeURIComponent(route.id)}/${endpoint}?branch_id=${encodeURIComponent(branchFilter)}`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || 'No se pudo cargar el detalle de la ruta');
      }

      const detail = data.data || data;
      if (!detail || typeof detail !== 'object') {
        throw new Error('La respuesta del detalle de ruta no tiene un formato válido.');
      }
      const detailRoute = detail.route || {};
      return {
        ...detail,
        route: { ...route, ...detailRoute },
        deliveries: Array.isArray(detail.deliveries) ? detail.deliveries : [],
        containers: Array.isArray(detail.containers)
          ? detail.containers
          : (route.items || []),
        charge: detail.charge || null,
        invoice: detail.invoice || null,
        reportBranchId: branchFilter,
      };
    })();

    routeReportDetailsCache.current.set(cacheKey, request);
    try {
      return await request;
    } catch (loadError) {
      routeReportDetailsCache.current.delete(cacheKey);
      throw loadError;
    }
  }, [branchFilter]);

  const openRouteDetails = async route => {
    setRouteDetailsRoute(route);
    setRouteDetails(null);
    setLoadingRouteDetails(true);
    try {
      setRouteDetails(await fetchRouteDetails(route));
    } catch (loadError) {
      setRouteDetailsRoute(null);
      await alert.error(loadError.message || 'No se pudo cargar el detalle completo de la ruta.');
    } finally {
      setLoadingRouteDetails(false);
    }
  };

  const registerDelivery = async event => {
    event.preventDefault();
    if (!await ensureActiveBranch()) return;
    const numericQuantity = Number(quantity);
    const numericUnitPrice = Number(unitPrice);
    if (!customerId || !warehouseId || !containerId || !Number.isSafeInteger(numericQuantity) ||
        numericQuantity <= 0 || numericQuantity > 9999 || (needsLiquid && !productId) ||
        (needsLiquid && (!Number.isFinite(numericUnitPrice) || numericUnitPrice <= 0))) {
      await alert.error('Completa los datos, registra una cantidad entre 1 y 9999 y un precio válido.');
      return;
    }
    if (mode === 'full' && numericQuantity > Number(selectedContainer?.stock_quantity || 0)) {
      await alert.error('La cantidad supera el stock disponible del envase en la bodega.');
      return;
    }

    setSaving(true);
    deliveryKey.current ||= window.crypto?.randomUUID?.() ||
      `delivery-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    try {
      const response = await fetchWithAuth(
        `/water-distribution/routes?branch_id=${encodeURIComponent(branchFilter)}`,
        {
          method: 'POST',
          body: JSON.stringify({
            branch_id: branchFilter,
            customerId,
            warehouseId,
            containerId,
            productId: needsLiquid ? productId : null,
            ...(needsLiquid ? { unitPrice: numericUnitPrice } : {}),
            quantity: numericQuantity,
            mode,
            notes: notes.trim(),
            idempotencyKey: deliveryKey.current
          })
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo registrar la entrega');
      clearDeliveryKey();
      setCustomerId('');
      setQuantity('');
      setUnitPrice(formatUnitPriceInput(selectedProduct?.selling_price));
      setNotes('');
      setSaving(false);
      await alert.success(mode === 'return'
        ? 'Devolución registrada en la ruta diaria.'
        : `Entrega agregada a la ruta diaria. ${numericQuantity} unidad(es) de líquido por cobrar.`,
      'Entrega registrada');
      await Promise.all([loadRoutesAndCatalogs(), loadContainers(warehouseId)]);
    } catch (saveError) {
      await alert.error(saveError.message || 'No se pudo registrar la entrega.');
    } finally {
      setSaving(false);
    }
  };

  const openSettlement = route => {
    setSettlementRoute(route);
    setSettlement(Object.fromEntries(
      (route.items || []).map(item => [item.id, { ...EMPTY_SETTLEMENT }])
    ));
    setLiquidReturns(Object.fromEntries(
      (route.liquid_items || []).map(item => [liquidReturnKey(item), ''])
    ));
    setReturnWarehouseId(String(warehouses[0]?.id || ''));
  };

  const updateSettlement = (itemId, field, value) => {
    setSettlement(current => ({
      ...current,
      [itemId]: { ...current[itemId], [field]: value }
    }));
  };

  const updateLiquidReturn = (item, value) => {
    const key = liquidReturnKey(item);
    setLiquidReturns(current => ({ ...current, [key]: value }));
  };

  const submitSettlement = async () => {
    if (!settlementRoute) return;
    if (settlementInFlightRef.current) return;
    if (!await ensureActiveBranch()) return;
    const items = (settlementRoute.items || []).map(item => {
      const values = settlement[item.id] || EMPTY_SETTLEMENT;
      return {
        routeItemId: item.id,
        quantityReturned: Number(values.quantityReturned) || 0,
        quantitySold: Number(values.quantitySold) || 0,
        quantityLoaned: Number(values.quantityLoaned) || 0,
        quantityLost: Number(values.quantityLost) || 0,
        quantityBroken: Number(values.quantityBroken) || 0,
        quantityDecommissioned: Number(values.quantityDecommissioned) || 0,
        lostReason: values.lostReason.trim(),
        brokenReason: values.brokenReason.trim(),
        decommissionedReason: values.decommissionedReason.trim(),
        observation: values.observation.trim()
      };
    }).filter(item =>
      item.quantityReturned + item.quantitySold + item.quantityLoaned + item.quantityLost +
        item.quantityBroken + item.quantityDecommissioned > 0
    );
    const liquidReturnItems = (settlementRoute.liquid_items || []).map(item => {
      const value = liquidReturns[liquidReturnKey(item)];
      return {
        containerId: item.containerId,
        productId: item.productId,
        quantityLiquidReturned: value === null || value === undefined || value === ''
          ? 0
          : Number(value)
      };
    });

    for (const item of items) {
      const source = settlementRoute.items.find(routeItem => routeItem.id === item.routeItemId);
      const outstanding = Number(source.quantitySent) -
        Number(source.quantityReturned) - Number(source.quantitySold) -
        Number(source.quantityLoaned || 0) -
        Number(source.quantityLost) - Number(source.quantityBroken) -
        Number(source.quantityDecommissioned);
      const resolved = item.quantityReturned + item.quantitySold + item.quantityLost +
        item.quantityLoaned + item.quantityBroken + item.quantityDecommissioned;
      if (resolved > outstanding) {
        await alert.error(`La liquidación supera los ${outstanding} envases pendientes de ${source.containerName}.`);
        return;
      }
      if ((item.quantityLost > 0 && !item.lostReason) ||
          (item.quantityBroken > 0 && !item.brokenReason) ||
          (item.quantityDecommissioned > 0 && !item.decommissionedReason)) {
        await alert.error('Indica el motivo de cada envase perdido, roto o dado de baja.');
        return;
      }
    }
    for (const item of liquidReturnItems) {
      const source = settlementRoute.liquid_items.find(liquidItem =>
        String(liquidItem.containerId) === String(item.containerId) &&
        String(liquidItem.productId) === String(item.productId)
      );
      if (!Number.isSafeInteger(item.quantityLiquidReturned) ||
          item.quantityLiquidReturned < 0 ||
          item.quantityLiquidReturned > Number(source.quantityLiquidPending)) {
        await alert.error(
          `La cantidad de líquido devuelto supera las ${source.quantityLiquidPending} unidad(es) pendientes de ${source.productName}.`
        );
        return;
      }
      if (item.quantityLiquidReturned === 0) continue;
      const containerItem = settlementRoute.items.find(routeItem =>
        String(routeItem.containerId) === String(item.containerId)
      );
      if (containerItem) {
        const containerValues = settlement[containerItem.id] || EMPTY_SETTLEMENT;
        const returnedContainers = Number(containerItem.quantityReturned) +
          (Number(containerValues.quantityReturned) || 0);
        if (item.quantityLiquidReturned > returnedContainers) {
          await alert.error(
            `Registra también en "Devueltos" los ${item.quantityLiquidReturned} envase(s) que regresan llenos.`
          );
          return;
        }
      }
    }
    const requestedLiquidReturns = liquidReturnItems.filter(
      item => item.quantityLiquidReturned > 0
    );
    if (
      (items.some(item => item.quantityReturned > 0) || requestedLiquidReturns.length > 0) &&
      !returnWarehouseId
    ) {
      await alert.error('Selecciona la bodega que recibe los envases o el líquido devuelto.');
      return;
    }

    settlementInFlightRef.current = true;
    setSaving(true);
    try {
      const response = await fetchWithAuth(
        `/water-distribution/routes/${settlementRoute.id}/settle?branch_id=${encodeURIComponent(branchFilter)}`,
        {
          method: 'POST',
          body: JSON.stringify({
            items,
            liquidReturns: requestedLiquidReturns,
            returnWarehouseId: returnWarehouseId || null
          })
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'No se pudo liquidar la ruta');
      window.dispatchEvent(new Event('water-distribution:balances-updated'));
      const outstanding = Number(data.data?.outstandingContainers) || 0;
      const chargeableContainerCount = Number(data.data?.chargeableContainerQuantity) || 0;
      const liquidReturned = Number(data.data?.liquidReturned) || 0;
      setSaving(false);
      await alert.success(
        `Ruta liquidada. ${outstanding} envase(s) permanecen en custodia del distribuidor.` +
        (liquidReturned ? ` ${liquidReturned} unidad(es) de líquido lleno regresaron al stock y no se cobran.` : '') +
        (chargeableContainerCount
          ? ` ${chargeableContainerCount} envase(s) con cargo quedaron registrados para cobrarse juntos en POS.`
          : ''),
        'Ruta liquidada'
      );
      setSettlementRoute(null);
      await Promise.all([loadRoutesAndCatalogs(), loadContainers(warehouseId)]);
    } catch (settleError) {
      await alert.error(settleError.message || 'No se pudo liquidar la ruta.');
    } finally {
      settlementInFlightRef.current = false;
      setSaving(false);
    }
  };

  const detailDeliveries = routeDetails?.deliveries || [];
  const liquidSummary = detailDeliveries.reduce((summary, delivery) => {
    for (const item of delivery.items || []) {
      summary.sent += Number(item.liquidQuantity) || 0;
      summary.returned += Number(item.liquidQuantityReturned) || 0;
      summary.chargeable += Number(item.liquidQuantityToCollect) || 0;
    }
    return summary;
  }, { sent: 0, returned: 0, chargeable: 0 });
  const charge = routeDetails?.charge;
  const invoice = routeDetails?.invoice;
  const filteredRoutes = useMemo(() => {
    const searchTerm = routeSearch.trim().toLowerCase();
    const todayKey = toBusinessDateKey(new Date());
    const [year, month, day] = todayKey.split('-').map(Number);
    const today = new Date(Date.UTC(year, month - 1, day));
    let startDate = '';
    let endDate = '';

    if (routeDateRange === 'day') {
      startDate = todayKey;
      endDate = todayKey;
    } else if (routeDateRange === 'week') {
      const weekStart = new Date(today);
      const weekday = weekStart.getUTCDay();
      weekStart.setUTCDate(weekStart.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
      const weekEnd = new Date(weekStart);
      weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
      startDate = toDateKey(weekStart);
      endDate = toDateKey(weekEnd);
    } else if (routeDateRange === 'month') {
      startDate = toDateKey(new Date(Date.UTC(year, month - 1, 1)));
      endDate = toDateKey(new Date(Date.UTC(year, month, 0)));
    } else if (routeDateRange === 'quarter') {
      const quarterStartMonth = Math.floor((month - 1) / 3) * 3;
      startDate = toDateKey(new Date(Date.UTC(year, quarterStartMonth, 1)));
      endDate = toDateKey(new Date(Date.UTC(year, quarterStartMonth + 3, 0)));
    } else if (routeDateRange === 'year') {
      startDate = toDateKey(new Date(Date.UTC(year, 0, 1)));
      endDate = toDateKey(new Date(Date.UTC(year, 12, 0)));
    } else if (routeDateRange === 'custom') {
      startDate = routeStartDate;
      endDate = routeEndDate;
    }

    return routes.filter(route => {
      const routeDate = String(route.route_date || '').slice(0, 10);
      if (routeDateRange !== 'all') {
        if (!routeDate || (startDate && routeDate < startDate) || (endDate && routeDate > endDate)) {
          return false;
        }
      }

      if (searchTerm) {
        const distributorName = String(route.customer_name || '').toLowerCase();
        if (!distributorName.includes(searchTerm)) return false;
      }

      if (routeStatus === 'charged' && !route.has_sale) return false;
      if (routeStatus === 'settled' &&
          (route.status !== 'settled' || route.has_sale)) return false;
      if (routeStatus !== 'all' && routeStatus !== 'charged' &&
          routeStatus !== 'settled' && route.status !== routeStatus) return false;

      return true;
    });
  }, [routes, routeSearch, routeDateRange, routeStartDate, routeEndDate, routeStatus]);

  useEffect(() => {
    let isCurrent = true;
    setDetailedRoutes([]);
    setRouteReportError('');

    if (!filteredRoutes.length) {
      setLoadingDetailedRoutes(false);
      return () => {
        isCurrent = false;
      };
    }

    setLoadingDetailedRoutes(true);
    Promise.all(filteredRoutes.map(fetchRouteDetails))
      .then(results => {
        if (isCurrent) setDetailedRoutes(results);
      })
      .catch(loadError => {
        if (!isCurrent) return;
        setDetailedRoutes([]);
        setRouteReportError(loadError.message || 'No se pudo cargar el detalle completo para el reporte.');
      })
      .finally(() => {
        if (isCurrent) setLoadingDetailedRoutes(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [filteredRoutes, fetchRouteDetails]);

  const resolvedRange = useMemo(
    () => getDateRangeFromPeriod(routeDateRange, routeStartDate, routeEndDate),
    [routeDateRange, routeStartDate, routeEndDate]
  );
  const reportBranchName = useMemo(() => {
    const branch = branches.find(item => String(item.id) === String(branchFilter));
    return branch?.name || branch?.branch_name || branch?.label || '';
  }, [branches, branchFilter]);

  const periodSpanish = useMemo(() => {
    const { from, to } = resolvedRange;
    if (!from || !to) return 'Todas las fechas';

    const [fromYear, fromMonth] = from.split('-');
    const [toYear, toMonth] = to.split('-');
    if (fromYear === toYear && fromMonth === toMonth) {
      const monthName = SPANISH_MONTHS[Number(fromMonth) - 1];
      if (monthName) {
        return `${monthName.toLocaleLowerCase('es-EC')} ${fromYear} al ${formatRouteDate(to)}`;
      }
    }

    return `${formatRouteDate(from)} al ${formatRouteDate(to)}`;
  }, [resolvedRange]);

  const reportRoutes = useMemo(() => detailedRoutes
    .map(details => {
      const route = details.route || {};
      const containerRows = mapRouteContainerRows(details);
      const charge = details.charge;
      const invoice = details.invoice;
      const liquidTotal = route.liquid_total ?? route.total_liquid ?? route.total_liquid_amount ??
        mapRouteDeliveryRows(details).reduce((sum, delivery) => sum + delivery.total, 0);
      return {
        id: route.id,
        date: getRouteDateKey(route),
        distributor_name: route.customer_name || '—',
        branch_name: reportBranchName || route.branch_name || route.branchName || '',
        status: getRouteStatusLabel(route),
        opened_at: route.opened_at || '',
        settled_at: route.settled_at || '',
        deliveries_count: Number(route.delivery_count ?? details.deliveries?.length ?? 0),
        sent_containers: Number(route.quantity_sent ??
          containerRows.reduce((sum, item) => sum + item.sent, 0)),
        returned_containers: Number(route.quantity_returned ??
          containerRows.reduce((sum, item) => sum + item.returned, 0)),
        total_liquid: Number(liquidTotal) || 0,
        total_billed: Number(invoice?.total ?? route.total_billed) || 0,
        routeStatus: route.status,
        hasSale: Boolean(route.has_sale || charge),
      };
    })
    .sort((a, b) => (
      a.date.localeCompare(b.date)
      || a.distributor_name.localeCompare(b.distributor_name, 'es')
    )), [detailedRoutes, reportBranchName]);

  const totals = useMemo(() => ({
    totalRutas: reportRoutes.length,
    totalEntregas: reportRoutes.reduce((sum, route) => sum + route.deliveries_count, 0),
    totalEnviados: reportRoutes.reduce((sum, route) => sum + route.sent_containers, 0),
    totalDevueltos: reportRoutes.reduce((sum, route) => sum + route.returned_containers, 0),
    totalLiquido: reportRoutes.reduce((sum, route) => sum + route.total_liquid, 0),
    totalFacturado: reportRoutes.reduce((sum, route) => sum + route.total_billed, 0),
    rutasAbiertas: reportRoutes.filter(route => route.routeStatus === 'open').length,
    rutasCobradas: reportRoutes.filter(route =>
      route.hasSale || ['closed', 'charged'].includes(route.routeStatus)
    ).length,
  }), [reportRoutes]);

  const routeSectionsByRoute = useMemo(() => {
    const detailsByRouteId = new Map(detailedRoutes.map(details => [
      String(details.route?.id),
      details,
    ]));

    return reportRoutes.map(route => {
      const details = detailsByRouteId.get(String(route.id));
      const sections = buildRouteSections(details, reportBranchName);
      return {
        all: sections,
        deliveries: sections.filter(section => section.columns === deliveriesColumns),
        liquidation: sections.filter(section =>
          section.columns === liquidationColumns || section.columns === liquidSummaryColumns
        ),
        pos: details?.charge
          ? sections.filter(section => /^(COBRO EN POS|ITEMS POS|PAGOS POS|DESCUENTOS POS)/.test(section.title))
          : [],
        invoices: details?.invoice
          ? sections.filter(section => /^(FACTURA ELECTRÓNICA|DETALLE FACTURA)/.test(section.title))
          : [],
      };
    });
  }, [detailedRoutes, reportBranchName, reportRoutes]);

  const getFilename = useCallback(
    () => `rutas_y_entregas_${new Date().toISOString().slice(0, 10)}`,
    []
  );

  const excelConfig = useMemo(() => {
    const reportMatchesFilters = filteredRoutes.length === detailedRoutes.length &&
      filteredRoutes.every((route, index) =>
        String(route.id) === String(detailedRoutes[index]?.route?.id) &&
        detailedRoutes[index]?.reportBranchId === branchFilter
      );
    if (!filteredRoutes.length || loadingDetailedRoutes || routeReportError || !reportMatchesFilters) {
      return null;
    }

    const signatures = [
      { name: user?.firstName || user?.nombre || 'Usuario', role: 'Responsable del Reporte', date: new Date().toISOString() },
      { name: 'Gerencia', role: 'Aprobación', date: new Date().toISOString() },
    ];
    const period = periodSpanish ? `Período: ${periodSpanish}` : 'Todas las fechas';
    const extraSheets = [
      {
        name: 'Rutas',
        title: 'DETALLE DE ENTREGAS POR RUTA',
        subtitle: 'Entregas agrupadas por ruta',
        period,
        columns: deliveriesColumns,
        sections: buildRouteDeliveriesSections(routeSectionsByRoute),
        observations: [],
        signatures: [],
        skipIfEmpty: true,
      },
      {
        name: 'Liquidación',
        title: 'LIQUIDACIÓN DE ENVASES Y LÍQUIDO',
        subtitle: 'Liquidaciones agrupadas por ruta',
        period,
        columns: liquidationColumns,
        sections: buildRouteLiquidationSections(routeSectionsByRoute),
        observations: [],
        signatures: [],
        skipIfEmpty: true,
      },
      {
        name: 'Cobros POS',
        title: 'DETALLE DE COBROS POS',
        subtitle: 'Cobros agrupados por ruta',
        period,
        columns: posPaymentColumns,
        sections: buildRoutePosSections(routeSectionsByRoute),
        observations: [],
        signatures: [],
        skipIfEmpty: true,
      },
      {
        name: 'Facturas',
        title: 'FACTURAS ELECTRÓNICAS',
        subtitle: 'Facturas agrupadas por ruta',
        period,
        columns: invoiceSummaryColumns,
        sections: buildRouteInvoiceSections(routeSectionsByRoute),
        observations: [],
        signatures: [],
        skipIfEmpty: true,
      },
    ].filter(sheet => sheet.sections.length > 0);

    return {
      columns: routeSummaryColumns,
      title: 'RUTAS Y ENTREGAS',
      subtitle: 'Se acumulan entregas por distribuidor, sucursal y fecha local',
      period,
      filename: getFilename(),
      confidential: true,
      sheetName: 'Resumen Ejecutivo',
      kpis: [
        { label: 'Rutas', value: totals.totalRutas, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Entregas', value: totals.totalEntregas, formatter: value => Number(value).toLocaleString('es-EC'), bold: true },
        { label: 'Envases enviados', value: totals.totalEnviados, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Envases devueltos', value: totals.totalDevueltos, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Total líquido', value: totals.totalLiquido, formatter: fmtCurrency, bold: true },
        { label: 'Total facturado', value: totals.totalFacturado, formatter: fmtCurrency, bold: true },
        { label: 'Rutas abiertas', value: totals.rutasAbiertas, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Rutas cobradas', value: totals.rutasCobradas, formatter: value => Number(value).toLocaleString('es-EC') },
      ],
      sections: [
        {
          title: 'RESUMEN DE RUTAS',
          columns: routeSummaryColumns,
          rows: reportRoutes,
          showTotals: true,
        },
      ],
      extraSheets,
      observations: [
        `Reporte generado para el período ${periodSpanish || 'Todas las fechas'}.`,
        `Total de rutas: ${totals.totalRutas}.`,
        `Total de rutas abiertas: ${totals.rutasAbiertas}.`,
        `Total de rutas cobradas: ${totals.rutasCobradas}.`,
        'Las cifras monetarias están expresadas en dólares americanos (USD).',
      ],
      signatures,
    };
  }, [
    branchFilter,
    filteredRoutes,
    getFilename,
    loadingDetailedRoutes,
    periodSpanish,
    reportBranchName,
    reportRoutes,
    routeSectionsByRoute,
    routeReportError,
    totals,
    user,
  ]);

  const pdfConfig = useMemo(() => {
    if (!excelConfig) return null;
    const pdfSections = [
      ...excelConfig.sections,
      ...routeSectionsByRoute.flatMap(group => group.all),
    ];
    return {
      ...excelConfig,
      landscape: true,
      sections: pdfSections.map(section => ({
        ...section,
        columns: section.columns.map(column => ({
          label: column.label,
          key: column.key,
          align: column.align,
          total: column.total,
          formatter: column.formatter || (column.numFmt
            ? value => {
              if (column.numFmt.includes('"$"')) return fmtCurrency(value);
              if (column.numFmt.includes('%')) return `${Number(value || 0).toFixed(1)}%`;
              return Number(value || 0).toLocaleString('es-EC');
            }
            : undefined),
        })),
      })),
      chartRefs: [],
    };
  }, [excelConfig, routeSectionsByRoute]);

  const routeToolbar = (
    <div className="compact-page-toolbar retornables-routes-toolbar">
      <div className="compact-page-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar rutas</span>
        <SearchInput
          value={routeSearch}
          onChange={setRouteSearch}
          placeholder="Buscar distribuidor..."
          size="sm"
          variant="bordered"
          className="compact-page-search retornables-routes-toolbar__search"
          onClear={() => setRouteSearch('')}
          autoFocus={false}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      {branches.length > 1 && (
        <div className="filter-toolbar-control">
          <span className="filter-toolbar-control-label">Sucursal</span>
          <BranchFilter
            value={branchFilter}
            onChange={setBranchFilter}
            includeAll={false}
            className="compact-page-filter"
          />
        </div>
      )}
      <label className="compact-page-period filter-toolbar-control">
        <span>Período</span>
        <CustomCombobox
          forceDropup={false}
          options={ROUTE_DATE_OPTIONS}
          value={routeDateRange}
          onChange={value => {
            if (value === 'custom') {
              setShowRouteCustomDate(true);
              return;
            }
            setRouteDateRange(value);
            setRouteStartDate('');
            setRouteEndDate('');
          }}
          placeholder="Todas las fechas"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </label>
      <div className="filter-toolbar-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={ROUTE_STATUS_OPTIONS}
          value={routeStatus}
          onChange={setRouteStatus}
          placeholder="Todos los estados"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      {(routeSearch || routeDateRange !== 'all' || routeStatus !== 'all' ||
        routeStartDate || routeEndDate) && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<X size={14} />}
          onClick={() => {
            setRouteSearch('');
            setRouteDateRange('all');
            setRouteStatus('all');
            setRouteStartDate('');
            setRouteEndDate('');
            setShowRouteCustomDate(false);
          }}
        >
          Limpiar
        </IconTextButton>
      )}
      <ButtonGroup>
        <ReportExcelButton config={excelConfig} />
        <ReportPdfButton
          customConfig={pdfConfig}
          dateRange={{ from: resolvedRange.from, to: resolvedRange.to }}
          groupBy={null}
        />
      </ButtonGroup>
      {routeReportError && (
        <span role="alert" style={{ color: 'var(--danger)' }}>
          No se pudo preparar el reporte: {routeReportError}
        </span>
      )}
    </div>
  );

  const routeColumns = [
    {
      accessor: 'route_date',
      label: 'Fecha',
      searchable: false,
      render: route => String(route.route_date || '').slice(0, 10) ||
        new Date(route.opened_at).toLocaleDateString('es-EC')
    },
    {
      accessor: 'customer_name',
      label: 'Distribuidor',
      searchable: false,
      render: route => <strong>{route.customer_name}</strong>
    },
    {
      accessor: 'delivery_count',
      label: 'Entregas',
      align: 'center',
      searchable: false,
      render: route => {
        const deliveryCount = Number(route.delivery_count) || 0;
        return (
          <button
            type="button"
            className="water-route-deliveries-trigger"
            disabled={!deliveryCount}
            onClick={() => openRouteDeliveries(route)}
            aria-label={`Ver detalle de ${deliveryCount} entrega(s) de ${route.customer_name}`}
          >
            {deliveryCount}
          </button>
        );
      }
    },
    {
      key: 'container_summary',
      label: 'Envases enviados/devueltos',
      align: 'center',
      searchable: false,
      render: route => `${Number(route.quantity_sent) || 0} / ${Number(route.quantity_returned) || 0}`
    },
    {
      accessor: 'status',
      label: 'Estado',
      searchable: false,
      render: route => {
        const settled = route.status === 'settled';
        return (
          <span className={`retornables-status ${settled ? 'retornables-status--success' : 'retornables-status--danger'}`}>
            {settled || route.has_sale ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
            {route.status === 'cancelled'
              ? 'Cancelada'
              : route.has_sale ? 'Cobrada' : settled ? 'Liquidada' : 'Abierta'}
          </span>
        );
      }
    },
    {
      key: 'actions',
      label: 'Acciones',
      align: 'center',
      searchable: false,
      render: route => {
        const settled = route.status === 'settled';
        const chargeableContainerCount =
          (Number(route.quantity_sold) || 0) + (Number(route.quantity_written_off) || 0);
        const canCollect = settled && !route.has_sale &&
          (Number(route.liquid_quantity) > 0 || chargeableContainerCount > 0);
        return (
          <ButtonGroup className="retornables-routes-table__actions">
            {!settled && (
              <IconTextButton
                variant="blue"
                size="sm"
                inline={true}
                icon={<PackagePlus size={12} />}
                onClick={() => openSettlement(route)}
              >
                Liquidar
              </IconTextButton>
            )}
            {canCollect && (
              <IconTextButton
                variant="success"
                size="sm"
                inline={true}
                icon={<CircleDollarSign size={12} />}
                onClick={async () => {
                  if (await ensureActiveBranch()) {
                    navigate(`/app/pos/pos.water_pos?routeId=${encodeURIComponent(route.id)}`);
                  }
                }}
              >
                Cobrar
              </IconTextButton>
            )}
            <IconTextButton
              variant="blue"
              size="sm"
              inline={true}
              icon={<FileText size={12} />}
              disabled={!settled}
              title={settled ? 'Ver detalle completo de la ruta' : 'Disponible después de liquidar la ruta'}
              onClick={() => openRouteDetails(route)}
            >
              Ver detalle
            </IconTextButton>
          </ButtonGroup>
        );
      }
    }
  ];

  return (
    <PageTemplate
      title="Rutas diarias de distribuidores"
      subtitle="Registra entregas y retornos durante el día; liquida la custodia y cobra solo el líquido."
      theme="business"
      loading={loading}
      loadingContent={(
        <div className="retornables-page retornables-routes-page retornables-skeleton" aria-label="Cargando rutas" aria-busy="true">
          <RetornablesSkeletonRouteForm />
          <RetornablesSkeletonTable columns={6} rows={6} />
        </div>
      )}
      error={error}
      onRetry={loadRoutesAndCatalogs}
    >
      <div className="retornables-page retornables-routes-page">
        {branchFilter && String(branchFilter) !== String(activeBranchId) && (
          <p role="status" style={{ margin: '0 0 12px', color: 'var(--text-secondary)' }}>
            Estás consultando otra sucursal. Para registrar entregas, liquidar o cobrar rutas, cambia primero la sucursal activa.
          </p>
        )}
        <section className="retornables-card retornables-route-form">
          <div className="retornables-route-form__title">
            <div className="retornables-route-form__title-main">
              <Truck size={22} />
              <div>
                <h2>Agregar entrega a la ruta de hoy</h2>
                <p>La primera entrega abre la ruta; las siguientes se acumulan en la misma jornada.</p>
              </div>
            </div>
            <IconTextButton
              type="button"
              variant={isRouteFormLocked ? '' : 'primary'}
              size="sm"
              className="retornables-route-form__edit-toggle"
              icon={isRouteFormLocked ? <FiUnlock size={15} /> : <FiLock size={15} />}
              onClick={() => setIsRouteFormLocked(current => !current)}
              disabled={saving || (!isRouteFormLocked && !canLockRouteForm)}
              aria-pressed={!isRouteFormLocked}
              title={isRouteFormLocked
                ? 'Editar bodega, envase y producto líquido'
                : 'Bloquear bodega, envase y producto líquido'}
            >
              {isRouteFormLocked ? 'Editar' : 'Bloquear'}
            </IconTextButton>
          </div>
          <form onSubmit={registerDelivery}>
            <div className="retornables-route-form__grid">
              <div className="retornables-route-form__field">
                <span>Distribuidor</span>
                <CustomCombobox forceDropup={false}
                  options={distributorOptions}
                  value={customerId}
                  placeholder="Buscar nombre o cédula/RUC..."
                  size="sm"
                  onChange={value => {
                    clearDeliveryKey();
                    setCustomerId(value);
                    setUnitPrice(formatUnitPriceInput(selectedProduct?.selling_price));
                  }}
                />
              </div>
              <div className="retornables-route-form__field">
                <span>Bodega de origen/recepción</span>
                <CustomCombobox forceDropup={false}
                  options={warehouseOptions}
                  value={warehouseId}
                  placeholder={warehouseOptions.length
                    ? 'Selecciona una bodega...'
                    : 'No hay bodegas SUCURSAL activas'}
                  size="sm"
                  disabled={isRouteFormLocked || saving}
                  onChange={value => {
                    clearDeliveryKey();
                    setWarehouseId(value);
                    setContainerId('');
                  }}
                  className="retornables-route-form__combobox"
                />
              </div>
              <div className="retornables-route-form__field">
                <span>Tipo de movimiento</span>
                <CustomCombobox forceDropup={false}
                  options={movementOptions}
                  value={mode}
                  placeholder="Selecciona el movimiento..."
                  filterable={false}
                  size="sm"
                  disabled={saving}
                  onChange={value => {
                    clearDeliveryKey();
                    setMode(value);
                  }}
                />
              </div>
              <div className="retornables-route-form__field">
                <span>Envase</span>
                <CustomCombobox forceDropup={false}
                  options={containerOptions}
                  value={containerId}
                  placeholder="Buscar envase..."
                  size="sm"
                  disabled={isRouteFormLocked || saving}
                  onChange={value => {
                    clearDeliveryKey();
                    setContainerId(value);
                  }}
                  className="retornables-route-form__combobox"
                />
              </div>
              <div className="retornables-route-form__field">
                <span>Producto líquido</span>
                <CustomCombobox forceDropup={false}
                  options={productOptions}
                  value={productId}
                  placeholder="Buscar producto..."
                  size="sm"
                  disabled={isRouteFormLocked || saving}
                  onChange={value => {
                    clearDeliveryKey();
                    setProductId(value);
                    const selected = products.find(
                      item => String(item.id) === String(value)
                    );
                    setUnitPrice(formatUnitPriceInput(selected?.selling_price));
                  }}
                  className="retornables-route-form__combobox"
                />
              </div>
            </div>
            <div className={`retornables-route-form__secondary-row${needsLiquid ? ' has-price' : ''}`}>
              <label className="retornables-route-form__quantity">
                <span>Cantidad</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,4}"
                  maxLength="4"
                  value={quantity}
                  onChange={event => {
                    clearDeliveryKey();
                    setQuantity(event.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  required
                />
              </label>
              {needsLiquid && (
                <label className="retornables-route-form__price">
                  <span>Precio líquido c/u</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0.00"
                    value={unitPrice}
                    onChange={event => {
                      clearDeliveryKey();
                      setUnitPrice(formatCentsInput(event.target.value));
                    }}
                    required
                  />
                </label>
              )}
              <label className="retornables-route-form__note">
                <span>Nota</span>
                <input
                  value={notes}
                  onChange={event => {
                    clearDeliveryKey();
                    setNotes(event.target.value);
                  }}
                  placeholder="Opcional"
                />
              </label>
              <IconTextButton
                type="submit"
                variant="success"
                icon={<Route size={15} />}
                className="retornables-route-form__submit"
                disabled={saving || !customerId || !warehouseId || !containerId || !quantity ||
                  (needsLiquid && (!productId || !unitPrice || Number(unitPrice) <= 0))}
              >
                {saving ? 'Procesando...' : mode === 'return' ? 'Registrar devolución' : 'Agregar entrega'}
              </IconTextButton>
            </div>
          </form>
        </section>

        <Table
          data={filteredRoutes}
          columns={routeColumns}
          keyField="id"
          title="Rutas y entregas"
          subtitle="Se acumulan entregas por distribuidor, sucursal y fecha local."
          toolbar={routeToolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={routeItemsPerPage}
          itemsPerPageOptions={[10, 15, 25]}
          onItemsPerPageChange={setRouteItemsPerPage}
          loading={loading}
          emptyMessage="No hay rutas que coincidan con los filtros seleccionados."
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
          className="retornables-routes-table compact-page-table"
        />
        <RetornablesDateRangeModal
          isOpen={showRouteCustomDate}
          startDate={routeStartDate}
          endDate={routeEndDate}
          onClose={() => setShowRouteCustomDate(false)}
          onApply={(start, end) => {
            setRouteStartDate(start);
            setRouteEndDate(end);
            setRouteDateRange('custom');
            setShowRouteCustomDate(false);
          }}
        />

        <Modal
          closeOnOverlayClick={false}
          isOpen={!!settlementRoute}
          onClose={() => setSettlementRoute(null)}
          title={`Liquidar ruta · ${settlementRoute?.customer_name || ''}`}
          size="lg"
          footer={(
            <ButtonGroup>
              <IconTextButton variant="" onClick={() => setSettlementRoute(null)}>Cancelar</IconTextButton>
              <IconTextButton variant="success" disabled={saving} onClick={submitSettlement}>
                {saving ? 'Procesando...' : 'Confirmar liquidación'}
              </IconTextButton>
            </ButtonGroup>
          )}
        >
          <div className="water-route-settlement">
            <label className="retornables-form-field">
              <span>Bodega que recibe las devoluciones</span>
              <CustomCombobox forceDropup={false}
                options={warehouseOptions}
                value={returnWarehouseId}
                placeholder={warehouseOptions.length
                  ? 'Selecciona una bodega...'
                  : 'No hay bodegas SUCURSAL activas'}
                size="sm"
                onChange={setReturnWarehouseId}
                className="retornables-route-form__combobox"
              />
            </label>
            {(settlementRoute?.items || [])
              .filter(item => Number(item.quantitySent) > 0)
              .map(item => {
                const values = settlement[item.id] || EMPTY_SETTLEMENT;
                const outstanding = Math.max(0,
                  Number(item.quantitySent) - Number(item.quantityReturned) -
                  Number(item.quantitySold) - Number(item.quantityLoaned || 0) -
                  Number(item.quantityLost) -
                  Number(item.quantityBroken) - Number(item.quantityDecommissioned)
                );
                return (
                  <section key={item.id} className="water-route-settlement__item">
                    <strong>{item.containerName}</strong>
                    <details className="water-route-settlement__accordion">
                      <summary>Ayuda: cómo registrar los envases</summary>
                      <p>
                        Registra cantidades de envases, no de agua. Cada envase va en una sola categoría.
                        Si regresa lleno, cuenta el envase en “Devueltos” y anota también el líquido abajo.
                      </p>
                    </details>
                    <div className="water-route-settlement__quantities">
                      {[
                        ['quantityReturned', 'Devueltos', 'Regresaron a bodega, vacíos o llenos.'],
                        ['quantitySold', 'Vendidos', 'El cliente se queda con el envase; genera cobro.'],
                        ['quantityLoaned', 'Prestados', 'Siguen con el distribuidor y a su cargo.'],
                        ['quantityLost', 'Perdidos', 'No regresaron ni se encuentran; genera cobro.'],
                        ['quantityBroken', 'Rotos', 'Regresaron dañados; genera cobro.'],
                        ['quantityDecommissioned', 'Baja', 'Retirados definitivamente; genera cobro y requiere motivo.']
                      ].map(([field, label, description]) => (
                        <label key={field}>
                          {label}
                          <small>{description}</small>
                          <input
                            type="number"
                            min="0"
                            max={outstanding}
                            step="1"
                            value={values[field]}
                            placeholder="0"
                            onChange={event => updateSettlement(item.id, field, event.target.value)}
                          />
                        </label>
                      ))}
                    </div>
                    {(Number(values.quantityLost) > 0 || Number(values.quantityBroken) > 0 ||
                      Number(values.quantityDecommissioned) > 0) && (
                      <div className="water-route-settlement__reasons">
                        {Number(values.quantityLost) > 0 && (
                          <label>Motivo de pérdida<input value={values.lostReason} onChange={event =>
                            updateSettlement(item.id, 'lostReason', event.target.value)
                          } /></label>
                        )}
                        {Number(values.quantityBroken) > 0 && (
                          <label>Motivo de rotura<input value={values.brokenReason} onChange={event =>
                            updateSettlement(item.id, 'brokenReason', event.target.value)
                          } /></label>
                        )}
                        {Number(values.quantityDecommissioned) > 0 && (
                          <label>Motivo de baja<input value={values.decommissionedReason} onChange={event =>
                            updateSettlement(item.id, 'decommissionedReason', event.target.value)
                          } /></label>
                        )}
                        <label className="water-route-settlement__observation">
                          Observación
                          <input value={values.observation} onChange={event =>
                            updateSettlement(item.id, 'observation', event.target.value)
                          } />
                        </label>
                      </div>
                    )}
                  </section>
                );
              })}
            {(settlementRoute?.liquid_items || []).length > 0 && (
              <section className="water-route-settlement__item">
                <strong>Líquido lleno devuelto (no vendido)</strong>
                <details className="water-route-settlement__accordion">
                  <summary>Ayuda: qué cantidad registrar</summary>
                  <p>
                    Registra solo el líquido que regresó lleno y no se vendió; no cuentes aquí los envases vacíos que
                    regresaron, esos van en “Devueltos” arriba. Un refill pagado cuenta como líquido vendido aunque se
                    haya entregado un envase prestado. Ejemplo: de 10 unidades entregadas, si 8 clientes pagaron refill
                    y otro también pagó refill con un envase prestado, esas 9 unidades se cobran. Si la unidad restante
                    regresó llena y sin vender, registra 1 aquí.
                  </p>
                </details>
                <div className="water-route-settlement__liquid-list">
                  {(settlementRoute?.liquid_items || []).map(item => {
                    const key = liquidReturnKey(item);
                    const quantityReturned = Number(liquidReturns[key]) || 0;
                    const quantityToCollect = Math.max(
                      0,
                      Number(item.quantityLiquidPending) - quantityReturned
                    );
                    return (
                      <div key={key} className="water-route-settlement__liquid-row">
                        <div>
                          <strong>{item.containerName}</strong>
                          <small>
                            {item.productName}: {item.quantityLiquidPending} unidad(es) sin registrar como retorno lleno, de {item.quantityLiquidSent} entregadas
                          </small>
                          <small>
                            Al registrar {quantityReturned} llena(s) devuelta(s), quedarán {quantityToCollect} unidad(es) de líquido por cobrar.
                          </small>
                        </div>
                        <label>
                          Unidades de líquido llenas y no vendidas
                          <input
                            type="number"
                            min="0"
                            max={item.quantityLiquidPending}
                            step="1"
                            value={liquidReturns[key] ?? ''}
                            placeholder="0"
                            onChange={event => updateLiquidReturn(item, event.target.value)}
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </Modal>

        <Modal
          isOpen={!!deliveriesRoute}
          onClose={() => {
            setDeliveriesRoute(null);
            setEditingDelivery(null);
          }}
          title={`Detalle de entregas · ${deliveriesRoute?.customer_name || ''}`}
          size="lg"
        >
          <div className="water-route-deliveries">
            {loadingDeliveries ? (
              <p>Cargando entregas...</p>
            ) : routeDeliveries.length === 0 ? (
              <p>No hay entregas registradas para esta ruta.</p>
            ) : routeDeliveries.map((delivery, deliveryIndex) => (
              <section key={delivery.id} className="water-route-delivery-detail">
                <header className="water-route-delivery-detail__header">
                  <div>
                    <strong>
                      Entrega {deliveryIndex + 1} · {DELIVERY_TYPE_LABELS[delivery.deliveryType] || delivery.deliveryType}
                    </strong>
                    <time>{dateTime(delivery.createdAt)}</time>
                  </div>
                  {delivery.warehouseName && <span>Bodega: {delivery.warehouseName}</span>}
                </header>
                <div className="water-route-delivery-detail__items">
                  {(delivery.items || []).map((item, itemIndex) => (
                    <div key={`${delivery.id}-${itemIndex}`} className="water-route-delivery-detail__item">
                      <div className="water-route-delivery-detail__item-header">
                        <strong>
                          {item.productName
                            ? `Producto líquido: ${item.productName}`
                            : item.containerName || 'Envase'}
                        </strong>
                        {itemIndex === 0 &&
                          ['open', 'settled'].includes(deliveriesRoute?.status) &&
                          !deliveriesRoute?.has_sale &&
                          editingDelivery?.deliveryId !== delivery.id && (
                            <IconTextButton
                              variant="blue"
                              size="sm"
                              className="water-route-delivery-detail__edit-button"
                              icon={<Pencil size={14} />}
                              onClick={() => startDeliveryEdit(delivery)}
                            >
                              Editar entrega
                            </IconTextButton>
                          )}
                      </div>
                      {item.productName && Number(item.containerIssued) + Number(item.containerReturned) > 0 && (
                        <span>Envase: {item.containerName}</span>
                      )}
                      {Number(item.liquidQuantity) > 0 && (
                        <span>Líquido: {item.liquidQuantity} unidad(es)</span>
                      )}
                      {Number(item.containerIssued) > 0 && (
                        <span>Envases entregados: {item.containerIssued}</span>
                      )}
                      {Number(item.containerReturned) > 0 && (
                        <span>Envases retornados: {item.containerReturned}</span>
                      )}
                      {Number(item.liquidQuantity) > 0 && (
                        <span>Precio líquido por unidad: {money(item.unitPrice)}</span>
                      )}
                      {Number(item.liquidQuantity) > 0 && (
                        <span>Total del líquido: {money(item.lineTotal)}</span>
                      )}
                    </div>
                  ))}
                </div>
                {delivery.notes && <p className="water-route-delivery-detail__notes">Nota: {delivery.notes}</p>}
                {['open', 'settled'].includes(deliveriesRoute?.status) &&
                  !deliveriesRoute?.has_sale &&
                  editingDelivery?.deliveryId === delivery.id && (
                    <form
                      className={`water-route-delivery-edit${delivery.deliveryType !== 'return' ? ' water-route-delivery-edit--with-price' : ''}`}
                      onSubmit={submitDeliveryEdit}
                    >
                      <label>
                        <span>
                          {delivery.deliveryType === 'return'
                            ? 'Envases devueltos'
                            : delivery.deliveryType === 'full'
                              ? 'Cantidad de envases y líquido'
                              : 'Cantidad de líquido'}
                        </span>
                        <input
                          type="number"
                          min="1"
                          max="9999"
                          step="1"
                          inputMode="numeric"
                          value={editingDelivery.quantity}
                          onChange={event => setEditingDelivery(current => ({
                            ...current,
                            quantity: event.target.value
                          }))}
                          required
                        />
                      </label>
                      {delivery.deliveryType !== 'return' && (
                        <label>
                          <span>Precio líquido por unidad</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="0.00"
                            value={editingDelivery.unitPrice}
                            onChange={event => setEditingDelivery(current => ({
                              ...current,
                              unitPrice: formatCentsInput(event.target.value)
                            }))}
                            required
                          />
                        </label>
                      )}
                      <ButtonGroup>
                        <IconTextButton
                          variant=""
                          size="md"
                          icon={<X size={14} />}
                          onClick={() => setEditingDelivery(null)}
                          disabled={saving}
                        >
                          Cancelar
                        </IconTextButton>
                        <IconTextButton
                          type="submit"
                          variant="success"
                          size="md"
                          icon={<CheckCircle2 size={14} />}
                          disabled={saving || !hasDeliveryEditChanges}
                        >
                          {saving ? 'Guardando...' : 'Guardar cambios'}
                        </IconTextButton>
                      </ButtonGroup>
                      {deliveriesRoute.status === 'settled' && (
                        <p>Al guardar, la ruta se reabrirá y tendrás que liquidarla nuevamente antes de cobrar.</p>
                      )}
                    </form>
                  )}
              </section>
            ))}
          </div>
        </Modal>

        <Modal
          isOpen={!!routeDetailsRoute}
          onClose={() => setRouteDetailsRoute(null)}
          title={`Detalle completo de ruta · ${routeDetailsRoute?.customer_name || ''}`}
          size="xl"
        >
          <div
            ref={routeDetailsContentRef}
            className="water-route-deliveries water-route-deliveries--full-route"
          >
            {loadingRouteDetails ? (
              <p>Cargando detalle de la ruta...</p>
            ) : !routeDetails ? (
              <p>No se pudo cargar el detalle de esta ruta.</p>
            ) : (
              <>
                <section className="water-route-detail-summary">
                  <h3>Resumen de la ruta</h3>
                  <div className="water-route-detail-grid water-route-detail-grid--route-summary">
                    <div><span>Fecha</span><strong>{String(routeDetails.route?.route_date || '').slice(0, 10) || '—'}</strong></div>
                    <div><span>Distribuidor</span><strong>{routeDetails.route?.customer_name || '—'}</strong></div>
                    <div>
                      <span>Estado</span>
                      <strong>
                        {routeDetails.route?.status === 'settled'
                          ? 'Liquidada'
                          : routeDetails.route?.status === 'cancelled'
                            ? 'Cancelada'
                            : 'Abierta'}
                      </strong>
                    </div>
                    <div><span>Abierta</span><strong>{dateTime(routeDetails.route?.opened_at)}</strong></div>
                    <div><span>Liquidada</span><strong>{dateTime(routeDetails.route?.settled_at)}</strong></div>
                  </div>
                  {routeDetails.route?.notes && (
                    <p className="water-route-detail-note">Nota: {routeDetails.route.notes}</p>
                  )}
                </section>

                <div className="water-route-detail-controls">
                  <ButtonGroup aria-label="Controles de secciones">
                    <IconTextButton
                      size="sm"
                      inline={true}
                      onClick={() => setRouteDetailsSectionsOpen(true)}
                    >
                      Expandir todo
                    </IconTextButton>
                    <IconTextButton
                      size="sm"
                      inline={true}
                      onClick={() => setRouteDetailsSectionsOpen(false)}
                    >
                      Contraer todo
                    </IconTextButton>
                  </ButtonGroup>
                </div>

                <details className="water-route-detail-accordion">
                  <summary>Entregas ({detailDeliveries.length})</summary>
                  <div className="water-route-detail-accordion__content">
                    {detailDeliveries.length === 0 ? (
                      <p>No hay entregas registradas para esta ruta.</p>
                    ) : detailDeliveries.map((delivery, deliveryIndex) => (
                      <article key={delivery.id} className="water-route-delivery-detail">
                        <header className="water-route-delivery-detail__header">
                          <div>
                            <strong>
                              Entrega {deliveryIndex + 1} · {DELIVERY_TYPE_LABELS[delivery.deliveryType] || delivery.deliveryType}
                            </strong>
                            <time>{dateTime(delivery.createdAt)}</time>
                          </div>
                          {delivery.warehouseName && <span>Bodega: {delivery.warehouseName}</span>}
                        </header>
                        <div className="water-route-delivery-detail__items">
                          {(delivery.items || []).map((item, itemIndex) => (
                            <div key={`${delivery.id}-${itemIndex}`} className="water-route-delivery-detail__item">
                              <strong>
                                {item.productName
                                  ? `Producto líquido: ${item.productName}`
                                  : item.containerName || 'Envase'}
                              </strong>
                              {item.productName && Number(item.containerIssued) + Number(item.containerReturned) > 0 && (
                                <span>Envase: {item.containerName}</span>
                              )}
                              {Number(item.liquidQuantity) > 0 && (
                                <span>Líquido entregado: {item.liquidQuantity} · Por cobrar: {item.liquidQuantityToCollect}</span>
                              )}
                              {Number(item.liquidQuantityReturned) > 0 && (
                                <span>Líquido lleno devuelto: {item.liquidQuantityReturned}</span>
                              )}
                              {Number(item.containerIssued) > 0 && (
                                <span>Envases entregados: {item.containerIssued}</span>
                              )}
                              {Number(item.containerReturned) > 0 && (
                                <span>Envases retornados: {item.containerReturned}</span>
                              )}
                              {Number(item.liquidQuantity) > 0 && (
                                <span>Total original: {money(item.lineTotal)}</span>
                              )}
                            </div>
                          ))}
                        </div>
                        {delivery.notes && <p className="water-route-delivery-detail__notes">Nota: {delivery.notes}</p>}
                      </article>
                    ))}
                  </div>
                </details>

                <details className="water-route-detail-accordion">
                  <summary>Liquidación de envases y líquido</summary>
                  <div className="water-route-detail-accordion__content">
                    {routeDetails.containers?.length ? (
                      <div className="water-route-detail-table-wrap">
                        <table className="water-route-detail-table">
                          <thead>
                            <tr>
                              <th>Envase</th>
                              <th>Enviados</th>
                              <th>Devueltos</th>
                              <th>Vendidos</th>
                              <th>Prestados</th>
                              <th>Perdidos</th>
                              <th>Rotos</th>
                              <th>Baja</th>
                            </tr>
                          </thead>
                          <tbody>
                            {routeDetails.containers.map((item, index) => (
                              <tr key={`${item.containerName}-${index}`}>
                                <td>{item.containerName}</td>
                                <td>{item.quantitySent}</td>
                                <td>{item.quantityReturned}</td>
                                <td>{item.quantitySold}</td>
                                <td>{item.quantityLoaned}</td>
                                <td>{item.quantityLost}</td>
                                <td>{item.quantityBroken}</td>
                                <td>{item.quantityDecommissioned}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p>No hay movimientos de envases en esta ruta.</p>
                    )}
                    <div className="water-route-detail-grid">
                      <div><span>Líquido entregado</span><strong>{liquidSummary.sent} unidad(es)</strong></div>
                      <div><span>Líquido devuelto lleno y no vendido</span><strong>{liquidSummary.returned} unidad(es)</strong></div>
                      <div><span>Líquido vendido / por cobrar (entregado − devuelto lleno)</span><strong>{liquidSummary.chargeable} unidad(es)</strong></div>
                    </div>
                  </div>
                </details>

                <details className="water-route-detail-accordion">
                  <summary>Detalle del cobro en POS</summary>
                  <div className="water-route-detail-accordion__content">
                    {!charge ? (
                      <p>Esta ruta todavía no tiene un cobro registrado en POS.</p>
                    ) : (
                      <>
                        <div className="water-route-detail-grid">
                          <div><span>Orden POS</span><strong>{charge.orderNumber || '—'}</strong></div>
                          <div><span>Estado del cobro</span><strong>{charge.saleStatus || charge.orderStatus || '—'}</strong></div>
                          <div><span>Fecha</span><strong>{dateTime(charge.orderCreatedAt || charge.saleCreatedAt)}</strong></div>
                          <div><span>Subtotal</span><strong>{money(charge.subtotal)}</strong></div>
                          <div><span>Descuento</span><strong>{money(charge.discountAmount)}</strong></div>
                          <div><span>IVA</span><strong>{money(charge.taxAmount)}</strong></div>
                          <div><span>Total</span><strong>{money(charge.total ?? charge.saleTotal)}</strong></div>
                        </div>
                        <div className="water-route-detail-table-wrap">
                          <table className="water-route-detail-table">
                            <thead>
                              <tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>IVA</th><th>Total</th></tr>
                            </thead>
                            <tbody>
                              {(charge.items || []).map((item, index) => (
                                <tr key={`${item.code || item.productName}-${index}`}>
                                  <td>{item.productName || item.code || 'Producto'}</td>
                                  <td>{item.quantity}</td>
                                  <td>{money(item.unitPrice)}</td>
                                  <td>{money(item.taxAmount)}</td>
                                  <td>{money(item.lineTotal)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {charge.discounts?.length > 0 && (
                          <div className="water-route-detail-list">
                            <strong>Descuentos aplicados</strong>
                            {charge.discounts.map((discount, index) => (
                              <span key={`${discount.name}-${index}`}>
                                {discount.name || discount.code || 'Descuento'}: −{money(discount.amount)}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="water-route-detail-list">
                          <strong>Pagos</strong>
                          {charge.payments?.length ? charge.payments.map((payment, index) => (
                            <span key={`${payment.method}-${index}`}>
                              {PAYMENT_METHOD_LABELS[payment.method] || payment.method}: {money(payment.amount)}
                              {payment.reference ? ` · Ref. ${payment.reference}` : ''}
                              {payment.status ? ` · ${payment.status}` : ''}
                            </span>
                          )) : <span>Sin pagos registrados.</span>}
                        </div>
                        {charge.receivable && (
                          <div className="water-route-detail-grid">
                            <div><span>Cuenta por cobrar</span><strong>{charge.receivable.status}</strong></div>
                            <div><span>Abonado</span><strong>{money(charge.receivable.paidAmount)}</strong></div>
                            <div><span>Saldo pendiente</span><strong>{money(charge.receivable.balance)}</strong></div>
                            <div><span>Vence</span><strong>{String(charge.receivable.dueDate || '').slice(0, 10) || '—'}</strong></div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </details>

                <details className="water-route-detail-accordion">
                  <summary>Factura electrónica</summary>
                  <div className="water-route-detail-accordion__content">
                    {!invoice ? (
                      <p>
                        {charge
                          ? 'El cobro está registrado, pero esta orden todavía no tiene una factura electrónica vinculada.'
                          : 'No hay una factura electrónica vinculada a esta ruta.'}
                      </p>
                    ) : (
                      <>
                        <div className="water-route-detail-grid">
                          <div><span>Número</span><strong>{invoice.invoiceNumber || '—'}</strong></div>
                          <div><span>Estado SRI</span><strong>{invoice.status || '—'}</strong></div>
                          <div><span>Cliente</span><strong>{invoice.customerName || '—'}</strong></div>
                          <div><span>Identificación</span><strong>{invoice.customerDocument || '—'}</strong></div>
                          <div><span>Emisión</span><strong>{dateTime(invoice.emissionDate)}</strong></div>
                          <div><span>Autorización</span><strong>{invoice.authorizationNumber || '—'}</strong></div>
                          <div><span>Subtotal</span><strong>{money(invoice.subtotal)}</strong></div>
                          <div><span>Descuento</span><strong>{money(invoice.discountAmount)}</strong></div>
                          <div><span>IVA</span><strong>{money(invoice.taxAmount)}</strong></div>
                          <div><span>Total factura</span><strong>{money(invoice.total)}</strong></div>
                        </div>
                        {invoice.accessKey && (
                          <p className="water-route-detail-key"><strong>Clave de acceso:</strong> {invoice.accessKey}</p>
                        )}
                        {invoice.sriMessage && (
                          <p className="water-route-detail-note"><strong>Respuesta SRI:</strong> {invoice.sriMessage}</p>
                        )}
                        {Array.isArray(invoice.items) && invoice.items.length > 0 && (
                          <div className="water-route-detail-table-wrap">
                            <table className="water-route-detail-table">
                              <thead>
                                <tr><th>Detalle</th><th>Cantidad</th><th>Precio</th><th>Subtotal</th><th>IVA</th></tr>
                              </thead>
                              <tbody>
                                {invoice.items.map((item, index) => (
                                  <tr key={`${item.code || item.description || 'invoice-item'}-${index}`}>
                                    <td>{item.description || item.productName || item.code || 'Producto'}</td>
                                    <td>{item.qty ?? item.quantity ?? 0}</td>
                                    <td>{money(item.unit_price ?? item.unitPrice)}</td>
                                    <td>{money(item.subtotal)}</td>
                                    <td>{money(item.iva_amount ?? item.taxAmount)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </details>
              </>
            )}
          </div>
        </Modal>
      </div>
    </PageTemplate>
  );
}
