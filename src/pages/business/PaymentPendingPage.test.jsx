import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import PaymentPendingPage from './PaymentPendingPage';
import { api } from '../../config/api';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
}));

jest.mock('../../context/SessionContext', () => ({
  useSession: () => ({
    user: {
      userType: 'owner',
      isOwner: true,
      businessId: 'business-a',
      businessStatus: 'suspended',
    },
    logout: jest.fn(),
  }),
}));

jest.mock('../../config/api', () => ({
  api: {
    get: jest.fn(),
  },
  getOwnerBusinessHeaders: jest.fn(),
}));

const makeAccount = (name, amount, billingPeriod, dueDate) => ({
  business: { name, is_active: false },
  subscription: {
    status: 'suspended',
    total_amount: amount,
    amount_monthly: amount + 5,
    billing_period: billingPeriod,
    next_billing_at: dueDate,
    discount_percentage: 60.95,
  },
  collection_summary: {
    business_name: name,
    amount,
    billing_period: billingPeriod,
    due_date: dueDate,
  },
});

test('owner sees every suspended business and the combined amount due', async () => {
  api.get.mockImplementation(async path => {
    if (path === '/owner/businesses') {
      return {
        data: {
          success: true,
          data: [
            { id: 'business-a', name: 'Empresa Alfa', is_active: false },
            { id: 'business-b', name: 'Empresa Beta', is_active: false },
          ],
        },
      };
    }

    if (path.endsWith('/business-a/account')) {
      return { data: { success: true, data: makeAccount('Empresa Alfa', 12.5, 'monthly', '2027-01-18') } };
    }
    if (path.endsWith('/business-b/account')) {
      return { data: { success: true, data: makeAccount('Empresa Beta', 20, 'annual', '2027-01-20') } };
    }

    throw new Error(`Unexpected API request: ${path}`);
  });

  const { container } = render(<PaymentPendingPage />);

  expect(await screen.findByText('Empresa Alfa')).toBeInTheDocument();
  expect(screen.getByText('Empresa Beta')).toBeInTheDocument();
  expect(screen.getByText('Total a pagar por 2 empresas')).toBeInTheDocument();
  expect(screen.queryByText('Acceso Bloqueado')).not.toBeInTheDocument();
  expect(screen.queryByText(/Descuento:/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Precio original:/)).not.toBeInTheDocument();
  expect(container.querySelector('.payment-pending-card').firstElementChild)
    .toBe(container.querySelector('.payment-pending-actions'));
  expect(screen.getByRole('button', { name: /Verificar estado/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Cerrar sesión/ })).toBeInTheDocument();

  const expectedTotal = new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(32.5);
  expect(container.querySelector('.business-payment-total strong').textContent)
    .toBe(expectedTotal);
  expect(container.querySelector('.payment-pending-message-box').textContent.replace(/\s+/g, ' ').trim())
    .toContain(`Tu suscripción ha sido suspendida. Para continuar, realiza una transferencia por el monto total de ${expectedTotal} a una de las siguientes cuentas.`);
  expect(container.querySelector('.payment-pending-message-text')).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith(
    '/business-status/my-status',
    expect.anything()
  );
  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith('/owner/businesses');
  });
});
