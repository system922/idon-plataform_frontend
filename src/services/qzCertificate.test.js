const mockGet = jest.fn();

jest.mock('../config/api', () => ({
  api: {
    get: mockGet,
  },
}));

describe('getQzCertificate', () => {
  beforeEach(() => {
    jest.resetModules();
    mockGet.mockReset();
    sessionStorage.clear();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    console.warn.mockRestore();
    jest.useRealTimers();
  });

  it('cachea el PEM válido y no vuelve a solicitarlo', async () => {
    const certificate = '-----BEGIN CERTIFICATE-----\nvalid\n-----END CERTIFICATE-----';
    mockGet.mockResolvedValue({ data: certificate });
    const { getQzCertificate } = require('./qzCertificate');

    await expect(getQzCertificate()).resolves.toBe(certificate);
    await expect(getQzCertificate()).resolves.toBe(certificate);

    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith(
      '/print/cert',
      expect.objectContaining({ suppressPermissionDeniedToast: true })
    );
  });

  it('respeta el cooldown de 300 segundos después de un 503', async () => {
    mockGet.mockRejectedValue({
      response: {
        status: 503,
        headers: { 'retry-after': '300' },
        data: { code: 'QZ_CERTIFICATE_UNAVAILABLE' },
      },
    });
    const {
      getQzCertificate,
      getQzCertificateRetryDelay,
    } = require('./qzCertificate');

    await expect(getQzCertificate()).rejects.toMatchObject({
      code: 'QZ_CERTIFICATE_UNAVAILABLE',
      status: 503,
    });
    await expect(getQzCertificate()).rejects.toMatchObject({ status: 503 });

    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(getQzCertificateRetryDelay()).toBeGreaterThanOrEqual(299000);
  });

  it('aplica backoff exponencial para errores de red', async () => {
    mockGet.mockRejectedValue(new Error('Network error'));
    const {
      getQzCertificate,
      getQzCertificateRetryDelay,
    } = require('./qzCertificate');

    await expect(getQzCertificate()).rejects.toThrow('Network error');
    expect(getQzCertificateRetryDelay()).toBe(60000);

    jest.setSystemTime(new Date('2026-01-01T00:01:00Z'));
    await expect(getQzCertificate()).rejects.toThrow('Network error');
    expect(getQzCertificateRetryDelay()).toBe(120000);
    expect(mockGet).toHaveBeenCalledTimes(2);
  });
});
