import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import PageTemplate from '../../components/PageTemplate';
import {
  RefreshCw, AlertCircle, Check, X, FileText, RotateCcw, Printer,
  Download, Eye, Mail, Send
} from 'react-feather';
import { fetchWithAuth } from '../../config/api';  
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import Modal from '../../components/General/Modal';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import useEinvoicingPageAccess from '../../hooks/useEinvoicingPageAccess';
import { useSession } from '../../context/SessionContext';
import { usePrinterService } from '../../services/usePrinterService';
import {
  downloadNoteFile,
  downloadNotesZip,
  NoteDetailsModal,
  NoteEmailModal,
} from '../../components/Einvoicing/NoteOperations';
import '../../styles/CreditNotes.css';
import '../../styles/EinvoicingCompactTables.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

const CREDIT_NOTE_REASON_PRESETS = [
  { value: 'devolucion-total', label: 'Devolución total de bienes o servicios' },
  { value: 'devolucion-parcial', label: 'Devolución parcial de bienes o servicios' },
  { value: 'descuento', label: 'Descuento comercial posterior a la emisión' },
  { value: 'bonificacion', label: 'Bonificación posterior a la emisión' },
  { value: 'correccion', label: 'Corrección de precio, cantidad o descripción' },
  { value: 'anulacion', label: 'Anulación por error en los datos de facturación' },
  { value: 'otro', label: 'Otro motivo (detallar)' }
];

const roundMoney = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

