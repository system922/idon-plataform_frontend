import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useSession } from '../../context/SessionContext';
import { useInbox, useInboxAccess } from '../../hooks/useInbox';
import AlertasNotificaciones from './AlertasNotificaciones';

const mockNavigate = jest.fn();
let mockLocationPathname = '/app/alertas-notificaciones';
let mockSearchString = '';
let mockOwnerOutletContext = {};

jest.mock('react-router-dom', () => {
  const ReactRouterMock = require('react');
  return {
    useLocation: () => ({ pathname: mockLocationPathname }),
    useOutletContext: () => mockOwnerOutletContext,
    useNavigate: () => mockNavigate,
    useSearchParams: () => {
      const [params, setParams] = ReactRouterMock.useState(
        () => new URLSearchParams(mockSearchString)
      );
      return [params, next => setParams(new URLSearchParams(next))];
    },
  };
});

jest.mock('../../context/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('../../hooks/useInbox', () => ({
  useInbox: jest.fn(),
  useInboxAccess: jest.fn(),
}));

const notification = {
  id: '98b0aa74-2048-41cd-a1b1-e1b67fd145ef',
  source: 'tenant',
  title: 'Aviso de inventario',
  message: 'El stock llegó al límite configurado.',
  category: 'OPERATIONAL',
  severity: 'WARNING',
  isRead: false,
  createdAt: '2025-01-01T12:00:00.000Z',
  details: { subtype: 'UNAUTHORIZED_ACCESS', product: 'Producto de prueba' },
};

beforeEach(() => {
  mockLocationPathname = '/app/alertas-notificaciones';
  mockSearchString = '';
  mockOwnerOutletContext = {};
  mockNavigate.mockReset();
});

test('loads a notification detail and marks it read when selected', async () => {
  const fetchInbox = jest.fn().mockResolvedValue({
    data: [notification],
    unreadCount: 1,
    nextCursor: null,
  });
  const fetchDetail = jest.fn().mockResolvedValue(notification);
  const fetchAccess = jest.fn().mockResolvedValue({
    channels: { inApp: true, push: true, email: false },
    canConfigure: false,
    canEdit: { push: false, email: false },
  });
  const markAsRead = jest.fn().mockResolvedValue({ unreadCount: 0 });

  useSession.mockReturnValue({ selectedBusiness: { id: 'business-test' } });
  useInboxAccess.mockReturnValue({ canView: true, canConfigure: false, loading: false });
  useInbox.mockReturnValue({
    unreadCount: 1,
    fetchInbox,
    fetchDetail,
    fetchAccess,
    markAsRead,
    markAllAsRead: jest.fn(),
  });

  render(<AlertasNotificaciones />);

  const item = await screen.findByRole('button', { name: /Aviso de inventario/ });
  fireEvent.click(item);

  await waitFor(() => {
    expect(fetchDetail).toHaveBeenCalledWith('tenant', notification.id, 'business-test');
    expect(markAsRead).toHaveBeenCalledWith({
      ...notification,
      businessId: 'business-test',
    });
  });
  const detail = within(screen.getByLabelText('Detalle de notificación'));
  expect(await detail.findByText('El stock llegó al límite configurado.')).toBeInTheDocument();
  expect(detail.getByText('Producto de prueba')).toBeInTheDocument();
  expect(detail.getByText('Acceso no autorizado')).toBeInTheDocument();
  expect(detail.getByRole('table')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Configuración de notificaciones/ })).not.toBeInTheDocument();
});

test('shows a human role-change detail and navigates to roles and permissions', async () => {
  const event = {
    ...notification,
    title: 'Cambio de rol o permisos',
    actionUrl: '/app/core/core.roles',
    details: {
      subtype: 'ROLE_OR_PERMISSION_CHANGED',
      actorId: '123e4567-e89b-12d3-a456-426614174002',
      actorName: 'Ana Pérez',
      actorEmail: 'ana@example.test',
      businessId: '123e4567-e89b-12d3-a456-426614174001',
      businessName: 'Negocio de prueba',
      oldRoleId: 1,
      oldRoleName: 'Cajero',
      newRoleId: 2,
      newRoleName: 'Administrador',
      changedFields: ['permissions'],
      changedFieldsLabels: ['Permisos'],
      firstSeenAt: '2026-12-23T13:19:00-05:00',
    },
  };
  mockNavigate.mockReset();
  useSession.mockReturnValue({ selectedBusiness: { id: 'business-test' } });
  useInboxAccess.mockReturnValue({ canView: true, canConfigure: false, loading: false });
  useInbox.mockReturnValue({
    unreadCount: 0,
    fetchInbox: jest.fn().mockResolvedValue({
      data: [event],
      unreadCount: 0,
      nextCursor: null,
    }),
    fetchDetail: jest.fn().mockResolvedValue(event),
    fetchAccess: jest.fn().mockResolvedValue({ canConfigure: false }),
    markAsRead: jest.fn().mockResolvedValue({ unreadCount: 0 }),
    markAllAsRead: jest.fn(),
  });

  render(<AlertasNotificaciones />);
  fireEvent.click(await screen.findByRole('button', { name: /Cambio de rol o permisos/ }));

  const detail = within(screen.getByLabelText('Detalle de notificación'));
  expect(await detail.findByText('Ana Pérez · ana@example.test')).toBeInTheDocument();
  expect(detail.getByText('Negocio de prueba')).toBeInTheDocument();
  expect(detail.getByText('Cajero')).toBeInTheDocument();
  expect(detail.getByText('Administrador')).toBeInTheDocument();
  expect(detail.getByText('Permisos')).toBeInTheDocument();
  expect(detail.queryByText('123e4567-e89b-12d3-a456-426614174002')).not.toBeInTheDocument();

  fireEvent.click(detail.getByRole('button', { name: 'Ir a Roles y permisos' }));
  expect(mockNavigate).toHaveBeenCalledWith('/app/core/core.roles');
});

