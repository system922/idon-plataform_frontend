// ========== src/context/SessionContext.jsx ==========
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { 
  api, 
  setAuthToken,
  removeAuthToken, 
  setBusinessContext,
  getApiErrorMessage,
  refreshSession,
  getRefreshToken,
  getCurrentToken,
} from '../config/api';
import LoadingOverlay from '../components/General/LoadingOverlay';


const SessionContext = createContext(null);

export const useSession = () => {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within SessionProvider');
  }
  return context;
};

export const SessionProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [businesses, setBusinesses] = useState([]);
  const [requiresBusinessSelection, setRequiresBusinessSelection] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [branches, setBranches] = useState(() => {
    try {
      const storedBranches = JSON.parse(sessionStorage.getItem('activeBranches') || '[]');
      return Array.isArray(storedBranches) ? storedBranches : [];
    } catch {
      return [];
    }
  });
  const [activeBranchId, setActiveBranchId] = useState(() => {
    try {
      return sessionStorage.getItem('activeBranchId');
    } catch {
      return null;
    }
  });
  const [emissionPoints, setEmissionPoints] = useState([]);
  const [activeEmissionPointId, setActiveEmissionPointId] = useState(() => {
    try {
      return sessionStorage.getItem('activeEmissionPointId');
    } catch {
      return null;
    }
  });
  const [activeCashSession, setActiveCashSession] = useState(null);
  const [requiresEmissionPointSelection, setRequiresEmissionPointSelection] = useState(false);
  const [requiresBranchSelection, setRequiresBranchSelection] = useState(() => {
    try {
      const storedBranches = JSON.parse(sessionStorage.getItem('activeBranches') || '[]');
      return Array.isArray(storedBranches) &&
        storedBranches.length > 1 &&
        !sessionStorage.getItem('activeBranchId');
    } catch {
      return false;
    }
  });

  const [logoutLoading, setLogoutLoading] = useState(false);


  const refreshTimeoutRef = useRef(null);
  const logoutInProgressRef = useRef(false);
  const sessionLoadPromiseRef = useRef(null);

  const updateSelectedBusiness = useCallback((business, businessBranches) => {
    const currentBusinessId = selectedBusiness?.id == null
      ? null
      : String(selectedBusiness.id);
    const nextBusinessId = business?.id == null
      ? null
      : String(business.id);
    const currentSchemaName = selectedBusiness?.schemaName ||
      selectedBusiness?.schema_name || null;
    const nextSchemaName = business?.schemaName ||
      business?.schema_name || null;
    const contextChanged = currentBusinessId !== nextBusinessId ||
      currentSchemaName !== nextSchemaName;

    if (contextChanged) {
      setBranches([]);
      setActiveBranchId(null);
      setEmissionPoints([]);
      setActiveEmissionPointId(null);
      setActiveCashSession(null);
      setRequiresBranchSelection(false);
      setRequiresEmissionPointSelection(false);
      sessionStorage.removeItem('activeBranchId');
      sessionStorage.removeItem('activeBranches');
      sessionStorage.removeItem('activeEmissionPointId');
    }

    if (Array.isArray(businessBranches)) {
      setBranches(businessBranches);
      setActiveBranchId(null);
      sessionStorage.setItem('activeBranches', JSON.stringify(businessBranches));
      sessionStorage.removeItem('activeBranchId');
    }

    setSelectedBusiness(business);
    setBusinessContext(nextBusinessId, nextSchemaName);
    setUser(current => {
      const isOwner = current?.isOwner === true ||
        current?.is_owner === true ||
        [current?.userType, current?.roleCode, current?.role]
          .some(role => typeof role === 'string' && role.toLowerCase() === 'owner');
      return isOwner
        ? { ...current, businessId: nextBusinessId, schemaName: nextSchemaName }
        : current;
    });
  }, [
    selectedBusiness?.id,
    selectedBusiness?.schemaName,
    selectedBusiness?.schema_name
  ]);

  const setCashContext = useCallback((cashSession) => {
    setActiveCashSession(cashSession || null);
    if (!cashSession) return;

    const branchId = String(cashSession.branch_id ?? cashSession.branchId ?? '');
    const emissionPointId = String(
      cashSession.emission_point_id ?? cashSession.emissionPointId ?? ''
    );
    if (!/^\d+$/.test(branchId) || !/^\d+$/.test(emissionPointId)) return;

    setActiveBranchId(branchId);
    setActiveEmissionPointId(emissionPointId);
    sessionStorage.setItem('activeBranchId', branchId);
    sessionStorage.setItem('activeEmissionPointId', emissionPointId);
    setUser(current => {
      if (!current ||
          String(current.branchId) === branchId &&
          String(current.emissionPointId) === emissionPointId) {
        return current;
      }
      return { ...current, branchId, emissionPointId };
    });
  }, []);

  // ─── Limpiar sesión ──────────────────────────────────────────────────
  const clearSession = useCallback(() => {
    setUser(null);
    setBusinesses([]);
    setSelectedBusiness(null);
    setBranches([]);
    setActiveBranchId(null);
    setEmissionPoints([]);
    setActiveEmissionPointId(null);
    setActiveCashSession(null);
    setRequiresEmissionPointSelection(false);
    setRequiresBranchSelection(false);
    setRequiresBusinessSelection(false);
    setIsAuthenticated(false);
    removeAuthToken();
    setBusinessContext(null, null);
    
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = null;
    }
    
    sessionStorage.removeItem('business_id');
    sessionStorage.removeItem('schema_name');
    sessionStorage.removeItem('activeBranchId');
    sessionStorage.removeItem('activeBranches');
    sessionStorage.removeItem('activeEmissionPointId');
    sessionStorage.removeItem('lastRoute');
  }, []);

  // ─── Función auxiliar para cargar negocios ──────────────────────────
  const loadBusinesses = useCallback(async (userData, knownBusinesses) => {
    if (userData?.userType === 'admin_idon') {
      setBusinesses([]);
      setBusinessContext(null, null);
      setRequiresBusinessSelection(false);
      setSelectedBusiness(null);
      return;
    }

    // Si el usuario ya tiene un businessId, usarlo directamente
    if (userData?.businessId) {
      const businessFromSession = userData.business || {};
      const schemaName = userData.schemaName ||
        businessFromSession.schemaName ||
        businessFromSession.schema_name ||
        null;
      const biz = { 
        ...businessFromSession,
        ...(businesses.find(business => String(business.id) === String(userData.businessId)) || {}),
        id: userData.businessId, 
        schemaName: schemaName 
      };
      setSelectedBusiness(biz);
      setBusinessContext(userData.businessId, schemaName);
      setRequiresBusinessSelection(false);
      return;
    }

    // SOLO si NO tiene businessId, intentar cargar la lista
    const isOwner = userData?.isOwner === true ||
      userData?.is_owner === true ||
      [userData?.roleCode, userData?.role, userData?.userType]
        .some(role => typeof role === 'string' && role.toLowerCase() === 'owner');
    setBusinessContext(null, null);
    setSelectedBusiness(null);
    setBranches([]);
    setActiveBranchId(null);
    setEmissionPoints([]);
    setActiveEmissionPointId(null);
    setRequiresBranchSelection(false);
    setRequiresEmissionPointSelection(false);
    sessionStorage.removeItem('activeBranchId');
    sessionStorage.removeItem('activeBranches');
    sessionStorage.removeItem('activeEmissionPointId');

    try {
      let bizList = knownBusinesses;
      if (!Array.isArray(bizList)) {
        const bizResponse = await api.get('/auth/businesses');
        if (!bizResponse.data?.ok || !Array.isArray(bizResponse.data?.data)) {
          throw new Error('El servidor devolvió una lista de empresas inválida');
        }
        bizList = bizResponse.data.data;
      }

      setBusinesses(bizList);
      const hasMultiple = bizList.length > 1;
      setRequiresBusinessSelection(hasMultiple);
      if (bizList.length === 1 && !isOwner) {
        const singleBiz = bizList[0];
        const selectionResponse = await api.post('/auth/select-business', {
          businessId: singleBiz.id,
        });
        const selection = selectionResponse.data?.data;
        const selectedUser = selection?.user;
        if (!selectionResponse.data?.success || !selectedUser?.businessId) {
          throw new Error('No se pudo seleccionar el negocio disponible');
        }
        const biz = {
          ...singleBiz,
          ...selectedUser.business,
          id: selectedUser.businessId,
          schemaName: selectedUser.schemaName || singleBiz.schemaName ||
            singleBiz.schema_name,
        };
        setSelectedBusiness(biz);
        setBusinessContext(biz.id, biz.schemaName);
        const selectedBranches = Array.isArray(selection.branches)
          ? selection.branches
          : [];
        setBranches(selectedBranches);
        sessionStorage.setItem('activeBranches', JSON.stringify(selectedBranches));
        if (selectedBranches.length === 1) {
          const branchResponse = await api.post('/auth/select-branch', {
            branchId: selectedBranches[0].id,
          });
          const branch = branchResponse.data?.data?.branch;
          if (!branchResponse.data?.success || !branch?.id) {
            throw new Error('No se pudo seleccionar la sucursal disponible');
          }

          const branchId = String(branch.id);
          const availableEmissionPoints = Array.isArray(branch.emissionPoints)
            ? branch.emissionPoints.filter(point => point.available !== false)
            : [];
          setActiveBranchId(branchId);
          setActiveCashSession(null);
          sessionStorage.setItem('activeBranchId', branchId);
          setEmissionPoints(availableEmissionPoints);
          setUser(current => current
            ? { ...current, branchId }
            : current);
          setRequiresBranchSelection(false);
          setActiveEmissionPointId(null);
          sessionStorage.removeItem('activeEmissionPointId');
          setRequiresEmissionPointSelection(false);
        } else {
          setRequiresBranchSelection(selectedBranches.length > 1);
        }
      }
    } catch (error) {
      console.error('Error cargando empresas del usuario:', error);
      setBusinesses([]);
      setRequiresBusinessSelection(false);
    }
  }, []);

  // ─── Schedule refresh ──────────────────────────────────────────────────
  const scheduleTokenRefresh = useCallback(() => {
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
    }

    refreshTimeoutRef.current = setTimeout(async () => {
      await refreshToken();
    }, 15 * 60 * 1000);
  }, []);

  // ─── Refresh token ──────────────────────────────────────────────────────
  const refreshToken = useCallback(async () => {
    try {
      await refreshSession();
      scheduleTokenRefresh();
      return true;
    } catch (error) {
      const code = error.response?.data?.code;
      if (
        error.response?.status === 401 ||
        code === 'BUSINESS_USER_INACTIVE' ||
        code === 'INVALID_REFRESH_TOKEN' ||
        code === 'REFRESH_TOKEN_REVOKED'
      ) {
        clearSession();
        return false;
      }
      scheduleTokenRefresh();
      return false;
    }
  }, [clearSession, scheduleTokenRefresh]);

  // ─── Cargar sesión ──────────────────────────────────────────────
  const loadSession = useCallback(() => {
    if (sessionLoadPromiseRef.current) return sessionLoadPromiseRef.current;

    let loadPromise;
    loadPromise = (async () => {
      setLoading(true);
      setBusinessContext(null, null);
      setSelectedBusiness(null);

      if (!getCurrentToken() && !getRefreshToken()) {
        setLoading(false);
        setIsAuthenticated(false);
        setUser(null);
        return false;
      }

      try {
        const userResponse = await api.get('/auth/me');
        if (!userResponse.data?.ok || !userResponse.data?.data) {
          throw new Error('No se pudo cargar el contexto de sesión');
        }

        const userData = userResponse.data.data;
        const userRole = userData.roleCode ||
          userData.role ||
          userData.role_name ||
          userData.roleName ||
          userData.userType ||
          'user';
        const ownerFlag = userData.isOwner ??
          userData.is_owner ??
          userData.business?.isOwner ??
          userData.business?.is_owner;
        const isOwner = ownerFlag === true ||
          (ownerFlag !== false && String(userRole).toLowerCase() === 'owner');
        const userType = userData.userType === 'admin_idon'
          ? 'admin_idon'
          : isOwner
            ? 'owner'
            : userData.userType || userRole;
        const normalizedUser = {
          ...userData,
          roleName: userData.roleName || userData.role_name ||
            userData.business?.roleName || null,
          role: userRole,
          roleCode: userRole,
          userType,
          isOwner,
        };

        setUser(normalizedUser);
        setIsAuthenticated(true);
        setBusinessContext(
          userData.businessId || userData.business?.id || null,
          userData.schemaName || userData.business?.schemaName ||
            userData.business?.schema_name || null
        );

        const branchList = Array.isArray(userData.branches) ? userData.branches : [];
        setBranches(branchList);
        sessionStorage.setItem('activeBranches', JSON.stringify(branchList));
        let branchId = userData.branchId == null ? null : String(userData.branchId);
        let sessionEmissionPoints = userData.emissionPoints;
        let sessionEmissionPointId = userData.emissionPointId;

        if (
          !branchId &&
          !isOwner &&
          userData.userType !== 'admin_idon'
        ) {
          let storedBranchId = null;
          try {
            storedBranchId = sessionStorage.getItem('activeBranchId');
          } catch {
            // sessionStorage may be unavailable in restricted browser contexts.
          }

          const assignedStoredBranch = branchList.find(
            branch => String(branch.id) === String(storedBranchId)
          );
          const branchToRestore = assignedStoredBranch ||
            (branchList.length === 1 ? branchList[0] : null);

          if (branchToRestore) {
            const branchResponse = await api.post('/auth/select-branch', {
              branchId: branchToRestore.id,
            });
            const selectedBranch = branchResponse.data?.data?.branch;
            if (!branchResponse.data?.success || !selectedBranch?.id) {
              throw new Error('No se pudo restaurar la sucursal de la sesión');
            }
            branchId = String(selectedBranch.id);
            sessionEmissionPoints = selectedBranch.emissionPoints;
            sessionEmissionPointId = null;
          }
        }

        setActiveBranchId(branchId);
        if (branchId) sessionStorage.setItem('activeBranchId', branchId);
        else sessionStorage.removeItem('activeBranchId');
        setRequiresBranchSelection(branchList.length > 1 && !branchId);

        const points = Array.isArray(sessionEmissionPoints)
          ? sessionEmissionPoints.filter(point => point.available !== false)
          : [];
        setEmissionPoints(points);
        const emissionPointId = null;
        setActiveEmissionPointId(emissionPointId);
        sessionStorage.removeItem('activeEmissionPointId');
        setRequiresEmissionPointSelection(false);
        setUser(current => current
          ? { ...current, branchId, emissionPointId }
          : current);

        const sessionUserData = {
          ...normalizedUser,
          businessId: userData.businessId || userData.business?.id || null,
          schemaName: userData.schemaName || userData.business?.schemaName ||
            userData.business?.schema_name || null,
        };
        await loadBusinesses(sessionUserData);
        scheduleTokenRefresh();
        return true;
      } catch (error) {
        if (error.response?.data?.code === 'BUSINESS_USER_INACTIVE') {
          window.dispatchEvent(new CustomEvent('auth:user-inactive'));
          clearSession();
        } else if (error.response?.status === 401) {
          clearSession();
        } else if (!error.response) {
          // Backend unavailable: keep the login page usable and do not log a
          // session-restoration error that is caused only by connectivity.
          clearSession();
        } else {
          clearSession();
        }
        return false;
      } finally {
        setLoading(false);
        if (sessionLoadPromiseRef.current === loadPromise) {
          sessionLoadPromiseRef.current = null;
        }
      }
    })();
    sessionLoadPromiseRef.current = loadPromise;
    return loadPromise;
  }, [clearSession, scheduleTokenRefresh, loadBusinesses]);

  // ─── LOGIN ──────────────────────────────────────────────────────────────
  const login = useCallback(async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      
      if (response.data?.success === true && response.data?.data) {
        const { 
          user: userData, 
          businesses: bizList, 
          branches: branchListData,
          requiresBusinessSelection,
          type: loginType,
          accessToken,
          refreshToken,
        } = response.data.data;
        setAuthToken(accessToken, refreshToken);
        const userRole = userData.roleCode ||
                         userData.role || 
                         userData.role_name || 
                         userData.roleName || 
                         userData.rol ||
                         userData.userType ||
                         loginType ||
                         'user';

        const isAdmin = userData.userType === 'admin_idon' ||
          loginType === 'admin_idon';
        const userType = isAdmin
          ? 'admin_idon'
          : (userData.userType || loginType || userRole);
        const isOwner = userData.isOwner === true ||
          userData.is_owner === true ||
          userType === 'owner';

        const normalizedUser = {
          ...userData,
          role: userRole,
          userType,
          roleCode: userRole,
          isOwner,
        };
        setUser(normalizedUser);

        const assignedBranches = Array.isArray(branchListData) ? branchListData : [];
        if (userType === 'schema_employee') {
          setBranches(assignedBranches);
          sessionStorage.setItem('activeBranches', JSON.stringify(assignedBranches));
          setActiveBranchId(null);
          setEmissionPoints([]);
          setActiveEmissionPointId(null);
          setActiveCashSession(null);
          setRequiresBranchSelection(assignedBranches.length > 1);
          setRequiresEmissionPointSelection(false);
          sessionStorage.removeItem('activeBranchId');
          sessionStorage.removeItem('activeEmissionPointId');
        }

        setIsAuthenticated(true);
        
        const businessList = bizList || [];
        setBusinesses(businessList);

        
        const hasMultipleBusinesses = businessList.length > 1;
        const finalRequiresSelection = requiresBusinessSelection || hasMultipleBusinesses;
        
        setRequiresBusinessSelection(finalRequiresSelection);
        
        if (userData.businessId) {
          const schemaName = userData.schemaName ||
            userData.business?.schemaName ||
            userData.business?.schema_name ||
            null;
          setBusinessContext(userData.businessId, schemaName);
          setSelectedBusiness({
            ...(userData.business || {}),
            ...(businessList.find(business => String(business.id) === String(userData.businessId)) || {}),
            id: userData.businessId,
            schemaName: schemaName
          });
        } else {
          setBusinessContext(null, null);
          setSelectedBusiness(null);
        }

        if (!userData.businessId) {
          await loadBusinesses(
            normalizedUser,
            Array.isArray(bizList) ? bizList : undefined
          );
        }
        scheduleTokenRefresh();
        
        return { 
          success: true, 
          user: { ...normalizedUser, requiresBusinessSelection: finalRequiresSelection },
          businesses: businessList,
          branches: assignedBranches,
          requiresBranchSelection: userType === 'schema_employee' &&
            assignedBranches.length > 1,
          requiresBusinessSelection: finalRequiresSelection
        };
      }
      
      return { success: false, error: 'Formato de respuesta inválido' };
    } catch (error) {
      const backendMessage = getApiErrorMessage(error, 'No se pudo iniciar sesión. Intenta nuevamente.');

      return {
        success: false,
        error: backendMessage,
        code: error.response?.data?.code,
        status: error.response?.status
      };
    }
  }, [loadBusinesses, scheduleTokenRefresh]);

  // ─── LOGOUT ──────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    if (logoutInProgressRef.current) return;

    logoutInProgressRef.current = true;
    setLogoutLoading(true);
    try {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
      
      const refreshToken = getRefreshToken();
      await api.post('/auth/logout', { refreshToken }, {
        headers: refreshToken
          ? { 'X-IDON-Refresh-Token': refreshToken }
          : {},
      });
    } catch (error) {
      console.error('No se pudo completar el cierre de sesión en el servidor:', error);
    } finally {
      clearSession();
      logoutInProgressRef.current = false;
      setLogoutLoading(false);
    }
  }, [clearSession]);

  // ─── Seleccionar punto de emisión ─────────────────────────────────────
  const selectEmissionPoint = useCallback(async (emissionPointId) => {
    if (emissionPointId === undefined || emissionPointId === null || emissionPointId === '') {
      return { success: false, error: 'Selecciona una caja válida' };
    }

    try {
      if (!isAuthenticated) {
        return { success: false, error: 'No hay una sesión activa' };
      }

      const response = await api.post('/auth/select-emission-point', { emissionPointId });

      if (response.data?.success === true && response.data?.data?.emissionPoint) {
        const { emissionPoint } = response.data.data;
        setAuthToken(
          response.data.data.accessToken,
          response.data.data.refreshToken
        );
        const selectedEmissionPointId = String(emissionPoint?.id ?? emissionPointId);

        setActiveEmissionPointId(selectedEmissionPointId);
        setRequiresEmissionPointSelection(false);
        sessionStorage.setItem('activeEmissionPointId', selectedEmissionPointId);
        setUser(currentUser => currentUser
          ? { ...currentUser, emissionPointId: selectedEmissionPointId }
          : currentUser);

        return {
          success: true,
          emissionPoint,
          emissionPointId: selectedEmissionPointId
        };
      }

      return { success: false, error: 'Formato de respuesta inválido al seleccionar caja' };
    } catch (error) {
      const message = error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        'Error seleccionando caja';
      return { success: false, error: message, code: error.response?.data?.code };
    }
  }, [isAuthenticated]);

  // ─── Seleccionar sucursal ──────────────────────────────────────────────
  const selectBranch = useCallback(async (branchId) => {
    if (branchId === undefined || branchId === null || branchId === '') {
      return { success: false, error: 'Selecciona una sucursal válida' };
    }

    try {
      if (!isAuthenticated) {
        return { success: false, error: 'No hay una sesión activa' };
      }

      const response = await api.post('/auth/select-branch', { branchId });

      if (response.data?.success === true && response.data?.data?.branch) {
        const { branch } = response.data.data;
        setAuthToken(
          response.data.data.accessToken,
          response.data.data.refreshToken
        );
        const selectedBranchId = String(branch?.id ?? branchId);

        setActiveBranchId(selectedBranchId);
        setRequiresBranchSelection(false);
        sessionStorage.setItem('activeBranchId', selectedBranchId);
        setActiveCashSession(null);
        setActiveEmissionPointId(null);
        sessionStorage.removeItem('activeEmissionPointId');

        const branchEmissionPoints = Array.isArray(branch?.emissionPoints)
          ? branch.emissionPoints
          : [];
        const availableEmissionPoints = branchEmissionPoints.filter(point =>
          point.available !== false
        );
        setEmissionPoints(availableEmissionPoints);
        setUser(currentUser => currentUser
          ? { ...currentUser, branchId: selectedBranchId }
          : currentUser);

        setRequiresEmissionPointSelection(false);
        if (availableEmissionPoints.length === 0) {
          return {
            success: false,
            error: 'No hay cajas disponibles en esta sucursal'
          };
        }
        return {
          success: true,
          branch,
          branchId: selectedBranchId,
          emissionPoints: availableEmissionPoints,
          requiresEmissionPointSelection: false,
          emissionPointId: null
        };
      }

      return { success: false, error: 'Formato de respuesta inválido al seleccionar sucursal' };
    } catch (error) {
      const message = error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        'Error seleccionando sucursal';
      return { success: false, error: message, code: error.response?.data?.code };
    }
  }, [isAuthenticated, selectEmissionPoint]);

  // ─── SELECT BUSINESS ────────────────────────────────────────────────────
  const selectBusiness = useCallback(async (businessId) => {
    try {
      const response = await api.post('/auth/select-business', { businessId });
      
      if (response.data?.success === true && response.data?.data) {
        const {
          user: userData,
          branches: businessBranches
        } = response.data.data;
        setAuthToken(
          response.data.data.accessToken,
          response.data.data.refreshToken
        );
        const branchList = Array.isArray(businessBranches) ? businessBranches : [];
        const userRole = userData.roleCode || userData.role ||
          userData.userType || 'user';
        const isAdmin = userData.userType === 'admin_idon';
        const selectedBusinessInfo = businesses.find(
          business => String(business.id) === String(businessId)
        );
        const businessOwnerFlag = selectedBusinessInfo?.isOwner ??
          selectedBusinessInfo?.is_owner;
        const ownerFlag = userData.isOwner ??
          userData.is_owner ??
          userData.business?.isOwner ??
          userData.business?.is_owner ??
          businessOwnerFlag ??
          user?.isOwner;
        const isOwner = ownerFlag === true ||
          (ownerFlag !== false && (
            userRole.toLowerCase() === 'owner' ||
            user?.userType === 'owner' ||
            selectedBusinessInfo?.roleCode?.toLowerCase() === 'owner'
          ));
        const userType = isAdmin
          ? 'admin_idon'
          : isOwner
            ? 'owner'
            : ownerFlag === false && userData.userType === 'owner'
              ? (user?.userType === 'schema_employee' ? 'schema_employee' : 'employee')
              : (userData.userType || userRole);
        const selectedUser = {
          ...userData,
          roleName: userData.roleName || userData.role_name || null,
          role: userRole,
          userType,
          roleCode: userRole,
          isOwner
        };

        setBranches(branchList);
        sessionStorage.setItem('activeBranches', JSON.stringify(branchList));
        setActiveBranchId(null);
        setActiveCashSession(null);
        setActiveEmissionPointId(null);
        sessionStorage.removeItem('activeEmissionPointId');
        sessionStorage.removeItem('activeBranchId');
        setRequiresBranchSelection(!isOwner && branchList.length > 1);

        setUser(selectedUser);
        
        setRequiresBusinessSelection(false);
        
        if (userData.businessId) {
          const schemaName = userData.schemaName ||
            userData.business?.schemaName ||
            userData.business?.schema_name ||
            null;
          setBusinessContext(userData.businessId, schemaName);
          setSelectedBusiness({
            ...(userData.business || {}),
            ...selectedBusinessInfo,
            id: userData.businessId,
            schemaName,
            name: selectedBusinessInfo?.name || selectedBusinessInfo?.business_name,
            isOwner
          });
        }

        if (isOwner) {
          setRequiresBranchSelection(false);
          return {
            success: true,
            user: selectedUser,
            branches: branchList,
            activeBranchId: null,
            isOwner: true,
            requiresBranchSelection: false
          };
        }

        if (branchList.length === 0) {
          return {
            success: false,
            error: 'No tienes sucursales activas asignadas a esta empresa'
          };
        }

        if (branchList.length === 1) {
          const branchSelection = await selectBranch(branchList[0].id);
          if (!branchSelection.success) {
            return branchSelection;
          }

          return {
            success: true,
            user: selectedUser,
            branches: branchList,
            activeBranchId: branchSelection.branchId,
            isOwner: false,
            requiresBranchSelection: false,
            requiresEmissionPointSelection:
              branchSelection.requiresEmissionPointSelection === true,
            emissionPointId: branchSelection.emissionPointId || null
          };
        }
        
        return {
          success: true,
          user: selectedUser,
          branches: branchList,
          activeBranchId: null,
          isOwner: false,
          requiresBranchSelection: true
        };
      }

      return { success: false, error: 'Formato de respuesta inválido' };
    } catch (error) {
      const message = error.response?.data?.message || error.response?.data?.error || error.message || 'Error seleccionando empresa';
      return { success: false, error: message, code: error.response?.data?.code };
    }
  }, [selectBranch, businesses, user]);

  // ─── Inicializar al montar ───────────────────────────────────────────
  useEffect(() => {
    loadSession();
    const handleSessionFocus = () => {
      refreshToken();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshToken();
      }
    };
    const handleAuthLogout = () => {
      clearSession();
    };
    const handleInactiveUser = () => {
      clearSession();
      if (window.location.pathname !== '/app/inactive') {
        window.location.replace('/app/inactive');
      }
    };
    window.addEventListener('auth:logout', handleAuthLogout);
    window.addEventListener('auth:user-inactive', handleInactiveUser);
    window.addEventListener('focus', handleSessionFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      window.removeEventListener('auth:logout', handleAuthLogout);
      window.removeEventListener('auth:user-inactive', handleInactiveUser);
      window.removeEventListener('focus', handleSessionFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, [loadSession, clearSession, refreshToken]);

  const updateUser = useCallback((updates) => {
    setUser(current => current ? { ...current, ...updates } : current);
  }, []);
  const checkSession = useCallback(async () => {
    try {
      const response = await api.get('/auth/me');
      return response.data?.ok === true;
    } catch {
      return false;
    }
  }, []);

  // ─── VALUE ──────────────────────────────────────────────────────────────
  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated,
    businesses,
    requiresBusinessSelection,
    selectedBusiness,
    branches,
    activeBranchId,
    emissionPoints,
    activeEmissionPointId,
    activeCashSession,
    requiresBranchSelection,
    requiresEmissionPointSelection,
    login,
    logout,
    selectBusiness,
    selectBranch,
    selectEmissionPoint,
    setCashContext,
    refreshToken,
    setUser,
    updateUser,
    setSelectedBusiness: updateSelectedBusiness,
    checkSession,
  }), [
    user,
    loading,
    isAuthenticated,
    businesses,
    requiresBusinessSelection,
    selectedBusiness,
    branches,
    activeBranchId,
    emissionPoints,
    activeEmissionPointId,
    activeCashSession,
    requiresBranchSelection,
    requiresEmissionPointSelection,
    login,
    logout,
    selectBusiness,
    selectBranch,
    selectEmissionPoint,
    setCashContext,
    refreshToken,
    updateUser,
    updateSelectedBusiness,
    checkSession,
  ]);

  if (loading) {
    return (<LoadingOverlay 
      message=""
      backgroundColor="var(--bg-secondary)"
    />);
  }

  if (logoutLoading) {
    return (
      <LoadingOverlay
        message="Cerrando sesión..."
        backgroundColor="#ffffff"
        mutedColor="#475569"
        spinnerColor="#fc7916"
      />
    );
  }

  return (
    <SessionContext.Provider value={value}>
      {children}
    </SessionContext.Provider>
  );
};