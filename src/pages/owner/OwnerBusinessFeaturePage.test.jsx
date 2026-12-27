import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import OwnerBusinessFeaturePage from './OwnerBusinessFeaturePage';

const mockUseParams = jest.fn();
const mockUseOutletContext = jest.fn();
const mockUseSession = jest.fn();
const mockUseNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  Navigate: () => null,
  useNavigate: () => mockUseNavigate(),
  useOutletContext: () => mockUseOutletContext(),
  useParams: () => mockUseParams(),
}));
jest.mock('../../context/SessionContext', () => ({
  useSession: () => mockUseSession(),
}));
jest.mock('../../components/RouteGuard', () => ({ children }) => children);
jest.mock('../../components/General/LoadingOverlay', () => () => 'Loading');
jest.mock('../../components/General/CustomCombobox', () => () => 'Business filter');
jest.mock('../business/GenericFeaturePage', () => () => 'Generic report');
jest.mock('../business/ReportsAdvancedPage', () => () => 'Advanced report');
jest.mock('../business/ReportsCollaborators', () => () => 'Collaborator report');
jest.mock('../business/ReportsCustomersPage', () => () => 'Customer report');
jest.mock('../business/ReportsInventoryPage', () => () => 'Inventory report');
jest.mock('../business/ReportsProductsPage', () => () => 'Products report');
jest.mock('../business/ReportsProfitPage', () => ({ ownerBusinessFilter }) => (
  ownerBusinessFilter ? 'Profit report with company filter' : 'Profit report'
));
jest.mock('../business/ReportsSalesPage', () => ({ ownerBusinessFilter }) => (
  <div>
    {ownerBusinessFilter ? 'Sales report with company filter' : 'Sales report'}
    <button onClick={() => ownerBusinessFilter.onChange('business-2')}>
      Select company
    </button>
  </div>
));
jest.mock('../business/CashRegisterReportsPage', () => () => 'Cashier report');
jest.mock('../business/EinvoicingInvoicesPage', () => () => 'Electronic invoices');
jest.mock('../business/EinvoicingCreditNotesPage', () => () => 'Credit notes');
jest.mock('../business/EinvoicingDebitNotesPage', () => () => 'Debit notes');
jest.mock('../business/EinvoicingVoidPage', () => ({ ownerBusinessFilter }) => (
  ownerBusinessFilter ? 'Void invoices with company filter' : 'Void invoices'
));
jest.mock('../business/EinvoicingRemissionsPage', () => () => 'Remissions');
jest.mock('../business/EinvoicingReportsPage', () => () => 'SRI reports');
jest.mock('../business/EinvoicingRetentionsPage', () => () => 'Retentions');

const business = { id: 'business-1', name: 'Empresa Uno', schemaName: 'tenant_one' };

beforeEach(() => {
  mockUseParams.mockReturnValue({
    businessId: business.id,
    moduleCode: 'reports',
    pageCode: 'reports.sales',
  });
  mockUseOutletContext.mockReturnValue({
    ownerBusinesses: [business],
    ownerTreeLoading: false,
    ownerBusinessNavigation: {
      [business.id]: {
        modules: [{
          code: 'reports',
          pages: [{
            code: 'reports.sales',
            name: 'Ventas',
            permissions: { canView: true },
          }],
        }],
      },
    },
    refreshOwnerTree: jest.fn(),
  });
  mockUseSession.mockReturnValue({
    selectedBusiness: business,
    setSelectedBusiness: jest.fn(),
  });
});

test('opens the selected business feature page', () => {
  render(<OwnerBusinessFeaturePage />);

  expect(screen.getByText('Sales report with company filter')).toBeInTheDocument();
  expect(screen.queryByText('Business filter')).not.toBeInTheDocument();
});

