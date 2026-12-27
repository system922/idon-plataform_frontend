import React from 'react';
import { render, screen, within } from '@testing-library/react';
import TreasuryConsolidatedBoxDetailModal from './TreasuryConsolidatedBoxDetailModal';

describe('TreasuryConsolidatedBoxDetailModal', () => {
  it('shows the box period and details for each payment method', () => {
    render(
      <TreasuryConsolidatedBoxDetailModal
        box={{
          boxLabel: 'Matriz · Caja principal',
          status: 'confirmed',
          periodFrom: '2026-12-01',
          periodTo: '2026-12-31',
          methods: [
            {
              paymentMethod: 'cash',
              paymentMethodLabel: 'Efectivo',
              opening: 10,
              operatingIn: 20,
              operatingOut: 2,
              internalTransferIn: 3,
              internalTransferOut: 1,
              internalTransferNet: 2,
              expected: 30,
              counted: 30,
              difference: 0,
            },
          ],
        }}
        period={{ from: '2026-12-01', to: '2026-12-31' }}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByText('Detalle · Matriz · Caja principal')).toBeInTheDocument();
    expect(screen.getAllByText('2026-12-01 – 2026-12-31')).toHaveLength(2);
    expect(screen.getAllByText('Transferencia entra')).toHaveLength(4);
    expect(screen.getAllByText('Transferencia sale')).toHaveLength(4);
    expect(screen.getByText('Tarjeta')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Efectivo' }))
      .getByText('Saldo esperado')).toBeInTheDocument();
  });
});
