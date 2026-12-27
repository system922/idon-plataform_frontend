import { useEffect, useRef, useCallback } from 'react';
import { useSession } from '../context/SessionContext';   
import { usePrinterService } from '../services/usePrinterService';
import { fetchWithAuth } from '../config/api';            
import qz from 'qz-tray';
import {
  subscribeToSocketConnectionState,
  subscribeToSocketEvent,
} from '../services/socketManager';

const POLL_INTERVAL_CONNECTED = 30000;
const POLL_INTERVAL_DISCONNECTED = 3000;
const MAX_PRINTED_IDS = 512;
const processingOrders = new Map();
const pollingStates = new Map();
let visibilityListenerAttached = false;
const PRINT_CONSUMER_STORAGE_KEY = 'idon_registered_print_consumer';

function storedPrintConsumerKey(contextKey) {
  return `${PRINT_CONSUMER_STORAGE_KEY}:${contextKey}`;
}

function handleVisibilityChange() {
  if (document.visibilityState !== 'visible') return;
  pollingStates.forEach(state => state.poll());
}

function attachVisibilityListener() {
  if (visibilityListenerAttached) return;
  document.addEventListener('visibilitychange', handleVisibilityChange);
  visibilityListenerAttached = true;
}

function detachVisibilityListener() {
  if (!visibilityListenerAttached) return;
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  visibilityListenerAttached = false;
}

function schedulePollingState(state) {
  if (state.interval) clearInterval(state.interval);
  const interval = state.socketConnected
    ? POLL_INTERVAL_CONNECTED
    : POLL_INTERVAL_DISCONNECTED;
  state.interval = setInterval(() => state.poll(), interval);
}

function registerPollingConsumer(contextKey, poll, qzReady) {
  const existing = pollingStates.get(contextKey);
  if (existing) {
    existing.count += 1;
    existing.poll = poll;
    return {
      isFirstConsumer: false,
      updateConnection: connected => {
        if (existing.socketConnected === connected) return false;
        existing.socketConnected = connected;
        schedulePollingState(existing);
        return true;
      },
      updateQzReady: ready => {
        if (existing.qzReady === ready) return false;
        existing.qzReady = ready;
        return ready === true;
      },
      trigger: () => existing.poll(),
      cleanup: () => {
        existing.count -= 1;
        if (existing.count === 0) {
          clearInterval(existing.interval);
          pollingStates.delete(contextKey);
          if (pollingStates.size === 0) detachVisibilityListener();
        }
      },
    };
  }

  const state = {
    count: 1,
    poll,
    interval: null,
    socketConnected: false,
    qzReady,
  };
  pollingStates.set(contextKey, state);
  schedulePollingState(state);
  attachVisibilityListener();

  return {
    isFirstConsumer: true,
    updateConnection: connected => {
      if (state.socketConnected === connected) return false;
      state.socketConnected = connected;
      schedulePollingState(state);
      return true;
    },
    updateQzReady: ready => {
      if (state.qzReady === ready) return false;
      state.qzReady = ready;
      return ready === true;
    },
    trigger: () => state.poll(),
    cleanup: () => {
      state.count -= 1;
      if (state.count === 0) {
        clearInterval(state.interval);
        pollingStates.delete(contextKey);
        if (pollingStates.size === 0) detachVisibilityListener();
      }
    },
  };
}

function processingKey(businessId, branchId, emissionPointId, orderId) {
  return JSON.stringify([
    businessId || '',
    branchId || '',
    emissionPointId || '',
    orderId || '',
  ]);
}

