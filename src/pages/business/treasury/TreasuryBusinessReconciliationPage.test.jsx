import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import TreasuryBusinessReconciliationPage from './TreasuryBusinessReconciliationPage';
import { formatFifoChartDate, wrapFifoProductName } from './TreasuryFifoDashboard';
import { formatTreasuryMoney, treasuryDateBoundary, treasuryRequest } from './treasuryApi';

jest.mock('react-router-dom', () => {
  const ReactInMock = require('react');
  return {
    useNavigate: () => jest.fn(),
    useSearchParams: () => {
      const [searchParams, updateSearchParams] = ReactInMock.useState(
        () => new URLSearchParams(global.window.location.search)
      );
      const setSearchParams = ReactInMock.useCallback(nextParams => {
        const next = nextParams instanceof URLSearchParams
          ? nextParams
          : new URLSearchParams(nextParams);
        const query = next.toString();
        global.window.history.replaceState(
          null,
          '',
          `${global.window.location.pathname}${query ? `?${query}` : ''}`
        );
        updateSearchParams(next);
      }, []);
      return [searchParams, setSearchParams];
    },
  };
});

jest.mock('../../../context/ConfirmContext', () => {
  const showConfirm = jest.fn().mockResolvedValue(true);
  return {
    __showConfirm: showConfirm,
    useAlert: () => ({ error: jest.fn(), success: jest.fn() }),
    useConfirm: () => ({ showConfirm }),
  };
});

const mockShowConfirm = jest.requireMock(
  '../../../context/ConfirmContext'
).__showConfirm;

jest.mock('../../../context/SessionContext', () => ({
  useSession: () => ({
    branches: [{ id: 1, name: 'Sucursal Norte' }],
    activeBranchId: '1',
    user: { branchId: '1' },
  }),
}));

jest.mock('../../../hooks/useTreasuryPermissions', () => ({
  useTreasuryPermissions: () => ({
    can: () => true,
    isLoading: false,
    isCashier: false,
    isBusinessWide: true,
  }),
}));

jest.mock('./TreasuryPageFrame', () => {
  const ReactInMock = require('react');
  return {
    TreasuryPageFrame: ({ children, title, subtitle }) => ReactInMock.createElement(
      'main',
      null,
      ReactInMock.createElement('h1', null, title),
      ReactInMock.createElement('p', null, subtitle),
      children
    ),
    TreasuryAccessNotice: () => null,
  };
});

jest.mock('../../../components/General/Modal', () => {
  const ReactInMock = require('react');
  return function MockModal({ isOpen, title, children, footer }) {
    if (!isOpen) return null;
    return ReactInMock.createElement(
      'div',
      { role: 'dialog', 'aria-label': title },
      ReactInMock.createElement('h2', null, title),
      children,
      footer
    );
  };
});

jest.mock('../../../components/General/Table', () => {
  const ReactInMock = require('react');
  return function MockTable({ title, toolbar, data = [], columns = [] }) {
    return ReactInMock.createElement(
      'section',
      { className: 'table-container' },
      ReactInMock.createElement('h3', null, title),
      toolbar,
      ...data.map(item => ReactInMock.createElement(
        'div',
        { key: item.id || item.box_id },
        ...columns.map(column => ReactInMock.createElement(
          'div',
          { key: column.accessor },
          column.render ? column.render(item) : item[column.accessor]
        ))
      ))
    );
  };
});

jest.mock('./TreasuryConsolidatedBoxDetailModal', () => () => null);

jest.mock('./treasuryApi', () => {
  const actual = jest.requireActual('./treasuryApi');
  return {
    ...actual,
    treasuryRequest: jest.fn(),
  };
});

const makeSummary = fifoUtility => ({
  scopeType: 'business',
  branchId: null,
  box: { id: 'cash-box-1' },
  boxes: [],
  fifoUtility,
});

