import { useEffect, useState, useCallback } from 'react';
import { fetchWithAuth } from '../config/api';
import { usePrinterQueue } from '../hooks/usePrinterQueue';
import {
  getQzCertificate,
  getQzCertificateRetryDelay,
} from '../services/qzCertificate';
import qz from 'qz-tray';

export function useQzTray({ enabled = false } = {}) {
  const [printerConnected, setPrinterConnected] = useState(false);
  const [printerLoading, setPrinterLoading] = useState(false);
  const [printerError, setPrinterError] = useState(null);
  const [isQzReady, setIsQzReady] = useState(false);
  
  const { processQueue, stats } = usePrinterQueue({ enabled });

  const reportPrinterError = useCallback((error) => {
    const message = error == null
      ? null
      : typeof error === 'string'
        ? error
        : error?.message || 'No se pudo imprimir';
    setPrinterError(message);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setPrinterConnected(false);
      setPrinterLoading(false);
      setPrinterError(null);
      setIsQzReady(false);
      return undefined;
    }

    let cancelled = false;
    let retryTimer;
    let connectionAttempt = null;

    const scheduleConnect = delay => {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        connectPrinter();
      }, delay);
    };

    const connectPrinter = () => {
      if (cancelled) return Promise.resolve();
      if (connectionAttempt) return connectionAttempt;

      connectionAttempt = (async () => {
        try {
          setPrinterLoading(true);
          setPrinterError(null);

          await getQzCertificate();

          qz.security.setCertificatePromise(getQzCertificate);
          qz.security.setSignatureAlgorithm('SHA512');

          qz.security.setSignaturePromise(async (toSign) => {
            const res = await fetchWithAuth('/print/sign', {
              method: 'POST',
              body: JSON.stringify({ data: toSign }),
            });
            if (!res.ok) {
              throw new Error(`No se pudo firmar la solicitud (${res.status})`);
            }
            const { signature } = await res.json();
            if (!signature) {
              throw new Error('El servidor no devolvió una firma válida');
            }
            return signature;
          });

          await new Promise(resolve => setTimeout(resolve, 200));

          if (!qz.websocket.isActive()) {
            await qz.websocket.connect();
          }

          if (cancelled) {
            if (qz.websocket.isActive()) {
              await qz.websocket.disconnect().catch(() => {});
            }
            return;
          }
          setPrinterConnected(true);
          setIsQzReady(true);
        } catch (e) {
          if (cancelled) return;
          if (!(e instanceof Error && e.name === 'QzCertificateUnavailableError')) {
            console.error('[QZ] ❌ Error:', e);
          }
          setPrinterError(e?.message || 'No se pudo conectar con QZ Tray');
          setPrinterConnected(false);
          setIsQzReady(false);

          const retryDelay = getQzCertificateRetryDelay(e) || 5000;
          scheduleConnect(retryDelay);
        } finally {
          if (!cancelled) {
            setPrinterLoading(false);
          }
          connectionAttempt = null;
        }
      })();
      return connectionAttempt;
    };

    const handleClosed = () => {
      if (cancelled) return;
      setPrinterConnected(false);
      setIsQzReady(false);
      setPrinterError('QZ Tray se desconectó. Intentando reconectar...');
      scheduleConnect(1000);
    };

    qz.websocket.setClosedCallbacks(handleClosed);

    connectPrinter();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      qz.websocket.setClosedCallbacks([]);
      if (qz.websocket.isActive()) {
        qz.websocket.disconnect().catch(() => {});
      }
    };
  }, [enabled]);

  useEffect(() => {
    if (printerConnected && !printerLoading) {
      processQueue(true);
    }
  }, [printerConnected, printerLoading, stats.pending, processQueue]);

  const openDrawer = useCallback(async () => {
    if (!qz.websocket.isActive()) {
      throw new Error('QZ Tray no está conectado');
    }
    try {
      const printers = await qz.printers.find();
      const printer = printers.find(p => 
        p.name.toLowerCase().includes('thermal') ||
        p.name.toLowerCase().includes('receipt') ||
        p.name.toLowerCase().includes('tm') ||
        p.name.toLowerCase().includes('epson') ||
        p.name.toLowerCase().includes('pos')
      );
      if (!printer && printers.length === 0) {
        throw new Error('No se encontraron impresoras');
      }
      const targetPrinter = printer || printers[0];
      const config = qz.configs.create(targetPrinter.name);
      const data = [
        '\x1B\x40',
        '\x1B\x70\x00\x19\xFA',
        '\x1B\x64\x02',
      ];
      await qz.print(config, data);
      return true;
    } catch (err) {
      console.error('[QZ] ❌ Error abriendo cajón:', err);
      throw err;
    }
  }, []);

  return { 
    printerConnected, 
    printerLoading, 
    printerError,
    reportPrinterError,
    isQzReady,
    stats,
    openDrawer
  };
}