function isFinalConsumer(invoice) {
  const documentNumber = String(invoice?.customer_ruc || '').replace(/\D/g, '');
  const customerName = String(invoice?.customer_name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return ['9999999999', '9999999999999', '9999999999998'].includes(documentNumber) ||
    customerName === 'CONSUMIDOR FINAL';
}

function isWithinCreditNoteLimit(invoice) {
  const issueDate = new Date(invoice?.emission_date);
  if (!Number.isFinite(issueDate.getTime())) return false;
  const expiry = new Date(issueDate);
  const day = expiry.getUTCDate();
  expiry.setUTCDate(1);
  expiry.setUTCMonth(expiry.getUTCMonth() + 12);
  const lastDay = new Date(Date.UTC(
    expiry.getUTCFullYear(),
    expiry.getUTCMonth() + 1,
    0
  )).getUTCDate();
  expiry.setUTCDate(Math.min(day, lastDay));
  return Date.now() <= expiry.getTime();
}

function getIvaRate(item) {
  const taxes = item?.impuestos?.impuesto ?? item?.taxes?.impuesto ??
    item?.taxes ?? item?.tax_details ?? [];
  const taxList = Array.isArray(taxes) ? taxes : [taxes];
  const ivaTax = taxList.find(tax => String(tax?.codigo ?? tax?.code ?? '') === '2') || taxList[0];
  const rawRate = item?.iva_rate_pct ?? item?.iva_rate ?? item?.tax_rate_pct ??
    item?.ivaRate ?? ivaTax?.tarifa;
  const parsedRate = Number(rawRate);
  const explicitRate = parsedRate > 0 && parsedRate <= 1
    ? Math.round(parsedRate * 100)
    : Math.round(parsedRate);
  if (Number.isFinite(parsedRate) && [0, 5, 8, 12, 13, 14, 15].includes(explicitRate)) {
    return explicitRate;
  }
  const percentageCode = Number(item?.iva_percentage_code ??
    item?.codigoPorcentaje ?? ivaTax?.codigoPorcentaje);
  const rateByCode = { 0: 0, 2: 12, 3: 14, 4: 15, 5: 5, 6: 8, 7: 0, 8: 0, 10: 13 };
  if (Number.isInteger(percentageCode) && rateByCode[percentageCode] != null) {
    return rateByCode[percentageCode];
  }
  const subtotal = Number(item?.iva_base ?? ivaTax?.baseImponible ?? item?.subtotal ?? 0);
  const iva = Number(item?.iva_amount ?? item?.ivaAmount ?? item?.iva ?? ivaTax?.valor ?? 0);
  if (subtotal > 0 && iva > 0) {
    const inferredRate = Math.round((iva / subtotal) * 100);
    if ([5, 8, 12, 13, 14, 15].includes(inferredRate)) return inferredRate;
  }
  return 0;
}

function getInvoiceItems(invoice) {
  const items = typeof invoice?.items === 'string'
    ? JSON.parse(invoice.items || '[]')
    : invoice?.items;
  return Array.isArray(items) ? items : [];
}

function getCreditNoteItems(note) {
  const items = typeof note?.items === 'string'
    ? JSON.parse(note.items || '[]')
    : note?.items;
  return Array.isArray(items) ? items : [];
}

function getInvoiceBalance(invoice) {
  const total = Number(invoice?.total) || 0;
  const credited = Number(invoice?.credited_amount) || 0;
  return roundMoney(Math.max(0, total - credited));
}

function getPreviouslyCreditedQuantity(invoice, sourceItem, sourceIndex, notes) {
  return notes
    .filter(note => String(note.invoice_id) === String(invoice.id))
    .reduce((sum, note) => sum + getCreditNoteItems(note).reduce((itemSum, noteItem, noteIndex) => {
      const sameSource = Number(noteItem?.source_index) === sourceIndex ||
        (!Number.isInteger(Number(noteItem?.source_index)) &&
          ((sourceItem?.product_id && String(noteItem?.product_id) === String(sourceItem.product_id)) ||
            (sourceItem?.code && String(noteItem?.code || noteItem?.codigo) === String(sourceItem.code)) ||
            (sourceItem?.description && String(noteItem?.description || noteItem?.name)
              .trim().toLowerCase() === String(sourceItem.description).trim().toLowerCase() &&
              noteIndex === sourceIndex)));
      return itemSum + (sameSource ? Number(noteItem?.quantity ?? noteItem?.qty ?? 0) : 0);
    }, 0), 0);
}

function calculateCreditDetails(invoice, selections, notes, mode) {
  const sourceItems = getInvoiceItems(invoice);
  if (!sourceItems.length) {
    return { error: 'La factura no contiene detalles para acreditar' };
  }
  const invoiceDiscount = Number(invoice?.discount_amount || 0);
  const grossSubtotal = sourceItems.reduce((sum, item) => sum + Number(item?.subtotal || 0), 0);
  const inferredDiscount = Math.min(
    invoiceDiscount,
    Math.max(0, roundMoney(grossSubtotal - Number(invoice?.subtotal || 0)))
  );
  const declaredItemDiscount = sourceItems.reduce((sum, item) =>
    sum + Number(item?.discount_amount ?? item?.discount ?? item?.descuento ?? 0), 0
  );
  const remainingHeaderDiscount = Math.max(0, inferredDiscount - declaredItemDiscount);
  let allocatedHeaderDiscountCents = 0;
  const headerDiscountByLine = sourceItems.map((item, index) => {
    let cents = 0;
    if (grossSubtotal > 0) {
      cents = index === sourceItems.length - 1
        ? Math.round(remainingHeaderDiscount * 100) - allocatedHeaderDiscountCents
        : Math.round(remainingHeaderDiscount * 100 * Number(item?.subtotal || 0) / grossSubtotal);
    }
    allocatedHeaderDiscountCents += cents;
    return cents / 100;
  });
  let selectionError = '';
  const items = selections.flatMap((selection, sourceIndex) => {
    if (!selection?.selected) return [];
    const source = sourceItems[sourceIndex];
    const sourceQuantity = Number(source?.quantity ?? source?.qty ?? 1);
    const previousQuantity = getPreviouslyCreditedQuantity(invoice, source, sourceIndex, notes);
    const availableQuantity = Math.max(0, sourceQuantity - previousQuantity);
    const quantity = Number(selection.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > availableQuantity + 0.000001) {
      selectionError = `La cantidad de "${source.description || source.name || 'producto'}" no es válida`;
      return [];
    }
    const ratio = quantity / sourceQuantity;
    const subtotal = roundMoney(Number(source?.subtotal || 0) * ratio);
    const explicitDiscount = Number(source?.discount_amount ?? source?.discount ?? source?.descuento ?? 0);
    const allocatedDiscount = explicitDiscount + headerDiscountByLine[sourceIndex];
    const discount = roundMoney(allocatedDiscount * ratio);
    const rate = getIvaRate(source);
    const ivaAmount = Math.abs(quantity - sourceQuantity) <= 0.000001 && previousQuantity <= 0.000001
      ? roundMoney(Number(source?.iva_amount ?? source?.ivaAmount ?? source?.iva ?? 0))
      : roundMoney(Math.max(0, subtotal - discount) * rate / 100);
    return [{
      ...source,
      source_index: sourceIndex,
      quantity_credited: quantity,
      subtotal_credited: subtotal,
      discount_credited: discount,
      iva_credited: ivaAmount,
      iva_rate_pct: rate,
    }];
  });
  if (selectionError) return { error: selectionError };
  if (!items.length) return { error: 'Seleccione al menos un producto y una cantidad para acreditar' };

  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.subtotal_credited, 0));
  const discount = roundMoney(items.reduce((sum, item) => sum + item.discount_credited, 0));
  const ivaAmount = roundMoney(items.reduce((sum, item) => sum + item.iva_credited, 0));
  const totals = { subtotal, discount, ivaAmount, total: roundMoney(subtotal - discount + ivaAmount) };
  if (totals.total > getInvoiceBalance(invoice) + 0.001) {
    return { error: 'El total calculado supera el saldo disponible de la factura' };
  }
  if (mode === 'total' && Math.abs(getInvoiceBalance(invoice) - totals.total) > 0.01) {
    return { error: 'Los detalles seleccionados no cubren el saldo completo de la factura' };
  }
  return { items, totals };
}

