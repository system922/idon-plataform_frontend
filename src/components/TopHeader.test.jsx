import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useSession } from '../context/SessionContext';
import { useInboxAccess } from '../hooks/useInbox';
import TopHeader from './TopHeader';

let mockLocation = { pathname: '/app/dashboard', search: '' };

jest.mock('react-router-dom', () => ({
  useLocation: () => mockLocation,
}));

jest.mock('../context/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('../hooks/useInbox', () => ({
  useInboxAccess: jest.fn(),
}));

jest.mock('./InboxNotificationBell', () => function MockInboxNotificationBell({ businessId }) {
  return <button type="button">bell:{businessId}</button>;
});

beforeEach(() => {
  mockLocation = { pathname: '/app/dashboard', search: '' };
  useSession.mockReturnValue({ selectedBusiness: { id: 'selected-business' } });
  useInboxAccess.mockReturnValue({ canView: true, loading: false });
});

test('uses the owner route businessId for the header bell access and badge scope', () => {
  mockLocation = {
    pathname: '/owner/alertas-notificaciones',
    search: '?businessId=query-business',
  };
  render(<TopHeader />);

  expect(useInboxAccess).toHaveBeenCalledWith('query-business');
  expect(screen.getByRole('button', { name: 'bell:query-business' })).toBeInTheDocument();
});

test('uses the selected business when the route has no businessId', () => {
  render(<TopHeader />);

  expect(useInboxAccess).toHaveBeenCalledWith('selected-business');
  expect(screen.getByRole('button', { name: 'bell:selected-business' })).toBeInTheDocument();
});

test('hides the bell for a consolidated owner view without a selected business', () => {
  useSession.mockReturnValue({ selectedBusiness: null });
  useInboxAccess.mockReturnValue({ canView: false, loading: false });
  mockLocation = { pathname: '/owner/dashboard', search: '' };
  render(<TopHeader />);

  expect(useInboxAccess).toHaveBeenCalledWith(null);
  expect(screen.queryByRole('button', { name: /bell:/ })).not.toBeInTheDocument();
});

test('shows the close-cash action aligned in the header actions area', () => {
  const onCloseCash = jest.fn();
  const { container } = render(
    <TopHeader
      onCloseCash={onCloseCash}
      activeCashSession={{ emission_point_description: 'Caja 1' }}
    />
  );
  const actions = container.querySelector('.idon-top-header-actions');
  const closeCashButton = within(actions).getByRole('button', { name: 'Cuadrar Caja 1' });

  fireEvent.click(closeCashButton);

  expect(onCloseCash).toHaveBeenCalledTimes(1);
});