const makeFifoDashboard = overrides => ({
  utility: {
    available: true,
    status: 'complete',
    salesNet: 311.51,
    fifoCost: 98.07,
    expenses: 10,
    netProfit: 203.44,
    verifiedCostRows: 36,
    missingCostRows: 0,
  },
  sales: {
    total: 311.51,
    fifoCost: 98.07,
    verifiedCostRows: 36,
    unavailableCostRows: 0,
    unavailableCostDetails: [],
    byDate: [{ date: '2026-12-10', sales: 311.51, fifoCost: 98.07 }],
    byProduct: [{
      productId: '098844d9-717d-44ce-b15f-a4cf521ccab6',
      productName: 'Agua',
      quantity: 36,
      sales: 311.51,
      fifoCost: 98.07,
    }],
  },
  waste: {
    quantity: 2,
    fifoCost: 2.5,
    unavailableCostRows: 0,
    unavailableCostDetails: [],
    byDate: [{ date: '2026-12-11', quantity: 1, fifoCost: 2.5 }],
    byProduct: [{
      productId: '098844d9-717d-44ce-b15f-a4cf521ccab6',
      productName: 'Agua',
      quantity: 1,
      fifoCost: 2.5,
    }],
  },
  inventory: {
    remainingQuantity: 8,
    potentialProfit: 12,
    unavailableProducts: 0,
    products: [{
      productId: '098844d9-717d-44ce-b15f-a4cf521ccab6',
      productName: 'Agua',
      remainingQuantity: 8,
      currentPrice: 3,
      averageFifoCost: 1.5,
      potentialProfit: 12,
      available: true,
    }],
  },
  productOptions: [{ value: '098844d9-717d-44ce-b15f-a4cf521ccab6', label: 'Agua' }],
  ...overrides,
});

const renderPage = (initialPath = '/app/treasury/reconciliation/business') => {
  window.history.replaceState(null, '', initialPath);
  return render(<TreasuryBusinessReconciliationPage />);
};

beforeEach(() => {
  mockShowConfirm.mockClear();
  mockShowConfirm.mockResolvedValue(true);
  const utility = {
    available: true,
    status: 'complete',
    salesNet: 311.51,
    fifoCost: 98.07,
    expenses: 10,
    netProfit: 203.44,
    verifiedCostRows: 36,
    missingCostRows: 0,
    unavailableCostRows: [],
  };
  treasuryRequest.mockImplementation(path => Promise.resolve(
    path.includes('/fifo-dashboard')
      ? makeFifoDashboard()
      : makeSummary(utility)
  ));
});

const makeReconciliation = ({ scope = 'business', status = 'confirmed' } = {}) => ({
  id: 'reconciliation-1',
  box_id: 'cash-box-1',
  branch_id: scope === 'branch' ? 1 : null,
  scope_type: scope,
  status,
  period_from: '2026-12-01T05:00:00.000Z',
  period_to: '2026-12-31T04:59:59.999Z',
  opening_balance: '40.00',
  expected_balance: '80.00',
  counted_balance: '80.00',
  difference: '0.00',
  notes: 'Nota original',
  methods: ['cash', 'card', 'transfer', 'other'].map(method => ({
    payment_method: method,
    opening_amount: '10.00',
    expected_amount: '20.00',
    counted_amount: '20.00',
    difference: '0.00',
  })),
  adjustments: [{
    id: 'adjustment-1',
    reason: 'Fecha seleccionada por error',
    changed_by_label: 'Administrador',
    changed_at: '2026-12-30T18:00:00.000Z',
    previous_values: {
      status: 'confirmed',
      periodFrom: '2026-12-01T05:00:00.000Z',
      periodTo: '2026-12-31T04:59:59.999Z',
      methods: [],
    },
    new_values: {
      status: 'adjusted',
      periodFrom: '2026-12-02T05:00:00.000Z',
      periodTo: '2026-12-31T04:59:59.999Z',
      methods: [],
    },
    closed_activity: {
      total: 3,
      previousPeriod: { total: 3, consolidatedClosings: 1, completedJourneys: 2 },
      proposedPeriod: { total: 2, consolidatedClosings: 1, completedJourneys: 1 },
    },
  }],
});

