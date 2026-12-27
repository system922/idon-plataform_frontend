import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccountingSriPage from './AccountingSriPage';
import { fetchWithAuth } from '../../config/api';

jest.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams()],
}));

jest.mock('../../config/api', () => ({
  fetchWithAuth: jest.fn(),
  getOwnerBusinessHeaders: jest.fn(() => ({})),
}));

jest.mock('../../context/SessionContext', () => ({
  useSession: () => ({
    user: {},
    selectedBusiness: { id: 12 },
  }),
}));

jest.mock('../../hooks/useBusinessNavigation', () => ({
  useBusinessNavigation: () => ({
    getPagePermissions: () => ({ canEdit: true }),
  }),
}));

describe('AccountingSriPage', () => {
  beforeEach(() => {
    fetchWithAuth.mockReset();
  });

  test('saves the accounting-obligation flag to SRI configuration', async () => {
    fetchWithAuth
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ obligado_contabilidad: false }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ obligado_contabilidad: true }),
      });

    render(<AccountingSriPage />);

    const checkbox = await screen.findByLabelText('Obligado a llevar contabilidad');
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar configuración fiscal' }));

    await waitFor(() => {
      expect(fetchWithAuth).toHaveBeenCalledWith(
        '/einvoicing/config',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ obligado_contabilidad: true }),
        })
      );
    });
    expect(await screen.findByText('Configuración fiscal guardada correctamente')).toBeInTheDocument();
  });
});
