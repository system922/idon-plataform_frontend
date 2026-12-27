import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PosReturnsPage from './PosReturnsPage';
import { fetchWithAuth } from '../../config/api';
import { usePrinterService } from '../../services/usePrinterService';

let mockPrint;
let mockCreditNoteId = '12';
let mockReturnHistory = [];

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  useSearchParams: () => [new URLSearchParams(
    mockCreditNoteId ? `credit_note_id=${mockCreditNoteId}` : ''
  )]
}));

jest.mock('../../config/api', () => ({
  fetchWithAuth: jest.fn()
}));

jest.mock('../../services/usePrinterService', () => ({
  usePrinterService: jest.fn()
}));

jest.mock('../../hooks/usePrintPermission', () => ({
  usePrintPermission: () => true
}));

const returnContext = {
  credit_note: {
    id: 12,
    status: 'autorizada',
    credit_note_number: '001-001-000000012',
    invoice_id: 'invoice-id',
    invoice_number: '001-001-000000010'
  },
  customer: { id: 'customer-id', name: 'Cliente', document_number: '0912345678' },
  items: [{
    credit_note_item_index: 0,
    product_id: 'product-id',
    description: 'Arroz',
    quantity_credited: 2,
    quantity_returned: 0,
    quantity_available: 2
  }],
  returns: [],
  warehouses: [{ id: 4, name: 'Bodega principal', branch_id: 1 }]
};

