import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { api } from '../config/api';
import { useSession } from '../context/SessionContext';
import { subscribeToSocketEvent } from '../services/socketManager';
import { InboxProvider, useInbox, useInboxAccess } from './useInbox';

jest.mock('../config/api', () => ({
  api: {
    get: jest.fn(),
    patch: jest.fn(),
  },
  getOwnerBusinessHeaders: businessId => ({ 'x-business-id': businessId }),
}));

jest.mock('../context/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('../services/socketManager', () => ({
  subscribeToSocketEvent: jest.fn(() => jest.fn()),
}));

const enabledBusiness = (id = 'business-1') => ({
  id,
  module_codes: ['inbox', 'notifications'],
  feature_details: [
    { code: 'inbox.view', is_premium: false },
    { code: 'notifications.push', is_premium: false },
  ],
});

function Wrapper({ children }) {
  return <InboxProvider>{children}</InboxProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  subscribeToSocketEvent.mockReturnValue(jest.fn());
  api.get.mockImplementation(url => Promise.resolve(
    url === '/inbox/access'
      ? { data: { data: { canView: true } } }
      : { data: { data: [], unreadCount: 2 } }
  ));
});

test('keeps scoped inbox polling stable across provider rerenders', async () => {
  useSession.mockImplementation(() => ({
    isAuthenticated: true,
    user: { id: 'owner-1', isOwner: true },
    selectedBusiness: enabledBusiness(),
    businesses: [],
  }));

  const { result, rerender } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.unreadCount).toBe(2));

  for (let index = 0; index < 5; index += 1) rerender();

  expect(api.get.mock.calls.filter(([url]) => url === '/inbox')).toHaveLength(1);
  expect(api.get.mock.calls.find(([url]) => url === '/inbox')[1].params.businessId)
    .toBe('business-1');
  expect(subscribeToSocketEvent).toHaveBeenCalledTimes(1);
});

test('does not load inbox data when the consolidated owner view has no business scope', async () => {
  useSession.mockReturnValue({
    isAuthenticated: true,
    user: { id: 'owner-1', isOwner: true },
    selectedBusiness: null,
    businesses: [enabledBusiness()],
  });

  const { result } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.featureAccessLoading).toBe(false));

  expect(api.get).not.toHaveBeenCalled();
  expect(subscribeToSocketEvent).not.toHaveBeenCalled();
});

test('does not request access or start Inbox services when navigation disables the module', async () => {
  useSession.mockReturnValue({
    isAuthenticated: true,
    user: { id: 'owner-1', isOwner: true },
    selectedBusiness: enabledBusiness(),
    businesses: [],
  });

  const DisabledWrapper = ({ children }) => (
    <InboxProvider capabilityEnabled={false}>{children}</InboxProvider>
  );
  const { result } = renderHook(() => useInbox(), { wrapper: DisabledWrapper });

  await waitFor(() => expect(result.current.featureAccessLoading).toBe(false));
  expect(api.get).not.toHaveBeenCalled();
  expect(subscribeToSocketEvent).not.toHaveBeenCalled();
});

test('reevaluates access and refreshes the badge after the selected business changes', async () => {
  let selectedBusiness = enabledBusiness('business-1');
  useSession.mockImplementation(() => ({
    isAuthenticated: true,
    user: { id: 'reader-1', roleCode: 'cashier' },
    selectedBusiness,
    businesses: [],
  }));

  const { result, rerender } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.unreadCount).toBe(2));

  selectedBusiness = enabledBusiness('business-2');
  rerender();

  await waitFor(() => {
    const inboxCalls = api.get.mock.calls.filter(([url]) => url === '/inbox');
    expect(inboxCalls).toHaveLength(2);
    expect(inboxCalls[1][1].params.businessId).toBe('business-2');
  });

  const accessCalls = api.get.mock.calls.filter(([url]) => url === '/inbox/access');
  expect(accessCalls.map(([, config]) => config.params.businessId))
    .toEqual(['business-1', 'business-2']);
});

test('useInboxAccess reevaluates the requested business instead of retaining old access', async () => {
  api.get.mockImplementation((url, config) => Promise.resolve({
    data: {
      data: {
        canView: config.params.businessId === 'business-1',
        canConfigure: false,
      },
    },
  }));
  useSession.mockReturnValue({
    user: { id: 'reader-1', roleCode: 'cashier' },
    selectedBusiness: enabledBusiness(),
  });

  const { result, rerender } = renderHook(
    ({ businessId }) => useInboxAccess(businessId),
    { initialProps: { businessId: 'business-1' } }
  );
  await waitFor(() => expect(result.current.canView).toBe(true));

  rerender({ businessId: 'business-2' });
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
    expect(result.current.canView).toBe(false);
  });

  expect(api.get.mock.calls.map(([, config]) => config.params.businessId))
    .toEqual(['business-1', 'business-2']);
  expect(api.get.mock.calls.every(([, config]) =>
    config.suppressPermissionDeniedToast === true
  )).toBe(true);
});

