import { renderHook } from '@testing-library/react';
import { useSession } from '../context/SessionContext';
import { usePrinterService } from '../services/usePrinterService';
import { buildInvoiceReprintData } from './invoiceReprintData';

jest.mock('../context/SessionContext', () => ({
  useSession: jest.fn(),
}));

test('builds a complete standard invoice ticket from the sales detail response', () => {
  useSession.mockReturnValue({
    user: { businessId: 'business-1' },
    selectedBusiness: { id: 'business-1' },
  });

  const printData = buildInvoiceReprintData({
    bizInfo: {
      trade_name: 'Comercial Andina',
      company_name: 'Comercial Andina S.A.',
      ruc: '1790000000001',
      address: 'Quito',
      receipt_footer: 'Gracias',
      tax_rate: 15,
    },
    sale: { id: 'order-1', numero_factura: 'ORD-001' },
    detail: {
      factura: {
        numero_factura: '001-001-000000123',
        numero_autorizacion: 'AUTH-123',
        fecha_autorizacion: '2026-12-26T14:00:00.000Z',
        fecha_emision: '2026-12-26T13:00:00.000Z',
        cliente_nombre: 'Cliente Demo',
        cliente_ruc: '0912345678',
        subtotal: '10.00',
        iva: '1.50',
        descuento: '1.00',
        total: '10.50',
      },
      orden: {
        tasa_iva: 0.15,
        notas: 'POS-01 | Idempotency-Key: internal-request-token',
        items: [{
          product_name: 'Producto Demo',
          quantity: 2,
          unit_price: 5,
          line_total: 10,
          tax_rate: 0.15,
        }],
      },
      pagos: [{ payment_method: 'cash', amount: '10.50' }],
    },
  });

  const { result } = renderHook(() => usePrinterService());
  const ticket = result.current.formatTicket({
    printerName: 'POS58',
    paperWidth: 42,
    template: 'invoice',
    data: printData,
  }).content;

  expect(ticket).toContain('COMERCIAL ANDINA');
  expect(ticket).toContain('001-001-000000123');
  expect(ticket).toContain('AUTH-123');
  expect(ticket).toContain('CLIENTE: Cliente Demo');
  expect(ticket).toContain('PRODUCTO DEMO');
  expect(ticket).toContain('DESC. (Descuento):');
  expect(ticket).toContain('IVA 15%:');
  expect(ticket).toContain('VALOR TOTAL:');
  expect(ticket).toContain('FORMA DE PAGO');
  expect(ticket).toContain('Efectivo:');
  expect(ticket).not.toContain('Notas:');
  expect(ticket).not.toContain('Idempotency-Key');
});

test('uses invoice items when the order response has no items', () => {
  const printData = buildInvoiceReprintData({
    bizInfo: {},
    sale: { id: 'order-1' },
    detail: {
      factura: { numero_factura: '001-001-000000124', items: [] },
      orden: { items: [] },
      items_factura: [{
        descripcion: 'Servicio',
        cantidad: 1,
        precio: 8,
        total: 8,
      }],
    },
  });

  expect(printData.items).toEqual([{
    description: 'Servicio',
    quantity: 1,
    price: 8,
    total: 8,
  }]);
});
