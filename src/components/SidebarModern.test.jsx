import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  BarChart3, Boxes, Circle, ClipboardCheck, FileText, Gift, HandCoins, Truck,
} from 'lucide-react';
import SidebarModern from './SidebarModern';
import { resolveMappedSidebarIcon } from './SidebarModern';
import { api } from '../config/api';

jest.mock('../config/api', () => ({
  api: {
    get: jest.fn(),
  },
}));

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => {
    const React = require('react');
    return React.createElement('a', { href: to, ...props }, children);
  },
  useLocation: () => ({ pathname: '/owner/dashboard', search: '' }),
  useNavigate: () => jest.fn(),
}));

test('orders owner sections as businesses, control center, reports, and SRI', () => {
  const { container } = render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      ownerBusinesses={[{ id: 'business-1', name: 'Empresa Uno' }]}
      ownerBusinessNavigation={{
        'business-1': {
          modules: [
            {
              code: 'reports',
              icon_code: 'truck',
              pages: [
                {
                  code: 'reports.sales',
                  name: 'Ventas',
                  icon_code: 'gift',
                  permissions: { canView: true },
                },
                {
                  code: 'reports.custom',
                  name: 'Otra función',
                  permissions: { canView: true },
                },
                {
                  code: 'reports.profit',
                  name: 'Ganancias',
                  permissions: { canView: false },
                },
              ],
            },
            {
              code: 'accounting',
              pages: [{
                code: 'accounting.sri',
                name: 'Tributación SRI',
                permissions: { canView: true },
              }],
            },
            {
              code: 'einvoicing',
              pages: [{
                code: 'einvoicing.status',
                name: 'Facturas electrónicas',
                permissions: { canView: true },
              }],
            },
          ],
        },
      }}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Empresa Uno/ }));
  expect(screen.getByRole('button', { name: /Empresa Uno/ }))
    .toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Configuración General')).toBeInTheDocument();
  expect(screen.getByText('Reportes')).toBeInTheDocument();
  expect(screen.getByText('Tributación SRI')).toBeInTheDocument();
  expect(screen.getByText('Centro de Control')).toBeInTheDocument();
  expect(screen.getByText('Dashboard')).toBeInTheDocument();
  expect(screen.getByText('Auditoría')).toBeInTheDocument();
  expect(screen.queryByText('Ventas')).not.toBeInTheDocument();
  expect(screen.queryByText('Ganancias')).not.toBeInTheDocument();
  expect(screen.queryByText('Facturas electrónicas')).not.toBeInTheDocument();
  expect(screen.queryByText('Notas de crédito')).not.toBeInTheDocument();
  expect(screen.queryByText('Módulos')).not.toBeInTheDocument();

  const menuText = container.querySelector('.owner-tree-menu').textContent;
  expect(menuText.indexOf('Centro de Control')).toBeLessThan(menuText.indexOf('Dashboard'));
  expect(menuText.indexOf('Dashboard')).toBeLessThan(menuText.indexOf('Auditoría'));
  expect(menuText.indexOf('Auditoría')).toBeLessThan(menuText.indexOf('Empresa Uno'));
  expect(menuText.indexOf('Empresa Uno')).toBeLessThan(menuText.indexOf('Reportes'));
  expect(menuText.indexOf('Reportes')).toBeLessThan(menuText.indexOf('Tributación SRI'));

  const reportsToggle = screen.getByRole('button', { name: /Reportes/ });
  expect(reportsToggle.querySelector('.section-icon svg.lucide-truck'))
    .toBeInTheDocument();
  fireEvent.click(reportsToggle);
  expect(screen.getByRole('link', { name: 'Ventas' }))
    .toHaveAttribute('href', '/reports/reports.sales');
  expect(screen.getByRole('link', { name: 'Ventas' })
    .querySelector('.menu-icon svg.lucide-gift')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Otra función' })
    .querySelector('.menu-icon svg.lucide-truck')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Tributación SRI/ }));
  expect(screen.getByRole('link', { name: 'Facturas electrónicas' }))
    .toHaveAttribute('href', '/einvoicing/einvoicing.status');
});

