import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { fetchWithAuth } from '../../config/api';
import SettingsPage from './CoreSettingsPage';

const mockAlert = {
  success: jest.fn(),
  error: jest.fn(),
};

jest.mock('../../context/SessionContext', () => ({
  useSession: () => ({ selectedBusiness: { id: 'business-test' } }),
}));

jest.mock('../../hooks/useBusinessNavigation', () => ({
  useBusinessNavigation: () => ({ hasAccess: () => true }),
}));

jest.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams(), jest.fn()],
}));

jest.mock('../../config/api', () => ({
  fetchWithAuth: jest.fn(),
  getOwnerBusinessHeaders: jest.fn(() => ({})),
}));

jest.mock('../../components/ConfirmContext', () => ({
  useAlert: () => mockAlert,
}));

jest.mock('../../components/PageTemplate', () => ({
  __esModule: true,
  default: ({ children, headerAction }) => (
    <div>
      {headerAction}
      {children}
    </div>
  ),
}));

jest.mock('../../components/General/Button', () => ({
  IconTextButton: ({ children, icon, variant, size, ghost, loading, ...props }) => (
    <button {...props}>{children}</button>
  ),
  ButtonGroup: ({ children }) => <div>{children}</div>,
}));

jest.mock('../../components/General/Input', () => ({
  __esModule: true,
  default: ({ value, onChange, size, variant, ...props }) => (
    <input
      {...props}
      value={value}
      onChange={event => onChange(event.target.value)}
    />
  ),
}));

jest.mock('../../services/usePrinterService', () => ({
  invalidatePrinterConfigCache: jest.fn(),
}));

const settings = {
  company_name: 'Empresa de prueba',
  trade_name: 'Comercial de prueba',
  ruc: '1234567890001',
  address: 'Calle de prueba',
  city: 'Quito',
  country: 'Ecuador',
  phone: '0999999999',
  email: 'correo@example.test',
  currency_symbol: '$',
  printer_main: JSON.stringify({ name: 'Principal', width: 80, footer: '' }),
  printer_ticket: JSON.stringify({ name: 'Tickets', width: 58, footer: '' }),
};

const response = data => ({
  ok: true,
  json: jest.fn().mockResolvedValue(data),
});

beforeEach(() => {
  mockAlert.success.mockReset().mockResolvedValue(true);
  mockAlert.error.mockReset().mockResolvedValue(true);
  fetchWithAuth.mockReset().mockImplementation(path => {
    if (path === '/settings') return Promise.resolve(response({ data: settings }));
    if (path === '/einvoicing/config') return Promise.resolve(response({}));
    return Promise.resolve(response({}));
  });
});

function renderSettingsPage() {
  return render(<SettingsPage />);
}

test('shows a field-specific alert when saving a settings group, not a toast', async () => {
  const { container } = renderSettingsPage();
  const currencySection = (await screen.findByRole('heading', { name: 'Moneda' })).closest('section');

  fireEvent.click(within(currencySection).getByRole('button', { name: 'Editar' }));
  fireEvent.change(screen.getByPlaceholderText('Ingrese Símbolo de moneda'), {
    target: { value: '€' },
  });
  fireEvent.click(within(currencySection).getByRole('button', { name: 'Guardar' }));

  await waitFor(() => {
    expect(mockAlert.success).toHaveBeenCalledWith(
      'Cambios guardados en moneda: Símbolo de moneda.',
      'Configuración: Moneda'
    );
  });
  expect(container.querySelector('.settings-toast')).not.toBeInTheDocument();
});

test('shows an alert named for the printer being saved', async () => {
  renderSettingsPage();
  const printerSection = (await screen.findByRole('heading', {
    name: 'Impresora principal (Caja)',
  })).closest('.cfg-printer-column');
  fireEvent.click(within(printerSection).getByRole('button', { name: 'Editar' }));
  fireEvent.click(within(printerSection).getByRole('button', { name: 'Guardar' }));

  await waitFor(() => {
    expect(mockAlert.success).toHaveBeenCalledWith(
      'La configuración de impresora principal (caja) se guardó correctamente.',
      'Configuración: Impresora principal (Caja)'
    );
  });
});

test('reports a failed printer save as an alert for that printer', async () => {
  fetchWithAuth.mockImplementation(path => {
    if (path === '/settings') return Promise.resolve(response({ data: settings }));
    if (path === '/einvoicing/config') return Promise.resolve(response({}));
    return Promise.resolve({
      ok: false,
      json: jest.fn().mockResolvedValue({ error: 'No se pudo escribir el archivo.' }),
    });
  });
  renderSettingsPage();
  const printerSection = (await screen.findByRole('heading', {
    name: 'Impresora principal (Caja)',
  })).closest('.cfg-printer-column');
  fireEvent.click(within(printerSection).getByRole('button', { name: 'Editar' }));
  fireEvent.click(within(printerSection).getByRole('button', { name: 'Guardar' }));

  await waitFor(() => {
    expect(mockAlert.error).toHaveBeenCalledWith(
      'No se pudo guardar la configuración de impresora principal (caja). No se pudo escribir el archivo.',
      'Error: Impresora principal (Caja)'
    );
  });
});