export default function CreditNotes({ ownerBusinessFilter = null } = {}) {
  const navigate = useNavigate();
  const { branches = [] } = useSession();
  const {
    canCreate,
    canUpdate,
    branchFilter,
    setBranchFilter,
    showBranchFilter,
    withReadScope,
  } = useEinvoicingPageAccess('einvoicing.credit_notes');
  const { print } = usePrinterService({ enabled: canCreate });
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [invoices, setInvoices] = useState([]);
  const [invoiceLoading, setInvoiceLoading] = useState(false);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [creditMode, setCreditMode] = useState('partial');
  const [lineSelections, setLineSelections] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formData, setFormData] = useState({
    reason: '',
    reasonPreset: ''
  });
  const [actionId, setActionId] = useState(null);
  const [detailModal, setDetailModal] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [emailTargets, setEmailTargets] = useState([]);
  const [bulkReport, setBulkReport] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [printingNoteId, setPrintingNoteId] = useState(null);
  const pendingAutoPrintNoteIds = useRef(new Set());
  const autoPrintStartedNoteIds = useRef(new Set());

  // ── Opciones para el filtro de estado ──────────────────────────────────
  const statusOptions = [
    { label: 'Todos los estados', value: 'all' },
    { label: 'Autorizadas', value: 'autorizada' },
    { label: 'Emitidas', value: 'emitida' },
    { label: 'Pendientes', value: 'pendiente' },
    { label: 'Rechazadas', value: 'rechazada' },
    { label: 'Utilizadas', value: 'utilizada' },
    { label: 'Anuladas', value: 'anulada' },
    { label: 'Error', value: 'error' },
  ];

  const loadCreditNotes = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetchWithAuth(withReadScope('/einvoicing/credit-notes'));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudieron cargar las notas de crédito');
      if (!Array.isArray(data)) throw new Error('El servidor devolvió una lista de notas inválida');
      setNotes(data);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [withReadScope]);

  const loadInvoices = async () => {
    setInvoiceLoading(true);
    try {
      const res = await fetchWithAuth(withReadScope('/einvoicing/invoices?status=autorizada&limit=200'));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudieron cargar las facturas');
      if (!Array.isArray(data)) throw new Error('El servidor devolvió una lista de facturas inválida');
      setInvoices(data.filter(inv =>
        inv.status === 'autorizada' && getInvoiceBalance(inv) > 0
      ));
    } catch (err) {
      setInvoices([]);
      notify(err.message, true);
    } finally {
      setInvoiceLoading(false);
    }
  };

  const handleStartReturn = note => {
    const params = new URLSearchParams({
      credit_note_id: String(note.id),
      invoice_id: String(note.invoice_id)
    });
    navigate(`/app/pos/pos.returns?${params.toString()}`);
  };

  useEffect(() => {
    loadCreditNotes();
  }, [loadCreditNotes]);

  useEffect(() => {
    if (!notes.some(note => note.status === 'pendiente' || note.status === 'emitida')) return undefined;
    const timer = setInterval(() => loadCreditNotes(true), 10000);
    return () => clearInterval(timer);
  }, [notes, loadCreditNotes]);

  const notify = useCallback((msg, isError = false) => {
    if (isError) { setError(msg); setTimeout(() => setError(''), 6000); }
    else { setSuccess(msg); setTimeout(() => setSuccess(''), 5000); }
  }, []);

  const openCreateModal = async () => {
    setError('');
    setSelectedInvoice(null);
    setCreditMode('partial');
    setLineSelections([]);
    setFormData({ reason: '', reasonPreset: '' });
    setShowModal(true);
    await loadInvoices();
  };

  const handleInvoiceSelect = (invoice) => {
    setSelectedInvoice(invoice);
    setCreditMode('partial');
    setLineSelections(getInvoiceItems(invoice).map((item, index) => {
      const quantity = Number(item?.quantity ?? item?.qty ?? 1);
      return {
        selected: false,
        quantity: Math.max(0, quantity - getPreviouslyCreditedQuantity(invoice, item, index, notes))
      };
    }));
    setFormData({
      reason: '',
      reasonPreset: ''
    });
  };

  const setCreditNoteMode = mode => {
    setCreditMode(mode);
    if (mode === 'total' && selectedInvoice) {
      setLineSelections(getInvoiceItems(selectedInvoice).map((item, index) => {
        const quantity = Number(item?.quantity ?? item?.qty ?? 1);
        const available = Math.max(0,
          quantity - getPreviouslyCreditedQuantity(selectedInvoice, item, index, notes)
        );
        return { selected: available > 0, quantity: available };
      }));
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!selectedInvoice || !String(formData.reason || '').trim()) {
      setError('Seleccione una factura y escriba un motivo');
      return;
    }
    if (isFinalConsumer(selectedInvoice)) {
      setError('No se puede emitir una nota de crédito para una factura de Consumidor Final');
      return;
    }
    if (!isWithinCreditNoteLimit(selectedInvoice)) {
      setError('La nota de crédito solo puede emitirse dentro de los 12 meses de la factura original');
      return;
    }
    try {
      setSubmitting(true);
      const creditDetails = calculateCreditDetails(selectedInvoice, lineSelections, notes, creditMode);
      if (creditDetails.error) throw new Error(creditDetails.error);
      const { totals } = creditDetails;
      const itemsToCredit = creditDetails.items;
      const payload = {
        invoice_id: selectedInvoice.id,
        reason: String(formData.reason).trim(),
        items: itemsToCredit.map(i => ({
          source_index: i.source_index,
          product_id: i.product_id || i.productId || null,
          code: i.code || i.codigo || i.product_code,
          description: i.description,
          quantity: i.quantity_credited,
          unit_price: i.unit_price || 0,
          subtotal: i.subtotal_credited,
          discount_amount: i.discount_credited,
          iva_amount: i.iva_credited,
          iva_code: i.iva_code || 2,
          iva_percentage_code: i.iva_percentage_code,
          iva_rate_pct: i.iva_rate_pct
        })),
        subtotal: totals.subtotal,
        iva_amount: totals.ivaAmount,
        discount_amount: totals.discount,
        total: totals.total,
        customer_name: selectedInvoice.customer_name,
        customer_ruc: selectedInvoice.customer_ruc,
        customer_email: selectedInvoice.customer_email,
        reference_invoice: selectedInvoice.invoice_number
      };
      // ✅ Sin /api
      const res = await fetchWithAuth('/einvoicing/credit-notes', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al emitir nota de crédito');
      if (data.id != null) {
        pendingAutoPrintNoteIds.current.add(String(data.id));
      }
      notify('Nota de crédito creada; el envío al SRI se está procesando');
      setShowModal(false);
      await loadCreditNotes();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ── NUEVAS FUNCIONES PARA GESTIÓN CON SRI ─────────────────────────────

  // Reenviar nota de crédito al SRI
  const handleReenviarSri = async (note) => {
    setActionId(note.id);
    try {
      // ✅ Sin /api
      const res = await fetchWithAuth(`/einvoicing/credit-notes/${note.id}/resend`, {
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al reenviar al SRI');
      
      notify(`Reenvío de la nota ${note.reference_invoice || note.id} en proceso`);
      await loadCreditNotes();
    } catch (e) {
      notify(e.message, true);
    } finally {
      setActionId(null);
    }
  };

  // Descargar XML de nota de crédito
  const handleDownloadXml = async (note) => {
    try {
      await downloadNoteFile(note, 'credit_note', 'xml');
    } catch (e) {
      notify(e.message, true);
    }
  };

  const handleDownloadPdf = async (note) => {
    try {
      await downloadNoteFile(note, 'credit_note', 'pdf');
    } catch (e) {
      notify(e.message, true);
    }
  };

  const handlePrintCreditNote = useCallback(async (note, { automatic = false } = {}) => {
    if (note?.status !== 'autorizada' || !note.signed_xml || !note.access_key) {
      notify('La nota de crédito debe estar autorizada por el SRI para imprimirse', true);
      return false;
    }

    setPrintingNoteId(note.id);
    try {
      const configResponse = await fetchWithAuth('/einvoicing/config');
      const config = await configResponse.json();
      if (!configResponse.ok) {
        throw new Error(config.error || 'No se pudo cargar la configuración fiscal');
      }
      const items = typeof note.items === 'string' ? JSON.parse(note.items) : note.items;
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error('La nota de crédito no contiene detalles para imprimir');
      }
      const result = await print('printer_main', 'credit-note', {
        bizInfo: {
          ruc: config.ruc,
          company_name: config.razon_social,
          trade_name: config.nombre_comercial || config.razon_social,
          address: config.direccion_matriz
        },
        creditNote: {
          number: note.credit_note_number,
          reference_invoice: note.reference_invoice || note.invoice_number,
          date: note.emission_date,
          authorization_number: note.auth_number,
          authorization_date: note.auth_date,
          access_key: note.access_key
        },
        customer: { name: note.customer_name, id: note.customer_ruc },
        reason: note.reason,
        items,
        subtotal: note.subtotal,
        discount: note.discount_amount,
        iva: note.iva_amount,
        total: note.total
      });
      if (!result?.success) {
        throw new Error(result?.error || 'No se pudo imprimir la nota de crédito');
      }
      notify(automatic
        ? `Nota de crédito ${note.credit_note_number || note.id} autorizada e impresa`
        : `Nota de crédito ${note.credit_note_number || note.id} impresa`);
      return true;
    } catch (printError) {
      notify(printError.message || 'No se pudo imprimir la nota de crédito', true);
      return false;
    } finally {
      setPrintingNoteId(null);
    }
  }, [notify, print]);

  useEffect(() => {
    const printAuthorizedNotes = async () => {
      const queuedNotes = notes.filter(note =>
        pendingAutoPrintNoteIds.current.has(String(note.id)) &&
        note.status === 'autorizada' &&
        Boolean(note.signed_xml)
      );
      for (const note of queuedNotes) {
        const noteId = String(note.id);
        pendingAutoPrintNoteIds.current.delete(noteId);
        if (autoPrintStartedNoteIds.current.has(noteId)) continue;
        autoPrintStartedNoteIds.current.add(noteId);
        await handlePrintCreditNote(note, { automatic: true });
      }
    };
    printAuthorizedNotes();
  }, [notes, handlePrintCreditNote]);

  // ── FIN NUEVAS FUNCIONES ──────────────────────────────────────────────

  // ── Filtrado ──────────────────────────────────────────────────────────────
  const filtered = notes.filter(note => {
    const q = search.trim().toLowerCase();
    const matchSearch = !q ||
      (note.credit_note_number || '').toLowerCase().includes(q) ||
      (note.reference_invoice || '').toLowerCase().includes(q) ||
      (note.customer_name || '').toLowerCase().includes(q) ||
      (note.customer_ruc || '').toLowerCase().includes(q) ||
      String(note.reason || '').toLowerCase().includes(q) ||
      String(note.status || '').toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || note.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const openEmailModal = note => {
    if (!note || note.status !== 'autorizada' || !note.signed_xml) {
      notify('La Nota de Crédito debe estar autorizada para enviarse por correo', true);
      return;
    }
    setEmailTargets([note]);
  };

  const openNoteDetails = async note => {
    setDetailLoading(true);
    setDetailModal({ ...note, loading: true });
    try {
      const response = await fetchWithAuth(`/einvoicing/credit-notes/${note.id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo consultar la Nota de Crédito');
      setDetailModal(data);
    } catch (error) {
      setDetailModal(null);
      notify(error.message, true);
    } finally {
      setDetailLoading(false);
    }
  };

  const downloadableNotes = filtered.filter(note =>
    note.status === 'autorizada' && Boolean(note.signed_xml)
  );
  const resendableNotes = filtered.filter(note =>
    ['emitida', 'pendiente'].includes(note.status)
  );
  const downloadCount = downloadableNotes.length;
  const pendingCount = resendableNotes.length;

  const handleBulkDownload = async () => {
    if (bulkBusy) return;
    setBulkBusy(true);
    try {
      const result = await downloadNotesZip(downloadableNotes, 'credit_note', 'both');
      setBulkReport({
        title: 'Descarga de Notas de Crédito filtradas',
        results: result.results,
      });
    } catch (error) {
      notify(error.message, true);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleResendFiltered = async () => {
    if (!pendingCount) {
      notify('No hay Notas de Crédito pendientes en los filtros actuales', true);
      return;
    }
    if (!window.confirm(`¿Reenviar ${pendingCount} Nota(s) de Crédito pendiente(s) al SRI?`)) return;

    setActionId('all');
    let successCount = 0;
    let errorCount = 0;
    for (const note of resendableNotes) {
      try {
        const response = await fetchWithAuth(`/einvoicing/credit-notes/${note.id}/resend`, {
          method: 'POST',
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Error al reenviar');
        successCount += 1;
      } catch (error) {
        console.error(`Error reenviando Nota de Crédito ${note.credit_note_number || note.id}:`, error);
        errorCount += 1;
      }
    }

    await loadCreditNotes();
    setActionId(null);
    notify(`Reenviadas: ${successCount} exitosas, ${errorCount} fallidas`, errorCount > 0);
  };

  const hasFilters = search.trim() !== '' || statusFilter !== 'all' ||
    ((showBranchFilter || ownerBusinessFilter) && branchFilter !== 'all');

  const clearAllFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setBranchFilter('all');
  };

  const branchFilterControl = (showBranchFilter || ownerBusinessFilter) && (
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
        className="compact-page-filter"
        ariaLabel="Sucursal"
      />
    </div>
  );

  // ── Columnas para la tabla ──────────────────────────────────────────────
  const columns = [
    {
      accessor: 'credit_note_number',
      label: 'N° Nota',
      render: (item) => (
        <span className="cn-number" style={{ fontWeight: 600, color: 'var(--primary-color)' }}>
          {item.credit_note_number || '—'}
        </span>
      )
    },
    {
      accessor: 'invoice_number',
      label: 'Factura Relacionada',
      render: (item) => (
        <span style={{ color: 'var(--text-muted)' }}>
          {item.invoice_number || item.reference_invoice || '—'}
        </span>
      )
    },
    {
      accessor: 'customer',
      label: 'Cliente',
      render: (item) => (
        <div>
          <div style={{ fontWeight: 500 }}>{item.customer_name || '—'}</div>
          {item.customer_ruc && (
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>
              RUC: {item.customer_ruc}
            </div>
          )}
        </div>
      )
    },
    {
      accessor: 'reason',
      label: 'Motivo',
      render: (item) => (
        <span style={{ fontSize: '13px' }}>
          {item.reason?.length > 50 ? `${item.reason.substring(0, 50)}...` : item.reason || '—'}
        </span>
      )
    },
    {
      accessor: 'total',
      label: 'Total',
      align: 'right',
      render: (item) => (
        <span style={{ fontWeight: 600 }}>
          ${parseFloat(item.total || 0).toFixed(2)}
        </span>
      )
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => {
        const isAct = actionId === item.id || actionId === 'all';
        const isPendiente = item.status === 'emitida' || item.status === 'pendiente';
        const isRechazada = item.status === 'rechazada';
        const isAutorizada = item.status === 'autorizada';
        const isError = item.status === 'error';
        const canResend = isPendiente || isRechazada || isError;
        const returnStatus = item.physical_return_status || 'none';
        const hasCompletedReturn = returnStatus === 'completed';
        const returnActionLabel = returnStatus === 'partial'
          ? 'Continuar devolución'
          : 'Devolución';
        
        return (
          <ButtonGroup className="credit-notes-row-actions">
            <IconTextButton
              variant=""
              size="sm"
              icon={<Eye size={11} />}
              onClick={() => openNoteDetails(item)}
              tooltip="Consultar detalle fiscal y factura de sustento"
            >
              Ver
            </IconTextButton>
            {isAutorizada && item.signed_xml && (
              <IconTextButton
                variant="info"
                size="sm"
                icon={<Download size={11} />}
                onClick={() => handleDownloadPdf(item)}
                tooltip="Descargar PDF autorizado"
              >
                PDF
              </IconTextButton>
            )}
            {isAutorizada && item.signed_xml && canCreate && (
              <IconTextButton
                variant="blue"
                size="sm"
                icon={<Printer size={11} />}
                onClick={() => handlePrintCreditNote(item)}
                disabled={printingNoteId != null}
                loading={printingNoteId === item.id}
                tooltip="Imprimir la nota de crédito autorizada por el SRI"
              >
                Imprimir NC
              </IconTextButton>
            )}
            {isAutorizada && !hasCompletedReturn && (
              <IconTextButton
                variant="success"
                size="sm"
                icon={<RotateCcw size={11} />}
                onClick={() => handleStartReturn(item)}
                tooltip={returnStatus === 'partial'
                  ? 'Continuar la devolución física y consultar los vouchers emitidos'
                  : 'Registrar devolución física y emitir voucher'}
              >
                {returnActionLabel}
              </IconTextButton>
            )}
            {isAutorizada && item.signed_xml && (
              <IconTextButton
                variant="blue"
                size="sm"
                icon={<Download size={11} />}
                onClick={() => handleDownloadXml(item)}
                tooltip="Descargar XML firmado"
              >
                XML
              </IconTextButton>
            )}

            {canUpdate && canResend && (
              <IconTextButton
                variant="success"
                size="sm"
                icon={<Send size={11} />}
                onClick={() => handleReenviarSri(item)}
                disabled={isAct}
                loading={actionId === item.id}
                tooltip="Reenviar al SRI"
              >
                SRI
              </IconTextButton>
            )}

            {canUpdate && isAutorizada && item.signed_xml && (
              <IconTextButton
                variant="success"
                size="sm"
                icon={<Mail size={11} />}
                onClick={() => openEmailModal(item)}
                tooltip="Enviar PDF y XML firmado por correo"
              >
                Email
              </IconTextButton>
            )}
          </ButtonGroup>
        );
      }
    }
  ];

  // ── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = (
    <div className="compact-page-toolbar credit-notes-toolbar reports-products-style-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control">
        <span className="filter-toolbar-control-label">Buscar notas de crédito</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar por nota, factura, cliente o RUC..."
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
      {ownerBusinessFilter && branchFilterControl}
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox forceDropup={false}
          options={statusOptions}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          size="sm"
          filterable={false}
          className="compact-page-filter credit-status-filter"
        />
      </div>
      {!ownerBusinessFilter && branchFilterControl}
      {hasFilters && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<X size={14} />}
          onClick={clearAllFilters}
        >
          Limpiar
        </IconTextButton>
      )}
      <ButtonGroup className="credit-notes-toolbar-actions">
        {canUpdate && pendingCount > 0 && (
          <IconTextButton
            variant="warning"
            size="sm"
            icon={<Send size={14} />}
            onClick={handleResendFiltered}
            disabled={actionId === 'all' || bulkBusy}
            loading={actionId === 'all'}
          >
            Reenviar ({pendingCount})
          </IconTextButton>
        )}
        {downloadCount > 0 && (
          <IconTextButton
            variant={hasFilters ? 'purple' : 'success'}
            size="sm"
            icon={<Download size={14} />}
            onClick={handleBulkDownload}
            disabled={bulkBusy || actionId === 'all'}
            loading={bulkBusy}
          >
            {bulkBusy ? 'Preparando...' : `Descargar (${downloadCount})`}
          </IconTextButton>
        )}
        {notes.length > 0 && downloadCount === 0 && !loading && (
          <span className="einv-no-download-msg">
            {hasFilters ? 'Sin notas autorizadas en los filtros' : 'Sin notas autorizadas para descargar'}
          </span>
        )}
        {canCreate && <IconTextButton
          variant="primary"
          size="sm"
          icon={<FileText size={14} />}
          onClick={openCreateModal}
          disabled={invoiceLoading}
        >
          Nueva Nota de Crédito
        </IconTextButton>}
      </ButtonGroup>
    </div>
  );

  // ── Botón de refrescar ──────────────────────────────────────────────────
  const refreshButton = (
    <button
      onClick={loadCreditNotes}
      className="dashboard-refresh-btn-header"
      disabled={loading}
      title="Actualizar datos"
    >
      <RefreshCw size={18} className={loading ? 'spinning' : ''} />
      <span>{loading ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  const headerAction = refreshButton;

  const [itemsPerPage, setItemsPerPage] = useState(10);
  const creditDetails = selectedInvoice
    ? calculateCreditDetails(selectedInvoice, lineSelections, notes, creditMode)
    : null;
  const creditBalanceAfter = selectedInvoice && creditDetails?.totals
    ? roundMoney(getInvoiceBalance(selectedInvoice) - creditDetails.totals.total)
    : null;
  const isFullCredit = creditDetails?.totals &&
    creditBalanceAfter != null && creditBalanceAfter <= 0.01;

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Notas de Crédito Electrónicas"
      subtitle="Emisión, autorización y gestión de notas de crédito SRI"
      loading={loading}
      loadingContent={
        <TableSkeleton
          rows={5}
          columns={6}
          columnWidths={['1fr', '1.2fr', '1.6fr', '1.6fr', '0.8fr', '1.5fr']}
          title="Notas de crédito"
          subtitle="Cargando notas de crédito..."
          toolbarWidth={170}
          className="einvoicing-table-skeleton"
        />
      }
      headerAction={headerAction}
      className="compact-page-template"
      theme="business"
    >
      <div className="credit-notes-container">
        {/* Mensajes */}
        {error && !showModal && (
          <div className="alert-error">
            <AlertCircle size={16} /> {error}
          </div>
        )}
        {success && (
          <div className="alert-success">
            <Check size={16} /> {success}
          </div>
        )}

        {/* Tabla */}
        <Table
          data={filtered}
          columns={columns}
          keyField="id"
          title="Notas de crédito"
          subtitle={`${filtered.length} ${filtered.length === 1 ? 'nota de crédito' : 'notas de créditos'} encontradas`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 25, 50, 100]}
          onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
          loading={loading}
          emptyMessage={
            !loading && notes.length === 0 
              ? 'No hay notas de crédito emitidas' 
              : filtered.length === 0 && notes.length > 0
                ? 'Sin resultados para los filtros aplicados'
                : 'Cargando...'
          }
          striped
          hoverable
          bordered={false}
          className="einvoicing-compact-table cn-table"
          compact
        />

        <NoteDetailsModal
          isOpen={Boolean(detailModal)}
          detail={detailModal}
          loading={detailLoading}
          documentType="credit_note"
          onClose={() => {
            setDetailModal(null);
            setDetailLoading(false);
          }}
        />
        <NoteEmailModal
          isOpen={emailTargets.length > 0}
          notes={emailTargets}
          documentType="credit_note"
          onClose={() => setEmailTargets([])}
          onComplete={results => {
            const sent = results.filter(result => result.ok).length;
            const failed = results.length - sent;
            notify(
              failed
                ? `Correo: ${sent} enviado(s), ${failed} fallido(s). Revisa el resultado por comprobante.`
                : `${sent} correo(s) enviado(s) con PDF y XML firmado.`,
              failed > 0
            );
          }}
        />
        <Modal
          isOpen={Boolean(bulkReport)}
          onClose={() => setBulkReport(null)}
          title={bulkReport?.title || 'Resultado de descarga'}
          size="md"
          footer={
            <IconTextButton variant="" size="sm" icon={<X size={14} />} onClick={() => setBulkReport(null)}>
              Cerrar
            </IconTextButton>
          }
        >
          <div style={{ display: 'grid', gap: 6, maxHeight: '50vh', overflowY: 'auto' }}>
            {(bulkReport?.results || []).map(result => (
              <div key={result.number} style={{ color: result.ok ? '#15803d' : '#b91c1c' }}>
                <strong>{result.number}</strong>: {result.message}
              </div>
            ))}
          </div>
        </Modal>

        <Modal
          closeOnOverlayClick={false}
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          title="Crear Nota de Crédito"
          size="lg"
          className="credit-note-create-modal"
          footer={
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="md"
                icon={<X size={14} />}
                onClick={() => setShowModal(false)}
                disabled={submitting}
              >
                Cerrar
              </IconTextButton>
              <IconTextButton
                variant="primary"
                size="md"
                icon={<FileText size={14} />}
                onClick={handleSubmit}
                disabled={submitting || invoiceLoading || !selectedInvoice || !creditDetails?.totals}
                loading={submitting}
              >
                {submitting ? 'Procesando...' : 'Emitir Nota de Crédito'}
              </IconTextButton>
            </ButtonGroup>
          }
        >
          <div className="credit-note-create-body">
            {error && (
              <div className="alert-error" role="alert">
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <section className="credit-note-form-section">
              <h3 className="credit-note-section-title">
                <FileText size={15} /> Factura de sustento
              </h3>
              <div className="credit-note-form-grid">
                <div className="credit-note-form-field full-width">
                  <label htmlFor="credit-note-invoice">Factura autorizada *</label>
                  <select
                    id="credit-note-invoice"
                    disabled={invoiceLoading || submitting}
                    onChange={e => {
                      const invoice = invoices.find(i => String(i.id) === e.target.value);
                      handleInvoiceSelect(invoice || null);
                    }}
                    value={selectedInvoice ? String(selectedInvoice.id) : ''}
                  >
                    <option value="">{invoiceLoading ? 'Cargando facturas...' : '-- Seleccionar factura --'}</option>
                    {invoices.map(inv => {
                      const remaining = getInvoiceBalance(inv);
                      const blockedReason = isFinalConsumer(inv)
                        ? 'Consumidor Final: no aplica NC'
                        : !isWithinCreditNoteLimit(inv)
                          ? 'Fuera del plazo de 12 meses'
                          : null;
                      return (
                        <option key={inv.id} value={inv.id} disabled={Boolean(blockedReason)}>
                          {inv.invoice_number} · {inv.customer_name} · ${remaining.toFixed(2)} disponible
                          {blockedReason ? ` (${blockedReason})` : ''}
                        </option>
                      );
                    })}
                  </select>
                  {!invoiceLoading && invoices.length === 0 && (
                    <small>No hay facturas autorizadas con saldo disponible.</small>
                  )}
                  <small>Las facturas de Consumidor Final y fuera del plazo de 12 meses aparecen bloqueadas.</small>
                </div>
              </div>
            </section>

            {selectedInvoice && (
              <>
                <section className="credit-note-form-section">
                  <h3 className="credit-note-section-title">
                    <FileText size={15} /> Datos del cliente y saldo
                  </h3>
                  <div className="credit-note-summary-grid">
                    <div className="credit-note-summary-item">
                      <label>Cliente</label>
                      <span>{selectedInvoice.customer_name || '—'}</span>
                    </div>
                    <div className="credit-note-summary-item">
                      <label>RUC / CI</label>
                      <span>{selectedInvoice.customer_ruc || '—'}</span>
                    </div>
                    <div className="credit-note-summary-item">
                      <label>Total de factura</label>
                      <span>${Number(selectedInvoice.total || 0).toFixed(2)}</span>
                    </div>
                    <div className="credit-note-summary-item credit-note-balance">
                      <label>Saldo disponible</label>
                      <span>${getInvoiceBalance(selectedInvoice).toFixed(2)}</span>
                    </div>
                  </div>
                </section>

                <section className="credit-note-form-section">
                  <h3 className="credit-note-section-title"><FileText size={15} /> Selección y motivo</h3>
                  <div className="credit-note-mode-switch" role="group" aria-label="Tipo de nota de crédito">
                    <button
                      type="button"
                      className={creditMode === 'partial' ? 'active' : ''}
                      aria-pressed={creditMode === 'partial'}
                      disabled={submitting}
                      onClick={() => setCreditNoteMode('partial')}
                    >
                      NC parcial
                    </button>
                    <button
                      type="button"
                      className={creditMode === 'total' ? 'active' : ''}
                      aria-pressed={creditMode === 'total'}
                      disabled={submitting}
                      onClick={() => setCreditNoteMode('total')}
                    >
                      NC Total (anular factura)
                    </button>
                  </div>
                  <div className="credit-note-form-grid">
                    <div className="credit-note-form-field">
                      <label htmlFor="credit-note-reason-preset">Motivo sugerido</label>
                      <select
                        id="credit-note-reason-preset"
                        value={formData.reasonPreset}
                        disabled={submitting}
                        onChange={e => {
                          const preset = CREDIT_NOTE_REASON_PRESETS.find(option => option.value === e.target.value);
                          setFormData({
                            ...formData,
                            reasonPreset: e.target.value,
                            reason: e.target.value === 'otro' ? '' : preset?.label || ''
                          });
                        }}
                      >
                        <option value="">-- Seleccionar motivo --</option>
                        {CREDIT_NOTE_REASON_PRESETS.map(option => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="credit-note-form-field full-width">
                      <label htmlFor="credit-note-reason">Detalle del motivo SRI *</label>
                      <textarea
                        id="credit-note-reason"
                        rows="2"
                        maxLength={300}
                        value={formData.reason}
                        disabled={submitting}
                        onChange={e => setFormData({ ...formData, reason: e.target.value })}
                        placeholder="Describe la razón de la devolución, descuento o corrección"
                      />
                      <small>El SRI recibe el motivo como texto libre (máximo 300 caracteres); puedes editar la sugerencia.</small>
                    </div>
                  </div>
                </section>

                <section className="credit-note-form-section">
                  <h3 className="credit-note-section-title">Productos y cantidades</h3>
                  <div className="credit-note-products">
                    {getInvoiceItems(selectedInvoice).map((item, index) => {
                      const selection = lineSelections[index] || { selected: false, quantity: 0 };
                      const sourceQuantity = Number(item?.quantity ?? item?.qty ?? 1);
                      const availableQuantity = Math.max(0,
                        sourceQuantity - getPreviouslyCreditedQuantity(selectedInvoice, item, index, notes)
                      );
                      const calculated = creditDetails?.items?.find(line => line.source_index === index);
                      const rate = getIvaRate(item);
                      return (
                        <div className="credit-note-product-row" key={`${item.product_id || item.code || index}-${index}`}>
                          <label className="credit-note-product-select">
                            <input
                              type="checkbox"
                              checked={selection.selected}
                              disabled={submitting || availableQuantity <= 0}
                              onChange={e => setLineSelections(current => current.map((line, lineIndex) =>
                                lineIndex === index ? { ...line, selected: e.target.checked } : line
                              ))}
                            />
                            <span className="credit-note-line-name">{item.description || item.name || 'Producto'}</span>
                          </label>
                          <label className="credit-note-quantity">
                            <span>Cantidad</span>
                            <input
                              type="number"
                              min="0.001"
                              max={availableQuantity}
                              step="0.001"
                              value={selection.quantity}
                              disabled={submitting || !selection.selected || availableQuantity <= 0}
                              aria-label={`Cantidad a acreditar de ${item.description || item.name || 'producto'}`}
                              onChange={e => setLineSelections(current => current.map((line, lineIndex) =>
                                lineIndex === index ? { ...line, quantity: e.target.value } : line
                              ))}
                            />
                            <small>Disponible: {availableQuantity.toFixed(3)}</small>
                          </label>
                          <span className="credit-note-product-tax">
                            IVA {rate}% · ${Number(calculated?.iva_credited || 0).toFixed(2)}
                          </span>
                          <strong>${Number(calculated?.subtotal_credited || 0).toFixed(2)}</strong>
                        </div>
                      );
                    })}
                  </div>
                  {creditDetails?.error && (
                    <small role="alert" className="credit-note-field-error">{creditDetails.error}</small>
                  )}
                  {creditDetails?.totals && (
                    <p className={isFullCredit ? 'credit-note-impact total' : 'credit-note-impact'}>
                      {isFullCredit
                        ? 'Esta NC cubrirá todo el saldo disponible de la factura (anulación total por NC).'
                        : `NC parcial: la factura sigue vigente con saldo $${creditBalanceAfter.toFixed(2)}.`}
                    </p>
                  )}
                </section>

                {creditDetails?.items && (
                  <section className="credit-note-form-section">
                    <h3 className="credit-note-section-title">Detalle calculado</h3>
                    <div className="credit-note-lines">
                      {creditDetails.items.map((item, idx) => (
                        <div key={`${item.product_id || item.code || 'item'}-${idx}`} className="credit-note-line">
                          <span className="credit-note-line-name">{item.description}</span>
                          <span>{Number(item.quantity_credited).toFixed(3)} un.</span>
                          <span>IVA {Number(item.iva_rate_pct)}% (${Number(item.iva_credited || 0).toFixed(2)})</span>
                          <strong>${(Number(item.subtotal_credited) || 0).toFixed(2)}</strong>
                        </div>
                      ))}
                    </div>
                    {creditDetails.totals && (
                      <div className="credit-note-totals">
                        <span>Subtotal ${creditDetails.totals.subtotal.toFixed(2)}</span>
                        <span>Descuento ${creditDetails.totals.discount.toFixed(2)}</span>
                        <span>IVA ${creditDetails.totals.ivaAmount.toFixed(2)}</span>
                        <strong>Total NC ${creditDetails.totals.total.toFixed(2)}</strong>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </Modal>
      </div>
    </PageTemplate>
  );
}