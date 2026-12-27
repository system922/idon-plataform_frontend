import React from 'react';
import { render, screen } from '@testing-library/react';
import BusinessSuspendedPage from './BusinessSuspendedPage';

test('shows only the business suspension notice and IDON Control contact', () => {
  render(<BusinessSuspendedPage />);

  expect(screen.getByRole('alert')).toHaveTextContent(
    'El negocio al que deseas acceder se encuentra suspendido.'
  );
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Si deseas habilitar el acceso, comunícate con IDON Control.'
  );
  expect(screen.getByRole('link', { name: 'IDON Control' }))
    .toHaveAttribute('href', 'mailto:soporte@idonplataform.site');
  expect(screen.queryByText(/cuenta bancaria|monto|comprobante/i)).not.toBeInTheDocument();
});
