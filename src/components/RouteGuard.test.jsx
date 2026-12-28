import React from 'react';
import { render, screen } from '@testing-library/react';
import RouteGuard from './RouteGuard';

let mockSession;
let mockNavigation;

jest.mock('react-router-dom', () => ({
  Navigate: ({ to }) => `Redirect to ${to}`,
  useLocation: () => ({ pathname: '/app/reports/reports.sales' }),
}));

jest.mock('../context/SessionContext', () => ({
  useSession: () => mockSession,
}));

jest.mock('../hooks/useBusinessNavigation', () => ({
  useBusinessNavigation: () => mockNavigation,
}));

jest.mock('../pages/business/AccessDeniedPage', () => () => 'Access denied');

beforeEach(() => {
  mockSession = { isAuthenticated: true, loading: false };
  mockNavigation = { hasAccess: jest.fn(() => true), isLoading: false };
});

test('renders authorized routes without a per-navigation loading overlay', () => {
  render(
    <RouteGuard moduleCode="reports" pageCode="reports.sales">
      <div>Sales report</div>
    </RouteGuard>
  );

  expect(screen.getByText('Sales report')).toBeInTheDocument();
  expect(screen.queryByText('Verificando acceso...')).not.toBeInTheDocument();
});

test('uses the logo loading overlay while permissions are loading', () => {
  mockNavigation.isLoading = true;

  render(
    <RouteGuard moduleCode="reports" pageCode="reports.sales">
      <div>Sales report</div>
    </RouteGuard>
  );

  expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Cargando');
  expect(screen.queryByText('Sales report')).not.toBeInTheDocument();
});

test('preserves the access-denied state for unauthorized routes', () => {
  mockNavigation.hasAccess.mockReturnValue(false);

  render(
    <RouteGuard moduleCode="reports" pageCode="reports.sales">
      <div>Sales report</div>
    </RouteGuard>
  );

  expect(screen.getByText('Access denied')).toBeInTheDocument();
});

test('allows composite products for an employee with the recipe permission', () => {
  mockNavigation.hasAccess.mockImplementation((moduleCode, pageCode) =>
    moduleCode === 'inventory' &&
    pageCode === 'inventory.composite_products'
  );

  render(
    <RouteGuard
      moduleCode="inventory"
      pageCode="inventory.composite_products"
    >
      <div>Composite products</div>
    </RouteGuard>
  );

  expect(screen.getByText('Composite products')).toBeInTheDocument();
});

test('allows a route when any alternative page permission is granted', () => {
  mockNavigation.hasAccess.mockImplementation((moduleCode, pageCode) =>
    moduleCode === 'accounting' && pageCode === 'treasury.reconcile_branch'
  );

  render(
    <RouteGuard
      moduleCode="accounting"
      pageCode="treasury.reconcile_business"
      pageCodes={['treasury.reconcile_branch']}
    >
      <div>Treasury reconciliation</div>
    </RouteGuard>
  );

  expect(screen.getByText('Treasury reconciliation')).toBeInTheDocument();
});
