import { useEffect, useRef, useState } from 'react';

const CHECK_INTERVAL_MS = 60 * 1000;
const APP_BUILD_VERSION = process.env.REACT_APP_BUILD_VERSION || 'development';

export function useAppVersion() {
  const checkRef = useRef(() => {});
  const [updateReady, setUpdateReady] = useState(false);
  const [countdown, setCountdown]     = useState(5);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let updateDetected = false;
    let controller = null;
    const check = async () => {
      if (!active || inFlight || updateDetected) return;
      inFlight = true;
      controller = new AbortController();
      try {
        const response = await fetch(
          `/meta.json?_=${Date.now()}`,
          { cache: 'no-store', signal: controller.signal }
        );
        if (!response.ok) return;
        const data = await response.json();
        if (!active || data.v == null) return;

        if (String(data.v) !== APP_BUILD_VERSION) {
          updateDetected = true;
          setUpdateReady(true);
        }
      } catch {
        // Network errors are transient; the next scheduled check retries.
      } finally {
        inFlight = false;
        controller = null;
      }
    };

    checkRef.current = check;
    check();
    const interval = setInterval(check, CHECK_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkRef.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      checkRef.current = () => {};
    };
  }, []);

  // Cuenta regresiva y recarga automática
  useEffect(() => {
    if (!updateReady) return;
    if (countdown <= 0) {
      window.location.reload();
      return;
    }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [updateReady, countdown]);

  return { updateReady, countdown };
}
