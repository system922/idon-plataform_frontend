jest.mock('../config/api', () => ({
  fetchWithAuth: jest.fn(),
}));

import { fetchWithAuth } from '../config/api';
import { logAudit, setAuditUser } from './auditHelper';

describe('logAudit descriptions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAuditUser({ id: 'user-123', firstName: 'CAGUA' });
    fetchWithAuth.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    setAuditUser(null);
  });

  it('does not append the actor to a provided description', async () => {
    await logAudit('cash_drawer', 'INSERT', {
      description: 'Cierre de caja completado',
    });

    const requestBody = JSON.parse(fetchWithAuth.mock.calls[0][1].body);
    expect(requestBody.description).toBe('Cierre de caja completado');
  });

  it('uses an actor-free fallback when the description is empty', async () => {
    await logAudit('cash_drawer', 'INSERT');

    const requestBody = JSON.parse(fetchWithAuth.mock.calls[0][1].body);
    expect(requestBody.description).toBe('Registro creado en cash_drawer');
  });
});
