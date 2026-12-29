// ========== src/config/api.js ==========
import axios from 'axios';

const API_URL = process.env.REACT_APP_API_BASE;
const cleanBaseURL = API_URL.replace(/\/+$/, '');

const NETWORK_ERROR_MESSAGES = {
  offline: 'Sin conexión a internet. Revisa tu red e intenta nuevamente.',
  unavailable: 'No se pudo conectar con el servidor. Intenta nuevamente en unos momentos.',
  timeout: 'La conexión tardó demasiado. Intenta nuevamente.',
  server: 'El servidor tuvo un problema al procesar la solicitud. Intenta nuevamente más tarde.',
};

export const getApiErrorMessage = (
  error,
  fallback = 'No se pudo completar la solicitud. Intenta nuevamente.'
) => {
  const message = String(error?.message || '');
  if (error?.response) {
    if (error.response.status >= 500) {
      return NETWORK_ERROR_MESSAGES.server;
    }

    return error.response.data?.message ||
      error.response.data?.error ||
      message ||
      fallback;
  }

  const isNetworkError = Boolean(
    error?.isAxiosError ||
    error?.request ||
    error?.code === 'ERR_NETWORK' ||
    /network error/i.test(message)
  );
  if (
    typeof navigator !== 'undefined' &&
    navigator.onLine === false &&
    isNetworkError
  ) {
    return NETWORK_ERROR_MESSAGES.offline;
  }

  if (
    error?.code === 'ECONNABORTED' ||
    error?.code === 'ETIMEDOUT' ||
    /timeout|timed out/i.test(message)
  ) {
    return NETWORK_ERROR_MESSAGES.timeout;
  }

  if (isNetworkError) {
    return NETWORK_ERROR_MESSAGES.unavailable;
  }

  return message || fallback;
};

const LEGACY_SESSION_KEYS = [
  'auth_token',
  'refresh_token',
  'business_id',
  'schema_name',
];
const TAB_ACCESS_TOKEN_KEY = 'idon_tab_access_token';
const TAB_REFRESH_TOKEN_KEY = 'idon_tab_refresh_token';
const TAB_SESSION_ID_KEY = 'idon_tab_session_id';

const getTabSessionId = () => {
  try {
    let sessionId = sessionStorage.getItem(TAB_SESSION_ID_KEY);
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem(TAB_SESSION_ID_KEY, sessionId);
    }
    return sessionId;
  } catch {
    return null;
  }
};

