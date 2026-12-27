import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CreditNotes from './EinvoicingCreditNotesPage';
import { fetchWithAuth } from '../../config/api';
import { usePrinterService } from '../../services/usePrinterService';

const mockNavigate = jest.fn();
const mockWithReadScope = path => path;
let mockCanCreate = false;
let mockPrint;

jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate
}));

jest.mock('../../config/api', () => ({
  fetchWithAuth: jest.fn()
}));

jest.mock('../../context/SessionContext', () => ({
  useSession: () => ({ branches: [] })
}));

jest.mock('../../hooks/useEinvoicingPageAccess', () => ({
  __esModule: true,
  default: () => ({
    canCreate: mockCanCreate,
    canUpdate: false,
    branchFilter: 'all',
    setBranchFilter: jest.fn(),
    showBranchFilter: false,
    withReadScope: mockWithReadScope
  })
}));

jest.mock('../../services/usePrinterService', () => ({
  usePrinterService: jest.fn()
}));

jest.mock('../../components/PageTemplate', () => ({
  __esModule: true,
  default: ({ toolbar, children }) => <div>{toolbar}{children}</div>
}));

jest.mock('../../components/General/Table', () => ({
  __esModule: true,
  default: ({ data, columns }) => {
    const actionColumn = columns.find(column => column.accessor === 'actions');
    return (
      <div>
        {data.map(item => <div key={item.id}>{actionColumn.render(item)}</div>)}
      </div>
    );
  }
}));

jest.mock('../../components/General/TableSkeleton', () => ({
  __esModule: true,
  default: () => <div>Cargando tabla</div>
}));

jest.mock('../../components/General/Modal', () => ({
  __esModule: true,
  default: () => null
}));

jest.mock('../../components/Einvoicing/NoteOperations', () => ({
  downloadNoteFile: jest.fn(),
  downloadNotesZip: jest.fn(),
  NoteDetailsModal: () => null,
  NoteEmailModal: () => null
}));

describe('EinvoicingCreditNotesPage return action', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    mockCanCreate = false;
    mockPrint = jest.fn().mockResolvedValue({ success: true });
    usePrinterService.mockReturnValue({ print: mockPrint });
    fetchWithAuth.mockImplementation(async path => {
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
      return {
        ok: true,
        json: async () => [{
        id: 42,
        invoice_id: 'invoice-9',
        status: 'autorizada',
        signed_xml: '<xml/>',
        total: 10,
        credit_note_number: '001-001-000000042'
        }]
      };
    });
  });

  it('offers the return action for an authorized credit note and opens its return page', async () => {
    render(<CreditNotes />);

    fireEvent.click(await screen.findByText('Devolución'));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(
      '/app/pos/pos.returns?credit_note_id=42&invoice_id=invoice-9'
    ));
  });

  it('does not offer the return action before SRI authorization', async () => {
    fetchWithAuth.mockResolvedValue({
      ok: true,
      json: async () => [{
        id: 43,
        invoice_id: 'invoice-10',
        status: 'pendiente',
        signed_xml: null,
        total: 10
      }]
    });
    render(<CreditNotes />);

    await screen.findByText('Ver');
    expect(screen.queryByText('Devolución')).not.toBeInTheDocument();
  });

  it('does not offer another return action for a fully returned credit note', async () => {
    fetchWithAuth.mockResolvedValue({
      ok: true,
      json: async () => [{
        id: 44,
        invoice_id: 'invoice-11',
        status: 'autorizada',
        signed_xml: '<xml/>',
        total: 10,
        physical_return_status: 'completed',
        credit_note_number: '001-001-000000044'
      }]
    });
    render(<CreditNotes />);

    await screen.findByText('Ver');
    expect(screen.queryByText(/^Ver devolución$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Devolución$/)).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('prints the fiscal credit note using the authorized SRI data', async () => {
    mockCanCreate = true;
    fetchWithAuth.mockImplementation(async path => {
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
      return {
        ok: true,
        json: async () => [{
          id: 45,
          invoice_id: 'invoice-12',
          invoice_number: '001-001-000000010',
          status: 'autorizada',
          signed_xml: '<xml/>',
          access_key: '1234567890',
          auth_number: 'AUTH-45',
          auth_date: '2026-12-26T10:00:00.000Z',
          emission_date: '2026-12-26T09:00:00.000Z',
          credit_note_number: '001-001-000000045',
          customer_name: 'Cliente',
          customer_ruc: '0912345678',
          reason: 'Devolución parcial',
          items: [{ description: 'Producto', quantity: 1, unit_price: 10, subtotal: 10 }],
          subtotal: 10,
          discount_amount: 0,
          iva_amount: 1.5,
          total: 11.5
        }]
      };
    });
    render(<CreditNotes />);

    fireEvent.click(await screen.findByText('Imprimir NC'));

    await waitFor(() => expect(mockPrint).toHaveBeenCalledWith(
      'printer_main',
      'credit-note',
      expect.objectContaining({
        creditNote: expect.objectContaining({
          authorization_number: 'AUTH-45',
          access_key: '1234567890'
        }),
        customer: { name: 'Cliente', id: '0912345678' },
        total: 11.5
      })
    ));
  });

});
