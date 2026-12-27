import { act, renderHook } from '@testing-library/react';
import { useAutoPrint } from './useAutoPrint';
import { fetchWithAuth } from '../config/api';
import { useSession } from '../context/SessionContext';
import { usePrinterService } from '../services/usePrinterService';
import qz from 'qz-tray';
import {
  subscribeToSocketConnectionState,
  subscribeToSocketEvent,
} from '../services/socketManager';

jest.mock('../context/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('../config/api', () => ({
  fetchWithAuth: jest.fn(),
}));

jest.mock('../services/usePrinterService', () => ({
  usePrinterService: jest.fn(),
}));

jest.mock('qz-tray', () => ({
  __esModule: true,
  default: {
    websocket: {
      isActive: jest.fn(),
    },
  },
}));

jest.mock('../services/socketManager', () => ({
  subscribeToSocketConnectionState: jest.fn(),
  subscribeToSocketEvent: jest.fn(),
}));

function response({ ok = true, status = 200, json = {} }) {
  return {
    ok,
    status,
    json: jest.fn().mockResolvedValue(json),
  };
}

function claimResponse(orderId, claimToken = '11111111-1111-4111-8111-111111111111') {
  return response({
    json: {
      claimed_ids: [orderId],
      claims: [{
        orderId,
        claimToken,
        claimExpiresAt: '2099-01-01T00:00:00Z',
      }],
    },
  });
}

