import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fetchWithAuth } from '../../config/apiBase_';
import NotificationsScheduled from './NotificationsSchedulesPage';

jest.mock('../../config/apiBase_', () => ({
  fetchWithAuth: jest.fn(),
}));

jest.mock('../../context/ConfirmContext', () => ({
  useConfirm: () => ({ showConfirm: jest.fn() }),
}));

test('hides the scheduled email option when email is not enabled', async () => {
  fetchWithAuth
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        scheduled: true,
        channels: { push: true, email: false },
        canEdit: { scheduled: true },
      }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => [] });

  render(<NotificationsScheduled />);

  fireEvent.click(await screen.findByRole('button', { name: /Programar notificación/ }));

  expect(screen.getByRole('option', { name: 'Notificación push' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Correo electrónico' })).not.toBeInTheDocument();
});

test('does not load scheduled notifications without scheduled edit access', async () => {
  fetchWithAuth.mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      scheduled: true,
      channels: { push: true, email: false },
      canEdit: { scheduled: false },
    }),
  });

  render(<NotificationsScheduled />);

  expect(await screen.findByText('No tienes permiso para gestionar notificaciones programadas.'))
    .toBeInTheDocument();
  await waitFor(() => {
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);
  });
  expect(fetchWithAuth).toHaveBeenCalledWith(
    '/api/scheduled/access',
    expect.objectContaining({ suppressPermissionDeniedToast: true })
  );
});