test.each([
  ['CAJA CENTRAL', 'business'],
  ['CAJAS SUCURSALES', 'branches'],
])('shows an edit action for reconciliations in %s', async (tabName, tab) => {
  const reconciliation = makeReconciliation({
    scope: tab === 'branches' ? 'branch' : 'business',
  });
  treasuryRequest.mockImplementation(path => {
    if (path.startsWith('/reconciliation/branch/')) {
      return Promise.resolve({
        scopeType: 'branch',
        branchId: 1,
        box: { id: 'cash-box-1' },
        balance: { byMethod: {} },
      });
    }
    if (path.startsWith('/reconciliation/business?')) {
      return Promise.resolve(makeSummary(null));
    }
    if (path.startsWith('/reconciliations?')) {
      return Promise.resolve({ reconciliations: [reconciliation] });
    }
    return Promise.resolve({});
  });
  renderPage(`/app/treasury/reconciliation/business?tab=${tab}`);

  expect(await screen.findByRole('button', { name: 'Editar' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
  const modalScope = tab === 'branches' ? 'Sucursal Norte' : tabName;
  expect(await screen.findByText(`Editar conciliación ${modalScope}`))
    .toBeInTheDocument();
  expect(screen.getByLabelText(/Fecha de inicio/)).toHaveValue('2026-12-01');
  expect(screen.getByLabelText(/Fecha de fin/)).toHaveValue('2026-12-31');
  expect(screen.getByLabelText(/Motivo del ajuste/)).toBeInTheDocument();
});

test('does not offer another edit for an already adjusted reconciliation', async () => {
  treasuryRequest.mockImplementation(path => {
    if (path.startsWith('/reconciliation/business?')) {
      return Promise.resolve(makeSummary(null));
    }
    if (path.startsWith('/reconciliations?')) {
      return Promise.resolve({
        reconciliations: [makeReconciliation({ status: 'adjusted' })],
      });
    }
    return Promise.resolve({});
  });
  renderPage('/app/treasury/reconciliation/business?tab=business');

  await screen.findByText('Ajustada');
  expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
});

test('confirms consolidated impact before saving a confirmed reconciliation and sends its audit reason', async () => {
  const reconciliation = makeReconciliation();
  const updateBodies = [];
  treasuryRequest.mockImplementation((path, options = {}) => {
    if (path.startsWith('/reconciliation/business?')) {
      return Promise.resolve(makeSummary(null));
    }
    if (path.startsWith('/reconciliations?')) {
      return Promise.resolve({ reconciliations: [reconciliation] });
    }
    if (path === '/reconciliations/reconciliation-1' && options.method === 'PUT') {
      const body = JSON.parse(options.body);
      updateBodies.push(body);
      if (!body.confirmClosedImpact) {
        const error = new Error('El período incluye 1 cierre consolidado y 2 jornadas completadas.');
        error.code = 'RECONCILIATION_CLOSED_ACTIVITY';
        error.details = { consolidatedClosings: 1, completedJourneys: 2, total: 3 };
        return Promise.reject(error);
      }
      return Promise.resolve({ status: 'adjusted', adjustmentId: 'adjustment-1' });
    }
    return Promise.resolve({});
  });
  renderPage('/app/treasury/reconciliation/business?tab=business');
  fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
  fireEvent.change(screen.getByLabelText(/Fecha de inicio/), {
    target: { value: '2026-12-02' },
  });
  fireEvent.change(screen.getByLabelText(/Motivo del ajuste/), {
    target: { value: 'Fecha seleccionada por error' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

  await waitFor(() => expect(mockShowConfirm).toHaveBeenCalled());
  expect(await mockShowConfirm.mock.results[0].value).toBe(true);
  await waitFor(() => expect(updateBodies).toHaveLength(2));
  expect(mockShowConfirm).toHaveBeenCalledWith(expect.objectContaining({
    title: 'Período con cierres consolidados',
  }));
  expect(updateBodies[0]).toMatchObject({
    periodFrom: treasuryDateBoundary('2026-12-02'),
    reason: 'Fecha seleccionada por error',
    confirmClosedImpact: false,
  });
  expect(updateBodies[1].confirmClosedImpact).toBe(true);
});

test('cancelling the closed-activity warning does not retry the edit', async () => {
  mockShowConfirm.mockResolvedValue(false);
  const reconciliation = makeReconciliation();
  const updates = [];
  treasuryRequest.mockImplementation((path, options = {}) => {
    if (path.startsWith('/reconciliation/business?')) {
      return Promise.resolve(makeSummary(null));
    }
    if (path.startsWith('/reconciliations?')) {
      return Promise.resolve({ reconciliations: [reconciliation] });
    }
    if (path === '/reconciliations/reconciliation-1' && options.method === 'PUT') {
      updates.push(JSON.parse(options.body));
      const error = new Error('El rango incluye cierres consolidados.');
      error.code = 'RECONCILIATION_CLOSED_ACTIVITY';
      return Promise.reject(error);
    }
    return Promise.resolve({});
  });
  renderPage('/app/treasury/reconciliation/business?tab=business');
  fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
  fireEvent.change(screen.getByLabelText(/Motivo del ajuste/), {
    target: { value: 'Corrección pendiente' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

  await waitFor(() => expect(mockShowConfirm).toHaveBeenCalled());
  expect(updates).toHaveLength(1);
  expect(screen.getByRole('dialog', { name: 'Editar conciliación CAJA CENTRAL' }))
    .toBeInTheDocument();
});

test('shows adjustment history and the impacts on both the previous and proposed periods', async () => {
  treasuryRequest.mockImplementation(path => {
    if (path.startsWith('/reconciliation/business?')) {
      return Promise.resolve(makeSummary(null));
    }
    if (path.startsWith('/reconciliations?')) {
      return Promise.resolve({ reconciliations: [makeReconciliation()] });
    }
    return Promise.resolve({});
  });
  renderPage('/app/treasury/reconciliation/business?tab=business');
  fireEvent.click(await screen.findByRole('button', { name: 'Detalle' }));

  expect(await screen.findByText('Historial de ajustes (1)')).toBeInTheDocument();
  expect(screen.getByText('Motivo:')).toBeInTheDocument();
  expect(screen.getByText(/Período anterior: 1 cierre\(s\) consolidado\(s\) y 2 jornada\(s\) completada\(s\)/))
    .toBeInTheDocument();
  expect(screen.getByText(/Nuevo período: 1 cierre\(s\) consolidado\(s\) y 1 jornada\(s\) completada\(s\)/))
    .toBeInTheDocument();
});

test('adds the FIFO tab, keeps one consolidated request, and removes its card from Consolidado', async () => {
  renderPage();

  expect(await screen.findByText('Consolidado por sucursal/caja')).toBeInTheDocument();
  expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    'Consolidado',
    'CAJA CENTRAL',
    'CAJAS SUCURSALES',
    'Utilidad FIFO',
  ]);
  expect(screen.queryByRole('region', { name: 'Utilidad FIFO' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: 'Utilidad FIFO' }));

  const fifoDashboard = await screen.findByRole('region', { name: 'Análisis de utilidad FIFO' });
  expect(fifoDashboard).toBeInTheDocument();
  expect(within(fifoDashboard)
    .getByText(formatTreasuryMoney(311.51))).toBeInTheDocument();
  expect(within(fifoDashboard).queryByRole('heading', { name: 'Utilidad FIFO' }))
    .not.toBeInTheDocument();
  expect(within(fifoDashboard)
    .queryByText(/Ventas, costo de merma y utilidad potencial/)).not.toBeInTheDocument();
  const kpis = within(fifoDashboard).getByRole('region', {
    name: 'Indicadores de utilidad FIFO',
  });
  expect(kpis).toHaveClass('treasury-fifo-dashboard__kpis');
  expect(kpis.querySelectorAll('.rd-kpi')).toHaveLength(8);
  expect(within(fifoDashboard).getByText(/Ventas vs costo FIFO y merma/)).toBeInTheDocument();
  expect(within(fifoDashboard).getByText(/utilidad potencial del inventario FIFO actual/))
    .toBeInTheDocument();
  expect(fifoDashboard.querySelector('table')).toBeNull();
  expect(treasuryRequest).toHaveBeenCalledTimes(2);
  expect(treasuryRequest.mock.calls[0][0]).toContain('/reconciliation/business/consolidated?');
  expect(treasuryRequest.mock.calls[1][0]).toContain('/reconciliation/business/fifo-dashboard?');
});

test('keeps a page-level header that describes all four tabs', async () => {
  renderPage();

  expect(screen.getByRole('heading', { level: 1, name: 'Conciliación general' }))
    .toBeInTheDocument();
  expect(screen.getByText('Consolidado de cajas y utilidad FIFO.'))
    .toBeInTheDocument();

  for (const tabName of ['CAJA CENTRAL', 'CAJAS SUCURSALES', 'Utilidad FIFO']) {
    fireEvent.click(screen.getByRole('tab', { name: tabName }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Conciliación general' }))
        .toBeInTheDocument();
    });
  }
});

test('uses concise section titles for the central and branch boxes', async () => {
  renderPage();

  fireEvent.click(screen.getByRole('tab', { name: 'CAJA CENTRAL' }));
  expect(await screen.findByRole('heading', { level: 3, name: 'CAJA CENTRAL' }))
    .toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: 'CAJAS SUCURSALES' }));
  expect(await screen.findByRole('heading', { level: 3, name: 'CAJAS SUCURSALES' }))
    .toBeInTheDocument();
});

test('creates a CAJA CENTRAL reconciliation with the selected date range', async () => {
  renderPage();

  fireEvent.click(screen.getByRole('tab', { name: 'CAJA CENTRAL' }));
  await screen.findByRole('heading', { level: 3, name: 'CAJA CENTRAL' });
  fireEvent.click(screen.getByRole('button', { name: 'Crear conciliación' }));

  expect(await screen.findByText('Crear conciliación CAJA CENTRAL')).toBeInTheDocument();
  await new Promise(resolve => setTimeout(resolve, 20));
  fireEvent.change(screen.getByLabelText(/Fecha de inicio/), {
    target: { value: '2026-12-03' },
  });
  fireEvent.change(screen.getByLabelText(/Fecha de fin/), {
    target: { value: '2026-12-09' },
  });

  const createButtons = screen.getAllByRole('button', { name: 'Crear conciliación' });
  fireEvent.click(createButtons[createButtons.length - 1]);

  await waitFor(() => {
    expect(treasuryRequest.mock.calls.some(([endpoint, options]) =>
      endpoint === '/reconciliations' && options?.method === 'POST'
    )).toBe(true);
  });
  const [, createOptions] = treasuryRequest.mock.calls.find(([endpoint, options]) =>
    endpoint === '/reconciliations' && options?.method === 'POST'
  );
  const requestBody = JSON.parse(createOptions.body);
  expect(requestBody.periodFrom).toBe(treasuryDateBoundary('2026-12-03'));
  expect(requestBody.periodTo).toBe(treasuryDateBoundary('2026-12-09', true));
});

test('places the shared filter bar inside the active section on all four tabs', async () => {
  const { container } = renderPage();
  await screen.findByText('Consolidado por sucursal/caja');

  for (const tabName of ['Consolidado', 'CAJA CENTRAL', 'CAJAS SUCURSALES', 'Utilidad FIFO']) {
    fireEvent.click(screen.getByRole('tab', { name: tabName }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tabpanel')
        .querySelectorAll('.treasury-business-reconciliation-toolbar')).toHaveLength(1);
    });

    const panel = screen.getByRole('tabpanel');
    const toolbars = panel.querySelectorAll('.treasury-business-reconciliation-toolbar');
    expect(toolbars).toHaveLength(1);
    expect(within(toolbars[0]).getByText('Período')).toBeInTheDocument();
    expect(toolbars[0]).toHaveClass('treasury-business-reconciliation-toolbar--right');
    expect(within(toolbars[0]).getByLabelText('Período')
      .closest('.treasury-business-reconciliation-period-control')).not.toBeNull();
    if (tabName === 'Utilidad FIFO') {
      expect(toolbars[0].closest('.treasury-fifo-dashboard')).not.toBeNull();
      expect(within(toolbars[0]).getByLabelText('Producto')).toBeInTheDocument();
      expect(panel.querySelector('table')).toBeNull();
    } else {
      expect(toolbars[0].closest('.table-container')).not.toBeNull();
      expect(Boolean(toolbars[0].querySelector('[aria-label="Estado"]'))).toBe(true);
    }
    expect(Boolean(toolbars[0].querySelector('[aria-label="Sucursal"]')))
      .toBe(tabName !== 'CAJA CENTRAL');
    expect(toolbars[0].querySelector('[aria-label="Método"]')).toBeNull();
  }
});

test('keeps partial FIFO KPIs without movement warnings or unavailable movement details', async () => {
  const defaultDashboard = makeFifoDashboard();
  treasuryRequest.mockImplementation(path => Promise.resolve(
    path.includes('/fifo-dashboard')
      ? makeFifoDashboard({
        utility: {
          ...defaultDashboard.utility,
          status: 'partial',
          partial: true,
          missingCostRows: 3,
          note: 'Hay costos FIFO no verificables.',
        },
        sales: {
          ...defaultDashboard.sales,
          unavailableCostRows: 1,
          unavailableCostDetails: [{
            orderId: 'order-123',
            productId: '098844d9-717d-44ce-b15f-a4cf521ccab6',
            productName: 'Agua',
            reason: 'No se encontró movimiento FIFO vinculado.',
          }],
        },
      })
      : makeSummary(defaultDashboard.utility)
  ));
  renderPage('/app/treasury/reconciliation/business?tab=fifo');

  const region = await screen.findByRole('region', { name: 'Análisis de utilidad FIFO' });
  await within(region).findByText(formatTreasuryMoney(311.51));
  expect(within(region).getByText(formatTreasuryMoney(311.51))).toBeInTheDocument();
  expect(within(region).queryByText(/Costo FIFO y utilidad neta parciales/))
    .not.toBeInTheDocument();
  expect(within(region).queryByText(/Hay costos de movimientos no verificables/))
    .not.toBeInTheDocument();
  expect(within(region).queryByText(/Movimientos con costo FIFO no disponible/))
    .not.toBeInTheDocument();
  expect(within(region).queryByText('No se encontró movimiento FIFO vinculado.'))
    .not.toBeInTheDocument();
  expect(within(region).getByRole('region', {
    name: 'Indicadores de utilidad FIFO',
  }).querySelectorAll('.rd-kpi')).toHaveLength(8);
  expect(region.querySelector('table')).toBeNull();
});

test('formats FIFO chart dates in day/month/year order', () => {
  expect(formatFifoChartDate('2026-12-19T05:00:00.000Z')).toBe('19/12/2026');
  expect(formatFifoChartDate('2026-12-25')).toBe('25/12/2026');
});

test('wraps long FIFO product labels and marks labels that exceed two lines', () => {
  expect(wrapFifoProductName('Bidón vacío retornable de 20 L'))
    .toEqual(['Bidón vacío retornable', 'de 20 L']);
  expect(wrapFifoProductName('Bidón vacío retornable de 20 L edición súper especial'))
    .toEqual(['Bidón vacío retornable', 'de 20 L edición súper…']);
});

test('shows dashboard KPIs and charts without a partial notice when costs are verified', async () => {
  renderPage('/app/treasury/reconciliation/business?tab=fifo');

  const region = await screen.findByRole('region', { name: 'Análisis de utilidad FIFO' });
  await within(region).findByText(formatTreasuryMoney(311.51));
  expect(within(region).queryByRole('status')).not.toBeInTheDocument();
  expect(within(region).queryByText(/Filas no verificables/)).not.toBeInTheDocument();
  expect(within(region).getByText('Costo de merma FIFO')).toBeInTheDocument();
  expect(within(region).getByText('Utilidad potencial en stock')).toBeInTheDocument();
  expect(region.querySelector('table')).toBeNull();
});

test('shows a dashboard skeleton until FIFO data loads', async () => {
  let resolveDashboard;
  treasuryRequest.mockReturnValue(new Promise(resolve => {
    resolveDashboard = resolve;
  }));
  renderPage('/app/treasury/reconciliation/business?tab=fifo');

  const skeleton = screen.getByRole('status', { name: 'Cargando análisis FIFO' });
  expect(skeleton).toHaveAttribute('aria-busy', 'true');
  expect(skeleton.querySelectorAll('.treasury-fifo-dashboard__skeleton-label'))
    .toHaveLength(8);
  expect(skeleton.querySelectorAll('.treasury-fifo-dashboard__skeleton-chart-card'))
    .toHaveLength(3);

  await act(async () => {
    resolveDashboard(makeFifoDashboard());
  });
  expect(await screen.findByRole('region', { name: 'Análisis de utilidad FIFO' }))
    .toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'Cargando análisis FIFO' }))
    .not.toBeInTheDocument();
});

