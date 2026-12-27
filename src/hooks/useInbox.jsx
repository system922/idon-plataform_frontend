import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, getOwnerBusinessHeaders } from '../config/api';
import { useSession } from '../context/SessionContext';
import { subscribeToSocketEvent } from '../services/socketManager';

const InboxContext = createContext(null);

function responseBody(response) {
  return response?.data || {};
}

function isOwnerIdentity(user) {
  return user?.isOwner === true ||
    user?.is_owner === true ||
    [user?.roleCode, user?.role, user?.userType]
      .some(role => typeof role === 'string' && role.toLowerCase() === 'owner');
}

function sortInboxRows(rows, unreadFirst = false) {
  return [...rows].sort((a, b) => {
    if (unreadFirst && Boolean(a.isRead) !== Boolean(b.isRead)) {
      return a.isRead ? 1 : -1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function encodeCursor(value) {
  return window.btoa(JSON.stringify(value))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function decodeCursor(value) {
  if (!value) return {};
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const parsed = JSON.parse(window.atob(base64));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

export function InboxProvider({
  children,
  businessId: businessIdOverride = null,
  capabilityEnabled = true,
  capabilityLoading = false,
}) {
  const {
    user,
    selectedBusiness,
    isAuthenticated,
  } = useSession();
  const [previewItems, setPreviewItems] = useState([]);
  const [previewScopeKey, setPreviewScopeKey] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');
  const [featureAccess, setFeatureAccess] = useState({
    scopeKey: null,
    enabled: false,
    businessIds: [],
    access: null,
    loading: true,
  });
  const previewCategoryRef = useRef(null);
  const previewRequestId = useRef(0);
  const previewInFlightRef = useRef(null);
  const previewFailureCountRef = useRef(0);
  const previewRetryAtRef = useRef(0);
  const businessId = businessIdOverride || selectedBusiness?.id
    ? String(businessIdOverride || selectedBusiness.id)
    : null;
  const userId = user?.id || user?.userId ? String(user.id || user.userId) : null;
  const ownerIdentity = isOwnerIdentity(user);
  const isConsolidatedOwner = !businessId && ownerIdentity;
  const userRoleScope = user?.roleCode || user?.role || user?.userType || '';
  const accessIdentityScope = `${userId || ''}:${ownerIdentity}:${userRoleScope}`;
  const featureScopeKey = businessId
    ? `business:${businessId}:${accessIdentityScope}`
    : `no-business:${accessIdentityScope}`;
  const featureEnabled = featureAccess.scopeKey === featureScopeKey &&
    featureAccess.enabled;
  const featureAccessLoading = featureAccess.scopeKey !== featureScopeKey ||
    featureAccess.loading;
  const inboxBusinesses = useMemo(() => {
    if (!featureEnabled) return [];
    const authorizedBusinessIds = new Set(featureAccess.businessIds || []);
    const candidates = businessId ? [{ id: businessId }] : [];
    return candidates.filter(business =>
      authorizedBusinessIds.has(String(business.id))
    );
  }, [businessId, featureAccess.businessIds, featureEnabled]);
  const requestConfigForBusiness = useCallback(targetBusiness => ({
    ...(ownerIdentity
      ? { headers: getOwnerBusinessHeaders(targetBusiness.id) }
      : {}),
    params: { businessId: String(targetBusiness.id) },
    suppressPermissionDeniedToast: true,
  }), [ownerIdentity]);
  const resolveTargetBusiness = useCallback(targetBusinessId => {
    const target = inboxBusinesses.find(
      business => String(business.id) === String(targetBusinessId)
    );
    if (target) return target;
    return targetBusinessId && (
      ownerIdentity ||
      String(targetBusinessId) === String(businessId)
    )
      ? { id: String(targetBusinessId) }
      : null;
  }, [businessId, inboxBusinesses, ownerIdentity]);
  const businessScopeId = businessId || '';
  const enabled = featureEnabled && inboxBusinesses.length > 0 && isAuthenticated;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setFeatureAccess({
      scopeKey: featureScopeKey,
      enabled: false,
      businessIds: [],
      access: null,
      loading: true,
    });
    previewInFlightRef.current?.controller.abort();
    previewInFlightRef.current = null;
    previewRequestId.current += 1;
    setPreviewItems([]);
    setPreviewScopeKey(null);
    setUnreadCount(0);
    setError('');

    if (capabilityLoading) {
      return () => {
        active = false;
        controller.abort();
      };
    }

    if (!capabilityEnabled) {
      setFeatureAccess({
        scopeKey: featureScopeKey,
        enabled: false,
        businessIds: [],
        access: null,
        loading: false,
      });
      return () => {
        active = false;
        controller.abort();
      };
    }

    if (!isAuthenticated) {
      setFeatureAccess({
        scopeKey: featureScopeKey,
        enabled: false,
        businessIds: [],
        access: null,
        loading: false,
      });
      return () => {
        active = false;
        controller.abort();
      };
    }

    const candidateBusinesses = businessId ? [{ id: businessId }] : [];
    if (!candidateBusinesses.length) {
      setFeatureAccess({
        scopeKey: featureScopeKey,
        enabled: false,
        businessIds: [],
        access: null,
        loading: false,
      });
      return () => {
        active = false;
        controller.abort();
      };
    }

    const canViewInboxForBusiness = async targetBusiness => {
      const response = await api.get('/inbox/access', {
        ...requestConfigForBusiness(targetBusiness),
        signal: controller.signal,
      });
      const access = response.data?.data || response.data;
      return access;
    };

    const resolveAccess = async () => {
      try {
        const accessResults = await Promise.all(candidateBusinesses.map(
          async targetBusiness => {
            try {
              const access = await canViewInboxForBusiness(targetBusiness);
              return {
                id: String(targetBusiness.id),
                access,
                canView: access.canView === true,
              };
            } catch {
              return { id: String(targetBusiness.id), access: null, canView: false };
            }
          }
        ));
        const authorizedBusinessIds = accessResults
          .filter(result => result.canView)
          .map(result => result.id);
        if (active) {
          setFeatureAccess({
            scopeKey: featureScopeKey,
            enabled: authorizedBusinessIds.length > 0,
            businessIds: authorizedBusinessIds,
            access: accessResults.find(result => result.canView)?.access || null,
            loading: false,
          });
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setFeatureAccess({
            scopeKey: featureScopeKey,
            enabled: false,
            businessIds: [],
            access: null,
            loading: false,
          });
        }
      }
    };

    resolveAccess();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    businessId,
    userId,
    isAuthenticated,
    userRoleScope,
    featureScopeKey,
    requestConfigForBusiness,
    capabilityEnabled,
    capabilityLoading,
  ]);

  const refreshPreview = useCallback((category = null) => {
    const nextCategory = category || null;
    const categoryChanged = previewCategoryRef.current !== nextCategory;
    if (categoryChanged && previewInFlightRef.current) {
      previewInFlightRef.current.controller.abort();
      previewInFlightRef.current = null;
      previewRequestId.current += 1;
    }
    if (categoryChanged) {
      previewFailureCountRef.current = 0;
      previewRetryAtRef.current = 0;
    }
    previewCategoryRef.current = nextCategory;
    if (!enabled) {
      setPreviewItems([]);
      setPreviewScopeKey(null);
      setUnreadCount(0);
      return Promise.resolve();
    }
    if (Date.now() < previewRetryAtRef.current) return Promise.resolve();
    if (previewInFlightRef.current?.category === nextCategory) {
      return previewInFlightRef.current.promise;
    }

    const requestId = ++previewRequestId.current;
    const controller = new AbortController();
    const promise = (async () => {
      try {
        const responses = await Promise.all(inboxBusinesses.map(async targetBusiness => {
          const { data } = await api.get('/inbox', {
            ...requestConfigForBusiness(targetBusiness),
            params: {
              businessId: String(targetBusiness.id),
              limit: 5,
              ...(nextCategory ? { category: nextCategory } : {}),
            },
            signal: controller.signal,
          });
          return {
            businessId: String(targetBusiness.id),
            data,
          };
        }));
        if (requestId !== previewRequestId.current) return;
        const items = responses.flatMap(({ businessId: targetId, data }) =>
          (Array.isArray(data?.data) ? data.data : []).map(item => ({
            ...item,
            businessId: targetId,
          }))
        );
        setPreviewItems(sortInboxRows(items, true).slice(0, 5));
        setPreviewScopeKey(featureScopeKey);
        setUnreadCount(responses.reduce(
          (total, response) => total + Number(response.data?.unreadCount || 0),
          0
        ));
        previewFailureCountRef.current = 0;
        previewRetryAtRef.current = 0;
        setError('');
      } catch (requestError) {
        if (requestId !== previewRequestId.current || controller.signal.aborted) return;
        if (requestError.response?.status === 403) {
          setError('');
          setFeatureAccess(current => current.scopeKey === featureScopeKey
            ? { ...current, enabled: false, businessIds: [] }
            : current);
          setPreviewScopeKey(null);
          return;
        }
        previewFailureCountRef.current = Math.min(
          previewFailureCountRef.current + 1,
          4
        );
        const retryDelay = Math.min(
          5 * 60 * 1000,
          60 * 1000 * (2 ** (previewFailureCountRef.current - 1))
        );
        previewRetryAtRef.current = Date.now() + retryDelay;
        setPreviewScopeKey(featureScopeKey);
        const message = requestError.response?.data?.message ||
          requestError.message ||
          'No se pudieron cargar las notificaciones';
        setError(current => current === message ? current : message);
      } finally {
        if (previewInFlightRef.current?.requestId === requestId) {
          previewInFlightRef.current = null;
        }
      }
    })();
    previewInFlightRef.current = {
      requestId,
      category: nextCategory,
      controller,
      promise,
    };
    return promise;
  }, [enabled, featureScopeKey, inboxBusinesses, requestConfigForBusiness]);

  const fetchInbox = useCallback(async (params, targetBusinessId) => {
    const requestBusinesses = targetBusinessId
      ? [resolveTargetBusiness(targetBusinessId)].filter(Boolean)
      : inboxBusinesses;
    if (!requestBusinesses.length) {
      return { data: [], unreadCount: 0, nextCursor: null };
    }
    if (requestBusinesses.length === 1) {
      const targetBusiness = requestBusinesses[0];
      const response = await api.get('/inbox', {
        ...requestConfigForBusiness(targetBusiness),
        params: { ...params, businessId: String(targetBusiness.id) },
      });
      const body = responseBody(response);
      return {
        ...body,
        data: (Array.isArray(body.data) ? body.data : []).map(item => ({
          ...item,
          businessId: String(targetBusiness.id),
        })),
      };
    }
    if (!isConsolidatedOwner) {
      return { data: [], unreadCount: 0, nextCursor: null };
    }

    const limit = Math.min(50, Math.max(1, Number(params?.limit) || 20));
    const cursors = decodeCursor(params?.cursor);
    const filters = Object.fromEntries(
      Object.entries(params || {}).filter(([key]) => key !== 'cursor')
    );
    const responses = await Promise.all(requestBusinesses.map(async targetBusiness => {
      const targetId = String(targetBusiness.id);
      const cursor = cursors[targetId];
      if (cursor === null) return { targetId, data: [], nextCursor: null, unreadCount: 0 };
      const response = await api.get('/inbox', {
        ...requestConfigForBusiness(targetBusiness),
        params: {
          ...filters,
          businessId: targetId,
          limit: 50,
          ...(cursor ? { cursor } : {}),
        },
      });
      const body = responseBody(response);
      return {
        targetId,
        data: (Array.isArray(body.data) ? body.data : []).map(item => ({
          ...item,
          businessId: targetId,
        })),
        nextCursor: body.nextCursor || null,
        unreadCount: Number(body.unreadCount || 0),
      };
    }));

    const merged = sortInboxRows(responses.flatMap(response => response.data));
    const page = merged.slice(0, limit);
    const nextCursors = {};
    for (const response of responses) {
      const consumed = page.filter(item => item.businessId === response.targetId);
      if (!consumed.length) {
        if (response.data.length) {
          nextCursors[response.targetId] = cursors[response.targetId] || '';
        } else {
          nextCursors[response.targetId] = null;
        }
        continue;
      }
      const last = consumed[consumed.length - 1];
      nextCursors[response.targetId] = consumed.length === response.data.length &&
          !response.nextCursor
        ? null
        : encodeCursor({
          createdAt: new Date(last.createdAt).toISOString(),
          id: last.id,
          source: last.source,
        });
    }
    const hasMore = Object.values(nextCursors).some(cursor => cursor !== null);
    return {
      data: page,
      unreadCount: responses.reduce((total, response) => total + response.unreadCount, 0),
      nextCursor: hasMore ? encodeCursor(nextCursors) : null,
    };
  }, [
    inboxBusinesses,
    isConsolidatedOwner,
    requestConfigForBusiness,
    resolveTargetBusiness,
  ]);

  const fetchDetail = useCallback(async (source, id, targetBusinessId) => {
    const targetBusiness = resolveTargetBusiness(targetBusinessId || businessId);
    if (!targetBusiness) throw new Error('El negocio de la notificación ya no está habilitado');
    const response = await api.get(
      `/inbox/${encodeURIComponent(source)}/${encodeURIComponent(id)}`,
      requestConfigForBusiness(targetBusiness)
    );
    return responseBody(response).data;
  }, [businessId, requestConfigForBusiness, resolveTargetBusiness]);

  const fetchAccess = useCallback(async targetBusinessId => {
    const targetBusiness = resolveTargetBusiness(targetBusinessId || businessId);
    if (!targetBusiness) {
      throw new Error('Selecciona un negocio habilitado para consultar la configuración');
    }
    const response = await api.get(
      '/inbox/access',
      requestConfigForBusiness(targetBusiness)
    );
    return responseBody(response).data;
  }, [businessId, requestConfigForBusiness, resolveTargetBusiness]);

  const markAsRead = useCallback(async notification => {
    const targetBusiness = resolveTargetBusiness(notification.businessId || businessId);
    if (!targetBusiness) throw new Error('El negocio de la notificación ya no está habilitado');
    const response = await api.patch(
      `/inbox/${encodeURIComponent(notification.source)}/${encodeURIComponent(notification.id)}/read`,
      {},
      requestConfigForBusiness(targetBusiness)
    );
    const data = responseBody(response);
    setPreviewItems(items => items.map(item =>
      item.businessId === notification.businessId &&
      item.source === notification.source &&
      item.id === notification.id
        ? { ...item, isRead: true, readAt: new Date().toISOString() }
        : item
    ));
    await refreshPreview(previewCategoryRef.current);
    window.dispatchEvent(new CustomEvent('idon:inbox-updated'));
    return data;
  }, [
    businessId,
    refreshPreview,
    requestConfigForBusiness,
    resolveTargetBusiness,
  ]);

  const markAllAsRead = useCallback(async targetBusinessId => {
    const targetBusinesses = targetBusinessId
      ? [resolveTargetBusiness(targetBusinessId)].filter(Boolean)
      : inboxBusinesses;
    const results = await Promise.all(targetBusinesses.map(async targetBusiness => {
      const response = await api.patch(
        '/inbox/read-all',
        {},
        requestConfigForBusiness(targetBusiness)
      );
      return responseBody(response);
    }));
    setPreviewItems(items => items.map(item => ({
      ...item,
      isRead: true,
      readAt: item.readAt || new Date().toISOString(),
    })));
    await refreshPreview(previewCategoryRef.current);
    window.dispatchEvent(new CustomEvent('idon:inbox-updated'));
    return { unreadCount: results.reduce((total, result) => total + Number(result.unreadCount || 0), 0) };
  }, [
    inboxBusinesses,
    refreshPreview,
    requestConfigForBusiness,
    resolveTargetBusiness,
  ]);

  const loadPreferences = useCallback(async targetBusinessId => {
    const targetBusinesses = targetBusinessId
      ? [resolveTargetBusiness(targetBusinessId)].filter(Boolean)
      : inboxBusinesses;
    const responses = await Promise.all(targetBusinesses.map(async targetBusiness => {
      const response = await api.get(
        '/inbox/preferences',
        requestConfigForBusiness(targetBusiness)
      );
      return {
        businessId: String(targetBusiness.id),
        preferences: Array.isArray(response.data?.data) ? response.data.data : [],
      };
    }));
    return responses.flatMap(response => response.preferences.map(preference => ({
      ...preference,
      businessId: response.businessId,
    })));
  }, [inboxBusinesses, requestConfigForBusiness, resolveTargetBusiness]);

  const savePreference = useCallback(async preference => {
    const targets = preference.businessId
      ? [resolveTargetBusiness(preference.businessId)].filter(Boolean)
      : inboxBusinesses;
    const preferencePayload = Object.fromEntries(
      Object.entries(preference).filter(([key]) => key !== 'businessId')
    );
    const responses = await Promise.all(targets.map(async targetBusiness => {
      const response = await api.patch(
        '/inbox/preferences',
        preferencePayload,
        {
          ...requestConfigForBusiness(targetBusiness),
          suppressPermissionDeniedToast: true,
        }
      );
      return response.data?.data;
    }));
    refreshPreview(previewCategoryRef.current);
    window.dispatchEvent(new CustomEvent('idon:inbox-updated'));
    return responses;
  }, [
    inboxBusinesses,
    refreshPreview,
    requestConfigForBusiness,
    resolveTargetBusiness,
  ]);

  const refreshPreviewRef = useRef(refreshPreview);
  refreshPreviewRef.current = refreshPreview;
  const inboxContextRef = useRef(null);
  inboxContextRef.current = { inboxBusinesses };

  useEffect(() => {
    previewFailureCountRef.current = 0;
    previewRetryAtRef.current = 0;
    if (!enabled || !businessScopeId || !userId) {
      previewRequestId.current += 1;
      previewInFlightRef.current?.controller.abort();
      previewInFlightRef.current = null;
      setPreviewItems([]);
      setPreviewScopeKey(null);
      setUnreadCount(0);
      return undefined;
    }

    previewRequestId.current += 1;
    previewInFlightRef.current?.controller.abort();
    previewInFlightRef.current = null;
    setPreviewItems([]);
    setPreviewScopeKey(null);
    setUnreadCount(0);
    refreshPreviewRef.current();
    const intervalId = window.setInterval(
      () => refreshPreviewRef.current(previewCategoryRef.current),
      60000
    );
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshPreviewRef.current(previewCategoryRef.current);
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    const { inboxBusinesses: currentBusinesses } = inboxContextRef.current || {};
    const unsubscribes = (currentBusinesses || []).map(targetBusiness => subscribeToSocketEvent(
      'inbox:notification',
      () => {
        refreshPreviewRef.current(previewCategoryRef.current);
        window.dispatchEvent(new CustomEvent('idon:inbox-updated'));
      },
      {
        businessId: String(targetBusiness.id),
      }
    ));

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      unsubscribes.forEach(unsubscribe => unsubscribe());
      previewRequestId.current += 1;
      previewInFlightRef.current?.controller.abort();
      previewInFlightRef.current = null;
    };
  }, [enabled, businessScopeId, userId]);

  const value = useMemo(() => ({
    businessId,
    previewItems: featureEnabled && previewScopeKey === featureScopeKey
      ? previewItems
      : [],
    unreadCount: featureEnabled && previewScopeKey === featureScopeKey
      ? unreadCount
      : 0,
    error: featureEnabled && previewScopeKey === featureScopeKey ? error : '',
    canView: featureEnabled,
    enabled: featureEnabled,
    access: featureAccess.scopeKey === featureScopeKey
      ? {
        ...(featureAccess.access || {}),
        canView: featureEnabled,
        loading: featureAccessLoading,
      }
      : { canView: false, canConfigure: false, channels: {}, canEdit: {}, loading: true },
    featureAccessLoading,
    refreshPreview,
    fetchInbox,
    fetchDetail,
    fetchAccess,
    markAsRead,
    markAllAsRead,
    loadPreferences,
    savePreference,
  }), [
    previewItems,
    previewScopeKey,
    unreadCount,
    error,
    featureAccess,
    featureAccessLoading,
    featureEnabled,
    businessId,
    featureScopeKey,
    refreshPreview,
    fetchInbox,
    fetchDetail,
    fetchAccess,
    markAsRead,
    markAllAsRead,
    loadPreferences,
    savePreference,
  ]);

  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}

export function useInbox(targetBusinessId = null) {
  const context = useContext(InboxContext);
  if (!context) throw new Error('useInbox debe usarse dentro de InboxProvider');
  if (!targetBusinessId || String(context.businessId || '') === String(targetBusinessId)) {
    return context;
  }
  return {
    ...context,
    previewItems: [],
    unreadCount: 0,
    enabled: false,
    canView: false,
  };
}

export function useInboxAccess(targetBusinessId = null) {
  const inboxContext = useContext(InboxContext);
  const { user, selectedBusiness } = useSession();
  const businessId = targetBusinessId || selectedBusiness?.id || null;
  const userId = user?.id || user?.userId || null;
  const userRoleScope = user?.roleCode || user?.role || user?.userType || '';
  const ownerIdentity = isOwnerIdentity(user);
  const accessScopeKey = businessId
    ? `${String(businessId)}:${String(userId || '')}:${ownerIdentity}:${userRoleScope}`
    : `no-business:${String(userId || '')}:${ownerIdentity}:${userRoleScope}`;
  const providerAccess = inboxContext?.businessId &&
      String(inboxContext.businessId) === String(businessId || '')
    ? inboxContext.access
    : null;
  const [state, setState] = useState({
    scopeKey: null,
    canView: false,
    canConfigure: false,
    channels: {},
    canEdit: {},
    loading: true,
  });

  useEffect(() => {
    let active = true;
    if (providerAccess) {
      setState({
        scopeKey: accessScopeKey,
        businessId: String(businessId),
        canView: providerAccess.canView === true,
        canConfigure: providerAccess.canConfigure === true,
        channels: providerAccess.channels || {},
        canEdit: providerAccess.canEdit || {},
        loading: providerAccess.loading === true,
      });
      return () => { active = false; };
    }
    if (!businessId) {
      setState({
        scopeKey: accessScopeKey,
        canView: false,
        canConfigure: false,
        channels: {},
        canEdit: {},
        loading: false,
      });
      return () => { active = false; };
    }

    setState({
      scopeKey: accessScopeKey,
      businessId: String(businessId),
      canView: false,
      canConfigure: false,
      channels: {},
      canEdit: {},
      loading: true,
    });
    api.get('/inbox/access', {
      ...(ownerIdentity
        ? { headers: getOwnerBusinessHeaders(businessId) }
        : {}),
      params: { businessId: String(businessId) },
      suppressPermissionDeniedToast: true,
    }).then(response => {
      if (!active) return;
      const body = responseBody(response);
      const access = body.data || body;
      setState({
        scopeKey: accessScopeKey,
        businessId: String(businessId),
        canView: access.canView === true,
        canConfigure: access.canConfigure === true,
        channels: access.channels || {},
        canEdit: access.canEdit || {},
        loading: false,
      });
    }).catch(() => {
      if (!active) return;
      setState({
        scopeKey: accessScopeKey,
        businessId: String(businessId),
        canView: false,
        canConfigure: false,
        channels: {},
        canEdit: {},
        loading: false,
      });
    });

    return () => { active = false; };
  }, [accessScopeKey, businessId, ownerIdentity, providerAccess]);

  const isCurrentBusiness = state.scopeKey === accessScopeKey;
  return {
    ...state,
    enabled: isCurrentBusiness && state.canView,
    canView: isCurrentBusiness && state.canView,
    loading: !isCurrentBusiness || state.loading,
  };
}
