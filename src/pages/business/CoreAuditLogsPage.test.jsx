import React from 'react';
import { render, screen } from '@testing-library/react';

jest.mock('react-router-dom', () => ({
  useSearchParams: jest.fn(),
}));

import { AuditDetailModal } from './CoreAuditLogsPage';

test('audit detail renders permission features stored as a single string', () => {
  render(
    <AuditDetailModal
      log={{
        action: 'insert',
        table_name: 'roles',
        created_at: '2026-12-29T05:00:00.000Z',
        new_values: {
          permissions: {
            module: 'Inventario',
            features: 'Consultar',
          },
        },
      }}
      onClose={() => {}}
    />
  );

  expect(screen.getByText('Consultar')).toBeTruthy();
});

test('audit detail safely renders a permission array with a null first entry', () => {
  render(
    <AuditDetailModal
      log={{
        action: 'insert',
        table_name: 'roles',
        new_values: {
          permissions: [
            null,
            { module: 'Inventario', features: ['Consultar'] },
          ],
        },
      }}
      onClose={() => {}}
    />
  );

  expect(screen.getByText(/null/)).toBeTruthy();
});
