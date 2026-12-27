import { fetchWithAuth } from '../config/api';

const AUTHORIZED_STATUSES = new Set(['autorizada', 'authorized', 'autorizado']);
const REJECTED_STATUSES = new Set(['rechazada', 'rejected']);

function normalizedStatus(invoice) {
  return String(invoice?.status || '').trim().toLowerCase();
}

function requireAuthorizedInvoice(invoice) {
  if (!invoice?.invoice_number || !invoice?.auth_number) {
    throw new Error('El SRI autorizó la factura, pero faltan sus datos de autorización. No se imprimió.');
  }
  return invoice;
}

export async function waitForAuthorizedInvoice(
  orderId,
  initialInvoice,
  { timeoutMs = 90000, pollIntervalMs = 2000 } = {}
) {
  if (!orderId) {
    throw new Error('No se puede consultar la autorización sin el ID de la venta.');
  }
  if (!initialInvoice) {
    throw new Error('No se emitió una factura para esta venta. No se imprimió ningún comprobante.');
  }

  const initialStatus = normalizedStatus(initialInvoice);
  if (AUTHORIZED_STATUSES.has(initialStatus)) {
    return requireAuthorizedInvoice(initialInvoice);
  }
  if (REJECTED_STATUSES.has(initialStatus)) {
    throw new Error('El SRI rechazó la factura. No se imprimió.');
  }

  const deadline = Date.now() + timeoutMs;
  let latestInvoice = initialInvoice;

  while (Date.now() <= deadline) {
    const response = await fetchWithAuth(
      `/einvoicing/invoices/by-order/${encodeURIComponent(orderId)}`
    );
    if (!response.ok) {
      throw new Error(`No se pudo consultar la autorización de la factura (${response.status}).`);
    }

    latestInvoice = await response.json();
    const status = normalizedStatus(latestInvoice);
    if (AUTHORIZED_STATUSES.has(status)) {
      return requireAuthorizedInvoice(latestInvoice);
    }
    if (REJECTED_STATUSES.has(status)) {
      throw new Error(`El SRI rechazó la factura${latestInvoice?.sri_message ? `: ${latestInvoice.sri_message}` : ''}. No se imprimió.`);
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    await new Promise(resolve => setTimeout(resolve, Math.min(pollIntervalMs, remainingMs)));
  }

  const finalStatus = normalizedStatus(latestInvoice) || 'pendiente';
  throw new Error(
    `La factura continúa ${finalStatus} en el SRI. No se imprimió; intenta imprimirla cuando figure como autorizada.`
  );
}
