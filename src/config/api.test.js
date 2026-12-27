import {
  api,
  getApiErrorMessage,
  removeAuthToken,
  setAuthToken,
  setBusinessContext,
  shouldSuppressPermissionDeniedToast,
} from './api';

describe('shouldSuppressPermissionDeniedToast', () => {
  beforeEach(() => {
    sessionStorage.clear();
    setBusinessContext(null, null);
  });

  test('suppresses read denials before a business is selected', () => {
    expect(shouldSuppressPermissionDeniedToast({}, 'GET')).toBe(true);
  });

  test('does not treat legacy session storage as selected business context', () => {
    sessionStorage.setItem('auth_token', 'legacy-token');
    sessionStorage.setItem('business_id', 'business-1');
    expect(shouldSuppressPermissionDeniedToast({}, 'POST')).toBe(true);
  });

  test('suppresses read denials within a selected business', () => {
    setBusinessContext('business-1', 'tenant_a');

    expect(shouldSuppressPermissionDeniedToast(
      { 'X-Business-ID': 'business-1' },
      'GET'
    )).toBe(true);
  });

  test('shows mutation denials only when a business is selected', () => {
    setBusinessContext('business-1', 'tenant_a');

    expect(shouldSuppressPermissionDeniedToast({}, 'POST')).toBe(false);
    setBusinessContext(null, null);
    expect(shouldSuppressPermissionDeniedToast(
      {},
      'POST'
    )).toBe(true);
  });

  test('allows explicit read denials to opt into the toast', () => {
    expect(shouldSuppressPermissionDeniedToast(
      {},
      'GET',
      true
    )).toBe(false);
  });
});

