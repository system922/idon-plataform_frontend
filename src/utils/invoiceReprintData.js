const firstValue = (...values) =>
  values.find(value => value !== null && value !== undefined && value !== '');

const numericValue = (...values) => {
  const value = Number(firstValue(...values));
  return Number.isFinite(value) ? value : 0;
};

const paymentKey = method => {
  const normalized = String(method || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  if (['cash', 'efectivo'].includes(normalized)) return 'cash';
  if (['card', 'tarjeta', 'credit', 'debit', 'credito', 'debito'].includes(normalized)) {
    return 'card';
  }
  return 'other';
};

export function buildInvoiceReprintData({ detail, sale, bizInfo }) {
  const invoice = detail?.factura || {};
  const order = detail?.orden || {};
  const sourceItems = [
    order.items,
    detail?.items_factura,
    invoice.items,
    sale?.items,
  ].find(items => Array.isArray(items) && items.length > 0) || [];

  const subtotal = numericValue(
    invoice.subtotal,
    order.orden_subtotal,
    sale?.subtotal
  );
  const discount = numericValue(
    invoice.descuento,
    order.orden_descuento,
    sale?.descuento
  );
  const payments = [
    detail?.pagos,
    order.pagos,
    order.payments,
    sale?.payments,
  ].find(value => Array.isArray(value) && value.length > 0) || [];
  const payment = payments.reduce((totals, entry) => {
    const key = paymentKey(entry.payment_method || entry.method);
    totals[key] = (totals[key] || 0) + numericValue(entry.amount);
    return totals;
  }, {});
  const paymentMethods = Object.keys(payment);

  return {
    bizInfo,
    invoice: {
      number: firstValue(
        invoice.numero_factura,
        invoice.invoice_number,
        sale?.numero_factura_electronica,
        sale?.numero_factura,
        sale?.factura_numero
      ) || 'N/A',
      auth_number: firstValue(
        invoice.numero_autorizacion,
        invoice.auth_number,
        invoice.clave_acceso,
        invoice.access_key
      ) || null,
      auth_date: firstValue(invoice.fecha_autorizacion, invoice.auth_date) || null,
      date: firstValue(invoice.fecha_emision, invoice.emission_date, sale?.fecha, order.fecha_orden),
      valid_until: firstValue(invoice.valid_until, invoice.fecha_vigencia) || null,
      remission_guide: firstValue(invoice.remission_guide, invoice.guia_remision) || null,
      notes: firstValue(invoice.notes) || null,
    },
    customer: {
      name: firstValue(
        invoice.cliente_nombre,
        invoice.customer_name,
        sale?.cliente_nombre,
        order.cliente_nombre_orden
      ) || 'CONSUMIDOR FINAL',
      id: firstValue(
        invoice.cliente_ruc,
        invoice.customer_ruc,
        sale?.cliente_cedula,
        sale?.cliente_ruc
      ) || '9999999999',
    },
    items: sourceItems.map(item => {
      const quantity = numericValue(item.quantity, item.cantidad) || 1;
      const price = numericValue(
        item.unit_price,
        item.price,
        item.precio,
        item.selling_price
      );
      return {
        description: firstValue(
          item.product_name,
          item.description,
          item.descripcion,
          item.nombre,
          item.name
        ) || 'Producto',
        quantity,
        price,
        total: numericValue(item.line_total, item.total, item.subtotal) || quantity * price,
      };
    }),
    subtotal_15: subtotal,
    subtotal_0: numericValue(invoice.subtotal_0, order.subtotal_0, sale?.subtotal_0),
    discount,
    discounts: discount > 0 ? [{ name: 'Descuento', amount: discount }] : null,
    tax: numericValue(invoice.iva, invoice.iva_amount, order.orden_iva, sale?.iva),
    taxRate: numericValue(
      order.tasa_iva,
      sourceItems[0]?.tax_rate,
      bizInfo?.tax_rate,
      15
    ),
    total: numericValue(invoice.total, order.orden_total, sale?.total),
    payment: paymentMethods.length > 0 ? payment : null,
    metodoPago: paymentMethods.length > 1 ? 'mixto' : paymentMethods[0] || null,
    printerFooter: bizInfo?.receipt_footer || '¡Gracias por su preferencia!',
  };
}