test('keeps the loaded dashboard visible while refreshing FIFO data', async () => {
  let resolveRefresh;
  treasuryRequest
    .mockResolvedValueOnce(makeFifoDashboard())
    .mockReturnValueOnce(new Promise(resolve => {
      resolveRefresh = resolve;
    }));
  renderPage('/app/treasury/reconciliation/business?tab=fifo');
  const region = await screen.findByRole('region', { name: 'Análisis de utilidad FIFO' });
  await within(region).findByText(formatTreasuryMoney(311.51));

  fireEvent.click(screen.getByLabelText('Producto'));
  fireEvent.mouseDown(await screen.findByText('Agua'));

  await waitFor(() => expect(treasuryRequest).toHaveBeenCalledTimes(2));
  expect(within(region).getByRole('status')).toHaveTextContent('Actualizando análisis FIFO');
  expect(within(region).getByText(formatTreasuryMoney(311.51))).toBeInTheDocument();
  expect(within(region).queryByRole('status', { name: 'Cargando análisis FIFO' }))
    .not.toBeInTheDocument();
  expect(region.querySelector('.treasury-fifo-dashboard__product-chart--inventory'))
    .toBeInTheDocument();

  await act(async () => {
    resolveRefresh(makeFifoDashboard());
  });
  await waitFor(() => expect(within(region).queryByText('Actualizando análisis FIFO…'))
    .not.toBeInTheDocument());
  expect(treasuryRequest).toHaveBeenCalledTimes(2);
});

