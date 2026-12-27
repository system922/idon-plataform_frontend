import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useInbox } from '../hooks/useInbox';
import InboxPreferencesModal from './InboxPreferencesModal';

jest.mock('../hooks/useInbox', () => ({
  useInbox: jest.fn(),
}));

const preference = {
  type: 'INVENTORY_LOW_STOCK',
  inAppEnabled: true,
  pushEnabled: true,
  emailEnabled: false,
};

function renderModal(capabilities) {
  useInbox.mockReturnValue({
    loadPreferences: jest.fn().mockResolvedValue([preference]),
    savePreference: jest.fn(),
  });
  return render(
    <InboxPreferencesModal
      capabilities={capabilities}
      businessId="business-test"
      onClose={jest.fn()}
    />
  );
}

test('hides the email preference column when the email feature is inactive', async () => {
  renderModal({
    channels: { inApp: true, push: true, email: false },
    canConfigure: true,
    canEdit: { push: true, email: false },
  });

  expect(await screen.findByText('Tipo')).toBeInTheDocument();
  expect(screen.getAllByText('En la app').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Push').length).toBeGreaterThan(0);
  expect(screen.queryByText('Correo')).not.toBeInTheDocument();
});

test('shows email preferences when active and disables editing without role permission', async () => {
  renderModal({
    channels: { inApp: true, push: true, email: true },
    canConfigure: true,
    canEdit: { push: true, email: false },
  });

  const emailPreference = await screen.findByLabelText('Correo: Inventory Low Stock');
  expect(emailPreference).toBeInTheDocument();
  expect(emailPreference).toBeDisabled();
});

test('translates security subtypes in preference rows', async () => {
  useInbox.mockReturnValue({
    loadPreferences: jest.fn().mockResolvedValue([{
      ...preference,
      type: 'CASH_VARIANCE',
    }]),
    savePreference: jest.fn(),
  });

  render(
    <InboxPreferencesModal
      capabilities={{
        channels: { inApp: true, push: true, email: false },
        canConfigure: true,
        canEdit: { inbox: true, push: true },
      }}
      businessId="business-test"
      onClose={jest.fn()}
    />
  );

  expect(await screen.findByLabelText('En la app: Diferencia en cierre de caja')).toBeInTheDocument();
});

test('does not request preferences when configuration access is denied', () => {
  const loadPreferences = jest.fn();
  useInbox.mockReturnValue({
    loadPreferences,
    savePreference: jest.fn(),
  });

  render(
    <InboxPreferencesModal
      capabilities={{
        channels: { inApp: true, push: true, email: false },
        canConfigure: false,
        canEdit: { push: false, email: false },
      }}
      businessId="business-test"
      onClose={jest.fn()}
    />
  );

  expect(loadPreferences).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('updates checkboxes immediately and queues rapid changes without disabling the row', async () => {
  let resolveFirstSave;
  let resolveSecondSave;
  const savePreference = jest.fn()
    .mockImplementationOnce(() => new Promise(resolve => { resolveFirstSave = resolve; }))
    .mockImplementationOnce(() => new Promise(resolve => { resolveSecondSave = resolve; }));
  useInbox.mockReturnValue({
    loadPreferences: jest.fn().mockResolvedValue([preference]),
    savePreference,
  });

  render(
    <InboxPreferencesModal
      capabilities={{
        channels: { inApp: true, push: true, email: false },
        canConfigure: true,
        canEdit: { inbox: true, push: true },
      }}
      businessId="business-test"
      onClose={jest.fn()}
    />
  );

  const checkbox = await screen.findByLabelText('En la app: Inventory Low Stock');
  fireEvent.click(checkbox);
  expect(checkbox).not.toBeChecked();
  expect(checkbox).toBeEnabled();
  await waitFor(() => expect(savePreference).toHaveBeenCalledTimes(1));

  fireEvent.click(checkbox);
  expect(checkbox).toBeChecked();
  expect(savePreference).toHaveBeenCalledTimes(1);

  await act(async () => {
    resolveFirstSave();
    await Promise.resolve();
  });
  await waitFor(() => expect(savePreference).toHaveBeenCalledTimes(2));
  await act(async () => {
    resolveSecondSave();
    await Promise.resolve();
  });

  expect(checkbox).toBeChecked();
});

test('restores the last saved value and reports a failed preference update', async () => {
  useInbox.mockReturnValue({
    loadPreferences: jest.fn().mockResolvedValue([preference]),
    savePreference: jest.fn().mockRejectedValue(new Error('No se pudo guardar')),
  });

  render(
    <InboxPreferencesModal
      capabilities={{
        channels: { inApp: true, push: true, email: false },
        canConfigure: true,
        canEdit: { inbox: true, push: true },
      }}
      businessId="business-test"
      onClose={jest.fn()}
    />
  );

  const checkbox = await screen.findByLabelText('En la app: Inventory Low Stock');
  fireEvent.click(checkbox);

  expect(checkbox).not.toBeChecked();
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
  expect(checkbox).toBeChecked();
});
