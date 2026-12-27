import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import { api, fetchWithAuth } from '../../config/api';
import Modal from '../General/Modal';
import { ButtonGroup, IconTextButton } from '../General/Button';
import { Mail, X } from 'react-feather';
import '../../styles/EinvoicingNoteOperations.css';

const ENDPOINTS = {
  credit_note: { path: 'credit-notes', label: 'Nota de Crédito', file: 'nota_credito' },
  debit_note: { path: 'debit-notes', label: 'Nota de Débito', file: 'nota_debito' },
};

function parseValue(value, fallback) {
  if (typeof value !== 'string') return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function formatMoney(value) {
  if (value == null || value === '') return '—';
  const amount = Number(value);
  return Number.isFinite(amount) ? `$${amount.toFixed(2)}` : '—';
}

function formatDate(value) {
  return value && Number.isFinite(new Date(value).getTime())
    ? new Date(value).toLocaleString('es-EC')
    : 'No disponible';
}

function getDocumentNumber(note, documentType) {
  return documentType === 'credit_note'
    ? note?.credit_note_number || `NC-${note?.id ?? ''}`
    : note?.debit_note_number || `ND-${note?.id ?? ''}`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilename(value) {
  return String(value || 'comprobante').replace(/[\\/:*?"<>|]/g, '_');
}

async function fetchNoteFile(note, documentType, format) {
  const endpoint = ENDPOINTS[documentType];
  if (!endpoint || !['pdf', 'xml'].includes(format)) {
    throw new Error('Tipo de comprobante o archivo no válido');
  }
  const response = await api({
    url: `/einvoicing/${endpoint.path}/${note.id}/${format}`,
    method: 'GET',
    responseType: 'blob',
  });
  const contentType = response.headers?.['content-type'] || '';
  const expectedType = format === 'pdf' ? 'application/pdf' : 'xml';
  if (!contentType.toLowerCase().includes(expectedType)) {
    throw new Error(`El servidor no devolvió un archivo ${format.toUpperCase()}`);
  }
  return {
    blob: response.data,
    filename: `${endpoint.file}_${safeFilename(getDocumentNumber(note, documentType))}.${format}`,
  };
}

export async function downloadNoteFile(note, documentType, format) {
  const file = await fetchNoteFile(note, documentType, format);
  downloadBlob(file.blob, file.filename);
}

export async function downloadNotesZip(notes, documentType, format) {
  const endpoint = ENDPOINTS[documentType];
  if (!endpoint || !['pdf', 'xml', 'both'].includes(format)) {
    throw new Error('Tipo de comprobante o archivo no válido');
  }
  const eligible = notes.filter(note => note.status === 'autorizada');
  if (!eligible.length) throw new Error('No hay comprobantes autorizados para descargar');

  const zip = new JSZip();
  const failures = [];
  const results = [];
  let downloaded = 0;
  let downloadedFiles = 0;
  const formats = format === 'both' ? ['pdf', 'xml'] : [format];
  for (const note of eligible) {
    const number = getDocumentNumber(note, documentType);
    const noteFolder = formats.length > 1 ? zip.folder(safeFilename(number)) : zip;
    const noteFailures = [];
    for (const fileFormat of formats) {
      try {
        const file = await fetchNoteFile(note, documentType, fileFormat);
        noteFolder.file(file.filename, file.blob);
        downloadedFiles += 1;
      } catch (error) {
        const message = error.response?.data?.error || error.message;
        failures.push({ number, format: fileFormat, message });
        noteFailures.push(`${fileFormat.toUpperCase()}: ${message}`);
      }
    }
    if (!noteFailures.length) downloaded += 1;
    results.push({
      number,
      ok: noteFailures.length === 0,
      message: noteFailures.length ? noteFailures.join('; ') : 'Descargado',
    });
  }

  if (downloadedFiles) {
    const archive = await zip.generateAsync({ type: 'blob' });
    const archiveFormat = format === 'both' ? 'pdf_xml' : format;
    downloadBlob(archive, `${endpoint.file}s_${archiveFormat}_${new Date().toISOString().slice(0, 10)}.zip`);
  }
  return { downloaded, failures, results, selected: eligible.length };
}

export function NoteEmailModal({ isOpen, onClose, notes, documentType, onComplete }) {
  const endpoint = ENDPOINTS[documentType];
  const [recipients, setRecipients] = useState([]);
  const [results, setResults] = useState([]);
  const [sending, setSending] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRecipients((notes || []).map(note => ({
      id: note.id,
      number: getDocumentNumber(note, documentType),
      customer: note.customer_name || 'Cliente',
      email: note.customer_email || '',
    })));
    setResults([]);
    setFinished(false);
  }, [isOpen, notes, documentType]);

  const invalidRecipient = useMemo(() => recipients.some(item =>
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.email.trim())
  ), [recipients]);

  const send = async () => {
    if (sending || finished || !endpoint || !recipients.length || invalidRecipient) return;
    setSending(true);
    setResults([]);
    const completed = [];
    for (const recipient of recipients) {
      let result;
      try {
        const response = await fetchWithAuth(
          `/einvoicing/${endpoint.path}/${recipient.id}/email`,
          {
            method: 'POST',
            body: JSON.stringify({ email: recipient.email.trim() }),
          }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudo enviar el correo');
        result = { ...recipient, ok: true, message: 'Enviado' };
      } catch (error) {
        result = { ...recipient, ok: false, message: error.message || 'Error de envío' };
      }
      completed.push(result);
      setResults([...completed]);
    }
    setSending(false);
    setFinished(true);
    onComplete?.(completed);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !sending && onClose?.()}
      title={`Enviar ${endpoint?.label || 'comprobantes'} por correo`}
      size="lg"
      closeOnOverlayClick={!sending}
      closeOnEscape={!sending}
      className="einvoicing-note-operations-modal"
      footer={
        <ButtonGroup>
          <IconTextButton variant="" size="sm" icon={<X size={14} />} onClick={onClose} disabled={sending}>
            Cerrar
          </IconTextButton>
          <IconTextButton
            variant="primary"
            size="sm"
            icon={<Mail size={14} />}
            onClick={send}
            loading={sending}
            disabled={sending || finished || !recipients.length || invalidRecipient}
          >
            {sending ? 'Enviando…' : finished ? 'Proceso finalizado' : `Enviar ${recipients.length}`}
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div style={{ display: 'grid', gap: 10, maxHeight: '55vh', overflowY: 'auto' }}>
        <p style={{ margin: 0 }}>
          Verifica cada destinatario. Solo se adjuntarán PDF y XML firmado de comprobantes autorizados; el límite diario del servidor puede producir resultados parciales.
        </p>
        {invalidRecipient && (
          <p role="alert" style={{ margin: 0, color: '#b91c1c' }}>
            Completa con un correo válido cada destinatario.
          </p>
        )}
        {recipients.map((recipient, index) => {
          const result = results.find(item => item.id === recipient.id);
          return (
            <label key={recipient.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 1fr) minmax(200px, 2fr)', gap: 8, alignItems: 'center' }}>
              <span>
                <strong>{recipient.number}</strong>
                <small style={{ display: 'block' }}>{recipient.customer}</small>
              </span>
              <input
                type="email"
                required
                maxLength={254}
                value={recipient.email}
                disabled={sending || finished}
                aria-label={`Correo de ${recipient.number}`}
                onChange={event => setRecipients(current => current.map((item, currentIndex) =>
                  currentIndex === index ? { ...item, email: event.target.value } : item
                ))}
              />
              {result && (
                <span style={{ gridColumn: '2', color: result.ok ? '#15803d' : '#b91c1c' }}>
                  {result.message}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </Modal>
  );
}

export function NoteDetailsModal({ isOpen, onClose, detail, documentType, loading = false }) {
  const isCreditNote = documentType === 'credit_note';
  const noteSnapshot = parseValue(detail?.sri_json, {});
  const invoiceSnapshot = parseValue(
    isCreditNote ? detail?.invoice_snapshot : noteSnapshot?.invoice_snapshot,
    {}
  );
  const supportItemsValue = parseValue(detail?.support_items ?? invoiceSnapshot?.items, []);
  const noteItemsValue = parseValue(
    isCreditNote ? detail?.items : noteSnapshot?.details,
    []
  );
  const fiscalSnapshot = parseValue(detail?.fiscal_snapshot, {});
  const supportItems = Array.isArray(supportItemsValue) ? supportItemsValue : [];
  const noteItems = Array.isArray(noteItemsValue) ? noteItemsValue : [];
  const taxesValue = parseValue(isCreditNote ? fiscalSnapshot?.taxes : noteSnapshot?.taxes, []);
  const storedTaxes = Array.isArray(taxesValue) ? taxesValue : [];
  const derivedCreditTaxes = noteItems.reduce((groups, item) => {
    if (item.iva_percentage_code == null || item.iva_rate_pct == null) return groups;
    const code = Number(item.iva_percentage_code);
    const rate = Number(item.iva_rate_pct);
    if (!Number.isInteger(code) || !Number.isFinite(rate)) return groups;
    const key = `${code}:${rate}`;
    const group = groups.get(key) || { codigoPorcentaje: code, tarifa: rate, baseImponible: 0, valor: 0 };
    group.baseImponible += Number(item.subtotal || 0) - Number(item.discount_amount || 0);
    group.valor += Number(item.iva_amount || 0);
    groups.set(key, group);
    return groups;
  }, new Map());
  const taxes = storedTaxes.length
    ? storedTaxes
    : isCreditNote
      ? [...derivedCreditTaxes.values()]
      : [];
  const number = getDocumentNumber(detail, documentType);
  const supportNumber = detail?.support_invoice_number || detail?.reference_invoice || invoiceSnapshot?.invoiceNumber || '—';
  const emissionHistory = Array.isArray(noteSnapshot?.emission_history)
    ? noteSnapshot.emission_history
    : [];
  const authorizationRecord = emissionHistory.find(entry =>
    entry?.status === 'autorizada' && entry?.authorization_number
  );
  const authorizationDate = detail?.auth_date || authorizationRecord?.at;

  const keyValue = (label, value) => (
    <div className="einvoicing-note-detail-field" key={label}>
      <small>{label}</small>
      <div>{value || '—'}</div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${isCreditNote ? 'Nota de Crédito' : 'Nota de Débito'} ${number}`}
      size="lg"
      className={`einvoicing-note-operations-modal ${isCreditNote ? 'einvoicing-note-details-modal' : ''}`}
      footer={
        <IconTextButton variant="" size="sm" icon={<X size={14} />} onClick={onClose}>
          Cerrar
        </IconTextButton>
      }
    >
      {loading ? <p>Consultando detalle…</p> : detail ? (
        <div className="einvoicing-note-details-body">
          <section>
            <h4>Comprobante</h4>
            <div className="einvoicing-note-details-grid">
              {keyValue('Estado SRI', detail.status)}
              {keyValue('Cliente', detail.customer_name)}
              {keyValue('Identificación', detail.customer_ruc)}
              {keyValue('Fecha de emisión', formatDate(detail.emission_date))}
              {keyValue('Clave de acceso', detail.access_key)}
              {keyValue('Número de autorización', detail.auth_number)}
              {keyValue(
                isCreditNote ? 'Fecha de autorización SRI' : 'Fecha de registro local de autorización',
                formatDate(authorizationDate)
              )}
              {keyValue('Mensaje SRI', detail.sri_message)}
            </div>
          </section>
          <section>
            <h4>Factura de sustento</h4>
            <div className="einvoicing-note-details-grid">
              {keyValue('Número', supportNumber)}
              {keyValue('Estado', detail.support_status)}
              {keyValue('Fecha', formatDate(detail.support_emission_date))}
              {keyValue('Clave de acceso', detail.support_access_key)}
              {keyValue('Autorización', detail.support_auth_number)}
              {keyValue('Fecha de autorización', formatDate(detail.support_auth_date))}
              {keyValue('Subtotal', formatMoney(detail.support_subtotal))}
              {keyValue('IVA', formatMoney(detail.support_iva))}
              {keyValue('Total', formatMoney(detail.support_total))}
            </div>
            {supportItems.length > 0 && (
              <ul className="einvoicing-note-details-list">
                {supportItems.map((item, index) => (
                  <li key={`${item.id || item.code || item.codigo || index}`}>
                    {item.description || item.name || item.descripcion || 'Detalle'} — {formatMoney(item.subtotal ?? item.precioTotalSinImpuesto)}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h4>Detalles de la nota</h4>
            {noteItems.length ? (
              <div style={{ display: 'grid', gap: 6 }}>
                {noteItems.map((item, index) => (
                  <div key={`${item.source_invoice_item_id || item.source_index || index}`} className="einvoicing-note-detail-row">
                    <span>{item.description || item.name || 'Detalle'}{item.quantity ? ` · ${item.quantity}` : ''}</span>
                    <span>{formatMoney(item.subtotal ?? item.amount ?? item.precioTotalSinImpuesto)}</span>
                    <span>IVA: {formatMoney(item.iva_amount ?? item.ivaValue ?? item.iva_credited)}</span>
                  </div>
                ))}
              </div>
            ) : <p>No hay detalles estructurados disponibles.</p>}
          </section>
          {taxes.length > 0 && (
            <section>
              <h4>Impuestos consolidados</h4>
              <ul className="einvoicing-note-details-list">
                {taxes.map((tax, index) => (
                  <li key={`${tax.codigoPorcentaje || tax.code || index}`}>
                    Código {tax.codigoPorcentaje ?? tax.code ?? '—'} · Tarifa {tax.tarifa ?? tax.rate ?? '—'}% · Base {formatMoney(tax.baseImponible ?? tax.base)} · IVA {formatMoney(tax.valor ?? tax.iva)}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h4>Totales de la nota</h4>
            <div className="einvoicing-note-details-grid einvoicing-note-details-totals">
              {keyValue('Subtotal', formatMoney(detail.subtotal))}
              {keyValue('IVA', formatMoney(detail.iva_amount))}
              {keyValue('Total', formatMoney(detail.total))}
            </div>
          </section>
        </div>
      ) : <p>No hay información del comprobante disponible.</p>}
    </Modal>
  );
}
