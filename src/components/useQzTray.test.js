import { act, renderHook, waitFor } from '@testing-library/react';
import { useQzTray } from './useQzTray';
import qz from 'qz-tray';
import { getQzCertificate } from '../services/qzCertificate';
import { usePrinterQueue } from '../hooks/usePrinterQueue';

jest.mock('qz-tray', () => ({
  __esModule: true,
  default: {
    security: {
      setCertificatePromise: jest.fn(),
      setSignatureAlgorithm: jest.fn(),
      setSignaturePromise: jest.fn(),
    },
    websocket: {
      isActive: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn(),
      setClosedCallbacks: jest.fn(),
    },
  },
}));

jest.mock('../services/qzCertificate', () => ({
  getQzCertificate: jest.fn(),
  getQzCertificateRetryDelay: jest.fn(),
}));

jest.mock('../hooks/usePrinterQueue', () => ({
  usePrinterQueue: jest.fn(),
}));

test('recovers QZ Tray state after a closed connection', async () => {
  getQzCertificate.mockResolvedValue(undefined);
  qz.websocket.isActive.mockReturnValue(false);
  qz.websocket.connect.mockResolvedValue(undefined);
  usePrinterQueue.mockReturnValue({
    processQueue: jest.fn(),
    stats: { pending: 0 },
  });

  const hook = renderHook(() => useQzTray({ enabled: true }));

  await waitFor(() =>
    expect(hook.result.current.printerConnected).toBe(true)
  );

  const closedCallback = qz.websocket.setClosedCallbacks.mock.calls[0][0];
  await act(async () => {
    closedCallback();
  });
  expect(hook.result.current.printerConnected).toBe(false);

  await waitFor(() =>
    expect(hook.result.current.printerConnected).toBe(true),
    { timeout: 2500 }
  );

  hook.unmount();
  expect(qz.websocket.setClosedCallbacks).toHaveBeenLastCalledWith([]);
});

test('does not request the certificate or connect when printing is not enabled', async () => {
  getQzCertificate.mockClear();
  qz.websocket.connect.mockClear();
  qz.websocket.setClosedCallbacks.mockClear();
  usePrinterQueue.mockReturnValue({
    processQueue: jest.fn(),
    stats: { pending: 0 },
  });

  renderHook(() => useQzTray());

  expect(getQzCertificate).not.toHaveBeenCalled();
  expect(qz.websocket.connect).not.toHaveBeenCalled();
  expect(qz.websocket.setClosedCallbacks).not.toHaveBeenCalled();
});