export const getCurrentToken = () => {
  try {
    return sessionStorage.getItem(TAB_ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const getRefreshToken = () => {
  try {
    return sessionStorage.getItem(TAB_REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setAuthToken = (accessToken, refreshToken) => {
  inactiveSessionHandled = false;
  refreshFailureHandled = false;
  refreshAllowed = true;
  getTabSessionId();
  try {
    if (accessToken) sessionStorage.setItem(TAB_ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) sessionStorage.setItem(TAB_REFRESH_TOKEN_KEY, refreshToken);
  } catch {
    // sessionStorage may be unavailable in restricted browser contexts.
  }
};

export const setRefreshToken = refreshToken => {
  try {
    if (refreshToken) {
      sessionStorage.setItem(TAB_REFRESH_TOKEN_KEY, refreshToken);
    }
  } catch {
    // sessionStorage may be unavailable in restricted browser contexts.
  }
};

export const clearRefreshToken = () => {
  try {
    sessionStorage.removeItem(TAB_REFRESH_TOKEN_KEY);
  } catch {
    // sessionStorage may be unavailable in restricted browser contexts.
  }
};

let currentBusinessContext = { businessId: null, schemaName: null };
let inactiveSessionHandled = false;
let sessionRefreshPromise = null;
let refreshAllowed = true;
let refreshFailureHandled = false;

const clearStoredSessionData = () => {
  try {
    LEGACY_SESSION_KEYS.forEach(key => sessionStorage.removeItem(key));
  } catch {
    // sessionStorage may be unavailable in restricted browser contexts.
  }
};

clearStoredSessionData();

// ─── RUTAS PÚBLICAS (no requieren autenticación) ──────────────
const PUBLIC_PATHS = [
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/validate-reset-token',
  '/auth/reset-password', 
  '/auth/forgot-password', 
  '/register',
  '/blog',              
  '/business-types',   
  '/health',
  '/public',
  '/business-owners/find',
  '/catalog'
];

const isPublicRequest = (url = '') => {
  const requestPath = url.split('?')[0];
  return PUBLIC_PATHS.some(path =>
    requestPath === path || requestPath.startsWith(`${path}/`)
  );
};

export const shouldSuppressPermissionDeniedToast = (
  headers,
  method = 'GET',
  forceToast = false
) => {
  if (forceToast) return false;

  const getHeader = name => {
    if (typeof headers?.get === 'function') return headers.get(name);
    if (!headers || typeof headers !== 'object') return null;
    const headerName = Object.keys(headers).find(
      key => key.toLowerCase() === name.toLowerCase()
    );
    return headerName ? headers[headerName] : null;
  };

  const requestBusinessId = getHeader('X-Business-ID') ||
    currentBusinessContext.businessId;
  const requestMethod = String(method || 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(requestMethod)) {
    return true;
  }
  if (requestBusinessId) return false;

  return !currentBusinessContext.businessId;
};

const clearStoredTokens = () => {
  clearStoredSessionData();
  currentBusinessContext = { businessId: null, schemaName: null };
  refreshAllowed = false;
  try {
    sessionStorage.removeItem(TAB_ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(TAB_REFRESH_TOKEN_KEY);
    sessionStorage.removeItem('activeBranchId');
    sessionStorage.removeItem('activeBranches');
    sessionStorage.removeItem('activeEmissionPointId');
  } catch {
    // sessionStorage may be unavailable in restricted browser contexts.
  }
};

export const hasValidToken = () => false;

// ─── VARIABLES DE ESTADO ──────────────────────────────────────────

// ─── CREAR INSTANCIA DE AXIOS ──────────────────────────────────

export const api = axios.create({
  baseURL: cleanBaseURL,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-IDON-Request': '1',
  },
  withCredentials: true,
  timeout: 30000,
});

export const refreshSession = () => {
  if (!refreshAllowed) {
    const error = new Error('La sesión ya no está activa');
    error.code = 'SESSION_REFRESH_DISABLED';
    return Promise.reject(error);
  }

  if (!sessionRefreshPromise) {
    const refreshToken = getRefreshToken();
    sessionRefreshPromise = api.post('/auth/refresh', { refreshToken }, {
      headers: refreshToken
        ? { 'X-IDON-Refresh-Token': refreshToken }
        : {},
    })
      .then(response => {
        if (!response.data?.ok && !response.data?.success) {
          throw new Error('El servidor no confirmó la renovación de sesión');
        }
        const refreshed = response.data?.data || {};
        setAuthToken(refreshed.accessToken, refreshed.refreshToken);
        refreshFailureHandled = false;
        return response.data;
      })
      .catch(error => {
        const code = error.response?.data?.code;
        const terminalRefreshFailure =
          error.response?.status === 401 ||
          [
            'BUSINESS_USER_INACTIVE',
            'INVALID_REFRESH_TOKEN',
            'REFRESH_TOKEN_REVOKED',
            'REFRESH_TOKEN_EXPIRED',
            'STALE_REFRESH_CONTEXT',
          ].includes(code);
        if (terminalRefreshFailure && !refreshFailureHandled) {
          refreshFailureHandled = true;
          clearStoredTokens();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('auth:logout'));
          }
        }
        throw error;
      })
      .finally(() => {
        sessionRefreshPromise = null;
      });
  }
  return sessionRefreshPromise;
};

api.interceptors.request.use((config) => {
  const accessToken = getCurrentToken();
  const sessionId = getTabSessionId();
  let activeBranchId = null;
  let activeEmissionPointId = null;
  try {
    activeBranchId = sessionStorage.getItem('activeBranchId');
    activeEmissionPointId = sessionStorage.getItem('activeEmissionPointId');
  } catch {
    // sessionStorage may be unavailable in restricted browser contexts.
  }

  if (activeBranchId || activeEmissionPointId) {
    config.headers = config.headers || {};
    if (activeBranchId) config.headers['X-Branch-Id'] = activeBranchId;
    if (activeEmissionPointId) {
      config.headers['X-Emission-Point-Id'] = activeEmissionPointId;
    }
  }

  config.headers = config.headers || {};
  config.headers['X-IDON-Request'] = '1';
  if (sessionId) config.headers['X-IDON-Session-ID'] = sessionId;
  if (accessToken) {
    config.headers['Authorization'] = `Bearer ${accessToken}`;
  } else if (typeof config.headers.delete === 'function') {
    config.headers.delete('Authorization');
  } else {
    Object.keys(config.headers).forEach(key => {
      if (key.toLowerCase() === 'authorization') delete config.headers[key];
    });
  }
  const ownerContext = config.headers.get?.('X-Owner-Context') ??
    config.headers['X-Owner-Context'] ??
    config.headers['x-owner-context'];
  const headersToRemove = ['X-DB-Name'];
  if (String(ownerContext).toLowerCase() !== 'true') {
    headersToRemove.push('X-Business-ID');
  }
  headersToRemove.forEach(headerName => {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete(headerName);
    } else {
      Object.keys(config.headers).forEach(key => {
        if (key.toLowerCase() === headerName.toLowerCase()) {
          delete config.headers[key];
        }
      });
    }
  });

  return config;
});

// ─── INTERCEPTOR DE RESPONSE ─────────────────────────────────────

api.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    if (!error.response && error.code !== 'ERR_CANCELED') {
      error.message = getApiErrorMessage(error);
    }

    const conflictBody = error.response?.data;
    const conflictMessage = [
      conflictBody?.message,
      conflictBody?.error,
      error.message,
    ].filter(Boolean).join(' ');
    if (
      error.response?.status === 409 ||
      /resource already exists|duplicate key|ya existe|already exists/i.test(conflictMessage)
    ) {
      return Promise.reject(error);
    }

    if (
      error.response?.data?.code === 'BUSINESS_USER_INACTIVE' &&
      typeof window !== 'undefined'
    ) {
      if (!inactiveSessionHandled) {
        inactiveSessionHandled = true;
        clearStoredTokens();
        window.dispatchEvent(new CustomEvent('auth:user-inactive'));
      }
      return Promise.reject(error);
    }

    const isNoBranchAssigned =
      error.response?.data?.code === 'NO_BRANCH_ASSIGNED';
    if (
      error.response?.status === 403 &&
      error.config?.suppressPermissionDeniedToast !== true &&
      !isNoBranchAssigned &&
      typeof window !== 'undefined' &&
      !shouldSuppressPermissionDeniedToast(
        error.config?.headers,
        error.config?.method,
        error.config?.showPermissionDeniedToast
      )
    ) {
      const body = error.response.data;
      const message = body?.message || body?.error || '';
      if (
        /resource already exists|duplicate key|ya existe|already exists/i.test(message)
      ) {
        return Promise.reject(error);
      }
      window.dispatchEvent(new CustomEvent('idon:permission-denied', {
        detail: {
          message: body?.message || body?.error ||
            'No tienes permiso para realizar esta acción.',
        },
      }));
    }

    if (!error.config) {
      return Promise.reject(error);
    }

    const originalRequest = error.config;

    // VERIFICAR si es ruta pública
    const isPublicPath = isPublicRequest(originalRequest.url);
    
    // SI es ruta pública, NO intentar refrescar token
    if (isPublicPath) {
      return Promise.reject(error);
    }

    // Solo intentar refrescar token en rutas privadas con error 401
    if (error.response?.status === 401 && 
        !originalRequest._retry && 
        !originalRequest.url?.includes('/auth/login') &&
        !originalRequest.url?.includes('/auth/refresh')) {
      if (!refreshAllowed) return Promise.reject(error);

      originalRequest._retry = true;

      try {
        await refreshSession();
        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export const removeAuthToken = () => clearStoredTokens();

// ─── BUSINESS CONTEXT ──────────────────────────────────────────

export const setBusinessContext = (businessId, schemaName) => {
  currentBusinessContext = {
    businessId: businessId ? String(businessId) : null,
    schemaName: schemaName || null,
  };
};

export const getBusinessContext = () => {
  return { ...currentBusinessContext };
};

export const getOwnerBusinessHeaders = (businessId) => (
  businessId
    ? {
        'X-Owner-Context': 'true',
        'X-Business-ID': String(businessId),
      }
    : {}
);

// ─── FUNCIONES PARA ADMIN ──────────────────────────────────────

export const adminApi = {
  get: async (endpoint) => {
    const response = await api.get(endpoint);
    return response.data;
  },
  post: async (endpoint, data) => {
    const response = await api.post(endpoint, data);
    return response.data;
  },
  put: async (endpoint, data) => {
    const response = await api.put(endpoint, data);
    return response.data;
  },
  patch: async (endpoint, data) => {
    const response = await api.patch(endpoint, data);
    return response.data;
  },
  delete: async (endpoint) => {
    const response = await api.delete(endpoint);
    return response.data;
  },
};

// ─── FUNCIONES LEGACY ────────────────────────────────────────────

export const fetchWithAuth = async (path, options = {}) => {
  try {
    const data = options.body || options.data;
    const headers = { ...(options.headers || {}) };
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      headers['Content-Type'] = 'multipart/form-data';
    }

    const response = await api({
      ...options,
      url: path,
      method: options.method || 'GET',
      data,
      headers,
    });
    
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      json: () => Promise.resolve(response.data),
      text: () => Promise.resolve(JSON.stringify(response.data)),
    };
  } catch (error) {
    if (error.response) {
      return {
        ok: false,
        status: error.response.status,
        json: () => Promise.resolve(error.response.data),
        text: () => Promise.resolve(JSON.stringify(error.response.data)),
      };
    }
    throw error;
  }
};

export const checkApiConnection = async () => {
  try {
    const response = await api.get('/health');
    return { ok: true, status: response.status };
  } catch (error) {
    return { ok: false, error: error.message };
  }
};

export default api;
export const API_BASE = cleanBaseURL;