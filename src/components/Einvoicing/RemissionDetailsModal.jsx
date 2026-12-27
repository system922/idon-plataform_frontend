import React from 'react';
import Modal from '../General/Modal';
import { IconTextButton } from '../General/Button';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString('es-EC', { timeZone: 'UTC' })
    : '—';
}

export default function RemissionDetailsModal({ isOpen, onClose, remission }) {
  const data = remission?.data || {};
  const carrier = data.carrier || {};
  const recipients = Array.isArray(data.recipients) ? data.recipients : [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Guía ${remission?.number || 'de remisión'}`}
      size="xl"
      footer={
        <IconTextButton variant="" size="sm" onClick={onClose}>
          Cerrar
        </IconTextButton>
      }
    >
      <div className="remission-detail-grid">
        <div><strong>Estado:</strong> {remission?.status || '—'}</div>
        <div><strong>Clave de acceso:</strong> {data.access_key || '—'}</div>
        <div><strong>Autorización:</strong> {data.auth_number || '—'}</div>
        <div><strong>Fecha autorización:</strong> {formatDate(data.auth_date)}</div>
        <div><strong>Fecha emisión:</strong> {formatDate(data.issue_date)}</div>
        <div><strong>Inicio transporte:</strong> {formatDate(data.start_transport_date)}</div>
        <div><strong>Fin transporte:</strong> {formatDate(data.end_transport_date)}</div>
        <div><strong>Dirección partida:</strong> {data.departure_address || '—'}</div>
      </div>

      <h3 style={{ marginTop: '20px' }}>Transportista</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
        <div><strong>Identificación:</strong> {carrier.identification || '—'}</div>
        <div><strong>Nombre:</strong> {carrier.name || '—'}</div>
        <div><strong>Placa:</strong> {carrier.plate || '—'}</div>
      </div>

      {recipients.map((recipient, recipientIndex) => (
        <section key={recipientIndex} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '14px', marginTop: '16px' }}>
          <h3>Destinatario {recipientIndex + 1}</h3>
          <div className="remission-detail-grid">
            <div><strong>Identificación:</strong> {recipient.identification || '—'}</div>
            <div><strong>Nombre:</strong> {recipient.name || '—'}</div>
            <div><strong>Destino:</strong> {recipient.destination_address || '—'}</div>
            <div><strong>Motivo:</strong> {recipient.reason || '—'}</div>
            <div><strong>Ruta:</strong> {recipient.route || '—'}</div>
            <div><strong>Establecimiento destino:</strong> {recipient.destination_establishment || '—'}</div>
            <div><strong>Documento aduanero:</strong> {recipient.customs_document || '—'}</div>
          </div>
          {recipient.support_document && (
            <div className="remission-detail-grid" style={{ marginTop: '12px' }}>
              <div><strong>Tipo documento sustento:</strong> {recipient.support_document.document_type || '—'}</div>
              <div><strong>Número documento sustento:</strong> {recipient.support_document.document_number || '—'}</div>
              <div><strong>Clave documento sustento:</strong> {recipient.support_document.authorization_number || '—'}</div>
              <div><strong>Fecha documento sustento:</strong> {formatDate(recipient.support_document.issue_date)}</div>
            </div>
          )}
          <table style={{ width: '100%', marginTop: '12px', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '8px', borderBottom: '1px solid var(--border-color)' }}>Producto</th>
                <th style={{ textAlign: 'right', padding: '8px', borderBottom: '1px solid var(--border-color)' }}>Cantidad</th>
              </tr>
            </thead>
            <tbody>
              {(recipient.items || []).map((item, itemIndex) => (
                <tr key={itemIndex}>
                  <td style={{ padding: '8px', borderBottom: '1px solid var(--border-color)' }}>
                    {item.description || '—'}
                  </td>
                  <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>
                    {Number(item.quantity || 0).toFixed(6)}
                  </td>
                </tr>
              ))}

              {Array.isArray(data.additional_info) && data.additional_info.length > 0 && (
                <div style={{ marginTop: '16px' }}>
                  <h3>Información adicional</h3>
                  {data.additional_info.map((field, index) => (
                    <div key={index} style={{ padding: '5px 0' }}>
                      <strong>{field.name}:</strong> {field.value}
                    </div>
                  ))}
                </div>
              )}

              {data.signed_xml && (
                <details style={{ marginTop: '16px' }}>
                  <summary><strong>XML firmado</strong></summary>
                  <pre style={{ maxHeight: '280px', overflow: 'auto', whiteSpace: 'pre-wrap', fontSize: '11px' }}>
                    {data.signed_xml}
                  </pre>
                </details>
              )}
            </tbody>
          </table>
        </section>
      ))}

      {data.sri_message && (
        <div className="alert alert-error" style={{ marginTop: '16px' }}>
          {data.sri_message}
        </div>
      )}

      {Array.isArray(data.events) && data.events.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <h3>Historial</h3>
          {data.events.map((event, index) => (
            <div key={index} style={{ padding: '6px 0', color: 'var(--text-secondary)' }}>
              {event.at ? formatDate(event.at) : ''} · {event.type}
              {event.message ? ` · ${event.message}` : ''}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
