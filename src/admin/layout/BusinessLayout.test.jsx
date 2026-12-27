jest.mock('react-router-dom', () => ({
  Outlet: () => null,
  useLocation: () => ({ pathname: '/app/idon-news', search: '' }),
  useNavigate: () => jest.fn(),
}));

import { buildSidebarMenu } from './BusinessLayout';
import { Circle, Gift, Truck } from 'lucide-react';

test('shows every assigned core dashboard in the sidebar', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'core',
      name: 'Centro de Control',
      pages: [
        { code: 'core.dashboard', name: 'Dashboard principal', path: '/app/core/core.dashboard' },
        { code: 'core.retail_dashboard', name: 'Dashboard Retail', path: '/app/core/core.retail_dashboard' },
        {
          code: 'core.dashboardactivos_retornables',
          name: 'Dashboard de Agua',
          path: '/app/core/core.dashboardactivos_retornables',
        },
      ],
    }],
  });

  expect(menu[0].items.map(item => item.label)).toEqual([
    'Dashboard principal',
    'Dashboard Retail',
    'Dashboard de Agua',
  ]);
});

test('uses configured feature and module icon codes for sidebar items', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'core',
      name: 'Centro de Control',
      icon_code: 'truck',
      pages: [
        {
          code: 'core.dashboard',
          name: 'Dashboard',
          icon_code: 'gift',
        },
        {
          code: 'core.settings',
          name: 'Configuración',
          icon_code: 'unknown-icon',
        },
      ],
    }],
  });

  expect(menu[0].icon.type).toBe(Truck);
  expect(menu[0].items[0].icon.type).toBe(Gift);
  expect(menu[0].items[1].icon.type).toBe(Truck);
});

test('uses the feature icon on a single-feature module entry', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'single',
      name: 'Una funcionalidad',
      icon_code: 'truck',
      pages: [{
        code: 'single.feature',
        name: 'Funcionalidad',
        icon_code: 'gift',
      }],
    }],
  });

  expect(menu[0].icon.type).toBe(Gift);
});

test('uses Circle when database icon codes are absent or unknown', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'unmapped_module',
      name: 'Módulo',
      pages: [{
        code: 'unmapped_module.page_one',
        name: 'Funcionalidad',
        icon_code: 'unknown-icon',
      }, {
        code: 'unmapped_module.page_two',
        name: 'Otra funcionalidad',
        icon_code: 'unknown-icon',
      }],
    }],
  });

  expect(menu[0].icon.type).toBe(Circle);
  expect(menu[0].items[0].icon.type).toBe(Circle);
});

test('shows only assigned einvoicing pages in the sidebar', () => {
  const menu = buildSidebarMenu({
    modules: [
      {
        code: 'accounting',
        name: 'Contabilidad',
        pages: [{
          code: 'accounting.sri',
          name: 'Tributación SRI',
          path: '/app/accounting/accounting.sri',
          permissions: { canView: true },
        }],
      },
      {
        code: 'einvoicing',
        name: 'Facturación electrónica',
        pages: [
          {
            code: 'einvoicing.status',
            name: 'Facturas electrónicas',
            path: '/app/einvoicing/einvoicing.status',
            permissions: { canView: true },
          },
          {
            code: 'einvoicing.credit_notes',
            name: 'Notas de crédito',
            path: '/app/einvoicing/einvoicing.credit_notes',
            permissions: { canView: false },
          },
          {
            code: 'einvoicing.debit_notes',
            name: 'Notas de débito',
            path: '/app/einvoicing/einvoicing.debit_notes',
            permissions: { canView: false },
          },
          {
            code: 'einvoicing.void',
            name: 'Anulación de comprobantes',
            path: '/app/einvoicing/einvoicing.void',
            permissions: { canView: false },
          },
        ],
      },
    ],
  });
  const sriMenu = menu.find(item => item.section === 'Facturación electrónica');

  expect(sriMenu.items.map(item => item.path)).toEqual([
    '/app/einvoicing/einvoicing.status',
  ]);
});

test('collapses readable notification features into one inbox sidebar entry', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'notifications',
      name: 'Notificaciones',
      icon_code: 'truck',
      pages: [
        {
          code: 'notifications.push',
          name: 'Notificaciones push',
          icon_code: 'gift',
          path: '/app/notifications/notifications.push',
          permissions: { canView: true, canEdit: true },
        },
        {
          code: 'notifications.email',
          name: 'Notificaciones por correo',
          path: '/app/notifications/notifications.email',
          permissions: { canView: true, canEdit: true },
        },
      ],
    }],
  });

  expect(menu).toHaveLength(1);
  expect(menu[0]).toMatchObject({
    label: 'Notificaciones',
    path: '/app/alertas-notificaciones',
    items: [],
  });
  expect(menu[0].icon.type).toBe(Gift);
});

test('hides the inbox sidebar entry without notification read access', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'notifications',
      name: 'Notificaciones',
      pages: [{
        code: 'notifications.push',
        name: 'Notificaciones push',
        path: '/app/notifications/notifications.push',
        permissions: { canView: false, canEdit: true },
      }],
    }],
  });

  expect(menu).toEqual([]);
});

test('does not expose the inbox sidebar entry for email-only notification access', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'notifications',
      name: 'Notificaciones',
      pages: [{
        code: 'notifications.email',
        name: 'Notificaciones por correo',
        permissions: { canView: true },
      }],
    }],
  });

  expect(menu).toEqual([]);
});

test('groups general and branch treasury reconciliations into one sidebar entry', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'accounting',
      name: 'Contabilidad',
      pages: [
        {
          code: 'treasury.reconcile_branch',
          name: 'Conciliación por sucursal',
          permissions: { canView: true },
        },
        {
          code: 'treasury.reconcile_business',
          name: 'Conciliación general',
          permissions: { canView: true },
        },
      ],
    }],
  });

  expect(menu[0].items).toHaveLength(1);
  expect(menu[0].items[0]).toMatchObject({
    label: 'Conciliación',
    path: '/app/treasury/reconciliation/business',
  });
});

test('opens the branch reconciliation tab for branch-only sidebar access', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'accounting',
      name: 'Contabilidad',
      pages: [{
        code: 'treasury.reconcile_branch',
        name: 'Conciliación por sucursal',
        permissions: { canView: true },
      }],
    }],
  });

  expect(menu).toHaveLength(1);
  expect(menu[0]).toMatchObject({
    label: 'Conciliación',
    path: '/app/treasury/reconciliation/business?tab=branches',
  });
});

test('groups treasury movements and transfers under one sidebar entry', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'accounting',
      name: 'Contabilidad',
      pages: [{
        code: 'treasury.movements',
        name: 'Movimientos',
        path: '/app/treasury/movements',
        permissions: { canView: true },
      }],
    }],
  });

  expect(menu).toHaveLength(1);
  expect(menu[0]).toMatchObject({
    label: 'Movimientos y transferencias',
    path: '/app/treasury/movements',
    items: [],
  });
});