test('leaves owner businesses collapsed until a business is pressed', async () => {
  render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      ownerBusinesses={[
        { id: 'business-1', name: 'Empresa Uno' },
        { id: 'business-2', name: 'Empresa Dos' },
      ]}
      ownerBusinessNavigation={{}}
    />
  );

  await waitFor(() => {
    expect(screen.getByRole('button', { name: /Empresa Uno/ }))
      .toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /Empresa Dos/ }))
      .toHaveAttribute('aria-expanded', 'false');
  });
  expect(screen.queryByText(/Expande otros negocios/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Empresa Dos/ }));
  expect(screen.getByRole('button', { name: /Empresa Dos/ }))
    .toHaveAttribute('aria-expanded', 'true');
});

test('selecting a different owner business updates the active business context', async () => {
  const onSelectBusiness = jest.fn().mockResolvedValue({ success: true });
  render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      selectedBusinessId="business-1"
      onSelectBusiness={onSelectBusiness}
      ownerBusinesses={[
        { id: 'business-1', name: 'Empresa Uno' },
        { id: 'business-2', name: 'Empresa Dos' },
      ]}
      ownerBusinessNavigation={{}}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Empresa Dos/ }));

  await waitFor(() => {
    expect(onSelectBusiness).toHaveBeenCalledWith('business-2');
  });
});

test('owner business links select their business before navigating', async () => {
  const onSelectBusiness = jest.fn().mockResolvedValue({ success: true });
  render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      selectedBusinessId="business-1"
      onSelectBusiness={onSelectBusiness}
      ownerBusinesses={[
        { id: 'business-1', name: 'Empresa Uno' },
        { id: 'business-2', name: 'Empresa Dos' },
      ]}
      ownerBusinessNavigation={{
        'business-2': {
          modules: [{
            code: 'inbox',
            pages: [{
              code: 'inbox.view',
              name: 'Inbox',
              permissions: { canView: true },
            }],
          }],
        },
      }}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Empresa Dos/ }));
  await waitFor(() => {
    expect(onSelectBusiness).toHaveBeenCalledWith('business-2');
  });

  onSelectBusiness.mockClear();
  fireEvent.click(screen.getByRole('link', { name: 'Inbox' }));

  await waitFor(() => {
    expect(onSelectBusiness).toHaveBeenCalledWith('business-2');
  });
});

test('resolves only generic icon_code values, not module or page codes', () => {
  expect(resolveMappedSidebarIcon('bar-chart-3').type).toBe(BarChart3);
  expect(resolveMappedSidebarIcon('file-text').type).toBe(FileText);
  expect(resolveMappedSidebarIcon('reports.advanced')).toBeNull();
  expect(resolveMappedSidebarIcon('einvoicing.void')).toBeNull();
});

test('resolves requested Lucide icon codes from the shared dictionary', () => {
  expect(resolveMappedSidebarIcon('truck', 17).type).toBe(Truck);
  expect(resolveMappedSidebarIcon('gift').type).toBe(Gift);
  expect(resolveMappedSidebarIcon('boxes').type).toBe(Boxes);
  expect(resolveMappedSidebarIcon('hand-coins').type).toBe(HandCoins);
  expect(resolveMappedSidebarIcon('clipboard-check').type).toBe(ClipboardCheck);
  expect(resolveMappedSidebarIcon('circle').type).toBe(Circle);

  [
    'scale', 'lock', 'arrow-up-right', 'plug', 'receipt', 'file-spreadsheet',
    'calendar-days', 'calendar-x', 'history', 'globe', 'credit-card', 'repeat',
    'bell-ring', 'list', 'scroll-text', 'layout-dashboard', 'store', 'shield-check',
    'settings', 'users', 'trending-up', 'mail', 'filter', 'bike', 'shopping-bag',
    'dollar-sign', 'map-pin', 'map', 'shopping-cart', 'layout-grid', 'ticket',
    'clipboard-list', 'search', 'share-2', 'file-minus', 'file-plus', 'file-text',
    'file-percent', 'file-check-2', 'file-x-2', 'clock', 'calendar-off', 'wallet',
    'target', 'calendar-clock', 'sliders-horizontal', 'layers', 'package', 'bell',
    'monitor', 'flag', 'book-open', 'utensils', 'timer', 'award', 'star',
    'plus-circle', 'qr-code', 'activity', 'badge-percent', 'printer', 'rotate-ccw',
    'droplet', 'check-circle', 'smartphone', 'list-ordered', 'bar-chart-3', 'box',
    'git-branch', 'factory', 'package-check', 'refresh-cw', 'user-check',
    'building',
  ].forEach(iconCode => {
    expect(resolveMappedSidebarIcon(iconCode)).not.toBeNull();
  });
});

