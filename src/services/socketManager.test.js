jest.mock('../config/api', () => ({
  API_BASE: 'http://localhost:4000/api',
}));

jest.mock('socket.io-client', () => ({
  io: jest.fn(),
}));

import { io } from 'socket.io-client';
import {
  getSocketOrigin,
  resetSocketManagerForTests,
  subscribeToSocketConnectionState,
  subscribeToSocketEvent,
} from './socketManager';

test('normalizes API base to the Socket.IO origin', () => {
  expect(getSocketOrigin('http://localhost:4000/api')).toBe('http://localhost:4000');
  expect(getSocketOrigin('https://example.com/api/')).toBe('https://example.com');
  expect(getSocketOrigin('https://example.com')).toBe('https://example.com');
});

test('shares one socket and releases event subscriptions without removing others', () => {
  const socket = {
    on: jest.fn(),
    off: jest.fn(),
    removeAllListeners: jest.fn(),
    disconnect: jest.fn(),
    io: {
      on: jest.fn(),
      off: jest.fn(),
      removeAllListeners: jest.fn(),
    },
  };
  io.mockReturnValue(socket);

  const context = {
    businessId: 'business-1',
    branchId: 'branch-1',
    emissionPointId: 'point-1',
  };
  const firstHandler = jest.fn();
  const secondHandler = jest.fn();
  const unsubscribeFirst = subscribeToSocketEvent('new_order', firstHandler, context);
  const unsubscribeSecond = subscribeToSocketEvent('order_ready', secondHandler, context);

  expect(io).toHaveBeenCalledTimes(1);
  expect(io).toHaveBeenCalledWith(
    'http://localhost:4000',
    expect.objectContaining({
      withCredentials: true,
      forceNew: true,
    })
  );

  unsubscribeFirst();
  expect(socket.off).toHaveBeenCalledWith('new_order', firstHandler);
  expect(socket.disconnect).not.toHaveBeenCalled();

  unsubscribeSecond();
  expect(socket.disconnect).toHaveBeenCalledTimes(1);

  resetSocketManagerForTests();
});

test('reports socket connection state and releases state listeners', () => {
  const socket = {
    connected: true,
    on: jest.fn(),
    off: jest.fn(),
    removeAllListeners: jest.fn(),
    disconnect: jest.fn(),
    io: {
      on: jest.fn(),
      off: jest.fn(),
      removeAllListeners: jest.fn(),
    },
  };
  io.mockReturnValue(socket);
  const handler = jest.fn();
  const context = {
    businessId: 'business-1',
  };

  const unsubscribe = subscribeToSocketConnectionState(handler, context);

  expect(handler).toHaveBeenCalledWith(true);
  expect(socket.on).toHaveBeenCalledWith('connect', expect.any(Function));
  expect(socket.on).toHaveBeenCalledWith('disconnect', expect.any(Function));

  unsubscribe();
  expect(socket.off).toHaveBeenCalledWith('connect', expect.any(Function));
  expect(socket.off).toHaveBeenCalledWith('disconnect', expect.any(Function));
  expect(socket.disconnect).toHaveBeenCalledTimes(1);

  resetSocketManagerForTests();
});
