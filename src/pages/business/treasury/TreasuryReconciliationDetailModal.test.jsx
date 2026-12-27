import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import TreasuryReconciliationDetailModal from './TreasuryReconciliationDetailModal';
import { formatTreasuryMoney } from './treasuryApi';

describe('TreasuryReconciliationDetailModal', () => {
  it('shows the reconciliation summary and per-method values', () => {
    render(
      <TreasuryReconciliationDetailModal
        reconciliation={{
          id: 'reconciliation-1',
          branch_id: null,
          box_id: 'box-1',
          period_from: '2026-12-01T00:00:00.000Z',
          period_to: '2026-12-31T23:59:59.999Z',
          status: 'confirmed',
          confirmed_at: '2026-12-31T18:00:00.000Z',
          opening_balance: 57.5,
          expected_balance: 120.5,
          counted_balance: 120.5,
          difference: 0,
          methods: [
            { payment_method: 'cash', opening_amount: 57.5, expected_amount: 57.5, counted_amount: 57.5, difference: 0 },
            { payment_method: 'card', opening_amount: 0, expected_amount: 0, counted_amount: 0, difference: 0 },
            { payment_method: 'transfer', opening_amount: 0, expected_amount: 63, counted_amount: 63, difference: 0 },
            { payment_method: 'other', opening_amount: 0, expected_amount: 0, counted_amount: 0, difference: 0 },
          ],
        }}
        box={{ id: 'box-1', code: 'CC-MATRIZ' }}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByText('General')).toBeInTheDocument();
    expect(screen.getByText('CC-MATRIZ')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Resumen de conciliación' }))
      .getByText('Confirmada')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Esperado' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Contado' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Diferencia' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Transferencia/ }))
      .toHaveTextContent(formatTreasuryMoney(63));
  });

  it('closes through the modal action', () => {
    const onClose = jest.fn();
    render(
      <TreasuryReconciliationDetailModal
        reconciliation={{ id: 'reconciliation-1', methods: [] }}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
