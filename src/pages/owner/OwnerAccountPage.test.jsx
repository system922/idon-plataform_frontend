import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OwnerAccountPage from './OwnerAccountPage';
import { api, getOwnerBusinessHeaders } from '../../config/api';

jest.mock('react-router-dom', () => ({
  useSearchParams: () => [
    new URLSearchParams('businessId=business-2'),
    jest.fn(),
  ],
}));
jest.mock('../../components/PageTemplate', () => ({ children }) => <div>{children}</div>);
jest.mock('../../components/ConfirmContext', () => ({
  useAlert: () => ({ success: jest.fn(), error: jest.fn() }),
}));
jest.mock('../../components/General/CustomCombobox', () => ({
  __esModule: true,
  default: ({ options, value, onChange, ariaLabel }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={event => onChange(event.target.value)}
    >
      {options.map(option => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  ),
}));
jest.mock('../../context/SessionContext', () => ({
  useSession: () => ({
    updateUser: jest.fn(),
    selectedBusiness: { id: 'business-1' },
  }),
}));
jest.mock('../../config/api', () => ({
  api: { get: jest.fn(), put: jest.fn() },
  getOwnerBusinessHeaders: jest.fn(businessId => ({
    'X-Owner-Context': 'true',
    'X-Business-ID': String(businessId),
  })),
}));

const businesses = [
  { id: 'business-1', name: 'Empresa Uno' },
  { id: 'business-2', name: 'SYSTEM DESIGN' },
];

const branches = [
  {
    id: 1,
    code: 'MATRIZ',
    name: 'MATRIZ',
    address: 'Av. Principal 1',
    phone: '0991111111',
    sri_establishment_code: '001',
    active: true,
  },
  {
    id: 2,
    code: 'SUC-002',
    name: 'Sucursal Pedernales',
    address: 'Dirección sucursal',
    phone: '0992222222',
    sri_establishment_code: '002',
    active: true,
  },
];

beforeEach(() => {
  getOwnerBusinessHeaders.mockImplementation(businessId => ({
    'X-Owner-Context': 'true',
    'X-Business-ID': String(businessId),
  }));
  api.get.mockImplementation(async path => {
    if (path === '/owner/profile') {
      return { data: { data: { first_name: 'Jefferson', last_name: 'Cagua' } } };
    }
    if (path === '/owner/businesses') {
      return { data: { data: businesses } };
    }
    if (path === '/owner/businesses/business-2/account') {
      return {
        data: {
          data: {
            business: {
              name: 'SYSTEM DESIGN',
              commercial_settings: {
                company_name: 'Jefferson Gregorio Cagua Figueroa',
                trade_name: 'SYSTEM DESIGN',
              },
              fiscal_settings: {
                razon_social: 'Jefferson Gregorio Cagua Figueroa',
                nombre_comercial: 'SYSTEM DESIGN',
                ruc: '1315614477001',
                direccion_matriz: 'Dirección matriz',
                ambiente: '1',
                has_signature: true,
                cert_valid_until: '2030-01-15',
              },
            },
          },
        },
      };
    }
    if (path === '/branches') {
      return { data: { data: branches } };
    }
    if (path === '/branches/1/emission-points') {
      return {
        data: {
          data: [{
            id: 11,
            code: '001',
            description: 'Caja matriz',
            sri_environment: '1',
            active: true,
          }],
        },
      };
    }
    if (path === '/branches/2/emission-points') {
      return {
        data: {
          data: [{
            id: 22,
            code: '002',
            description: 'Caja sucursal',
            sri_environment: '2',
            active: true,
          }],
        },
      };
    }
    throw new Error(`Unexpected API request: ${path}`);
  });
});

afterEach(() => {
  jest.clearAllMocks();
});

test('shows commercial company data and SRI details for the selected business branches', async () => {
  render(<OwnerAccountPage />);

  fireEvent.click(screen.getByRole('button', { name: 'Mi empresa' }));

  expect(await screen.findByText('Configuración comercial y operativa')).toBeInTheDocument();
  expect(await screen.findByText('Configuración fiscal y SRI')).toBeInTheDocument();
  expect(await screen.findByText('Sucursal Pedernales')).toBeInTheDocument();
  const expectedExpirationDate = new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
  }).format(new Date(2030, 0, 15));
  expect(screen.getByText(expectedExpirationDate)).toBeInTheDocument();
  expect(screen.getAllByText('Código de establecimiento SRI')).toHaveLength(2);
  expect(screen.getByText('002')).toBeInTheDocument();
  expect(screen.getByText('Matriz · Activa')).toBeInTheDocument();
  expect(screen.getByText('Ambiente SRI: Pruebas')).toBeInTheDocument();
  expect(screen.getByText('Ambiente SRI: Producción')).toBeInTheDocument();
  expect(screen.queryByText('Dirección matriz')).not.toBeInTheDocument();
  expect(screen.queryByText('Dirección establecimiento')).not.toBeInTheDocument();
  expect(screen.queryByText('Contribuyente especial')).not.toBeInTheDocument();
  expect(screen.queryByText('Obligado a llevar contabilidad')).not.toBeInTheDocument();

  await waitFor(() => {
    expect(getOwnerBusinessHeaders).toHaveBeenCalledWith('business-2');
    const branchRequest = api.get.mock.calls.find(([path]) => path === '/branches');
    expect(branchRequest).toBeDefined();
    expect(branchRequest[1].headers).toEqual({
      'X-Owner-Context': 'true',
      'X-Business-ID': 'business-2',
    });
  });
});