test('updates the business context before navigating between owner reports', () => {
  const nextBusiness = {
    id: 'business-2',
    name: 'Empresa Dos',
    schemaName: 'tenant_two',
    branches: [{ id: 'branch-2' }],
  };
  const reportNavigation = {
    modules: [{
      code: 'reports',
      pages: [{
        code: 'reports.sales',
        name: 'Ventas',
        permissions: { canView: true },
      }],
    }],
  };
  const setSelectedBusiness = jest.fn();
  const navigate = jest.fn();
  mockUseNavigate.mockReturnValue(navigate);
  mockUseSession.mockReturnValue({
    selectedBusiness: business,
    branches: [],
    setSelectedBusiness,
  });
  mockUseOutletContext.mockReturnValue({
    ownerBusinesses: [business, nextBusiness],
    ownerTreeLoading: false,
    ownerBusinessNavigation: {
      [business.id]: reportNavigation,
      [nextBusiness.id]: reportNavigation,
    },
    refreshOwnerTree: jest.fn(),
  });

  render(<OwnerBusinessFeaturePage />);
  fireEvent.click(screen.getByRole('button', { name: 'Select company' }));

  expect(setSelectedBusiness).toHaveBeenCalledWith(
    nextBusiness,
    nextBusiness.branches
  );
  expect(navigate).toHaveBeenCalledWith(
    '/reports/reports.sales'
  );
  expect(setSelectedBusiness.mock.invocationCallOrder[0]).toBeLessThan(
    navigate.mock.invocationCallOrder[0]
  );
});

test('opens a report from a short owner URL using the selected accessible business', () => {
  mockUseParams.mockReturnValue({ pageCode: 'reports.sales' });

  render(<OwnerBusinessFeaturePage />);

  expect(screen.getByText('Sales report with company filter')).toBeInTheDocument();
  expect(screen.queryByText('Business filter')).not.toBeInTheDocument();
});

test('opens an e-invoicing page from a short owner URL', () => {
  mockUseParams.mockReturnValue({ pageCode: 'einvoicing.status' });
  mockUseOutletContext.mockReturnValue({
    ownerBusinesses: [business],
    ownerTreeLoading: false,
    ownerBusinessNavigation: {
      [business.id]: {
        modules: [{
          code: 'einvoicing',
          pages: [{
            code: 'einvoicing.status',
            name: 'Facturas electrónicas',
            permissions: { canView: true },
          }],
        }],
      },
    },
    refreshOwnerTree: jest.fn(),
  });

  render(<OwnerBusinessFeaturePage moduleCode="einvoicing" />);

  expect(screen.getByText('Electronic invoices')).toBeInTheDocument();
});

test('renders the owner company filter inline on the profit report', () => {
  mockUseParams.mockReturnValue({
    businessId: business.id,
    moduleCode: 'reports',
    pageCode: 'reports.profit',
  });
  mockUseOutletContext.mockReturnValue({
    ownerBusinesses: [business],
    ownerTreeLoading: false,
    ownerBusinessNavigation: {
      [business.id]: {
        modules: [{
          code: 'reports',
          pages: [{
            code: 'reports.profit',
            name: 'Ganancias',
            permissions: { canView: true },
          }],
        }],
      },
    },
    refreshOwnerTree: jest.fn(),
  });

  render(<OwnerBusinessFeaturePage />);

  expect(screen.getByText('Profit report with company filter')).toBeInTheDocument();
  expect(screen.queryByText('Business filter')).not.toBeInTheDocument();
});

test('switches to the requested business before rendering its feature', () => {
  const setSelectedBusiness = jest.fn();
  mockUseSession.mockReturnValue({
    selectedBusiness: { id: 'business-2', schemaName: 'tenant_two' },
    setSelectedBusiness,
  });

  render(<OwnerBusinessFeaturePage />);

  expect(setSelectedBusiness).toHaveBeenCalledWith(business, []);
  expect(screen.getByText('Loading')).toBeInTheDocument();
});

test('renders the owner company filter inline for e-invoicing pages', () => {
  mockUseParams.mockReturnValue({
    businessId: business.id,
    moduleCode: 'einvoicing',
    pageCode: 'einvoicing.void',
  });
  mockUseOutletContext.mockReturnValue({
    ownerBusinesses: [business],
    ownerTreeLoading: false,
    ownerBusinessNavigation: {
      [business.id]: {
        modules: [{
          code: 'einvoicing',
          pages: [{
            code: 'einvoicing.void',
            name: 'Anulaciones',
            permissions: { canView: true },
          }],
        }],
      },
    },
    refreshOwnerTree: jest.fn(),
  });

  render(<OwnerBusinessFeaturePage />);

  expect(screen.getByText('Void invoices with company filter')).toBeInTheDocument();
  expect(screen.queryByText('Business filter')).not.toBeInTheDocument();
});