test('marks the active owner destination as the current page', () => {
  render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      ownerBusinesses={[]}
    />
  );

  expect(screen.getByRole('link', { name: 'Dashboard' }))
    .toHaveAttribute('aria-current', 'page');
});

test('marks an expanded accordion tree when one of its child routes is active', () => {
  render(
    <SidebarModern
      user={{ name: 'Admin' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      menu={[{
        section: 'Punto de Venta',
        icon: 'store',
        items: [{
          label: 'Dashboard Retail',
          path: '/owner/dashboard',
          icon: 'layout-dashboard',
        }],
      }]}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Punto de Venta/ }));

  expect(screen.getByRole('link', { name: 'Dashboard Retail' }))
    .toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Dashboard Retail' }).parentElement)
    .toHaveClass('has-active-item');
});

test('shows the Inbox entry only from the independently enabled Inbox module', () => {
  render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      ownerBusinesses={[{ id: 'business-1', name: 'Empresa Uno' }]}
      ownerBusinessNavigation={{
        'business-1': {
          modules: [{
            code: 'inbox',
            pages: [{
              code: 'inbox.view',
              name: 'Inbox',
              permissions: { canView: true, canEdit: false },
            }],
          }],
        },
      }}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Empresa Uno/ }));
  expect(screen.getByRole('link', { name: 'Inbox' }))
    .toHaveAttribute('href', '/owner/alertas-notificaciones?businessId=business-1');
  expect(screen.queryByText('Configuración de notificaciones')).not.toBeInTheDocument();
});

test('hides the owner-tree Inbox entry without Inbox read access', () => {
  render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      ownerBusinesses={[{ id: 'business-1', name: 'Empresa Uno' }]}
      ownerBusinessNavigation={{
        'business-1': {
          modules: [{
            code: 'inbox',
            pages: [{
              code: 'inbox.view',
              name: 'Inbox',
              permissions: { canView: false, canEdit: true },
            }],
          }],
        },
      }}
    />
  );

  expect(screen.queryByRole('link', { name: 'Inbox' })).not.toBeInTheDocument();
});