describe('PosReturnsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    returnContext.items[0].product_id = 'product-id';
    returnContext.items[0].quantity_credited = 2;
    returnContext.items[0].quantity_returned = 0;
    returnContext.items[0].quantity_available = 2;
    returnContext.returns = [];
    mockCreditNoteId = '12';
    mockReturnHistory = [];
    mockPrint = jest.fn().mockResolvedValue({ success: true });
    window.confirm = jest.fn(() => true);
    usePrinterService.mockReturnValue({ print: mockPrint });
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: { getRandomValues: bytes => bytes.fill(1) }
    });
    fetchWithAuth.mockImplementation(async (path, options = {}) => {
      if (path === '/einvoicing/config') {
        return {
          ok: true,
          json: async () => ({
            ruc: '1234567890001',
            razon_social: 'Empresa',
            nombre_comercial: 'Empresa',
            direccion_matriz: 'Quito'
          })
        };
      }
      if (path === '/einvoicing/credit-note-returns') {
        return { ok: true, json: async () => mockReturnHistory };
      }
      if (path.endsWith('/regenerate-code')) {
        return {
          ok: true,
          json: async () => ({
            return: { id: 'listed-return' },
            voucher: {
              id: 'listed-voucher',
              code: 'NEW123',
              amount: 5,
              status: 'active'
            }
          })
        };
      }
      if (options.method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            return: { id: 'return-id', total: 12 },
            voucher: {
              id: 'voucher-id',
              code: '0123456789ABCDEF0123456789ABCDEF',
              amount: 12,
              status: 'active'
            }
          })
        };
      }
      return { ok: true, json: async () => returnContext };
    });
  });

  it('shows a table skeleton while loading the return history', () => {
    mockCreditNoteId = '';
    fetchWithAuth.mockImplementation(() => new Promise(() => {}));
    render(<PosReturnsPage />);

    expect(screen.getByRole('status', {
      name: 'Cargando historial de devoluciones'
    })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Cargando...')).not.toBeInTheDocument();
  });

  it('records a return from an authorized credit note and shows its voucher code', async () => {
    render(<PosReturnsPage />);

    await screen.findByText(/NC 001-001-000000012/);
    expect(screen.getByRole('textbox', { name: 'Bodega de devolución' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Clasificación Arroz' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cantidad devuelta Arroz'), {
      target: { value: '1' }
    });
    fireEvent.change(screen.getByLabelText('Motivo de devolución'), {
      target: { value: 'Devolución solicitada por cliente' }
    });
    fireEvent.click(screen.getByText('Registrar devolución'));

    expect(await screen.findByText('0123456789ABCDEF0123456789ABCDEF')).toBeInTheDocument();
    const postRequest = fetchWithAuth.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(postRequest[0]).toContain('/credit-notes/12/returns');
    expect(postRequest[1].headers['Idempotency-Key']).toBe('01010101010101010101010101010101');
    expect(JSON.parse(postRequest[1].body).items).toEqual([{
      credit_note_item_index: 0,
      quantity: 1,
      classification: 'apto_venta'
    }]);
    await waitFor(() => expect(fetchWithAuth).toHaveBeenCalledTimes(3));
  });

  it('sends the exact barcode when a legacy credit note has no inventory product link', async () => {
    delete returnContext.items[0].product_id;
    render(<PosReturnsPage />);

    await screen.findByText(/NC 001-001-000000012/);
    fireEvent.change(screen.getByLabelText('Cantidad devuelta Arroz'), {
      target: { value: '1' }
    });
    fireEvent.change(screen.getByLabelText('Código de barras Arroz'), {
      target: { value: '8655575507663' }
    });
    fireEvent.change(screen.getByLabelText('Motivo de devolución'), {
      target: { value: 'Devolución solicitada por cliente' }
    });
    fireEvent.click(screen.getByText('Registrar devolución'));

    await waitFor(() => expect(
      fetchWithAuth.mock.calls.some(([, options]) => options?.method === 'POST')
    ).toBe(true));
    const postRequest = fetchWithAuth.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(JSON.parse(postRequest[1].body).items).toEqual([{
      credit_note_item_index: 0,
      quantity: 1,
      classification: 'apto_venta',
      product_barcode: '8655575507663'
    }]);
  });

  it('shows and reprints an existing return voucher without reopening the return form', async () => {
    returnContext.items[0].quantity_credited = 1;
    returnContext.items[0].quantity_returned = 1;
    returnContext.items[0].quantity_available = 0;
    returnContext.returns = [{
      return: {
        id: 'existing-return',
        total: 5,
        status: 'completed'
      },
      voucher: {
        id: 'existing-voucher',
        code: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        amount: 5,
        status: 'active'
      },
      reason: 'Producto devuelto',
      created_at: '2026-12-26T10:00:00.000Z',
      warehouse: { id: 4, name: 'Bodega principal' },
      items: [{ credit_note_item_index: 0, description: 'Arroz', quantity: 1, credit_amount: 5 }]
    }];

    render(<PosReturnsPage />);

    await screen.findByText('Devoluciones realizadas');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Reimprimir')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }));
    expect(await screen.findByText('Producto devuelto')).toBeInTheDocument();
    expect(screen.getByText('Todas las cantidades acreditadas ya fueron devueltas. Usa el historial para ver o reimprimir cada voucher.')).toBeInTheDocument();
    expect(screen.queryByText('Registrar devolución')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Reimprimir'));
    await waitFor(() => expect(mockPrint).toHaveBeenCalledWith(
      'printer_main',
      'credit-voucher',
      expect.objectContaining({
        voucher: expect.objectContaining({
          code: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
          return_id: 'existing-return'
        })
      })
    ));
  });

  it('shows and reprints the return history when opened without a credit note id', async () => {
    mockCreditNoteId = '';
    mockReturnHistory = [{
      return: {
        id: 'listed-return',
        credit_note_id: 12,
        invoice_id: 'invoice-id',
        total: 5,
        status: 'completed'
      },
      voucher: {
        id: 'listed-voucher',
        code: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
        amount: 5,
        status: 'active'
      },
      credit_note: {
        number: '001-001-000000012',
        invoice_number: '001-001-000000010'
      },
      customer: { name: 'Cliente', document_number: '0912345678' },
      reason: 'Devolución registrada anteriormente',
      created_at: '2026-12-26T10:00:00.000Z',
      warehouse: { id: 4, name: 'Bodega principal' },
      items: [{ credit_note_item_index: 0, description: 'Arroz', quantity: 1, credit_amount: 5 }]
    }];

    render(<PosReturnsPage />);

    await screen.findByText('Devoluciones realizadas');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(fetchWithAuth).toHaveBeenCalledWith('/einvoicing/credit-note-returns');
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }));
    expect(await screen.findByText('Devolución registrada anteriormente')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Reimprimir'));

    await waitFor(() => expect(mockPrint).toHaveBeenCalledWith(
      'printer_main',
      'credit-voucher',
      expect.objectContaining({
        voucher: expect.objectContaining({
          code: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
          return_id: 'listed-return'
        }),
        customer: expect.objectContaining({ name: 'Cliente' }),
        creditNote: expect.objectContaining({ number: '001-001-000000012' })
      })
    ));
  });

  it('rotates an active voucher code from the detail modal', async () => {
    mockCreditNoteId = '';
    mockReturnHistory = [{
      return: { id: 'listed-return', credit_note_id: 12, total: 5, status: 'completed' },
      voucher: { id: 'listed-voucher', code: 'OLD123', amount: 5, status: 'active' },
      credit_note: { number: 'NC-12', invoice_number: 'FAC-10' },
      customer: { name: 'Cliente', document_number: '0912345678' },
      created_at: new Date().toISOString(),
      warehouse: { id: 4, name: 'Bodega principal' },
      items: []
    }];
    render(<PosReturnsPage />);

    await screen.findByText('OLD123');
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }));
    await new Promise(resolve => setTimeout(resolve, 15));
    fireEvent.click(await screen.findByRole('button', { name: 'Generar nuevo código' }));

    expect(window.confirm).toHaveBeenCalled();
    await screen.findByText('Código renovado. El código anterior ya no es válido.');
    expect(screen.getAllByText('NEW123')).toHaveLength(2);
    expect(screen.queryByText('OLD123')).not.toBeInTheDocument();
    expect(fetchWithAuth).toHaveBeenCalledWith(
      '/einvoicing/credit-note-returns/listed-return/regenerate-code',
      { method: 'POST' }
    );
  });

  it('does not offer code rotation for a used voucher', async () => {
    mockCreditNoteId = '';
    mockReturnHistory = [{
      return: { id: 'used-return', credit_note_id: 12, total: 5, status: 'completed' },
      voucher: { id: 'used-voucher', code: 'USED12', amount: 5, status: 'used' },
      credit_note: { number: 'NC-12', invoice_number: 'FAC-10' },
      customer: { name: 'Cliente', document_number: '0912345678' },
      created_at: new Date().toISOString(),
      warehouse: { id: 4, name: 'Bodega principal' },
      items: []
    }];
    render(<PosReturnsPage />);

    await screen.findByText('USED12');
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }));
    await screen.findByText('Detalle de devolución');
    await new Promise(resolve => setTimeout(resolve, 15));
    expect(screen.queryByRole('button', { name: 'Generar nuevo código' })).not.toBeInTheDocument();
  });

  it('filters return rows by the voucher code', async () => {
    mockCreditNoteId = '';
    mockReturnHistory = [{
      return: {
        id: 'listed-return',
        credit_note_id: 12,
        invoice_id: 'invoice-id',
        total: 5,
        status: 'completed'
      },
      voucher: {
        id: 'listed-voucher',
        code: 'A1B2C3',
        amount: 5,
        status: 'active'
      },
      credit_note: {
        number: '001-001-000000012',
        invoice_number: '001-001-000000010'
      },
      customer: { name: 'Cliente de prueba', document_number: '0912345678' },
      reason: 'Devolución registrada anteriormente',
      created_at: new Date().toISOString(),
      warehouse: { id: 4, name: 'Bodega principal' },
      items: [{ credit_note_item_index: 0, description: 'Arroz', quantity: 1, credit_amount: 5 }]
    }];
    render(<PosReturnsPage />);

    const search = await screen.findByRole('textbox', { name: 'Buscar devoluciones' });
    fireEvent.change(search, { target: { value: 'a1b2c3' } });
    expect(screen.getByRole('table')).toHaveTextContent('Cliente de prueba');

    fireEvent.change(search, { target: { value: 'no-existe' } });
    expect(screen.getByRole('table')).toHaveTextContent('No hay devoluciones que coincidan con los filtros.');
  });

  it('filters return rows by date and can include the full history', async () => {
    mockCreditNoteId = '';
    mockReturnHistory = [
      {
        return: { id: 'recent-return', credit_note_id: 12, invoice_id: 'invoice-recent', total: 5 },
        voucher: { id: 'recent-voucher', code: 'REC123', amount: 5, status: 'active' },
        credit_note: { number: 'NC-RECENT', invoice_number: 'FAC-RECENT' },
        customer: { name: 'Cliente reciente', document_number: '0912345678' },
        created_at: new Date().toISOString(),
        items: []
      },
      {
        return: { id: 'old-return', credit_note_id: 13, invoice_id: 'invoice-old', total: 7 },
        voucher: { id: 'old-voucher', code: 'OLD123', amount: 7, status: 'active' },
        credit_note: { number: 'NC-OLD', invoice_number: 'FAC-OLD' },
        customer: { name: 'Cliente antiguo', document_number: '0912345679' },
        created_at: '2020-01-01T10:00:00.000Z',
        items: []
      }
    ];
    render(<PosReturnsPage />);

    await screen.findByText('REC123');
    expect(screen.queryByText('OLD123')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('textbox', { name: 'Período de devoluciones' }));
    fireEvent.mouseDown(await screen.findByText('Todas las fechas'));
    expect(screen.getByText('OLD123')).toBeInTheDocument();
  });
});
