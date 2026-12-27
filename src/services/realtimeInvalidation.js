import { expandRealtimeEntities } from '../config/realtimeCatalog';

const seenEventIds = new Map();
const listeners = new Map();
const MAX_SEEN_EVENT_IDS = 512;

export function registerRealtimeInvalidation(entity, callback) {
  const key = String(entity);
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(callback);
  return () => listeners.get(key)?.delete(callback);
}

export function consumeRealtimeEvent(event = {}) {
  const eventId = event.eventId;
  if (eventId) {
    if (seenEventIds.has(eventId)) return false;
    seenEventIds.set(eventId, Date.now());
    if (seenEventIds.size > MAX_SEEN_EVENT_IDS) {
      const oldest = seenEventIds.keys().next().value;
      seenEventIds.delete(oldest);
    }
  }
  const entity = event.entity;
  if (!entity) return true;

  const invalidated = expandRealtimeEntities([entity]);
  const callbacks = new Set();
  invalidated.forEach(key => {
    listeners.get(key)?.forEach(callback => {
      if (typeof callback === 'function') callbacks.add(callback);
    });
  });
  callbacks.forEach(callback => callback(event));
  return true;
}

export function reconcileRealtimeState() {
  const callbacks = new Set();
  listeners.forEach(callbackSet => {
    callbackSet.forEach(callback => {
      if (typeof callback === 'function') callbacks.add(callback);
    });
  });
  callbacks.forEach(callback => callback({ reconciliation: true }));
}

export function isConfirmedHttpSuccess(response) {
  const status = Number(response?.status);
  return Number.isInteger(status) && status >= 200 && status < 300;
}
