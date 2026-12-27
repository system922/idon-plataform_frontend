import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useInbox } from '../hooks/useInbox';
import NotificationPopover from './NotificationPopover';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/app/dashboard' }),
  useNavigate: () => mockNavigate,
}));

jest.mock('../hooks/useInbox', () => ({
  useInbox: jest.fn(),
}));

const previewItem = {
  id: 'notice-1',
  source: 'tenant',
  title: 'Aviso operativo',
  message: 'Revisa la actividad del negocio.',
  category: 'OPERATIONAL',
  severity: 'INFO',
  isRead: false,
  createdAt: '2026-12-23T12:00:00.000Z',
};

beforeEach(() => {
  mockNavigate.mockReset();
  useInbox.mockReturnValue({
    previewItems: [previewItem],
    unreadCount: 1,
    error: '',
    refreshPreview: jest.fn().mockResolvedValue(undefined),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  });
});

test('shows filter loading state while loading a newly selected category', async () => {
  let resolveRefresh;
  const refreshPreview = jest.fn(() => new Promise(resolve => {
    resolveRefresh = resolve;
  }));
  useInbox.mockReturnValue({
    previewItems: [previewItem],
    unreadCount: 1,
    error: '',
    refreshPreview,
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  });

  render(<NotificationPopover onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Operativas' }));

  expect(refreshPreview).toHaveBeenCalledWith('OPERATIONAL');
  expect(await screen.findByRole('status', { name: 'Actualizando resultados' }))
    .toBeInTheDocument();
  expect(screen.queryByText(/Cargando notificaciones/)).not.toBeInTheDocument();
  expect(screen.getByLabelText('Lista de notificaciones')).toHaveAttribute('aria-busy', 'true');

  resolveRefresh();
  await waitFor(() => {
    expect(screen.getByLabelText('Lista de notificaciones')).toHaveAttribute('aria-busy', 'false');
  });
});

test('supports arrow-key navigation between filter tabs', async () => {
  const refreshPreview = jest.fn().mockResolvedValue(undefined);
  useInbox.mockReturnValue({
    previewItems: [previewItem],
    unreadCount: 1,
    error: '',
    refreshPreview,
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  });

  render(<NotificationPopover onClose={jest.fn()} />);
  const allTab = screen.getByRole('tab', { name: 'Todas' });
  fireEvent.keyDown(allTab, { key: 'ArrowRight' });

  expect(screen.getByRole('tab', { name: 'Operativas' })).toHaveFocus();
  expect(screen.getByRole('tab', { name: 'Operativas' })).toHaveAttribute('aria-selected', 'true');
  await waitFor(() => {
    expect(refreshPreview).toHaveBeenCalledWith('OPERATIONAL');
    expect(screen.getByLabelText('Lista de notificaciones')).toHaveAttribute('aria-busy', 'false');
  });
});

test('groups repeated notifications and keeps individual detail navigation available', async () => {
  const repeatedItems = [1, 2, 3, 4].map(index => ({
    ...previewItem,
    id: `notice-${index}`,
    title: `Aviso operativo ${index}`,
    type: 'STOCK_ALERT',
    details: { subtype: 'INVENTORY_LOW_STOCK' },
    createdAt: index === 4 ? '2026-12-23T12:09:00.000Z' : `2026-12-23T12:0${index}:00.000Z`,
  }));
  const markAsRead = jest.fn().mockResolvedValue(undefined);
  useInbox.mockReturnValue({
    previewItems: repeatedItems,
    unreadCount: repeatedItems.length,
    error: '',
    refreshPreview: jest.fn().mockResolvedValue(undefined),
    markAsRead,
    markAllAsRead: jest.fn().mockResolvedValue(undefined),
  });

  render(<NotificationPopover onClose={jest.fn()} />);
  expect(screen.getByRole('button', { name: /Aviso operativo 4/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Expandir 3 notificaciones similares' }));

  expect(screen.getByText('Notificaciones similares (3)')).toBeInTheDocument();
  const thirdNotification = screen.getByRole('button', { name: /Aviso operativo 3/ });
  fireEvent.click(thirdNotification);

  await waitFor(() => {
    expect(markAsRead).toHaveBeenCalledWith(repeatedItems[2]);
    expect(mockNavigate).toHaveBeenCalledWith(
      '/app/alertas-notificaciones?source=tenant&detalle=notice-3'
    );
  });
});
