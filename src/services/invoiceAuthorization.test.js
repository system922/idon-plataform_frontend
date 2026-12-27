import { fetchWithAuth } from '../config/api';
import { waitForAuthorizedInvoice } from './invoiceAuthorization';

jest.mock('../config/api', () => ({
  fetchWithAuth: jest.fn(),
}));

function response(data, ok = true, status = 200) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(data),
  };
}

describe('waitForAuthorizedInvoice', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('returns an already authorized invoice without polling', async () => {
    const invoice = {
      status: 'autorizada',
      invoice_number: '001-001-000000001',
      auth_number: 'AUTH-001',
    };

    await expect(waitForAuthorizedInvoice('order-1', invoice)).resolves.toBe(invoice);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  test('waits for SRI authorization before returning the invoice', async () => {
    const authorizedInvoice = {
      status: 'autorizada',
      invoice_number: '001-001-000000001',
      auth_number: 'AUTH-001',
    };
    fetchWithAuth
      .mockResolvedValueOnce(response({ status: 'pendiente' }))
      .mockResolvedValueOnce(response(authorizedInvoice));

    await expect(waitForAuthorizedInvoice(
      'order-1',
      { status: 'pendiente' },
      { timeoutMs: 1000, pollIntervalMs: 0 }
    )).resolves.toEqual(authorizedInvoice);
    expect(fetchWithAuth).toHaveBeenCalledTimes(2);
  });

  test('does not return a rejected invoice as printable', async () => {
    fetchWithAuth.mockResolvedValue(response({
      status: 'rechazada',
      sri_message: 'Datos inválidos',
    }));

    await expect(waitForAuthorizedInvoice(
      'order-1',
      { status: 'pendiente' },
      { timeoutMs: 1000, pollIntervalMs: 0 }
    )).rejects.toThrow(/SRI rechazó la factura.*Datos inválidos/);
  });
});
