// src/hooks/useBusinessNavigation.js
import { useCallback, useMemo, useState, useEffect } from 'react';
import { useSession } from '../context/SessionContext';
import { api, getOwnerBusinessHeaders } from '../config/api';

const pendingNavigationRequests = new Map();
const navigationCache = new Map();
const NAVIGATION_CACHE_TTL_MS = 60_000;

export function clearBusinessNavigationCache() {
  navigationCache.clear();
}

function getSessionUserId(user) {
  return user?.id ?? user?.userId ?? null;
}

export function usePermissionChangeRefresh(setPermissionRefreshKey) {
  useEffect(() => {
    const handlePermissionChange = () => {
      clearBusinessNavigationCache();
      setPermissionRefreshKey(value => value + 1);
    };
    window.addEventListener('permissions:changed', handlePermissionChange);
    return () => {
      window.removeEventListener('permissions:changed', handlePermissionChange);
    };
  }, [setPermissionRefreshKey]);
}

function getNavigationRequest(requestKey, businessId, isOwner) {
  if (pendingNavigationRequests.has(requestKey)) {
    return pendingNavigationRequests.get(requestKey);
  }

  const request = api.get('/business-status/navigation', {
    headers: isOwner ? getOwnerBusinessHeaders(businessId) : {}
  });
  pendingNavigationRequests.set(requestKey, request);
  request.then(() => {
    if (pendingNavigationRequests.get(requestKey) === request) {
      pendingNavigationRequests.delete(requestKey);
    }
  }, () => {
    if (pendingNavigationRequests.get(requestKey) === request) {
      pendingNavigationRequests.delete(requestKey);
    }
  });
  return request;
}

