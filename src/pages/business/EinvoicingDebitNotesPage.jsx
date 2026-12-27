import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import OwnerBusinessFilter from '../../components/General/OwnerBusinessFilter';
import Modal from '../../components/General/Modal';
import { ButtonGroup, IconTextButton } from '../../components/General/Button';
import { useToast } from '../../components/Toast';
import { AlertCircle, Check, X, FileText, Send, Download, RefreshCw, Eye, Mail } from 'react-feather';
import { fetchWithAuth } from '../../config/apiBase_';
import {
  downloadNoteFile,
  downloadNotesZip,
  NoteDetailsModal,
  NoteEmailModal,
} from '../../components/Einvoicing/NoteOperations';
import '../../styles/CreditNotes.css';
import '../../styles/DebitNotesPage.css';
import '../../styles/EinvoicingCompactTables.css';
import '../../styles/General/Components/FilterToolbarLabels.css';
import useEinvoicingPageAccess from '../../hooks/useEinvoicingPageAccess';
import { useSession } from '../../context/SessionContext';

export default function DebitNotesPage({ ownerBusinessFilter = null } = {}) {
  const { showToast, ToastContainer } = useToast();
  const { branches = [] } = useSession();
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const {
    canCreate,
    canUpdate,
    branchFilter,
    setBranchFilter,
    showBranchFilter,
    withReadScope,
  } = useEinvoicingPageAccess('einvoicing.debit_notes');
  const [notes,      setNotes     ] = useState([]);
  const hasLoadedNotesRef = useRef(false);
  const [invoices,   setInvoices  ] = useState([]);
  const [loading,    setLoading   ] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadError,  setLoadError ] = useState('');
  const [formError,  setFormError ] = useState('');
  const [showModal,  setShowModal ] = useState(false);
  const [selInvoice, setSelInvoice] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);
  const [formData,   setFormData  ] = useState({
    reason: '',
  });
  const [details, setDetails] = useState([]);
  const [detailModal, setDetailModal] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [emailTargets, setEmailTargets] = useState([]);
  const [bulkReport, setBulkReport] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    setLoading(true);
    setRefreshing(true);
    try {
      const res  = await fetchWithAuth(withReadScope('/einvoicing/debit-notes'));
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || data.message || 'No se pudieron cargar las notas de débito');
      }
      const data = await res.json();
      setNotes(Array.isArray(data) ? data : []);
    } catch (e) {
      setLoadError(e.message);
      showToastRef.current(e.message || 'Error al cargar notas de débito', 'error');
    } finally {
      hasLoadedNotesRef.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, [withReadScope]);

  const loadInvoices = async () => {
    try {
      const res  = await fetchWithAuth(withReadScope('/einvoicing/invoices?limit=200'));
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || data.message || 'No se pudieron cargar las facturas');
      }
      const data = await res.json();
      setInvoices(Array.isArray(data)
        ? data.filter(i => i.status === 'autorizada').map(invoice => ({
            ...invoice,
            items: Array.isArray(invoice.items)
              ? invoice.items
              : (typeof invoice.items === 'string'
                  ? (() => { try { return JSON.parse(invoice.items); } catch { return []; } })()
                  : [])
          }))
        : []);
    } catch (e) {
      setFormError(e.message);
    }
  };

  useEffect(() => { load(); }, [load]);

  const openModal = async () => {
    await loadInvoices();
    setSelInvoice(null);
    setFormData({ reason: '' });
    setDetails([]);
    setFormError('');
    setShowModal(true);
  };

  const filteredNotes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return notes.filter(note => {
      const matchesSearch = !query || [
        note.debit_note_number,
        note.reference_invoice,
        note.reason,
        note.customer_name,
        note.customer_ruc
      ].some(value => String(value || '').toLowerCase().includes(query));
      const normalizedStatus = ['procesando', 'processing'].includes(note.status) ? 'en_proceso' : note.status;
      const matchesStatus = statusFilter === 'all' || normalizedStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [notes, search, statusFilter]);

  const hasActiveFilters = Boolean(
    search.trim() || statusFilter !== 'all' ||
    ((showBranchFilter || ownerBusinessFilter) && branchFilter !== 'all')
  );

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

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setBranchFilter('all');
  };

  const calcTotals = () => {
    const codeMap = { 0: 0, 5: 5, 8: 8, 12: 2, 13: 10, 14: 3, 15: 4 };
    const groups = new Map();
    let subtotal = 0;
    let iva = 0;
    details.forEach(detail => {
      const amount = parseFloat(detail.amount) || 0;
      subtotal += amount;
      let rate = 0;
      let code = 0;
      if (detail.type === 'product') {
        const item = selInvoice && Array.isArray(selInvoice.items)
          ? selInvoice.items[Number(detail.source_item_index)]
          : null;
        rate = Number(item?.iva_rate_pct ?? item?.iva_rate ?? item?.tax_rate_pct);
        if (!Number.isFinite(rate)) rate = 0;
        code = Number(item?.iva_percentage_code ?? item?.codigoPorcentaje) || codeMap[rate] || 0;
      } else if (detail.tax_treatment === 'gravado') {
        rate = parseFloat(detail.tax_rate) || 0;
        code = codeMap[rate] || 0;
      } else if (detail.tax_treatment === 'no_objeto') {
        code = 6;
      } else if (detail.tax_treatment === 'exento') {
        code = 7;
      }
      const ivaAmount = ['product', 'gravado'].includes(detail.type === 'product' ? 'product' : detail.tax_treatment)
        ? amount * (rate / 100)
        : 0;
      iva += ivaAmount;
      const key = `${code}:${rate}`;
      const group = groups.get(key) || { code, rate, base: 0, iva: 0 };
      group.base += amount;
      group.iva += ivaAmount;
      groups.set(key, group);
    });
    subtotal = Math.round(subtotal * 100) / 100;
    iva = Math.round(iva * 100) / 100;
    return {
      subtotal,
      iva,
      grandTotal: Math.round((subtotal + iva) * 100) / 100,
      groups: [...groups.values()],
      addVal: details.filter(detail => detail.type === 'general').reduce((sum, detail) => sum + (parseFloat(detail.amount) || 0), 0),
      interest: details.filter(detail => /inter[eé]s|mora/i.test(detail.description)).reduce((sum, detail) => sum + (parseFloat(detail.amount) || 0), 0),
      total: subtotal
    };
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!selInvoice)         { setFormError('Selecciona una factura'); return; }
    if (!formData.reason)    { setFormError('Escribe el motivo'); return; }
    if (details.length === 0) { setFormError('Agrega al menos un detalle de cargo'); return; }
    const { grandTotal } = calcTotals();
    if (grandTotal <= 0)     { setFormError('El valor a debitar debe ser mayor a 0'); return; }
    if (['9999999999', '9999999999999', '9999999999998'].includes(String(selInvoice.customer_ruc || '').replace(/\D/g, ''))) {
      setFormError('Las notas de débito no aplican a Consumidor Final');
      return;
    }
    const invalidDetail = details.find(detail =>
      !String(detail.description || '').trim() ||
      !(parseFloat(detail.amount) > 0) ||
      (detail.type === 'general' && (
        !detail.tax_treatment ||
        (detail.tax_treatment === 'gravado' && !detail.tax_rate) ||
        (Number(detail.tax_rate) === 8 && detail.tax_period_verified !== true) ||
        ([12, 14].includes(Number(detail.tax_rate)))
      )) ||
      (detail.type === 'product' && detail.source_item_index === '')
    );
    if (invalidDetail) {
      setFormError('Completa descripción, monto y clasificación tributaria de cada detalle');
      return;
    }

    try {
      setSubmitting(true);
      setFormError('');
      const payload = {
        invoice_id:        selInvoice.id,
        reference_invoice: selInvoice.invoice_number,
        reason:            formData.reason,
        details,
        reasons: [{ razon: formData.reason, valor: grandTotal }],
        customer_name:     selInvoice.customer_name,
        customer_ruc:      selInvoice.customer_ruc,
        customer_email:    selInvoice.customer_email,
      };
      const res = await fetchWithAuth('/einvoicing/debit-notes', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error || 'Error al emitir'); }
      showToast('Nota de débito creada. La emisión se procesa en segundo plano.', 'success');
      setShowModal(false);
      load();
    } catch (e) {
      setFormError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async (noteId) => {
    try {
      const res = await fetchWithAuth(`/einvoicing/debit-notes/${noteId}/resend`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'No se pudo reenviar la Nota de Débito');
      }
      showToast('Reenvío de Nota de Débito solicitado.', 'success');
      load();
    } catch (e) {
      showToast(e.message || 'No se pudo reenviar la Nota de Débito', 'error');
    }
  };

  const openEmailModal = note => {
    if (!note || note.status !== 'autorizada' || !note.signed_xml) {
      showToast('La Nota de Débito debe estar autorizada para enviarse por correo', 'error');
      return;
    }
    setEmailTargets([note]);
  };

  const openNoteDetails = async note => {
    setDetailLoading(true);
    setDetailModal(note);
    try {
      const response = await fetchWithAuth(`/einvoicing/debit-notes/${note.id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo consultar la Nota de Débito');
      setDetailModal(data);
    } catch (error) {
      setDetailModal(null);
      showToast(error.message, 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDownload = async (note, format) => {
    try {
      await downloadNoteFile(note, 'debit_note', format);
    } catch (error) {
      showToast(error.message || `No se pudo descargar ${format.toUpperCase()}`, 'error');
    }
  };

  const downloadableNotes = filteredNotes.filter(note =>
    note.status === 'autorizada' && Boolean(note.signed_xml)
  );
  const downloadCount = downloadableNotes.length;

  const handleBulkDownload = async () => {
    if (bulkBusy) return;
    setBulkBusy(true);
    try {
      const result = await downloadNotesZip(downloadableNotes, 'debit_note', 'both');
      setBulkReport({
        title: 'Descarga de Notas de Débito filtradas',
        results: result.results,
      });
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const totals = selInvoice ? calcTotals() : null;

  const refreshButton = (
    <IconTextButton
      variant="secondary"
      size="sm"
      icon={<RefreshCw size={14} className={refreshing ? 'debit-notes-spinning' : ''} />}
      onClick={load}
      disabled={refreshing}
      title="Actualizar listado"
    >
      {refreshing ? 'Actualizando...' : 'Actualizar'}
    </IconTextButton>
  );

  if (loading && !hasLoadedNotesRef.current) {
    return (
      <PageTemplate
        title="Notas de Débito Electrónicas"
        subtitle="Emisión y gestión de notas de débito SRI"
        loading={false}
        error={loadError}
        onRetry={load}
        className="compact-page-template"
        headerAction={refreshButton}
        theme="business"
      >
        <TableSkeleton
          rows={5}
          columns={6}
          columnWidths={['1fr', '1.2fr', '1.6fr', '1.6fr', '0.8fr', '1.5fr']}
          title="Notas de débito"
          subtitle="Cargando notas de débito..."
          toolbarWidth={240}
          className="einvoicing-table-skeleton"
        />
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Notas de Débito Electrónicas"
      subtitle="Emisión y gestión de notas de débito SRI"
      error={loadError}
      onRetry={load}
      className="compact-page-template"
      headerAction={refreshButton}
      theme="business"
    >
      <div className="debit-notes-page">
        <Table
          data={filteredNotes}
          columns={[
            {
              accessor: 'debit_note_number',
              label: 'N° NOTA',
              render: note => (
                <strong className="debit-notes-number">
                  {note.debit_note_number || `DN-${String(note.id).padStart(9, '0')}`}
                </strong>
              )
            },
            {
              accessor: 'reference_invoice',
              label: 'FACTURA RELACIONADA',
              render: note => <span>{note.reference_invoice || '—'}</span>
            },
            {
              accessor: 'customer',
              label: 'CLIENTE',
              render: note => (
                <div>
                  <div style={{ fontWeight: 500 }}>{note.customer_name || '—'}</div>
                  {note.customer_ruc && (
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>
                      RUC: {note.customer_ruc}
                    </div>
                  )}
                </div>
              )
            },
            {
              accessor: 'reason',
              label: 'MOTIVO',
              render: note => (
                <span className="debit-notes-reason" title={note.reason || ''}>
                  {note.reason || '—'}
                </span>
              )
            },
            {
              accessor: 'total',
              label: 'TOTAL',
              align: 'right',
              render: note => <strong className="debit-notes-total">${parseFloat(note.total || 0).toFixed(2)}</strong>
            },
            {
              accessor: 'actions',
              label: 'ACCIONES',
              align: 'center',
              searchable: false,
              render: note => (
                <ButtonGroup className="credit-notes-row-actions debit-notes-row-actions">
                  <IconTextButton
                    variant=""
                    size="sm"
                    icon={<Eye size={13} />}
                    title="Consultar detalle fiscal y factura de sustento"
                    ariaLabel={`Consultar ${note.debit_note_number || 'Nota de Débito'}`}
                    onClick={() => openNoteDetails(note)}
                  >
                    Ver
                  </IconTextButton>
                  {note.status === 'autorizada' ? (
                    note.signed_xml ? (
                      <>
                        <IconTextButton
                          variant="info"
                          size="sm"
                          icon={<Download size={11} />}
                          title="Descargar PDF"
                          ariaLabel={`Descargar PDF de ${note.debit_note_number || 'nota de débito'}`}
                          onClick={() => handleDownload(note, 'pdf')}
                        >
                          PDF
                        </IconTextButton>
                        <IconTextButton
                          variant="blue"
                          size="sm"
                          icon={<Download size={11} />}
                          title="Descargar XML"
                          ariaLabel={`Descargar XML de ${note.debit_note_number || 'nota de débito'}`}
                          onClick={() => handleDownload(note, 'xml')}
                        >
                          XML
                        </IconTextButton>
                        {canUpdate && (
                          <IconTextButton
                            variant="success"
                            size="sm"
                            icon={<Mail size={11} />}
                            title="Enviar PDF y XML firmado por correo"
                            ariaLabel={`Enviar ${note.debit_note_number || 'Nota de Débito'} por correo`}
                            onClick={() => openEmailModal(note)}
                          >
                            Email
                          </IconTextButton>
                        )}
                      </>
                    ) : null
                  ) : canUpdate ? (
                    <IconTextButton
                      variant="success"
                      size="sm"
                      icon={<Send size={11} />}
                      title="Reenviar al SRI"
                      ariaLabel={`Reenviar ${note.debit_note_number || 'nota de débito'} al SRI`}
                      onClick={() => resend(note.id)}
                    >
                      SRI
                    </IconTextButton>
                  ) : null}
                </ButtonGroup>
              )
            }
          ]}
          keyField="id"
          searchable={false}
          pagination
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 25, 50, 100]}
          onItemsPerPageChange={setItemsPerPage}
          loading={loading}
          className="einvoicing-compact-table debit-notes-table"
          tableClassName="debit-notes-table-grid"
          compact
          title="Notas de débito"
          subtitle={`${filteredNotes.length} ${filteredNotes.length === 1 ? 'nota de débito' : 'notas de débito'} encontradas`}
          emptyMessage={hasActiveFilters ? 'No hay resultados para los filtros seleccionados' : 'Aún no hay notas de débito'}
          toolbar={
            <div className="compact-page-toolbar credit-notes-toolbar debit-notes-toolbar reports-products-style-toolbar">
              <div className="filter-toolbar-control reports-products-style-search-control">
                <span className="filter-toolbar-control-label">Buscar notas de débito</span>
                <SearchInput
                  className="compact-page-search"
                  value={search}
                  onChange={setSearch}
                  placeholder="Buscar por nota, factura, cliente o motivo..."
                  size="sm"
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
                <CustomCombobox
                  options={[
                  { label: 'Todos los estados', value: 'all' },
                  { label: 'Pendiente', value: 'pendiente' },
                  { label: 'Procesando', value: 'en_proceso' },
                  { label: 'Autorizada', value: 'autorizada' },
                  { label: 'Rechazada', value: 'rechazada' },
                  { label: 'Error', value: 'error' },
                ]}
                value={statusFilter}
                onChange={setStatusFilter}
                placeholder="Todos los estados"
                filterable={false}
                size="sm"
                  className="compact-page-filter credit-status-filter"
                />
              </div>
              {!ownerBusinessFilter && branchFilterControl}
              {hasActiveFilters && (
                <IconTextButton
                  variant=""
                  size="sm"
                  icon={<X size={14} />}
                  onClick={clearFilters}
                >
                  Limpiar
                </IconTextButton>
              )}
              <ButtonGroup className="credit-notes-toolbar-actions">
                {downloadCount > 0 && (
                  <IconTextButton
                    variant={hasActiveFilters ? 'purple' : 'success'}
                    size="sm"
                    icon={<Download size={14} />}
                    onClick={handleBulkDownload}
                    disabled={bulkBusy}
                    loading={bulkBusy}
                  >
                    {bulkBusy ? 'Preparando...' : `Descargar (${downloadCount})`}
                  </IconTextButton>
                )}
                {notes.length > 0 && downloadCount === 0 && !loading && (
                  <span className="einv-no-download-msg">
                    {hasActiveFilters ? 'Sin notas autorizadas en los filtros' : 'Sin notas autorizadas para descargar'}
                  </span>
                )}
                {canCreate && <IconTextButton
                  variant="primary"
                  size="sm"
                  icon={<FileText size={14} />}
                  onClick={openModal}
                >
                  Nueva Nota de Débito
                </IconTextButton>}
              </ButtonGroup>
            </div>
          }
        />
        <NoteDetailsModal
          isOpen={Boolean(detailModal)}
          detail={detailModal}
          loading={detailLoading}
          documentType="debit_note"
          onClose={() => {
            setDetailModal(null);
            setDetailLoading(false);
          }}
        />
        <NoteEmailModal
          isOpen={emailTargets.length > 0}
          notes={emailTargets}
          documentType="debit_note"
          onClose={() => setEmailTargets([])}
          onComplete={results => {
            const sent = results.filter(result => result.ok).length;
            const failed = results.length - sent;
            showToast(
              failed
                ? `Correo: ${sent} enviado(s), ${failed} fallido(s). Revisa el resultado por comprobante.`
                : `${sent} correo(s) enviado(s) con PDF y XML firmado.`,
              failed ? 'error' : 'success'
            );
          }}
        />
        <Modal
          isOpen={Boolean(bulkReport)}
          onClose={() => setBulkReport(null)}
          title={bulkReport?.title || 'Resultado de descarga'}
          size="md"
          footer={
            <IconTextButton variant="secondary" size="sm" icon={<X size={14} />} onClick={() => setBulkReport(null)}>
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
        <ToastContainer />

        {showModal && (
          <Modal
            isOpen={showModal}
            onClose={() => !submitting && setShowModal(false)}
            title="Emitir Nota de Débito"
            size="xl"
            closeOnOverlayClick={!submitting}
            closeOnEscape={!submitting}
            className="debit-notes-modal credit-note-create-modal"
            footer={
              <ButtonGroup>
                <IconTextButton
                  variant=""
                  size="sm"
                  icon={<X size={14} />}
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                >
                  Cancelar
                </IconTextButton>
                <IconTextButton
                  variant="success"
                  size="sm"
                  icon={<Check size={14} />}
                  onClick={handleSubmit}
                  loading={submitting}
                  disabled={submitting}
                >
                  {submitting ? 'Emitiendo…' : 'Emitir Nota de Débito'}
                </IconTextButton>
              </ButtonGroup>
            }
          >
            <div className="credit-note-create-body">
              {formError && <div className="alert-error debit-notes-form-error"><AlertCircle size={15} />{formError}</div>}

                <div className="credit-note-form-section">
                  <div className="credit-note-section-title"><FileText size={14} />Factura de sustento</div>
                  <div className="credit-note-form-grid">
                    <div className="credit-note-form-field full-width">
                      <label>Factura a debitar *</label>
                      <select onChange={e => {
                        const inv = invoices.find(i => i.id === e.target.value) || null;
                        setSelInvoice(inv);
                        setDetails([]);
                      }}>
                        <option value="">— Seleccionar factura autorizada —</option>
                        {invoices.map(inv => (
                          <option key={inv.id} value={inv.id}>
                            {inv.invoice_number} · {inv.customer_name} · ${parseFloat(inv.total || 0).toFixed(2)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {selInvoice && (
                  <div className="credit-note-form-section">
                    <div className="credit-note-summary-grid">
                      <div className="credit-note-summary-item"><label>Cliente</label><span>{selInvoice.customer_name || '—'}</span></div>
                      <div className="credit-note-summary-item"><label>Identificación</label><span>{selInvoice.customer_ruc || '—'}</span></div>
                      <div className="credit-note-summary-item"><label>Total factura</label><span>${parseFloat(selInvoice.total || 0).toFixed(2)}</span></div>
                      <div className="credit-note-summary-item credit-note-balance"><label>Documento</label><span>{selInvoice.invoice_number}</span></div>
                    </div>
                  </div>
                )}

                <div className="credit-note-form-section">
                  <div className="credit-note-section-title"><AlertCircle size={14} />Cargo y motivo</div>
                  <div className="credit-note-form-grid">
                    <div className="credit-note-form-field full-width">
                      <label>Motivo *</label>
                      <textarea
                        rows={2}
                        value={formData.reason}
                        onChange={e => setFormData({ ...formData, reason: e.target.value })}
                        placeholder="Interés por mora, ajuste de precio, gasto adicional…"
                      />
                    </div>
                  </div>
                </div>

                {selInvoice && (
                  <div className="credit-note-form-section">
                    <div className="credit-note-section-title">Detalles del cargo</div>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setDetails([...details, { type: 'general', description: '', amount: '', tax_treatment: '' }])}
                      >
                        Agregar cargo general
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setDetails([...details, { type: 'product', description: '', amount: '', source_item_index: '' }])}
                      >
                        Agregar cargo por producto
                      </button>
                    </div>

                    {details.map((detail, index) => (
                      <div key={index} className="credit-note-form-grid" style={{ marginBottom: 8, padding: 8, border: '1px solid var(--border-color, #e2e8f0)', borderRadius: 6 }}>
                        <div className="credit-note-form-field">
                          <label>{detail.type === 'product' ? 'Producto de la factura' : 'Tipo de cargo'}</label>
                          {detail.type === 'product' ? (
                            <select
                              value={detail.source_item_index}
                              onChange={e => {
                                const sourceIndex = e.target.value;
                                const item = selInvoice.items?.[Number(sourceIndex)];
                                const next = [...details];
                                next[index] = {
                                  ...next[index],
                                  source_item_index: sourceIndex,
                                  description: item?.description || item?.name || `Producto ${Number(sourceIndex) + 1}`
                                };
                                setDetails(next);
                              }}
                            >
                              <option value="">Seleccionar producto</option>
                              {(Array.isArray(selInvoice.items) ? selInvoice.items : []).map((item, itemIndex) => (
                                <option key={itemIndex} value={itemIndex}>
                                  {item.description || item.name || `Producto ${itemIndex + 1}`}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <select
                              value={detail.description}
                              onChange={e => {
                                const next = [...details];
                                next[index] = { ...next[index], description: e.target.value };
                                setDetails(next);
                              }}
                            >
                              <option value="">Seleccionar cargo</option>
                              <option value="Interés por mora">Interés por mora</option>
                              <option value="Recargo adicional">Recargo adicional</option>
                              <option value="Ajuste de precio">Ajuste de precio</option>
                              <option value="Otro cargo">Otro cargo</option>
                            </select>
                          )}
                        </div>
                        <div className="credit-note-form-field">
                          <label>Monto base ($)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={detail.amount}
                            onChange={e => {
                              const next = [...details];
                              next[index] = { ...next[index], amount: e.target.value };
                              setDetails(next);
                            }}
                          />
                        </div>
                        {detail.type === 'general' && (
                          <div className="credit-note-form-field full-width">
                            <label>Clasificación tributaria *</label>
                            <select
                              value={detail.tax_treatment}
                              onChange={e => {
                                const next = [...details];
                                next[index] = { ...next[index], tax_treatment: e.target.value };
                                setDetails(next);
                              }}
                            >
                              <option value="">Seleccionar clasificación</option>
                              <option value="tasa0">Tarifa 0%</option>
                              <option value="gravado">Gravado — requiere tarifa explícita</option>
                              <option value="no_objeto">No objeto de IVA</option>
                              <option value="exento">Exento de IVA</option>
                            </select>
                          </div>
                        )}
                        {detail.type === 'general' && detail.tax_treatment === 'gravado' && (
                          <div className="credit-note-form-field full-width">
                            <label>Tarifa aplicada</label>
                            <select
                              value={detail.tax_rate}
                              onChange={e => {
                                const next = [...details];
                                next[index] = { ...next[index], tax_rate: e.target.value };
                                setDetails(next);
                              }}
                            >
                              <option value="">Seleccionar tarifa</option>
                              {[5, 8, 13, 15].map(rate => (
                                <option key={rate} value={rate}>{rate}%</option>
                              ))}
                            </select>
                          </div>
                        )}
                        {detail.type === 'general' && detail.tax_treatment === 'gravado' && Number(detail.tax_rate) === 8 && (
                          <div className="credit-note-form-field full-width">
                            <label>
                              <input
                                type="checkbox"
                                checked={detail.tax_period_verified === true}
                                onChange={e => {
                                  const next = [...details];
                                  next[index] = { ...next[index], tax_period_verified: e.target.checked };
                                  setDetails(next);
                                }}
                              /> Confirmo que el período y la operación permiten IVA diferenciado 8%
                            </label>
                          </div>
                        )}
                        {detail.type === 'product' && (
                          <div className="credit-note-form-field full-width">
                            <label>Tarifa de la factura soporte</label>
                            <span>
                              {(() => {
                                const item = selInvoice.items?.[Number(detail.source_item_index)];
                                const rate = item?.iva_rate_pct ?? item?.iva_rate ?? item?.tax_rate_pct;
                                return rate == null ? 'Selecciona un producto' : `${rate}% IVA`;
                              })()}
                            </span>
                          </div>
                        )}
                        <div className="credit-note-form-field full-width">
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => setDetails(details.filter((_, detailIndex) => detailIndex !== index))}
                          >
                            Quitar detalle
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {totals && (
                  <div className="credit-note-form-section">
                    <div className="credit-note-section-title">Detalle calculado</div>
                    <div className="credit-note-totals">
                      {totals.groups.map(group => (
                        <span key={`${group.code}:${group.rate}`}>
                          Base IVA {group.rate}% <strong>${group.base.toFixed(2)}</strong> · IVA <strong>${group.iva.toFixed(2)}</strong>
                        </span>
                      ))}
                      <span>Subtotal <strong>${totals.subtotal.toFixed(2)}</strong></span>
                      <span>IVA <strong>${totals.iva.toFixed(2)}</strong></span>
                      <span className="credit-note-grand-total">Total ND <strong>${totals.grandTotal.toFixed(2)}</strong></span>
                    </div>
                  </div>
                )}
            </div>
          </Modal>
        )}
      </div>
    </PageTemplate>
  );
}
