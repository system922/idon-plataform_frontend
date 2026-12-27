import { renderHook } from '@testing-library/react';
import { useSession } from '../context/SessionContext';
import {
  normalizePrinterText,
  resolveConfiguredPrinterName,
  usePrinterService,
} from './usePrinterService';

jest.mock('../context/SessionContext', () => ({
  useSession: jest.fn(),
}));

describe('resolveConfiguredPrinterName', () => {
  test('matches the configured name case-insensitively and uses the installed name', () => {
    expect(resolveConfiguredPrinterName('  kitchen printer ', [
      'Receipt Printer',
      'Kitchen Printer',
    ])).toBe('Kitchen Printer');
  });

  test('reports when QZ Tray has no installed printers', () => {
    expect(() => resolveConfiguredPrinterName('POS-58', []))
      .toThrow(/no detecta impresoras instaladas/i);
  });

  test('reports configured and available names when they do not match', () => {
    expect(() => resolveConfiguredPrinterName('POS-58', [
      { name: 'EPSON TM-T20' },
    ])).toThrow(/POS-58.*EPSON TM-T20/);
  });
});

describe('printer text normalization', () => {
  beforeEach(() => {
    useSession.mockReturnValue({
      user: { businessId: 'business-1' },
      selectedBusiness: { id: 'business-1' },
    });
  });

  test('removes accents and substitutes unsupported ticket glyphs', () => {
    expect(normalizePrinterText('Malecón, piñata — “sí” · ═ ☕'))
      .toBe('Malecon, pinata - "si" . = ');
  });

  test('normalizes invoice headings, customer and product text without changing input data', () => {
    const data = {
      bizInfo: { trade_name: 'Café Malecón' },
      invoice: { number: '001-001-000000001', notes: 'Pago por señal' },
      customer: { name: 'José Peña', id: '0912345678' },
      items: [{
        description: 'Piñata artesanal',
        quantity: 1,
        price: 2,
        total: 2,
      }],
      subtotal: 2,
      total: 2,
    };
    const { result } = renderHook(() => usePrinterService());
    const ticket = result.current.formatTicket({
      printerName: 'POS58',
      paperWidth: 42,
      template: 'invoice',
      data,
    });

    expect(ticket.content).toContain('CAFE MALECON');
    expect(ticket.content).toContain('Jose Pena');
    expect(ticket.content).toContain('PINATA ARTESANAL');
    expect(ticket.content).toContain('Pago por senal');
    expect(ticket.content).toMatch(/^[\x00-\x7F]*$/);
    expect(data.bizInfo.trade_name).toBe('Café Malecón');
    expect(data.items[0].description).toBe('Piñata artesanal');
  });

  test('prints VAT rates supplied as either a percentage or a fraction', () => {
    const { result } = renderHook(() => usePrinterService());
    const data = {
      invoice: { number: '001-001-000000001' },
      tax: 0.3,
      taxRate: 15,
      subtotal_15: 2,
      subtotal: 2,
      total: 2.3,
    };
    const format = taxRate => result.current.formatTicket({
      printerName: 'POS58',
      paperWidth: 42,
      template: 'invoice',
      data: { ...data, taxRate },
    }).content;

    expect(format(15)).toContain('IVA 15%:');
    expect(format(15)).toContain('SUBTOTAL 15%:');
    expect(format(0.15)).toContain('IVA 15%:');
    expect(format(15)).not.toContain('1500%');
  });

  test('includes SRI authorization data and the declared discount on credit notes', () => {
    const { result } = renderHook(() => usePrinterService());
    const ticket = result.current.formatTicket({
      printerName: 'POS58',
      paperWidth: 42,
      template: 'credit-note',
      data: {
        creditNote: {
          number: '001-001-000000045',
          authorization_number: 'AUTH-45',
          authorization_date: '2026-12-26T10:00:00.000Z',
          access_key: '1234567890'
        },
        items: [{
          description: 'Producto',
          quantity: 1,
          unit_price: 10,
          subtotal: 10,
          discount_amount: 1,
          iva_amount: 1.35
        }],
        subtotal: 10,
        discount: 1,
        iva: 1.35,
        total: 10.35
      }
    }).content;

    expect(ticket).toContain('AUTORIZACION SRI: AUTH-45');
    expect(ticket).toContain('CLAVE DE ACCESO:');
    expect(ticket).toContain('1234567890');
    expect(ticket).toContain('DESCUENTO:');
    expect(ticket).toContain('IVA:');
    expect(ticket).not.toContain('IVA 15%:');
  });

  test('prints the cash received amount separately from applied payment and change', () => {
    const { result } = renderHook(() => usePrinterService());
    const ticket = result.current.formatTicket({
      printerName: 'POS58',
      paperWidth: 42,
      template: 'invoice',
      data: {
        invoice: { number: '001-001-000000001' },
        customer: { name: 'Cliente', id: '0912345678' },
        items: [],
        subtotal: 5,
        total: 5,
        metodoPago: 'cash',
        payment: { cash: 5 },
        recibido: 10,
        cambio: 5,
      },
    }).content;

    expect(ticket).toMatch(/Efectivo:.*\$5\.00/);
    expect(ticket).toMatch(/RECIBIDO:.*\$10\.00/);
    expect(ticket).toMatch(/CAMBIO:.*\$5\.00/);
    expect(ticket).not.toContain('$15.00');
  });

  test('omits payment method and credit terms from credit invoice tickets', () => {
    const { result } = renderHook(() => usePrinterService());
    const ticket = result.current.formatTicket({
      printerName: 'POS58',
      paperWidth: 42,
      template: 'invoice',
      data: {
        invoice: { number: '001-001-000000001' },
        customer: { name: 'Cliente', id: '0912345678' },
        items: [],
        subtotal: 5,
        total: 5,
        metodoPago: 'credit',
        payment: { credit: 5, cash: 2 },
        paymentTermDays: 30,
        vencimiento: '2026-12-31',
      },
    }).content;

    expect(ticket).not.toContain('FORMA DE PAGO');
    expect(ticket).not.toContain('Efectivo:');
    expect(ticket).not.toContain('PLAZO DE PAGO');
    expect(ticket).not.toContain('VENCE:');
  });
});
