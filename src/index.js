import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import {
  API_BASE,
  getCurrentToken,
  refreshSession,
  shouldSuppressPermissionDeniedToast,
} from './config/api';

/**
 * INTERCEPTOR GLOBAL DE FETCH - SOLO PARA ERRORES NO CONTROLADOS
 * NO INTERCEPTA PETICIONES DE AXIOS (api.js)
 * SOLO ACTUA EN CASO DE 401 EN FETCH NATIVO
 */
const originalFetch = window.fetch;
const API_ORIGIN = new URL(API_BASE, window.location.origin);
const redirectToLogin = () => {
  window.dispatchEvent(new CustomEvent('idon:navigate', {
    detail: { to: '/login', replace: true, logout: true },
  }));
};

window.fetch = async function(input, init = {}) {
  const requestUrl = new URL(
    input instanceof Request ? input.url : String(input),
    window.location.href
  );
  const isApiRequest = requestUrl.origin === API_ORIGIN.origin ||
    (requestUrl.origin === window.location.origin &&
      requestUrl.pathname.startsWith('/api/'));
  if (!isApiRequest) return originalFetch.call(this, input, init);

  const originalRequest = new Request(input, {
    ...init,
    credentials: 'include',
  });
  const headers = new Headers(originalRequest.headers);
  const accessToken = getCurrentToken();
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  headers.delete('X-DB-Name');
  if (headers.get('X-Owner-Context')?.toLowerCase() !== 'true') {
    headers.delete('X-Business-ID');
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(originalRequest.method.toUpperCase())) {
    headers.set('X-IDON-Request', '1');
  }
  const apiRequest = new Request(originalRequest, { headers });
  const path = requestUrl.pathname;
  const isPublicRequest = /\/auth\/(login|refresh|logout)(\/|$)/.test(path) ||
    path.includes('/api/public/');

  try {
    let response = await originalFetch.call(this, apiRequest.clone());
    if (response.status === 409) {
      return response;
    }
    if (response.status === 401 && !isPublicRequest) {
      try {
        await refreshSession();
        const refreshedHeaders = new Headers(apiRequest.headers);
        const refreshedToken = getCurrentToken();
        if (refreshedToken) {
          refreshedHeaders.set('Authorization', `Bearer ${refreshedToken}`);
        }
        response = await originalFetch.call(
          this,
          new Request(apiRequest, { headers: refreshedHeaders })
        );
      } catch (refreshError) {
        const code = refreshError.response?.data?.code;
        if (
          refreshError.response?.status === 401 ||
          ['BUSINESS_USER_INACTIVE', 'INVALID_REFRESH_TOKEN',
            'REFRESH_TOKEN_REVOKED', 'REFRESH_TOKEN_EXPIRED',
            'STALE_REFRESH_CONTEXT'].includes(code)
        ) {
          redirectToLogin();
        }
      }
    }

    if (
      response.status === 403 &&
      !shouldSuppressPermissionDeniedToast(
        apiRequest.headers,
        apiRequest.method,
        init.showPermissionDeniedToast
      )
    ) {
      let message = 'No tienes permiso para realizar esta acción.';
      try {
        const body = await response.clone().json();
        message = body.message || body.error || message;
        if (/resource already exists|duplicate key|ya existe|already exists/i.test(message)) {
          return response;
        }
      } catch {
        // Keep the generic permission message when the response is not JSON.
      }
      window.dispatchEvent(new CustomEvent('idon:permission-denied', {
        detail: { message },
      }));
    }

    return response;
  } catch (error) {
    console.error('[fetch] Error en petición:', error);
    throw error;
  }
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

reportWebVitals();