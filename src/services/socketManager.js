import { io } from 'socket.io-client';
import { API_BASE } from '../config/api';
import { reconcileRealtimeState } from './realtimeInvalidation';
import { getCurrentToken } from '../config/api';

export function getSocketOrigin(apiBase = API_BASE) {
  return String(apiBase || '').replace(/\/api\/?$/, '');
}

export const SOCKET_ORIGIN = getSocketOrigin();

let sharedSocket = null;
let sharedContextKey = '';
const socketRefCounts = new WeakMap();

function contextKey(context = {}) {
  return JSON.stringify([
    context.businessId || '',
    context.branchId || '',
    context.emissionPointId || '',
  ]);
}

function incrementSocketRef(socket) {
  socketRefCounts.set(socket, (socketRefCounts.get(socket) || 0) + 1);
}

function releaseSocketRef(socket) {
  const count = Math.max(0, (socketRefCounts.get(socket) || 0) - 1);
  if (count === 0) {
    socketRefCounts.delete(socket);
    disconnectSharedSocket(socket);
  } else {
    socketRefCounts.set(socket, count);
  }
}

function attachConnectionListeners(socket) {
  socket.on('connect', reconcileRealtimeState);
  socket.io.on('reconnect', reconcileRealtimeState);
  window.addEventListener('online', reconcileRealtimeState);
}

function detachConnectionListeners(socket) {
  socket.off('connect', reconcileRealtimeState);
  socket.io.off('reconnect', reconcileRealtimeState);
  window.removeEventListener('online', reconcileRealtimeState);
}

export function disconnectSharedSocket(socket = sharedSocket) {
  if (!socket) return;

  if (socket === sharedSocket) {
    sharedSocket = null;
    sharedContextKey = '';
  }

  detachConnectionListeners(socket);
  socket.removeAllListeners();
  socket.io.removeAllListeners();
  socket.disconnect();
}

export function getSharedSocket(context = {}) {
  if (!context.businessId) return null;

  const nextContextKey = contextKey(context);
  if (sharedSocket && sharedContextKey === nextContextKey) {
    return sharedSocket;
  }

  if (sharedSocket) {
    disconnectSharedSocket(sharedSocket);
  }

  const socket = io(SOCKET_ORIGIN, {
    transports: ['websocket', 'polling'],
    auth: {
      token: getCurrentToken(),
    },
    withCredentials: false,
    reconnectionAttempts: 5,
    reconnectionDelay: 3000,
    forceNew: true,
  });

  sharedSocket = socket;
  sharedContextKey = nextContextKey;
  attachConnectionListeners(socket);
  return socket;
}

export function subscribeToSocketEvent(event, handler, context) {
  const socket = getSharedSocket(context);
  if (!socket) return () => {};

  socket.on(event, handler);
  incrementSocketRef(socket);
  let released = false;

  return () => {
    if (released) return;
    released = true;
    socket.off(event, handler);
    releaseSocketRef(socket);
  };
}

export function subscribeToSocketConnectionState(handler, context) {
  const socket = getSharedSocket(context);
  if (!socket) return () => {};

  const handleConnect = () => handler(true);
  const handleDisconnect = () => handler(false);
  socket.on('connect', handleConnect);
  socket.on('disconnect', handleDisconnect);
  incrementSocketRef(socket);
  handler(socket.connected);
  let released = false;

  return () => {
    if (released) return;
    released = true;
    socket.off('connect', handleConnect);
    socket.off('disconnect', handleDisconnect);
    releaseSocketRef(socket);
  };
}

export function subscribeToSocketManagerEvent(event, handler, context) {
  const socket = getSharedSocket(context);
  if (!socket) return () => {};

  socket.io.on(event, handler);
  incrementSocketRef(socket);
  let released = false;

  return () => {
    if (released) return;
    released = true;
    socket.io.off(event, handler);
    releaseSocketRef(socket);
  };
}

export function resetSocketManagerForTests() {
  disconnectSharedSocket();
}