test('blocks a suspended business from the owner menu and opens its payment details', async () => {
  api.get.mockResolvedValue({
    data: {
      success: true,
      data: {
        subscription: {
          status: 'suspended',
          total_amount: 45,
          suspended_at: '2026-12-23T00:00:00.000Z',
        },
        collection_summary: {
          client_name: 'María Pérez',
          client_email: 'maria@example.com',
          business_name: 'Empresa suspendida',
          amount: 45,
          billing_period: 'monthly',
          due_date: '2026-12-20T00:00:00.000Z',
          days_remaining: -3,
          last_link_at: '2026-12-22T10:00:00.000Z',
          status: 'overdue',
          subscription_status: 'suspended',
        },
        payments: [],
      },
    },
  });

  render(
    <SidebarModern
      user={{ name: 'Owner' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      isOwner
      ownerBusinesses={[{
        id: 'business-1',
        name: 'Empresa suspendida',
        businessStatus: 'suspended',
        isSuspended: true,
        isAccessBlocked: true,
      }]}
      ownerBusinessNavigation={{
        'business-1': {
          modules: [{
            code: 'reports',
            pages: [{
              code: 'reports.sales',
              name: 'Ventas suspendidas',
              permissions: { canView: true },
            }],
          }],
        },
      }}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Empresa suspendida/ }));

  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByText(/tus otras empresas activas siguen disponibles/i))
    .toBeInTheDocument();
  expect(screen.queryByText('Configuración General')).not.toBeInTheDocument();
  expect(screen.queryByText('Ventas suspendidas')).not.toBeInTheDocument();
  await waitFor(() => {
    expect(within(screen.getByRole('dialog')).getByText('Suspendida')).toBeInTheDocument();
    expect(screen.getByText('María Pérez')).toBeInTheDocument();
    expect(screen.getByText('maria@example.com')).toBeInTheDocument();
    expect(screen.getByText('3 días vencidos')).toBeInTheDocument();
    expect(screen.getByText('Fecha de suspensión')).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).queryByText('Último enlace de pago'))
      .not.toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/owner/businesses/business-1/account');
  });

  const paymentAccountNumber = screen.getByText('2207508542');
  expect(paymentAccountNumber.closest('.suspended-business-payment-accounts'))
    .toHaveAttribute('hidden');
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar cuentas bancarias para el pago' }));
  expect(paymentAccountNumber.closest('.suspended-business-payment-accounts'))
    .not.toHaveAttribute('hidden');
  expect(screen.queryByText('0004081788')).not.toBeInTheDocument();
  expect(screen.queryByText('20300944487')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'soporte@idonplataform.site' }))
    .toHaveAttribute('href', expect.stringContaining('mailto:soporte@idonplataform.site'));
});

test('does not render the close-cash action inside the sidebar', () => {
  const { container } = render(
    <SidebarModern
      user={{ name: 'Cajero' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      menu={[]}
      aperturaHecha
      activeCashSession={{
        emission_point_id: 2,
        emission_point_code: '002',
        emission_point_description: 'Caja 2',
      }}
      onCerrarCaja={jest.fn()}
    />
  );

  const menu = container.querySelector('.sidebar-menu');
  expect(within(menu).queryByRole('button', { name: 'Cuadrar Caja 2' }))
    .not.toBeInTheDocument();
  expect(container.querySelector('.sidebar-footer'))
    .not.toHaveTextContent('Cuadrar Caja 2');
  expect(screen.queryByText(/Caja 2 \(002\) abierta/i)).not.toBeInTheDocument();
  expect(container.querySelector('[role="status"]')).not.toBeInTheDocument();
});

test('hides cash actions after the register has been closed today', () => {
  render(
    <SidebarModern
      user={{ name: 'Cajero' }}
      collapsed={false}
      setCollapsed={jest.fn()}
      onLogout={jest.fn()}
      menu={[]}
      aperturaHecha={false}
      cashClosedToday
      onAbrirCaja={jest.fn()}
      onCerrarCaja={jest.fn()}
    />
  );

  expect(screen.queryByRole('button', { name: /Cuadrar Caja/ })).not.toBeInTheDocument();
});

test('measures sidebar commits when the parent rerenders with unchanged props', () => {
  const onRender = jest.fn();
  const props = {
    user: { name: 'Owner' },
    collapsed: false,
    setCollapsed: jest.fn(),
    onLogout: jest.fn(),
    menu: [],
  };
  const tree = () => (
    <React.Profiler id="sidebar" onRender={onRender}>
      <SidebarModern {...props} />
    </React.Profiler>
  );

  const { rerender } = render(tree());
  rerender(tree());

  const updateProfile = onRender.mock.calls.find(([, phase]) => phase === 'update');
  expect(updateProfile[2]).toBeLessThan(updateProfile[3] / 10);
});