export function useBusinessNavigation({ enabled = true } = {}) {
  const {
    selectedBusiness,
    activeBranchId,
    activeEmissionPointId,
    user,
    isAuthenticated,
  } = useSession();
  const userId = getSessionUserId(user);
  const isOwner = user?.isOwner === true ||
    user?.is_owner === true ||
    [user?.roleCode, user?.role_code, user?.role, user?.userType]
      .some(role => typeof role === 'string' && role.toLowerCase() === 'owner');
  const isPlatformAdmin = user?.userType === 'admin_idon';
  const businessId = selectedBusiness?.id || user?.businessId || '';
  const [permissionRefreshKey, setPermissionRefreshKey] = useState(0);
  usePermissionChangeRefresh(setPermissionRefreshKey);
  const requestKey = JSON.stringify([
    userId,
    businessId || '',
    activeBranchId || '',
    activeEmissionPointId || '',
    user?.roleCode || user?.role || user?.userType || '',
    isOwner,
    permissionRefreshKey,
  ]);
  const cachedNavigation = navigationCache.get(requestKey);
  const [navigationState, setNavigationState] = useState(() => ({
    requestKey,
    navData: cachedNavigation?.data || null,
    navigationError: '',
    loading: !cachedNavigation,
  }));
  const hasCurrentState = navigationState.requestKey === requestKey;
  const navData = hasCurrentState
    ? navigationState.navData
    : cachedNavigation?.data || null;
  const loading = hasCurrentState
    ? navigationState.loading
    : !cachedNavigation;
  const navigationError = hasCurrentState
    ? navigationState.navigationError
    : '';

  // Cargar datos de navegación
  useEffect(() => {
    let active = true;
    if (!enabled) {
      setNavigationState({
        requestKey,
        navData: null,
        navigationError: '',
        loading: false,
      });
      return () => {
        active = false;
      };
    }

    if (
      !isAuthenticated ||
      userId === null ||
      isPlatformAdmin ||
      (isOwner && !businessId)
    ) {
      if (!isAuthenticated || userId === null) navigationCache.clear();
      setNavigationState({
        requestKey,
        navData: null,
        navigationError: '',
        loading: false,
      });
      return () => {
        active = false;
      };
    }

    const cached = navigationCache.get(requestKey);
    const cachedData = cached?.data || null;
    const cacheIsFresh = cached &&
      Date.now() - cached.fetchedAt < NAVIGATION_CACHE_TTL_MS;

    setNavigationState({
      requestKey,
      navData: cachedData,
      navigationError: '',
      loading: !cachedData,
    });
    if (cacheIsFresh) {
      return () => {
        active = false;
      };
    }

    const loadNavigation = async () => {
      try {
        const response = await getNavigationRequest(requestKey, businessId, isOwner);
        if (response.data?.ok && response.data?.data) {
          navigationCache.set(requestKey, {
            data: response.data.data,
            fetchedAt: Date.now(),
          });
          if (active) {
            setNavigationState({
              requestKey,
              navData: response.data.data,
              navigationError: '',
              loading: false,
            });
          }
        } else if (active) {
          setNavigationState({
            requestKey,
            navData: cachedData,
            navigationError: 'El servidor no devolvió la configuración de módulos de la empresa.',
            loading: false,
          });
        }
      } catch (error) {
        console.error('Error cargando navegación:', error);
        if (active) {
          setNavigationState({
            requestKey,
            navData: cachedData,
            navigationError:
              error.response?.data?.message ||
              error.response?.data?.error ||
              error.message ||
              'No se pudo cargar la configuración de módulos de la empresa.',
            loading: false,
          });
        }
      }
    };
    loadNavigation();
    return () => {
      active = false;
    };
  }, [
    requestKey,
    enabled,
    isAuthenticated,
    userId,
    businessId,
    isOwner,
    isPlatformAdmin,
  ]);

  // Verificar si tiene acceso a un módulo o página
  const getPagePermissions = useCallback((moduleCode, pageCode) => {
    const aliasPageCodes = pageCode === 'inventory.composite_products'
      ? ['inventory.composite_products', 'inventory.recipes']
      : [pageCode];
    const page = navData?.modules
      ?.find(module => module.code === moduleCode)
      ?.pages?.find(candidate => aliasPageCodes.includes(candidate.code));
    return page?.permissions || {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
    };
  }, [navData]);

  const getSpecialActions = useCallback((moduleCode, pageCode) => {
    const aliasPageCodes = pageCode === 'inventory.composite_products'
      ? ['inventory.composite_products', 'inventory.recipes']
      : [pageCode];
    const page = navData?.modules
      ?.find(module => module.code === moduleCode)
      ?.pages?.find(candidate => aliasPageCodes.includes(candidate.code));
    return Array.isArray(page?.specialActions) ? page.specialActions : [];
  }, [navData]);

  const hasAccess = useCallback((moduleCode, pageCode, action = 'read') => {
    const module = navData?.modules?.find(candidate => candidate.code === moduleCode);
    if (!module) return false;
    if (!pageCode) {
      return module.pages?.some(page => page.permissions?.canView === true) || false;
    }

    const permissions = getPagePermissions(moduleCode, pageCode);
    if (action === 'read') return permissions.canView === true;
    if (action === 'create') return permissions.canCreate === true;
    if (action === 'update') return permissions.canEdit === true;
    if (action === 'delete') return permissions.canDelete === true;
    return false;
  }, [getPagePermissions, navData]);

  const canPerformSpecialAction = useCallback((moduleCode, pageCode, actionName) => {
    const action = getSpecialActions(moduleCode, pageCode)
      .find(item => item.name === actionName);
    if (!action) return true;
    return hasAccess(moduleCode, pageCode, action.operation);
  }, [getSpecialActions, hasAccess]);

  // Obtener los módulos a los que tiene acceso
  const accessibleModules = useMemo(() => {
    if (!navData?.modules) return [];
    return navData.modules;
  }, [navData]);

  // Obtener todas las páginas accesibles
  const accessiblePages = useMemo(() => {
    if (!navData?.modules) return [];
    const pages = [];
    navData.modules.forEach(mod => {
      (mod.pages || []).forEach(page => {
        pages.push({
          ...page,
          moduleCode: mod.code,
          moduleName: mod.name,
        });
      });
    });
    return pages;
  }, [navData]);

  return {
    hasAccess,
    getPagePermissions,
    getSpecialActions,
    canPerformSpecialAction,
    accessibleModules,
    accessiblePages,
    navData,
    navigationError,
    isLoading: loading,
  };
}