test('cancels an in-flight preview when a different category is selected', async () => {
  const categoryRequests = {};
  api.get.mockImplementation((url, config) => {
    if (url === '/inbox/access') {
      return Promise.resolve({ data: { data: { canView: true } } });
    }
    const category = config.params.category;
    if (!category) {
      return Promise.resolve({ data: { data: [], unreadCount: 2 } });
    }
    return new Promise(resolve => {
      categoryRequests[category] = {
        resolve,
        signal: config.signal,
      };
      config.signal.addEventListener('abort', () => resolve({
        data: { data: [], unreadCount: 0 },
      }));
    });
  });
  useSession.mockReturnValue({
    isAuthenticated: true,
    user: { id: 'reader-1', roleCode: 'cashier' },
    selectedBusiness: enabledBusiness(),
    businesses: [],
  });

  const { result } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.unreadCount).toBe(2));

  let operationalRequest;
  act(() => {
    operationalRequest = result.current.refreshPreview('OPERATIONAL');
  });
  await waitFor(() => expect(categoryRequests.OPERATIONAL).toBeDefined());

  let accountRequest;
  act(() => {
    accountRequest = result.current.refreshPreview('ACCOUNT');
  });
  await waitFor(() => expect(categoryRequests.ACCOUNT).toBeDefined());
  expect(categoryRequests.OPERATIONAL.signal.aborted).toBe(true);

  await act(async () => {
    categoryRequests.ACCOUNT.resolve({
      data: { data: [{ id: 'account-notice' }], unreadCount: 1 },
    });
    await accountRequest;
    await operationalRequest;
  });
  await waitFor(() => {
    expect(result.current.previewItems.map(item => item.id)).toEqual(['account-notice']);
  });
});

test('does not poll or subscribe when business features are active but the role lacks read access', async () => {
  api.get.mockImplementation(url => Promise.resolve(
    url === '/inbox/access'
      ? { data: { data: { canView: false, channels: { inApp: false, push: false } } } }
      : { data: { data: [], unreadCount: 0 } }
  ));
  useSession.mockReturnValue({
    isAuthenticated: true,
    user: { id: 'cashier-1', roleCode: 'cashier' },
    selectedBusiness: enabledBusiness(),
    businesses: [],
  });

  const { result } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.featureAccessLoading).toBe(false));

  expect(result.current.canView).toBe(false);
  const accessCalls = api.get.mock.calls.filter(([url]) => url === '/inbox/access');
  expect(accessCalls).toHaveLength(1);
  expect(accessCalls[0][1].suppressPermissionDeniedToast).toBe(true);
  expect(api.get.mock.calls.filter(([url]) => url === '/inbox')).toHaveLength(0);
  expect(subscribeToSocketEvent).not.toHaveBeenCalled();
});

test('starts inbox polling for a reader without configuration permission', async () => {
  api.get.mockImplementation(url => Promise.resolve(url === '/inbox/access'
    ? {
      data: {
        data: {
          canView: true,
          canConfigure: false,
          channels: { inApp: true, push: true, email: false },
        },
      },
    }
    : { data: { data: [], unreadCount: 2 } })
  );
  useSession.mockReturnValue({
    isAuthenticated: true,
    user: { id: 'reader-1', roleCode: 'cashier' },
    selectedBusiness: enabledBusiness(),
    businesses: [],
  });

  const { result } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.unreadCount).toBe(2));

  expect(result.current.canView).toBe(true);
  expect(api.get.mock.calls.filter(([url]) => url === '/inbox')).toHaveLength(1);
  expect(subscribeToSocketEvent).toHaveBeenCalledTimes(1);
});

test('silently disables inbox polling when read access is revoked', async () => {
  api.get.mockImplementation(url => url === '/inbox/access'
    ? Promise.resolve({ data: { data: { canView: true } } })
    : Promise.reject({ response: { status: 403 } })
  );
  useSession.mockReturnValue({
    isAuthenticated: true,
    user: { id: 'reader-1', roleCode: 'cashier' },
    selectedBusiness: enabledBusiness(),
    businesses: [],
  });

  const { result } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => {
    expect(api.get.mock.calls.filter(([url]) => url === '/inbox/access')).toHaveLength(1);
    expect(api.get.mock.calls.filter(([url]) => url === '/inbox')).toHaveLength(1);
  });
  await waitFor(() => expect(result.current.canView).toBe(false));

  expect(result.current.error).toBe('');
  expect(api.get.mock.calls.filter(([url]) => url === '/inbox')).toHaveLength(1);
  expect(subscribeToSocketEvent).toHaveBeenCalledTimes(1);
});

test('backs off after an inbox network failure instead of retrying immediately', async () => {
  api.get.mockImplementation(url => url === '/inbox/access'
    ? Promise.resolve({ data: { data: { canView: true } } })
    : Promise.reject(new Error('offline'))
  );
  useSession.mockReturnValue({
    isAuthenticated: true,
    user: { id: 'reader-1', roleCode: 'cashier' },
    selectedBusiness: enabledBusiness(),
    businesses: [],
  });

  const { result } = renderHook(() => useInbox(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.error).toBe('offline'));

  await act(async () => {
    await result.current.refreshPreview();
  });

  expect(api.get.mock.calls.filter(([url]) => url === '/inbox')).toHaveLength(1);
});
