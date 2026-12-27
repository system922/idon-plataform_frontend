jest.mock('react-router-dom', () => ({
  Outlet: () => null,
  useLocation: () => ({ pathname: '/app/idon-news', search: '' }),
  useNavigate: () => jest.fn(),
}));

import { api } from '../../config/api';
import {
  buildSidebarMenu,
  loadOwnerBusinessTree,
  loadBusinessNavigation,
  loadOwnerBusinessNavigationForBusiness,
} from './BusinessLayout';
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

test('keeps the Inbox entry separate from notification channel links', () => {
  const menu = buildSidebarMenu({
    modules: [
      {
        code: 'notifications',
        name: 'Notificaciones',
        icon_code: 'truck',
        pages: [{
          code: 'notifications.push',
          name: 'Notificaciones push',
          icon_code: 'gift',
          path: '/app/notifications/notifications.push',
          permissions: { canView: true, canEdit: true },
        }],
      },
      {
        code: 'inbox',
        name: 'Inbox',
        pages: [{
          code: 'inbox.view',
          name: 'Inbox',
          permissions: { canView: true },
        }],
      },
    ],
  });

  expect(menu).toHaveLength(2);
  expect(menu[0]).toMatchObject({
    section: 'Notificaciones',
    path: '/app/notifications/notifications.push',
    items: [{
      path: '/app/notifications/notifications.push',
    }],
  });
  expect(menu[0].icon.type).toBe(Gift);
  expect(menu[1]).toMatchObject({
    label: 'Inbox',
    path: '/app/alertas-notificaciones',
    items: [],
  });
});

test('hides the Inbox sidebar entry without Inbox read access', () => {
  const menu = buildSidebarMenu({
    modules: [{
      code: 'inbox',
      name: 'Inbox',
      pages: [{
        code: 'inbox.view',
        name: 'Inbox',
        permissions: { canView: false, canEdit: true },
      }],
    }],
  });

  expect(menu).toEqual([]);
});

test('loads owner business navigation without requesting inbox access separately', async () => {
  let resolveNavigation;
  const navigationResponse = new Promise(resolve => {
    resolveNavigation = resolve;
  });
  const getSpy = jest.spyOn(api, 'get').mockImplementation(() => navigationResponse);

  const navigationPromise = loadOwnerBusinessNavigationForBusiness({
    id: 'business-1',
  });

  expect(getSpy.mock.calls.map(([path]) => path))
    .toEqual(['/business-status/navigation']);

  resolveNavigation({
    data: {
      ok: true,
      data: {
        modules: [{
          code: 'notifications',
          pages: [{
            code: 'notifications.push',
            permissions: { canView: false },
          }],
        }],
      },
    },
  });
  await expect(navigationPromise).resolves.toMatchObject({
    businessId: 'business-1',
    navigation: {
      modules: [{
        code: 'notifications',
        pages: [{
          code: 'notifications.push',
          permissions: { canView: false },
        }],
      }],
    },
  });
  getSpy.mockRestore();
});

test('coalesces duplicate owner tree and navigation requests across businesses', async () => {
  let resolveTree;
  const treeResponse = new Promise(resolve => { resolveTree = resolve; });
  const navigationResponses = new Map();
  const navigationResolvers = new Map();
  const getSpy = jest.spyOn(api, 'get').mockImplementation((path, config = {}) => {
    if (path === '/owner/tree') return treeResponse;
    const businessId = config.headers['X-Business-ID'];
    if (!navigationResponses.has(businessId)) {
      let resolveNavigation;
      navigationResponses.set(
        businessId,
        new Promise(resolve => { resolveNavigation = resolve; })
      );
      navigationResolvers.set(businessId, resolveNavigation);
    }
    return navigationResponses.get(businessId);
  });

  const treeA = loadOwnerBusinessTree('owner-1');
  const treeB = loadOwnerBusinessTree('owner-1');
  const businesses = Array.from({ length: 4 }, (_, index) => ({
    id: `business-${index + 1}`,
  }));
  const navigationA = businesses.map(business =>
    loadOwnerBusinessNavigationForBusiness(business, 'owner-1')
  );
  const navigationB = businesses.map(business =>
    loadOwnerBusinessNavigationForBusiness(business, 'owner-1')
  );

  expect(getSpy.mock.calls.filter(([path]) => path === '/owner/tree')).toHaveLength(1);
  expect(getSpy.mock.calls.filter(
    ([path]) => path === '/business-status/navigation'
  )).toHaveLength(4);

  resolveTree({ data: { success: true, data: [] } });
  navigationResolvers.forEach(resolveNavigation => resolveNavigation({
    data: { ok: true, data: { modules: [] } },
  }));
  await expect(Promise.all([
    treeA,
    treeB,
    ...navigationA,
    ...navigationB,
  ])).resolves.toHaveLength(10);
  getSpy.mockRestore();
});

test('loads business navigation without an additional inbox access request', async () => {
  let resolveNavigation;
  const navigationResponse = new Promise(resolve => {
    resolveNavigation = resolve;
  });
  const getSpy = jest.spyOn(api, 'get').mockImplementation(() => navigationResponse);

  const navigationPromise = loadBusinessNavigation();

  expect(getSpy.mock.calls.map(([path]) => path))
    .toEqual(['/business-status/navigation']);

  resolveNavigation({
    data: {
      ok: true,
      data: {
        modules: [{
          code: 'notifications',
          pages: [{
            code: 'notifications.push',
            permissions: { canView: false },
          }],
        }],
      },
    },
  });
  await expect(navigationPromise).resolves.toMatchObject({
    modules: [{
      code: 'notifications',
      pages: [{
        code: 'notifications.push',
        permissions: { canView: false },
      }],
    }],
  });
  getSpy.mockRestore();
});

test('shows email notification settings independently of Inbox access', () => {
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

  expect(menu).toHaveLength(1);
  expect(menu[0].items).toEqual([expect.objectContaining({
    path: '/app/notifications/notifications.email',
  })]);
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