test('shows unavailable values and the backend message when FIFO totals are unavailable', async () => {
  const defaultDashboard = makeFifoDashboard();
  treasuryRequest.mockImplementation(path => Promise.resolve(
    path.includes('/fifo-dashboard')
      ? makeFifoDashboard({
        utility: {
          ...defaultDashboard.utility,
          available: false,
          status: 'unavailable',
          salesNet: null,
          fifoCost: null,
          expenses: null,
          netProfit: null,
          note: 'Faltan fuentes requeridas para el período.',
        },
      })
      : makeSummary(defaultDashboard.utility)
  ));
  renderPage('/app/treasury/reconciliation/business?tab=fifo');

  const region = await screen.findByRole('region', { name: 'Análisis de utilidad FIFO' });
  await within(region).findByText('Faltan fuentes requeridas para el período.');
  expect(within(region).getAllByText('No disponible')).toHaveLength(4);
  expect(within(region).getByText('Rentabilidad del período no disponible.')).toBeInTheDocument();
  expect(within(region).getByText('Faltan fuentes requeridas para el período.')).toBeInTheDocument();
});

test('changing the period reloads the FIFO dashboard endpoint', async () => {
  const originalAnimationFrame = window.requestAnimationFrame;
  try {
    window.requestAnimationFrame = callback => window.setTimeout(callback, 0);
    renderPage('/app/treasury/reconciliation/business?tab=fifo');
    await screen.findByRole('region', { name: 'Análisis de utilidad FIFO' });

    fireEvent.click(screen.getByDisplayValue('Este mes'));
    fireEvent.mouseDown(await screen.findByText('Esta semana'));

    await waitFor(() => expect(treasuryRequest).toHaveBeenCalledTimes(2));
    expect(treasuryRequest.mock.calls[1][0]).toContain('/reconciliation/business/fifo-dashboard?');
    expect(treasuryRequest.mock.calls[1][0]).toContain('from=');
  } finally {
    window.requestAnimationFrame = originalAnimationFrame;
  }
});

test('changing the branch filter reloads the FIFO dashboard endpoint', async () => {
  renderPage('/app/treasury/reconciliation/business?tab=fifo');
  await screen.findByText(formatTreasuryMoney(311.51));

  fireEvent.click(screen.getByLabelText('Sucursal'));
  fireEvent.mouseDown(await screen.findByText('Sucursal Norte'));

  await waitFor(() => expect(treasuryRequest).toHaveBeenCalledTimes(2));
  expect(treasuryRequest.mock.calls[1][0]).toContain('/reconciliation/business/fifo-dashboard?');
  expect(treasuryRequest.mock.calls[1][0]).toContain('branchId=1');
});

test('changing the product filter reloads the FIFO dashboard for that product', async () => {
  renderPage('/app/treasury/reconciliation/business?tab=fifo');
  await screen.findByText(formatTreasuryMoney(311.51));

  fireEvent.click(screen.getByLabelText('Producto'));
  fireEvent.mouseDown(await screen.findByText('Agua'));

  await waitFor(() => expect(treasuryRequest).toHaveBeenCalledTimes(2));
  expect(treasuryRequest.mock.calls[1][0])
    .toContain('productId=098844d9-717d-44ce-b15f-a4cf521ccab6');
});