describe('cookie-authenticated API client', () => {
  test('sends credentials and removes client-managed auth and tenant headers', () => {
    expect(api.defaults.withCredentials).toBe(true);
    const requestInterceptor = api.interceptors.request.handlers
      .find(handler => handler.fulfilled);
    const config = requestInterceptor.fulfilled({
      headers: {
        Authorization: 'Bearer legacy-token',
        'X-Business-ID': 'business-1',
        'X-DB-Name': 'tenant_a',
      },
    });

    expect(config.headers.Authorization).toBeUndefined();
    expect(config.headers['X-Business-ID']).toBeUndefined();
    expect(config.headers['X-DB-Name']).toBeUndefined();
    expect(config.headers['X-IDON-Request']).toBe('1');

    const ownerConfig = requestInterceptor.fulfilled({
      headers: {
        'X-Owner-Context': 'true',
        'X-Business-ID': 'owned-business',
      },
    });
    expect(ownerConfig.headers['X-Business-ID']).toBe('owned-business');
  });

  test('shares one refresh for concurrent private 401 responses and retries each once', async () => {
    const originalAdapter = api.defaults.adapter;
    let refreshCalls = 0;
    let initialRequests = 0;
    let retriedRequests = 0;
    let resolveInitialRequests;
    let resolveRefresh;
    let resolveRefreshStarted;
    const allInitialRequests = new Promise(resolve => {
      resolveInitialRequests = resolve;
    });
    const refreshStarted = new Promise(resolve => {
      resolveRefreshStarted = resolve;
    });
    const refreshResponse = new Promise(resolve => {
      resolveRefresh = resolve;
    });
    const makeResponse = (config, data = {}) => ({
      config,
      data,
      headers: {},
      status: 200,
      statusText: 'OK',
    });

    setAuthToken();
    api.defaults.adapter = async config => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        resolveRefreshStarted();
        return refreshResponse.then(() =>
          makeResponse(config, { success: true })
        );
      }

      if (config._retry) {
        retriedRequests += 1;
        return makeResponse(config, { ok: true });
      }

      initialRequests += 1;
      if (initialRequests === 3) resolveInitialRequests();
      const error = new Error('Unauthorized');
      error.config = config;
      error.response = {
        config,
        data: { message: 'Unauthorized' },
        headers: {},
        status: 401,
        statusText: 'Unauthorized',
      };
      throw error;
    };

    try {
      const requests = [
        api.get('/einvoicing/config'),
        api.get('/inbox'),
        api.get('/business-status/my-status'),
      ];
      await allInitialRequests;
      await refreshStarted;
      expect(refreshCalls).toBe(1);

      resolveRefresh();
      const responses = await Promise.all(requests);

      expect(responses.every(response => response.data.ok)).toBe(true);
      expect(initialRequests).toBe(3);
      expect(retriedRequests).toBe(3);
    } finally {
      api.defaults.adapter = originalAdapter;
      removeAuthToken();
    }
  });

  test('does not request refresh after the session has been cleared', async () => {
    const originalAdapter = api.defaults.adapter;
    let refreshCalls = 0;
    api.defaults.adapter = async config => {
      if (config.url === '/auth/refresh') refreshCalls += 1;
      const error = new Error('Unauthorized');
      error.config = config;
      error.response = {
        config,
        data: { message: 'Unauthorized' },
        headers: {},
        status: 401,
        statusText: 'Unauthorized',
      };
      throw error;
    };
    removeAuthToken();

    try {
      await expect(api.get('/private')).rejects.toMatchObject({
        response: { status: 401 },
      });
      expect(refreshCalls).toBe(0);
    } finally {
      api.defaults.adapter = originalAdapter;
      setAuthToken();
    }
  });

  test('does not clear the session when refresh fails with a server error', async () => {
    const originalAdapter = api.defaults.adapter;
    let refreshCalls = 0;
    let logoutEvents = 0;
    const handleLogout = () => {
      logoutEvents += 1;
    };
    window.addEventListener('auth:logout', handleLogout);
    setAuthToken();
    api.defaults.adapter = async config => {
      const status = config.url === '/auth/refresh' ? 503 : 401;
      if (config.url === '/auth/refresh') refreshCalls += 1;
      const error = new Error('Request failed');
      error.config = config;
      error.response = {
        config,
        data: { message: 'Request failed' },
        headers: {},
        status,
        statusText: status === 503 ? 'Service Unavailable' : 'Unauthorized',
      };
      throw error;
    };

    try {
      await expect(api.get('/einvoicing/config')).rejects.toMatchObject({
        response: { status: 503 },
      });
      expect(refreshCalls).toBe(1);
      expect(logoutEvents).toBe(0);
    } finally {
      api.defaults.adapter = originalAdapter;
      window.removeEventListener('auth:logout', handleLogout);
      removeAuthToken();
    }
  });

  test('clears the session once when refresh is rejected as unauthenticated', async () => {
    const originalAdapter = api.defaults.adapter;
    let refreshCalls = 0;
    let logoutEvents = 0;
    const handleLogout = () => {
      logoutEvents += 1;
    };
    window.addEventListener('auth:logout', handleLogout);
    setAuthToken();
    api.defaults.adapter = async config => {
      const isRefresh = config.url === '/auth/refresh';
      if (isRefresh) refreshCalls += 1;
      const error = new Error('Unauthorized');
      error.config = config;
      error.response = {
        config,
        data: { message: 'Unauthorized' },
        headers: {},
        status: 401,
        statusText: 'Unauthorized',
      };
      throw error;
    };

    try {
      await expect(api.get('/private')).rejects.toMatchObject({
        response: { status: 401 },
      });
      expect(refreshCalls).toBe(1);
      expect(logoutEvents).toBe(1);
    } finally {
      api.defaults.adapter = originalAdapter;
      window.removeEventListener('auth:logout', handleLogout);
      setAuthToken();
    }
  });
});

describe('getApiErrorMessage', () => {
  test('explains when the browser is offline', () => {
    const previousOnlineState = navigator.onLine;
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    expect(getApiErrorMessage({
      isAxiosError: true,
      message: 'Network Error',
      code: 'ERR_NETWORK',
    })).toBe('Sin conexión a internet. Revisa tu red e intenta nuevamente.');

    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: previousOnlineState,
    });
  });

  test('explains when the server cannot be reached while online', () => {
    const previousOnlineState = navigator.onLine;
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });

    expect(getApiErrorMessage({
      isAxiosError: true,
      message: 'Network Error',
      code: 'ERR_NETWORK',
    })).toBe('No se pudo conectar con el servidor. Intenta nuevamente en unos momentos.');

    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: previousOnlineState,
    });
  });

  test('does not expose internal server errors during login', () => {
    expect(getApiErrorMessage({
      response: {
        status: 500,
        data: { message: 'Internal server error' },
      },
      message: 'Request failed with status code 500',
    })).toBe('El servidor tuvo un problema al procesar la solicitud. Intenta nuevamente más tarde.');
  });
});
