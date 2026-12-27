import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { fetchWithAuth } from '../../config/api';
import CashCloseSummaryModal from './CashCloseSummaryModal';

jest.mock('../../config/api', () => ({
  fetchWithAuth: jest.fn(),
}));

jest.mock('../../components/General/Modal', () => function MockModal({
  children,
  title,
  footer,
}) {
  return (
    <section role="dialog" aria-label={title}>
      {children}
      {footer}
    </section>
  );
});

jest.mock('../../components/PrintCashClosePdfButton', () => function MockPdfButton() {
  return <button type="button">PDF</button>;
});

test('does not list order counts as a cash payment method', async () => {
  const close = {
    id: 'closing-1',
    emission_point_name: 'Caja 1',
    closing_date: '2026-12-25',
    orders_system: 2,
    orders_counted: 0,
    diff_orders: -2,
    cash_system: 11,
    cash_counted: 11,
    diff_cash: 0,
    transfer_system: 0,
    transfer_counted: 0,
    diff_transfer: 0,
    card_system: 0,
    card_counted: 0,
    diff_card: 0,
  };
  const response = data => ({ ok: true, json: async () => data });
  fetchWithAuth.mockImplementation(url => {
    if (url.includes('/audit/closings')) return Promise.resolve(response([close]));
    if (url.includes('/summary')) return Promise.resolve(response({}));
    if (url.includes('/opening')) return Promise.resolve(response({}));
    return Promise.resolve(response([]));
  });

  render(
    <CashCloseSummaryModal
      closedToday={{
        session_id: 'session-1',
        closing_id: 'closing-1',
        closing_date: '2026-12-25',
      }}
      user={{ name: 'Cajero' }}
      onClose={jest.fn()}
    />
  );

  await waitFor(() => expect(screen.getByRole('table')).toBeInTheDocument());

  expect(screen.getByText('Efectivo')).toBeInTheDocument();
  expect(screen.getByText('Transferencia')).toBeInTheDocument();
  expect(screen.getByText('Tarjeta')).toBeInTheDocument();
  expect(screen.queryByText('Órdenes')).not.toBeInTheDocument();
});
