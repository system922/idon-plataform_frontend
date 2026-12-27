import { useEffect, useRef } from 'react';
import { useSession } from '../context/SessionContext';
import {
  consumeRealtimeEvent,
  registerRealtimeInvalidation
} from '../services/realtimeInvalidation';
import { expandRealtimeEntities } from '../config/realtimeCatalog';
import { subscribeToSocketEvent } from '../services/socketManager';

/**
 * Connects to the business Socket.IO room and calls onRefresh()
 * whenever any of the watched entities change in the DB.
 *
 * @param {string|string[]} entities  - entity name(s) to watch, e.g. 'products' or ['products','categories']
 * @param {() => void}      onRefresh - callback to re-fetch data
 */
export function useRealtimeSync(entities, onRefresh) {
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => { onRefreshRef.current = onRefresh; }, [onRefresh]);

  const watchKey = Array.isArray(entities) ? entities.join(',') : entities;
  const {
    user,
    selectedBusiness,
    activeBranchId,
    activeEmissionPointId,
  } = useSession();
  const businessId = selectedBusiness?.id || user?.businessId;

  useEffect(() => {
    if (!businessId) return;

    const watched = expandRealtimeEntities(watchKey.split(',').map(value => value.trim()).filter(Boolean));
    const refresh = () => onRefreshRef.current();
    const unregister = watched.map(entity =>
      registerRealtimeInvalidation(entity, refresh)
    );

    const unsubscribe = subscribeToSocketEvent(
      'data_changed',
      event => {
        if (!consumeRealtimeEvent(event)) return;
      },
      {
        businessId,
        branchId: activeBranchId,
        emissionPointId: activeEmissionPointId,
      }
    );

    return () => {
      unregister.forEach(cleanup => cleanup());
      unsubscribe();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchKey, businessId, activeBranchId, activeEmissionPointId]);
}