function createDeferred() {
  let resolve;
  const promise = new Promise(resolvePromise => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('useAutoPrint', () => {
  let connectionHandler;
  let socketHandlers;
  let unsubscribeConnection;
  let unsubscribeEvent;
  let print;
  let validatePrinter;

  beforeEach(() => {
    jest.useFakeTimers();
    connectionHandler = null;
    socketHandlers = {};
    unsubscribeConnection = jest.fn();
    unsubscribeEvent = jest.fn();
    print = jest.fn().mockResolvedValue({ success: true });
    validatePrinter = jest.fn().mockResolvedValue('Ticket Printer');
    localStorage.setItem(
      'idon_registered_print_consumer:["business-1","1","1"]',
      '11111111-1111-4111-8111-111111111111'
    );

    useSession.mockReturnValue({
      user: { businessId: 'business-1' },
      isAuthenticated: true,
      selectedBusiness: { id: 'business-1' },
      activeBranchId: 'branch-1',
      activeEmissionPointId: 'point-1',
      activeCashSession: {
        branch_id: '1',
        emission_point_id: '1',
      },
    });
    usePrinterService.mockReturnValue({ print, validatePrinter });
    qz.websocket.isActive.mockReturnValue(true);

    subscribeToSocketConnectionState.mockImplementation(handler => {
      connectionHandler = handler;
      handler(true);
      return unsubscribeConnection;
    });
    subscribeToSocketEvent.mockImplementation((event, handler) => {
      socketHandlers[event] = handler;
      return unsubscribeEvent;
    });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  test('uses a 30-second recovery interval while Socket.IO is connected', async () => {
    fetchWithAuth.mockResolvedValue(response({ json: [] }));
    renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(29999);
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(1);
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(2);
  });

  test('uses a 3-second recovery interval after disconnect and polls immediately on reconnect', async () => {
    fetchWithAuth.mockResolvedValue(response({ json: [] }));
    renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);

    await act(async () => {
      connectionHandler(false);
      await Promise.resolve();
    });

    await act(async () => {
      jest.advanceTimersByTime(2999);
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(1);
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(2);

    await act(async () => {
      connectionHandler(true);
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(3);
  });

  test('coalesces event and polling detections of the same order', async () => {
    const order = {
      id: 'order-1',
      order_number: '001',
      items: [{ product_name: 'Producto' }],
    };
    const markDeferred = createDeferred();
    let unprintedCalls = 0;

    fetchWithAuth.mockImplementation(url => {
      if (url === '/ordenes/unprinted') {
        unprintedCalls += 1;
        return Promise.resolve(response({
          json: unprintedCalls === 1 ? [] : [order],
        }));
      }
      if (url === '/ordenes/order-1') {
        return Promise.resolve(response({ json: order }));
      }
      if (url === '/ordenes/mark-printed') {
        return markDeferred.promise;
      }
      if (url === '/ordenes/mark-printing') {
        return Promise.resolve(response({ json: { success: true } }));
      }
      if (url === '/ordenes/confirm-printed') {
        return Promise.resolve(response({ json: { success: true } }));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );

    await act(async () => {
      await Promise.resolve();
    });
    let eventPromise;
    await act(async () => {
      eventPromise = socketHandlers.new_order({ id: order.id });
      await Promise.resolve();
    });

    await act(async () => {
      jest.advanceTimersByTime(30000);
      await Promise.resolve();
    });

    await act(async () => {
      markDeferred.resolve(claimResponse(order.id));
      await eventPromise;
      await Promise.resolve();
    });

    expect(print).toHaveBeenCalledTimes(1);
  });

  test('polls immediately when QZ Tray becomes ready', async () => {
    fetchWithAuth.mockResolvedValue(response({ json: [] }));
    const hook = renderHook(
      ({ qzReady }) =>
        useAutoPrint({
          businessId: 'business-1',
          enabled: true,
          qzReady,
        }),
      { initialProps: { qzReady: false } }
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchWithAuth).not.toHaveBeenCalled();

    hook.rerender({ qzReady: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);
  });

  test('recovers immediately when the hidden tab becomes visible', async () => {
    fetchWithAuth.mockResolvedValue(response({ json: [] }));
    const hook = renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(fetchWithAuth).toHaveBeenCalledTimes(2);

    hook.unmount();
  });

  test('cleans timers and socket subscriptions on unmount', async () => {
    const clearIntervalSpy = jest.spyOn(global, 'clearInterval');
    fetchWithAuth.mockResolvedValue(response({ json: [] }));
    const hook = renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );

    await act(async () => {
      await Promise.resolve();
    });
    hook.unmount();

    expect(unsubscribeConnection).toHaveBeenCalledTimes(1);
    expect(unsubscribeEvent).toHaveBeenCalledTimes(1);
    expect(clearIntervalSpy).toHaveBeenCalled();
    clearIntervalSpy.mockRestore();
  });

  test('shares one polling interval between components in the same context', async () => {
    const setIntervalSpy = jest.spyOn(global, 'setInterval');
    fetchWithAuth.mockResolvedValue(response({ json: [] }));

    const first = renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );
    const second = renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(setIntervalSpy.mock.calls.length).toBe(2);
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);

    first.unmount();
    second.unmount();
    setIntervalSpy.mockRestore();
  });

  test('does not record a failed print as completed', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const order = {
      id: 'order-failed',
      order_number: '002',
      items: [{ product_name: 'Producto' }],
    };
    print.mockResolvedValue({ success: false, error: 'printer failure' });
    fetchWithAuth.mockImplementation(url => {
      if (url === '/ordenes/unprinted') {
        return Promise.resolve(response({ json: [] }));
      }
      if (url === '/ordenes/order-failed') {
        return Promise.resolve(response({ json: order }));
      }
      if (url === '/ordenes/mark-printed') {
        return Promise.resolve(claimResponse(order.id));
      }
      if (url === '/ordenes/mark-printing') {
        return Promise.resolve(response({ json: { success: true } }));
      }
      if (url === '/ordenes/fail-printed') {
        return Promise.resolve(response({ json: { success: true } }));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
      })
    );

    await act(async () => {
      await socketHandlers.new_order({ id: order.id });
      await Promise.resolve();
    });
    expect(print).toHaveBeenCalledTimes(1);

    await act(async () => {
      await socketHandlers.new_order({ id: order.id });
      await Promise.resolve();
    });
    expect(print).toHaveBeenCalledTimes(2);
    consoleSpy.mockRestore();
  });

  test('does not claim an order when no matching printer is available', async () => {
    const error = new Error('No se encontró la impresora configurada');
    const reportPrinterError = jest.fn();
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const order = {
      id: 'order-no-printer',
      order_number: '003',
      items: [{ product_name: 'Producto' }],
    };
    validatePrinter.mockRejectedValue(error);
    fetchWithAuth.mockImplementation(url => {
      if (url === '/ordenes/order-no-printer') {
        return Promise.resolve(response({ json: order }));
      }
      if (url === '/ordenes/unprinted') {
        return Promise.resolve(response({ json: [] }));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderHook(() =>
      useAutoPrint({
        businessId: 'business-1',
        enabled: true,
        qzReady: true,
        onPrinterError: reportPrinterError,
      })
    );

    await act(async () => {
      await socketHandlers.new_order({ id: order.id });
    });

    expect(validatePrinter).toHaveBeenCalledWith('printer_ticket');
    expect(fetchWithAuth).not.toHaveBeenCalledWith(
      '/ordenes/mark-printed',
      expect.anything()
    );
    expect(print).not.toHaveBeenCalled();
    expect(reportPrinterError).toHaveBeenCalledWith(error);
    consoleSpy.mockRestore();
  });
});