test('shows the configuration entry only when the active role can update preferences', async () => {
  const loadPreferences = jest.fn().mockResolvedValue([]);
  useSession.mockReturnValue({ selectedBusiness: { id: 'business-test' } });
  useInboxAccess.mockReturnValue({ canView: true, canConfigure: true, loading: false });
  useInbox.mockReturnValue({
    unreadCount: 0,
    fetchInbox: jest.fn().mockResolvedValue({ data: [], unreadCount: 0, nextCursor: null }),
    fetchDetail: jest.fn(),
    fetchAccess: jest.fn().mockResolvedValue({
      channels: { inApp: true, push: true, email: true },
      canConfigure: true,
      canEdit: { push: true, email: false },
    }),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
    loadPreferences,
    savePreference: jest.fn(),
  });

  render(<AlertasNotificaciones />);

  expect(loadPreferences).not.toHaveBeenCalled();
  expect(await screen.findByRole('button', {
    name: /Configuración de notificaciones/,
  })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {
    name: /Configuración de notificaciones/,
  }));
  await waitFor(() => {
    expect(loadPreferences).toHaveBeenCalledWith('business-test');
  });
});

test('blocks the inbox page without view permission and never loads its data', () => {
  const fetchInbox = jest.fn();
  useSession.mockReturnValue({ selectedBusiness: { id: 'business-test' } });
  useInboxAccess.mockReturnValue({ canView: false, canConfigure: false, loading: false });
  useInbox.mockReturnValue({ fetchInbox });

  render(<AlertasNotificaciones />);

  expect(screen.getByRole('heading', { name: 'Sin acceso a notificaciones' }))
    .toBeInTheDocument();
  expect(fetchInbox).not.toHaveBeenCalled();
});

test('filters notifications through accessible tabs without changing the route', async () => {
  const fetchInbox = jest.fn().mockResolvedValue({
    data: [],
    unreadCount: 0,
    nextCursor: null,
  });
  useSession.mockReturnValue({ selectedBusiness: { id: 'business-test' } });
  useInboxAccess.mockReturnValue({ canView: true, canConfigure: false, loading: false });
  useInbox.mockReturnValue({
    unreadCount: 0,
    fetchInbox,
    fetchDetail: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  });

  render(<AlertasNotificaciones />);

  const operationalTab = await screen.findByRole('tab', { name: 'Operativas' });
  fireEvent.click(operationalTab);

  await waitFor(() => {
    expect(fetchInbox).toHaveBeenLastCalledWith(
      { limit: 20, category: 'OPERATIONAL' },
      'business-test'
    );
  });
  expect(operationalTab).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel')).toHaveAttribute(
    'aria-labelledby',
    'inbox-filter-tab-operational'
  );
});

test('owner inbox uses the query business, shows configuration, and resolves actions in the owner layout', async () => {
  const business = { id: 'business-owner', name: 'Prueba Final', branches: [] };
  const event = {
    ...notification,
    businessId: business.id,
    actionUrl: '/core/core.roles',
    details: { subtype: 'ROLE_OR_PERMISSION_CHANGED' },
  };
  const selectBusiness = jest.fn().mockResolvedValue({ success: true });
  const fetchInbox = jest.fn().mockResolvedValue({
    data: [event],
    unreadCount: 0,
    nextCursor: null,
  });
  const fetchDetail = jest.fn().mockResolvedValue(event);
  mockLocationPathname = '/owner/alertas-notificaciones';
  mockSearchString = `businessId=${business.id}`;
  mockOwnerOutletContext = { ownerBusinesses: [business] };
  useSession.mockReturnValue({
    selectedBusiness: null,
    selectBusiness,
  });
  useInboxAccess.mockReturnValue({
    canView: true,
    canConfigure: true,
    loading: false,
  });
  useInbox.mockReturnValue({
    unreadCount: 0,
    fetchInbox,
    fetchDetail,
    markAsRead: jest.fn().mockResolvedValue({ unreadCount: 0 }),
    markAllAsRead: jest.fn(),
  });

  render(<AlertasNotificaciones />);

  expect(useInboxAccess).toHaveBeenLastCalledWith(business.id);
  expect(await screen.findByRole('button', {
    name: /Configuración de notificaciones/,
  })).toBeInTheDocument();
  await waitFor(() => {
    expect(fetchInbox).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 20 }),
      business.id
    );
  });
  fireEvent.click(await screen.findByRole('button', {
    name: /Aviso de inventario/,
  }));
  const detail = within(screen.getByLabelText('Detalle de notificación'));
  fireEvent.click(await detail.findByRole('button', { name: 'Ir a Roles y permisos' }));
  expect(selectBusiness).toHaveBeenCalledWith(business.id);
  await waitFor(() => {
    expect(mockNavigate).toHaveBeenCalledWith(`/owner/roles?businessId=${business.id}`);
  });
});
