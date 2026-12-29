import { useEffect, useRef, useState } from 'react';

const CHECK_INTERVAL_MS = 60 * 1000;
const APP_BUILD_VERSION = process.env.REACT_APP_BUILD_VERSION || 'development';
const IS_PRODUCTION_BUILD = process.env.NODE_ENV === 'production';

export function useAppVersion() {
  const checkRef = useRef(() => {});
  const [updateReady, setUpdateReady] = useState(false);
  const [countdown, setCountdown]     = useState(5);

  useEffect(() => {
    if (!IS_PRODUCTION_BUILD || APP_BUILD_VERSION === 'development') {
      setUpdateReady(false);
      return undefined;
    }

    let active = true;
    let inFlight = false;
    let updateDetected = false;
    let controller = null;
    let mismatchChecks = 0;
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

        if (
          typeof data.v === 'string' &&
          data.v.length > 0 &&
          String(data.v) !== 'development' &&
          String(data.v) !== APP_BUILD_VERSION
        ) {
          mismatchChecks += 1;
          if (mismatchChecks >= 2) {
            updateDetected = true;
            setUpdateReady(true);
          }
        } else {
          mismatchChecks = 0;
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

  return { updateReady, countdown };
}
