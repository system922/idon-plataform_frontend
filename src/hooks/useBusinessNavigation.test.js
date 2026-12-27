import { act, renderHook, waitFor } from '@testing-library/react';
import { api } from '../config/api';
import {
  clearBusinessNavigationCache,
  useBusinessNavigation,
} from './useBusinessNavigation';

let mockSession;

jest.mock('../context/SessionContext', () => ({
  useSession: () => mockSession,
}));

jest.mock('../config/api', () => ({
  api: {
    get: jest.fn(),
  },
  getOwnerBusinessHeaders: businessId => ({
    'X-Owner-Context': 'true',
    'X-Business-ID': String(businessId),
  }),
}));

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function navigationResponse(moduleCode) {
  return {
    data: {
      ok: true,
      data: {
        modules: moduleCode ? [{ code: moduleCode, pages: [] }] : [],
      },
    },
  };
}

function setSession({
  userId = 'user-a',
  businessId = 'business-1',
  branchId = 'branch-1',
  emissionPointId = 'point-1',
  role = 'owner',
  userType,
  isAuthenticated = true,
} = {}) {
  mockSession = {
    isAuthenticated,
    selectedBusiness: businessId ? { id: businessId } : null,
    activeBranchId: branchId,
    activeEmissionPointId: emissionPointId,
    user: userId ? { id: userId, roleCode: role, userType } : null,
  };
}

beforeEach(() => {
  clearBusinessNavigationCache();
  api.get.mockReset();
  setSession();
});

test('deduplicates concurrent requests for the same user and context', async () => {
  const deferred = createDeferred();
  api.get.mockReturnValue(deferred.promise);

  const first = renderHook(() => useBusinessNavigation());
  const second = renderHook(() => useBusinessNavigation());

  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

  await act(async () => {
    deferred.resolve(navigationResponse('reports'));
  });

  await waitFor(() => {
    expect(first.result.current.isLoading).toBe(false);
    expect(second.result.current.isLoading).toBe(false);
    expect(first.result.current.navData.modules[0].code).toBe('reports');
  });
});

test('can skip navigation requests for callers that do not authorize a business route', async () => {
  const hook = renderHook(() => useBusinessNavigation({ enabled: false }));

  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  expect(api.get).not.toHaveBeenCalled();
  expect(hook.result.current.navData).toBeNull();
});

test('reuses resolved navigation for subsequent route guards', async () => {
  api.get.mockResolvedValue(navigationResponse('reports'));

  const first = renderHook(() => useBusinessNavigation());
  await waitFor(() => expect(first.result.current.isLoading).toBe(false));
  first.unmount();

  const second = renderHook(() => useBusinessNavigation());

  expect(second.result.current.isLoading).toBe(false);
  expect(second.result.current.navData.modules[0].code).toBe('reports');
  expect(api.get).toHaveBeenCalledTimes(1);
});

test('does not share pending requests between different users', async () => {
  const userA = createDeferred();
  const userB = createDeferred();
  api.get.mockReturnValueOnce(userA.promise).mockReturnValueOnce(userB.promise);

  const hook = renderHook(() => useBusinessNavigation());
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

  setSession({ userId: 'user-b' });
  hook.rerender();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));

  await act(async () => {
    userB.resolve(navigationResponse('user-b'));
  });
  await waitFor(() =>
    expect(hook.result.current.navData.modules[0].code).toBe('user-b')
  );

  await act(async () => {
    userA.resolve(navigationResponse('user-a'));
  });
  expect(hook.result.current.navData.modules[0].code).toBe('user-b');
});

test('late response from user A cannot overwrite navigation for user B', async () => {
  const userA = createDeferred();
  const userB = createDeferred();
  api.get.mockReturnValueOnce(userA.promise).mockReturnValueOnce(userB.promise);

  const hook = renderHook(() => useBusinessNavigation());
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

  setSession({ userId: 'user-b' });
  hook.rerender();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));

  await act(async () => {
    userB.resolve(navigationResponse('user-b'));
  });
  await waitFor(() =>
    expect(hook.result.current.navData.modules[0].code).toBe('user-b')
  );

  await act(async () => {
    userA.resolve(navigationResponse('user-a'));
  });
  expect(hook.result.current.navData.modules[0].code).toBe('user-b');
});

test('logout prevents a pending response from updating closed-session state', async () => {
  const deferred = createDeferred();
  api.get.mockReturnValue(deferred.promise);

  const hook = renderHook(() => useBusinessNavigation());
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

  setSession({ userId: null, isAuthenticated: false });
  hook.rerender();
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));

  await act(async () => {
    deferred.resolve(navigationResponse('closed-user'));
  });

  expect(hook.result.current.navData).toBeNull();
  expect(api.get).toHaveBeenCalledTimes(1);
});

test('does not request business navigation for the IDON platform admin', async () => {
  setSession({ role: 'admin_idon', userType: 'admin_idon' });

  const hook = renderHook(() => useBusinessNavigation());

  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  expect(api.get).not.toHaveBeenCalled();
  expect(hook.result.current.navData).toBeNull();
});

test('changing business or branch does not reuse prior-context requests', async () => {
  const businessA = createDeferred();
  const businessB = createDeferred();
  const branchB = createDeferred();
  api.get
    .mockReturnValueOnce(businessA.promise)
    .mockReturnValueOnce(businessB.promise)
    .mockReturnValueOnce(branchB.promise);

  const hook = renderHook(() => useBusinessNavigation());
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

  setSession({ businessId: 'business-2' });
  hook.rerender();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));

  setSession({ businessId: 'business-2', branchId: 'branch-2' });
  hook.rerender();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(3));

  await act(async () => {
    branchB.resolve(navigationResponse('branch-b'));
  });
  await waitFor(() =>
    expect(hook.result.current.navData.modules[0].code).toBe('branch-b')
  );

  await act(async () => {
    businessA.resolve(navigationResponse('business-a'));
    businessB.resolve(navigationResponse('business-b'));
  });
  expect(hook.result.current.navData.modules[0].code).toBe('branch-b');
});

test('an old request does not delete a new pending request for the same context', async () => {
  const oldRequest = createDeferred();
  const newRequest = createDeferred();
  api.get.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise);

  const first = renderHook(() => useBusinessNavigation());
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

  setSession({ businessId: 'business-2' });
  first.rerender();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));

  await act(async () => {
    oldRequest.resolve(navigationResponse('old'));
  });

  setSession({ businessId: 'business-2' });
  const second = renderHook(() => useBusinessNavigation());
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));

  await act(async () => {
    newRequest.resolve(navigationResponse('new'));
  });
  await waitFor(() =>
    expect(second.result.current.navData.modules[0].code).toBe('new')
  );
});

test('failed requests preserve error behavior', async () => {
  const error = new Error('navigation failed');
  api.get.mockRejectedValue(error);
  const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

  const hook = renderHook(() => useBusinessNavigation());

  await waitFor(() => {
    expect(hook.result.current.isLoading).toBe(false);
    expect(hook.result.current.navigationError).toBe('navigation failed');
  });

  consoleSpy.mockRestore();
});
