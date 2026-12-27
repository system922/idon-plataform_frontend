import { api } from '../config/api';

const DEFAULT_COOLDOWN_MS = 5 * 60 * 1000;
const INITIAL_NETWORK_COOLDOWN_MS = 60 * 1000;
const MAX_COOLDOWN_MS = 5 * 60 * 1000;
const RETRY_AT_STORAGE_KEY = 'qz-certificate-retry-at';

let cachedCertificate = null;
let inFlightRequest = null;
let lastError = null;
let retryAt = 0;
let failureCount = 0;

export class QzCertificateUnavailableError extends Error {
  constructor(message, { status = null, retryAtMs = 0, code = 'QZ_CERTIFICATE_UNAVAILABLE' } = {}) {
    super(message);
    this.name = 'QzCertificateUnavailableError';
    this.code = code;
    this.status = status;
    this.retryAt = retryAtMs;
  }
}

const isValidPemCertificate = (certificate) =>
  typeof certificate === 'string'
  && certificate.includes('-----BEGIN CERTIFICATE-----')
  && certificate.includes('-----END CERTIFICATE-----');

const extractCertificate = (data) => {
  if (typeof data === 'string') {
    return data.trim();
  }

  if (data && typeof data === 'object') {
    const candidate = data.certificate ?? data.pem ?? data.data;
    return typeof candidate === 'string' ? candidate.trim() : '';
  }

  return '';
};

const parseRetryAfterMs = (headers, status) => {
  const value = headers?.['retry-after'] ?? headers?.get?.('retry-after');
  const seconds = Number(value);

  if (Number.isFinite(seconds) && seconds >= 0) {
    return status === 503
      ? Math.max(seconds * 1000, DEFAULT_COOLDOWN_MS)
      : seconds * 1000;
  }

  if (typeof value === 'string') {
    const retryDate = Date.parse(value);
    if (Number.isFinite(retryDate)) {
      const delay = Math.max(0, retryDate - Date.now());
      return status === 503 ? Math.max(delay, DEFAULT_COOLDOWN_MS) : delay;
    }
  }

  return status === 503 ? DEFAULT_COOLDOWN_MS : null;
};

const getNetworkBackoffMs = () => {
  const exponent = Math.max(0, failureCount - 1);
  return Math.min(INITIAL_NETWORK_COOLDOWN_MS * 2 ** exponent, MAX_COOLDOWN_MS);
};

const enterCooldown = (error, delayMs) => {
  const retryAtMs = Date.now() + delayMs;
  error.retryAt = retryAtMs;
  retryAt = retryAtMs;
  lastError = error;

  try {
    sessionStorage.setItem(RETRY_AT_STORAGE_KEY, String(retryAtMs));
  } catch {
    // sessionStorage may be unavailable in restricted browser contexts.
  }

  console.warn(
    `[QZ] Certificado no disponible. Próximo intento: ${new Date(retryAtMs).toISOString()}`,
    error.message,
  );

  return error;
};

const createUnavailableError = (error) => {
  const status = error?.response?.status ?? null;
  const responseData = error?.response?.data;
  const message = status === 503
    ? 'El certificado QZ no está disponible temporalmente'
    : error?.message || 'No se pudo obtener el certificado QZ';
  const retryAfterMs = parseRetryAfterMs(error?.response?.headers, status);
  failureCount += 1;
  const delayMs = retryAfterMs ?? getNetworkBackoffMs();

  return enterCooldown(
    new QzCertificateUnavailableError(message, {
      status,
      code: responseData?.code || 'QZ_CERTIFICATE_UNAVAILABLE',
    }),
    delayMs,
  );
};

export const getQzCertificateRetryDelay = (error = lastError) => {
  if (error?.retryAt) {
    return Math.max(0, error.retryAt - Date.now());
  }

  return Math.max(0, retryAt - Date.now());
};

export async function getQzCertificate() {
  if (cachedCertificate) {
    return cachedCertificate;
  }

  if (retryAt <= Date.now()) {
    try {
      const storedRetryAt = Number(sessionStorage.getItem(RETRY_AT_STORAGE_KEY));
      if (Number.isFinite(storedRetryAt) && storedRetryAt > Date.now()) {
        retryAt = storedRetryAt;
        lastError = lastError || new QzCertificateUnavailableError(
          'El certificado QZ no está disponible temporalmente',
        );
      }
    } catch {
      // sessionStorage may be unavailable in restricted browser contexts.
    }
  }

  if (retryAt > Date.now() && lastError) {
    throw lastError;
  }

  if (inFlightRequest) {
    return inFlightRequest;
  }

  inFlightRequest = (async () => {
    try {
      const response = await api.get('/print/cert', {
        responseType: 'text',
        headers: { Accept: 'application/x-pem-file, text/plain' },
        suppressPermissionDeniedToast: true,
      });
      const certificate = extractCertificate(response.data);

      if (!isValidPemCertificate(certificate)) {
        throw new QzCertificateUnavailableError(
          'El servidor devolvió un certificado PEM inválido',
          { code: 'QZ_CERTIFICATE_UNAVAILABLE' },
        );
      }

      cachedCertificate = certificate;
      lastError = null;
      retryAt = 0;
      failureCount = 0;
      try {
        sessionStorage.removeItem(RETRY_AT_STORAGE_KEY);
      } catch {
        // sessionStorage may be unavailable in restricted browser contexts.
      }
      return certificate;
    } catch (error) {
      if (error instanceof QzCertificateUnavailableError && error.status === null) {
        failureCount += 1;
        throw enterCooldown(error, DEFAULT_COOLDOWN_MS);
      }

      throw createUnavailableError(error);
    } finally {
      inFlightRequest = null;
    }
  })();

  return inFlightRequest;
}