export function useAutoPrint({
  businessId: propBusinessId,
  enabled = true,
  qzReady,
  onPrinterError,
}) {
  
  const {
    user,
    isAuthenticated,
    selectedBusiness,
    activeBranchId,
    activeEmissionPointId,
    activeCashSession,
  } = useSession();
  const effectiveBranchId = activeCashSession?.branch_id ??
    activeCashSession?.branchId ??
    activeBranchId;
  const effectiveEmissionPointId = activeCashSession?.emission_point_id ??
    activeCashSession?.emissionPointId ??
    activeEmissionPointId;
  const businessId = propBusinessId || selectedBusiness?.id || user?.businessId;

  const { print, validatePrinter } = usePrinterService({ enabled });
  const printRef = useRef(print);
  const validatePrinterRef = useRef(validatePrinter);
  const printingRef = useRef(false);
  const printedIdsRef = useRef(new Set());
  const qzReadyRef = useRef(qzReady);
  const previousQzReadyRef = useRef(qzReady);
  const pollingRegistrationRef = useRef(null);
  const printConsumerIdRef = useRef(null);
  const printConsumerPromiseRef = useRef(null);
  const printConsumerFailureUntilRef = useRef(0);

  useEffect(() => {
    if (!activeCashSession) {
      printConsumerIdRef.current = null;
      printConsumerPromiseRef.current = null;
      printConsumerFailureUntilRef.current = 0;
    }
  }, [activeCashSession]);

  const ensurePrintConsumerId = useCallback(async () => {
    if (!activeCashSession) {
      throw new Error('No hay una caja activa para registrar la estación');
    }
    if (printConsumerFailureUntilRef.current > Date.now()) {
      throw new Error('Registro de estación temporalmente pausado');
    }
    if (printConsumerIdRef.current) return printConsumerIdRef.current;
    if (printConsumerPromiseRef.current) return printConsumerPromiseRef.current;

    const contextKey = JSON.stringify([
      businessId || '',
      effectiveBranchId || '',
      effectiveEmissionPointId || '',
    ]);
    const storageKey = storedPrintConsumerKey(contextKey);
    let storedConsumerId = null;
    try {
      storedConsumerId = localStorage.getItem(storageKey);
    } catch {}

    const promise = (async () => {
      if (storedConsumerId) {
        printConsumerIdRef.current = storedConsumerId;
        return storedConsumerId;
      }

      const response = await fetchWithAuth('/ordenes/print-consumers/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Estación de impresión',
          emission_point_ids: effectiveEmissionPointId ? [effectiveEmissionPointId] : [],
        }),
      });
      if (!response.ok) {
        printConsumerFailureUntilRef.current = Date.now() + 60000;
        try {
          localStorage.removeItem(storageKey);
        } catch {}
        throw new Error(`No se pudo registrar la estación (${response.status})`);
      }
      const station = await response.json();
      if (!station?.id) {
        throw new Error('El backend no devolvió la estación de impresión');
      }
      printConsumerIdRef.current = station.id;
      try {
        localStorage.setItem(storageKey, station.id);
      } catch {}
      return station.id;
    })();

    printConsumerPromiseRef.current = promise;
    promise.finally(() => {
      printConsumerPromiseRef.current = null;
    });
    return promise;
  }, [activeCashSession, effectiveBranchId, effectiveEmissionPointId, businessId]);

  useEffect(() => {
    printConsumerIdRef.current = null;
    printConsumerPromiseRef.current = null;
    printConsumerFailureUntilRef.current = 0;
  }, [businessId, effectiveBranchId, effectiveEmissionPointId, isAuthenticated]);

  useEffect(() => { printRef.current = print; }, [print]);
  useEffect(() => { validatePrinterRef.current = validatePrinter; }, [validatePrinter]);
  useEffect(() => {
    qzReadyRef.current = qzReady;
  }, [qzReady]);

  // ── Imprimir una orden ────────────────────────────────
  const printOrder = useCallback(async (order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const result = await printRef.current('printer_ticket', 'comanda', {
      comanda: { number: order.order_number || order.numero_pedido || order.id || 'N/A' },
      table:   order.mesa_numero ?? order.numero_mesa,
      items,
      notes:   order.notas || order.notes || '',
    });
    if (result && result.success === false) {
      throw new Error(result.error || 'No se pudo imprimir la orden');
    }
  }, []);

  // ── Intentar imprimir un pedido ──────────────────────
  const tryPrint = useCallback(async (order) => {
    if (!order?.id) return false;
    if (printedIdsRef.current.has(order.id)) return false;
    if (!qz.websocket.isActive()) return false;

    printedIdsRef.current.add(order.id);
    if (printedIdsRef.current.size > MAX_PRINTED_IDS) {
      const oldestId = printedIdsRef.current.values().next().value;
      printedIdsRef.current.delete(oldestId);
    }

    let claimToken = null;
    let consumerId = null;
    let printingMarked = false;
    let qzSucceeded = false;
    try {
      await validatePrinterRef.current('printer_ticket');
      consumerId = await ensurePrintConsumerId();
      const claimRes = await fetchWithAuth('/ordenes/mark-printed', {
        method: 'POST',
        body: JSON.stringify({
          order_ids: [order.id],
          consumer_id: consumerId,
        }),
      });
      if (!claimRes.ok) {
        throw new Error(`No se pudo reclamar la orden (${claimRes.status})`);
      }
      const claimData = await claimRes.json();
      const claimed = claimData.claimed_ids ?? [];
      if (!claimed.includes(order.id)) return false;
      const claim = (claimData.claims || []).find(item =>
        item.orderId === order.id || item.order_id === order.id
      );
      claimToken = claim?.claimToken || claim?.claim_token;
      if (!claimToken) {
        throw new Error('El backend no devolvió el token de reclamación');
      }

      const printingRes = await fetchWithAuth('/ordenes/mark-printing', {
        method: 'POST',
        body: JSON.stringify({
          order_id: order.id,
          consumer_id: consumerId,
          claim_token: claimToken,
        }),
      });
      if (!printingRes.ok) {
        throw new Error(`No se pudo iniciar la impresión (${printingRes.status})`);
      }
      printingMarked = true;

      let orderToprint = order;
      const sinNombre = !Array.isArray(order.items) || order.items.length === 0 ||
        !order.items.some(i => i.product_name || i.nombre || i.name || i.descripcion || i.producto);

      if (sinNombre) {
        const res = await fetchWithAuth(`/ordenes/${order.id}`);
        if (!res.ok) {
          throw new Error(`No se pudo cargar el detalle de la orden (${res.status})`);
        }
        const full = await res.json();
        orderToprint = { ...order, ...full, items: full.items || full.pedido?.items || [] };
      }

      await printOrder(orderToprint);
      qzSucceeded = true;
      let confirmRes = null;
      let confirmError = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          confirmRes = await fetchWithAuth('/ordenes/confirm-printed', {
            method: 'POST',
            body: JSON.stringify({
              order_id: order.id,
              consumer_id: consumerId,
              claim_token: claimToken,
            }),
          });
          if (confirmRes.ok) {
            onPrinterError?.(null);
            return true;
          }
          confirmError = new Error(`No se pudo confirmar la impresión (${confirmRes.status})`);
        } catch (error) {
          confirmError = error;
        }
        if (attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
      throw confirmError || new Error('No se pudo confirmar la impresión');
    } catch (err) {
      printedIdsRef.current.delete(order.id);
      onPrinterError?.(err);
      if (claimToken && printingMarked && !qzSucceeded) {
        try {
          await fetchWithAuth('/ordenes/fail-printed', {
            method: 'POST',
            body: JSON.stringify({
              order_id: order.id,
              consumer_id: consumerId,
              claim_token: claimToken,
              error: err.message,
            }),
          });
        } catch {
          console.warn('[AutoPrint] No se pudo informar el fallo de impresión');
        }
      }
      throw err;
    }
  }, [ensurePrintConsumerId, onPrinterError, printOrder]);

  const processOrder = useCallback(async order => {
    const key = processingKey(
      businessId,
      effectiveBranchId,
      effectiveEmissionPointId,
      order?.id
    );
    if (processingOrders.has(key)) {
      return processingOrders.get(key);
    }

    const request = tryPrint(order);
    processingOrders.set(key, request);
    const clearProcessing = () => {
      if (processingOrders.get(key) === request) {
        processingOrders.delete(key);
      }
    };
    request.then(clearProcessing, clearProcessing);
    return request;
  }, [
    effectiveBranchId,
    effectiveEmissionPointId,
    businessId,
    tryPrint,
  ]);

  const poll = useCallback(async () => {
    if (printingRef.current) return;
    if (qzReadyRef.current === false) return;
    if (!qz.websocket.isActive()) return;

    try {
      printingRef.current = true;
      const res = await fetchWithAuth('/ordenes/unprinted');
      if (!res.ok) return;

      const orders = await res.json();
      if (!orders.length) return;

      for (const order of orders) {
        try {
          await processOrder(order);
        } catch { }
      }
    } catch { } finally {
      printingRef.current = false;
    }
  }, [processOrder]);

  // ── Polling ─────────────────────────────────────────────
  useEffect(() => {
    if (!enabled || !businessId) return;

    const pollingKey = processingKey(
      businessId,
      effectiveBranchId,
      effectiveEmissionPointId,
      'polling'
    );
    const registration = registerPollingConsumer(pollingKey, poll, qzReady);
    pollingRegistrationRef.current = registration;
    if (registration.isFirstConsumer) poll();

    return () => {
      registration.cleanup();
      pollingRegistrationRef.current = null;
    };
  }, [
    enabled,
    businessId,
    effectiveBranchId,
    effectiveEmissionPointId,
    poll,
    qzReady,
  ]);

  useEffect(() => {
    const wasReady = previousQzReadyRef.current;
    previousQzReadyRef.current = qzReady;
    const changed = pollingRegistrationRef.current?.updateQzReady(qzReady);
    if (qzReady === true && wasReady !== true && changed) {
      pollingRegistrationRef.current?.trigger();
    }
  }, [qzReady]);

  // ── Socket ──────────────────────────────────────────────
  useEffect(() => {
    if (!enabled || !businessId) return;

    if (!isAuthenticated) return;
    const unsubscribeNewOrder = subscribeToSocketEvent(
      'new_order',
      async ({ id }) => {
        try {
          if (!id) return;
          const response = await fetchWithAuth(`/ordenes/${id}`);
          if (!response.ok) {
            console.warn(`[AutoPrint] No se pudo cargar la orden ${id}: HTTP ${response.status}`);
            return;
          }
          const order = await response.json();
          await processOrder(order);
        } catch (error) {
          console.error('[AutoPrint] Error procesando el evento de nueva orden:', error);
        }
      },
      {
        businessId,
        branchId: effectiveBranchId,
        emissionPointId: effectiveEmissionPointId,
      }
    );
    const unsubscribeConnection = subscribeToSocketConnectionState(
      connected => {
        const changed = pollingRegistrationRef.current?.updateConnection(connected);
        if (connected && changed) {
          pollingRegistrationRef.current?.trigger();
        }
      },
      {
        businessId,
        branchId: effectiveBranchId,
        emissionPointId: effectiveEmissionPointId,
      }
    );

    return () => {
      unsubscribeNewOrder();
      unsubscribeConnection();
    };
  }, [
    enabled,
    businessId,
    isAuthenticated,
    effectiveBranchId,
    effectiveEmissionPointId,
    poll,
    processOrder,
  ]);
}