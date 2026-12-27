// ========== src/App.js ==========
import React, { lazy, useEffect, useRef, useState, Suspense } from 'react';

import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';

import LandingPage from './pages/LandingPage';
import PreciosPage from './pages/PreciosPage';
import ContactoPage from './pages/ContactoPage';
import BlogPage from './pages/BlogPage';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';

import './App.css';
import { SessionProvider, useSession } from './context/SessionContext';
import { api, getOwnerBusinessHeaders } from './config/api';
import PublicLayout from './admin/layout/PublicLayout';
import LoadingOverlay from './components/General/LoadingOverlay';
import RouteContentFallback from './components/General/RouteContentFallback';
import ErrorBoundary from './components/ErrorBoundary';
import { businessRoutes } from './routes/businessRoutes';
import { useBusinessNavigation } from './hooks/useBusinessNavigation';
import {
  getBusinessStatusAccessRedirect,
  resolveBusinessStatusBusinessId,
} from './utils/businessStatusRouting';
import { PlatformAdminRouteGuard } from './components/RouteGuard';
import NetworkStatusBanner from './components/NetworkStatusBanner';
import AppUpdateNotice from './components/AppUpdateNotice';

import AdminLayout from './admin/layout/AdminLayout';
const AdminDashboard = lazy(() => import('./pages/admin_idon/AdminDashboard'));
const BusinessStats = lazy(() => import('./pages/admin_idon/BusinessStats'));
const VersionsManager = lazy(() => import('./pages/admin_idon/VersionsManager'));
const UpdatesManager = lazy(() => import('./pages/admin_idon/UpdatesManager'));
const PendingPayments = lazy(() => import('./pages/admin_idon/PendingPayments'));
const ActivityLogs = lazy(() => import('./pages/admin_idon/ActivityLogs'));
const BackupsManager = lazy(() => import('./pages/admin_idon/BackupsManager'));
const ReportsGenerator = lazy(() => import('./pages/admin_idon/ReportsGenerator'));
const AdminIdonNews = lazy(() => import('./pages/admin_idon/AdminIdonNews'));
const Features = lazy(() => import('./pages/admin_idon/Features'));
const Templates = lazy(() => import('./pages/admin_idon/Templates'));
const Plans = lazy(() => import('./pages/admin_idon/Plans'));
const Payments = lazy(() => import('./pages/admin_idon/Payments'));
const PlatformEinvoicingPage = lazy(() => import('./pages/admin_idon/PlatformEinvoicingPage'));
const PlatformInvoicesPage = lazy(() => import('./pages/admin_idon/PlatformInvoicesPage'));
const Roles = lazy(() => import('./pages/admin_idon/Roles'));
const Settings = lazy(() => import('./pages/admin_idon/Settings'));
const Audit = lazy(() => import('./pages/admin_idon/Audit'));
const Clientes = lazy(() => import('./pages/admin_idon/Clientes'));
const Modulos = lazy(() => import('./pages/admin_idon/Modulos'));
const Users = lazy(() => import('./pages/admin_idon/Users'));
const Requests = lazy(() => import('./pages/admin_idon/Requests'));
const BusinessTypes = lazy(() => import('./pages/admin_idon/BusinessTypes'));
const EmailTemplatesPage = lazy(() => import('./pages/admin_idon/EmailTemplatesPage'));
const ProfilePage = lazy(() => import('./pages/business/ProfilePage'));
import BusinessLayout from './admin/layout/BusinessLayout';
const IdonNewsPage = lazy(() => import('./pages/business/IdonNewsPage'));
const AlertasNotificaciones = lazy(() => import('./pages/business/AlertasNotificaciones'));
const BranchesPage = lazy(() => import('./pages/owner/BranchesPage'));
const OwnerAccountPage = lazy(() => import('./pages/owner/OwnerAccountPage'));
const OwnerDashboardPage = lazy(() => import('./pages/owner/OwnerDashboardPage'));
const GeneralSettingsPage = lazy(() => import('./pages/owner/GeneralSettingsPage'));
const OwnerBusinessFeaturePage = lazy(() => import('./pages/owner/OwnerBusinessFeaturePage'));
const AccountingSriPage = lazy(() => import('./pages/business/AccountingSriPage'));
const CoreUsersPage = lazy(() => import('./pages/business/CoreUsersPage'));
const CoreRolesPage = lazy(() => import('./pages/business/CoreRolesPage'));
const CoreAuditLogsPage = lazy(() => import('./pages/business/CoreAuditLogsPage'));
const PendingApprovalPage = lazy(() => import('./pages/PendingApprovalPage'));
const InactiveUserPage = lazy(() => import('./pages/InactiveUserPage'));
const BusinessSuspendedPage = lazy(() => import('./pages/business/BusinessSuspendedPage'));

/* Páginas Legales */
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsAndConditions from './pages/TermsAndConditions';

// ========== Contextos y componentes ==========
import { DrawerProvider } from './context/DrawerContext';
import GlobalExpenseBubble from './components/GlobalExpenseBubble';
import { ConfirmProvider } from './components/ConfirmContext';
import PaymentPendingPage from './pages/business/PaymentPendingPage';
import PublicOrderPage from './pages/public/PublicOrderPage';
import NoAccessPage from './pages/NoAccessPage';

import PagoCompletado from './pages/PagoCompletado';
import PagoCancelado from './pages/PagoCancelado';

function OwnerWarehousesRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to={{
        pathname: '/owner/branches',
        search: location.search,
        hash: location.hash,
      }}
      replace
    />
  );
}

function AppNavigationBridge() {
  const navigate = useNavigate();
  const { logout } = useSession();

  useEffect(() => {
    const handleNavigation = async (event) => {
      const destination = event.detail?.to;
      if (
        typeof destination !== 'string' ||
        !destination.startsWith('/') ||
        destination.startsWith('//')
      ) {
        return;
      }

      if (event.detail?.logout === true) {
        await logout();
      }
      navigate(destination, { replace: event.detail?.replace === true });
    };

    window.addEventListener('idon:navigate', handleNavigation);
    return () => window.removeEventListener('idon:navigate', handleNavigation);
  }, [logout, navigate]);

  return null;
}

// ==================== FUNCIÓN AUXILIAR ====================
const isAdminUser = (user) => {
  if (!user) return false;
  return user.userType === 'admin_idon';
};

const isOwnerUser = (user) => {
  if (!user) return false;
  if (typeof user.isOwner === 'boolean') return user.isOwner;
  if (typeof user.is_owner === 'boolean') return user.is_owner;
  if (typeof user.business?.isOwner === 'boolean') return user.business.isOwner;
  if (typeof user.business?.is_owner === 'boolean') return user.business.is_owner;

  return [user.roleCode, user.role, user.userType]
    .some(role => typeof role === 'string' && role.toLowerCase() === 'owner');
};

function OwnerRouter() {
  const { user, isAuthenticated } = useSession();
  const { loading, redirectTo, statusData, checked } = useBusinessStatus();
  const hasCompletedInitialStatusCheck = useRef(false);

  if (checked || statusData) {
    hasCompletedInitialStatusCheck.current = true;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (isAdminUser(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (!isOwnerUser(user)) {
    return <Navigate to="/app" replace />;
  }

  if (
    (loading || !checked) &&
    !statusData &&
    !hasCompletedInitialStatusCheck.current
  ) {
    return (
      <LoadingOverlay
        message=""
        backgroundColor="var(--bg-secondary)"
      />
    );
  }

  if (redirectTo) {
    return <Navigate to={redirectTo} replace />;
  }

  return <Outlet />;
}

function NotificationsRedirect() {
  const { user, isAuthenticated } = useSession();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={isOwnerUser(user) ? '/owner/alertas-notificaciones' : '/app/alertas-notificaciones'}
      replace
    />
  );
}

function OwnerModulePlaceholder({ title }) {
  return (
    <section className="owner-dashboard-welcome">
      <h2>{title}</h2>
      <p>Esta sección estará disponible próximamente.</p>
    </section>
  );
}

// ==================== GUARDAR RUTA ACTUAL ====================
function useRoutePersistence() {
  const location = useLocation();
  const { isAuthenticated, loading } = useSession();

  useEffect(() => {
    if (!loading && isAuthenticated) {
      const currentPath = location.pathname + location.search;
      
      const excludeRoutes = [
        '/login', 
        '/register', 
        '/precios', 
        '/contacto', 
        '/blog',
        '/pending-approval', 
        '/app/inactive', 
        '/app/no-access', 
        '/app/payment-pending',
        '/app/business-suspended',
        '/terms-and-conditions', 
        '/privacy-policy', 
        '/forgot-password', 
        '/reset-password'
      ];
      
      const shouldExclude = excludeRoutes.some(route => currentPath.includes(route));
      
      if (!shouldExclude && currentPath !== '/') {
        sessionStorage.setItem('lastRoute', currentPath);
        sessionStorage.setItem('lastRouteTimestamp', Date.now().toString());
      }
    }
  }, [location, isAuthenticated, loading]);
}

// ==================== RESTAURAR RUTA GUARDADA ====================
function useRouteRestorer() {
  const location = useLocation();
  const navigate = useNavigate();
  const routeStateRef = useRef({ location, navigate });
  routeStateRef.current = { location, navigate };
  const { user, isAuthenticated, loading } = useSession();
  const isOwner = isOwnerUser(user);
  const { hasAccess, isLoading: navigationLoading } = useBusinessNavigation({
    enabled: !isOwner,
  });

  useEffect(() => {
    if (loading || (!isOwner && navigationLoading)) return;
    if (!isAuthenticated) return;

    const { location: currentLocation, navigate: navigateTo } = routeStateRef.current;
    const currentPath = currentLocation.pathname;
    const currentRoute = currentPath + currentLocation.search;
    const expectedRoutePrefix = isAdminUser(user)
      ? '/admin/'
      : isOwnerUser(user)
        ? '/owner/'
        : '/app/';
    const roleRoutePrefixes = isOwnerUser(user)
      ? ['/owner/', '/reports/', '/einvoicing/']
      : [expectedRoutePrefix];
    const isCurrentRouteForRole = roleRoutePrefixes.some(prefix =>
      currentPath === prefix.slice(0, -1) ||
      currentPath.startsWith(prefix)
    );
    if (isCurrentRouteForRole) return;

    const savedRoute = sessionStorage.getItem('lastRoute');
    
    if (savedRoute) {
      if (!savedRoute.startsWith(expectedRoutePrefix)) return;

      if (!isAdminUser(user) && !isOwnerUser(user)) {
        const savedParts = savedRoute.split('?')[0].split('/').filter(Boolean);
        if (
          savedParts[0] === 'app' &&
          savedParts.length >= 3 &&
          !hasAccess(savedParts[1], savedParts[2])
        ) {
          sessionStorage.removeItem('lastRoute');
          sessionStorage.removeItem('lastRouteTimestamp');
          if (currentPath !== '/app') {
            navigateTo('/app', { replace: true });
          }
          return;
        }
      }

      const shouldNotRestore = 
        currentPath.includes('/login') ||
        currentPath.includes('/register') ||
        currentPath === '/app/idon-news' ||
        currentPath === '/owner/idon-news' ||
        currentPath.includes('/pending-approval') ||
        currentPath.includes('/app/inactive') ||
        currentPath.includes('/app/no-access') ||
        currentPath.includes('/app/payment-pending') ||
        currentPath.includes('/app/business-suspended') ||
        currentRoute === savedRoute ||
        currentPath === '/';

      if (!shouldNotRestore) {
        const excludeRoutes = [
          '/login', '/register', '/pending-approval',
          '/app/inactive', '/app/no-access', '/app/payment-pending',
          '/app/business-suspended'
        ];
        
        const isExcluded = excludeRoutes.some(route => savedRoute.includes(route));
        
        if (!isExcluded && savedRoute !== '/') {
          navigateTo(savedRoute, { replace: true });
        }
      }
    }
  }, [
    user,
    isOwner,
    isAuthenticated,
    loading,
    navigationLoading,
    hasAccess,
  ]);
}

// =============================================
// HOOK PERSONALIZADO PARA VERIFICAR ESTADO DEL NEGOCIO
// =============================================
function useBusinessStatus() {
  const { user, selectedBusiness, isAuthenticated, logout } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [redirectTo, setRedirectTo] = useState(null);
  const [statusData, setStatusData] = useState(null);
  const [checked, setChecked] = useState(false);
  const statusCheckRef = useRef(null);
  const isOwner = isOwnerUser(user);
  const isAdmin = isAdminUser(user);
  const hasUser = Boolean(user);
  const userBusinessStatus = String(user?.businessStatus || '').toLowerCase();
  const statusBusinessId = resolveBusinessStatusBusinessId({
    isOwner,
    pathname: location.pathname,
    search: location.search,
    selectedBusiness,
    user,
  });
  const statusIdentityKey = JSON.stringify([
    user?.id ?? user?.userId ?? '',
    statusBusinessId,
    user?.userType || user?.roleCode || user?.role || '',
    isOwner,
    isAdmin,
    userBusinessStatus,
  ]);
  useEffect(() => {
    const checkStatus = async () => {
      const publicRoutes = [
        '/login', 
        '/register', 
        '/terms-and-conditions', 
        '/privacy-policy', 
        '/forgot-password', 
        '/reset-password'];

      if (location.pathname === '/owner/profile') {
        setLoading(false);
        setChecked(true);
        setRedirectTo(null);
        return;
      }

      if (isOwner && !statusBusinessId) {
        setLoading(false);
        setChecked(true);
        setRedirectTo(null);
        return;
      }
      
      if (publicRoutes.some(route => location.pathname.includes(route))) {
        setLoading(false);
        setChecked(true);
        return;
      }

      // Páginas de estado - no verificar
      if (location.pathname.includes('/pending-approval') ||
          location.pathname.includes('/app/payment-pending') ||
          location.pathname.includes('/app/inactive') ||
          location.pathname.includes('/app/no-access') ||
          location.pathname.includes('/app/business-suspended') ||
          location.pathname.includes('/app/suspended')) {
        setLoading(false);
        setChecked(true);
        return;
      }

      // Si es admin, no verificar estado de negocio
      if (location.pathname.includes('/admin') || isAdmin) {
        setLoading(false);
        setChecked(true);
        // Si está en rutas de estado de negocio, redirigir al dashboard
        const statusRoutes = [
          '/app/no-access',
          '/app/inactive',
          '/pending-approval',
          '/app/payment-pending',
          '/app/business-suspended'
        ];
        if (statusRoutes.some(route => location.pathname.includes(route))) {
          setRedirectTo('/admin/dashboard');
        }
        return;
      }

      if (!isAuthenticated || !hasUser) {
        setLoading(false);
        setChecked(true);
        return;
      }

      const previousCheck = statusCheckRef.current;
      if (previousCheck?.key === statusIdentityKey) {
        if (previousCheck.complete) {
          setStatusData(previousCheck.statusData);
          setRedirectTo(previousCheck.redirectTo);
          setLoading(false);
          setChecked(true);
        }
        return;
      }

      const currentCheck = {
        key: statusIdentityKey,
        complete: false,
        statusData: null,
        redirectTo: null,
      };
      statusCheckRef.current = currentCheck;
      setLoading(true);
      setChecked(false);
      setRedirectTo(null);
      setStatusData(null);

      try {
        const response = await api.get(
          '/business-status/my-status',
          isOwner && statusBusinessId
            ? { headers: getOwnerBusinessHeaders(statusBusinessId) }
            : undefined
        );
        const result = response.data;

        let status = 'pending';
        let data = result;

        if (result.ok && result.data) {
          data = result.data;
          status = data.status || 'pending';
        } else if (result.status) {
          status = result.status;
        } else if (result.data?.status) {
          status = result.data.status;
        }

        let redirect = null;

        if (isOwner && status === 'suspended') {
          redirect = statusBusinessId
            ? `/owner/idon-news?businessSuspendedId=${encodeURIComponent(statusBusinessId)}`
            : '/app/payment-pending';
        } else if (status === 'suspended') {
          redirect = '/app/business-suspended';
        } else if (status === 'inactive' || status === 'user_not_found') {
          redirect = '/app/inactive';
        } else if (status === 'no_business' || status === 'no_request' || status === 'error') {
          redirect = '/app/no-access';
        } else if (status === 'active') {
          redirect = null;
        } else if (status === 'provisioned') {
          redirect = '/app/payment-pending';
        } else if (status === 'pending' || status === 'approved' || status === 'rejected') {
          redirect = '/pending-approval';
        } else {
          redirect = '/app/no-access';
        }

        currentCheck.statusData = data;
        currentCheck.redirectTo = redirect;
        if (statusCheckRef.current === currentCheck) {
          setStatusData(data);
          setRedirectTo(redirect);
        }

      } catch (error) {
        console.error('Error verificando estado:', error);
        
        if (error.response?.status === 401) {
          await logout();
          navigate('/login', { replace: true });
        } else {
          const accessRedirect = getBusinessStatusAccessRedirect(
            error.response?.status,
            isOwner
          );
          if (accessRedirect) {
            currentCheck.redirectTo = accessRedirect;
            if (statusCheckRef.current === currentCheck) {
              setRedirectTo(accessRedirect);
            }
          }
        }
      } finally {
        currentCheck.complete = true;
        if (statusCheckRef.current === currentCheck) {
          setLoading(false);
          setChecked(true);
        }
      }
    };

    checkStatus();
    // Status validation is scoped to business/user identity, not route changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusIdentityKey]);

  useEffect(() => {
    if (
      !isAuthenticated ||
      !isOwner ||
      !statusBusinessId ||
      !location.pathname.startsWith('/owner/')
    ) {
      return undefined;
    }

    let active = true;
    let requestInProgress = false;
    const checkSelectedBusinessStatus = async () => {
      if (requestInProgress) return;
      requestInProgress = true;
      try {
        const response = await api.get('/business-status/my-status', {
          headers: getOwnerBusinessHeaders(statusBusinessId),
        });
        const status = response.data?.data?.status || response.data?.status;
        if (active && status === 'suspended') {
          navigate(
            `/owner/idon-news?businessSuspendedId=${encodeURIComponent(statusBusinessId)}`,
            { replace: true }
          );
        }
      } catch (error) {
        if (error.response?.status === 401) {
          await logout();
          navigate('/login', { replace: true });
        } else {
          console.error('Error actualizando el estado de la empresa seleccionada:', error);
        }
      } finally {
        requestInProgress = false;
      }
    };

    const intervalId = window.setInterval(checkSelectedBusinessStatus, 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [
    isAuthenticated,
    isOwner,
    statusIdentityKey,
    statusBusinessId,
    location.pathname,
    navigate,
    logout,
  ]);

  useEffect(() => {
    const statusPages = [
      '/app/business-suspended',
      '/app/inactive',
      '/app/no-access',
      '/app/payment-pending'
    ];
    if (
      !isAuthenticated ||
      !hasUser ||
      isOwner ||
      isAdmin ||
      !location.pathname.startsWith('/app/') ||
      statusPages.some(path => location.pathname.startsWith(path))
    ) {
      return undefined;
    }

    let active = true;
    let requestInProgress = false;
    const checkEmployeeBusinessStatus = async () => {
      if (requestInProgress) return;
      requestInProgress = true;
      try {
        const response = await api.get('/business-status/my-status');
        const status = response.data?.data?.status || response.data?.status;
        if (active && status === 'suspended') {
          navigate('/app/business-suspended', { replace: true });
        } else if (active && (status === 'inactive' || status === 'user_not_found')) {
          navigate('/app/inactive', { replace: true });
        }
      } catch (error) {
        if (error.response?.status === 401) {
          await logout();
          navigate('/login', { replace: true });
        } else if (error.response?.status === 403) {
          if (active) {
            navigate('/app/no-access', { replace: true });
          }
        } else {
          console.error('Error actualizando el estado del negocio:', error);
        }
      } finally {
        requestInProgress = false;
      }
    };

    const intervalId = window.setInterval(checkEmployeeBusinessStatus, 30_000);
    window.addEventListener('focus', checkEmployeeBusinessStatus);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkEmployeeBusinessStatus);
    };
  }, [
    isAuthenticated,
    hasUser,
    isOwner,
    isAdmin,
    statusIdentityKey,
    location.pathname,
    navigate,
    logout,
  ]);

  useEffect(() => {
    if (redirectTo && !loading && checked) {
      navigate(redirectTo, { replace: true });
    }
  }, [redirectTo, loading, checked, navigate]);

  return { loading, redirectTo, statusData, checked };
}

// =============================================
// WRAPPER PARA VERIFICAR ESTADO DEL NEGOCIO
// =============================================
function AppRoutesWrapper() {
  const { user, logout } = useSession();
  const location = useLocation();
  const { loading, redirectTo, statusData, checked } = useBusinessStatus();
  const hasCompletedInitialStatusCheck = useRef(false);

  if (checked || statusData) {
    hasCompletedInitialStatusCheck.current = true;
  }

  if (
    (loading || !checked) &&
    !statusData &&
    !hasCompletedInitialStatusCheck.current
  ) {
    return (<LoadingOverlay 
      message=""
      backgroundColor="var(--bg-secondary)"
    />);
  }

  if (redirectTo) {
    return (<LoadingOverlay 
      message=""
      backgroundColor="var(--bg-secondary)"
    />);
  }

  // Páginas de estado
  if (location.pathname.includes('/pending-approval')) {
    return <PendingApprovalPage onLogout={logout} />;
  }

  if (location.pathname.includes('/app/payment-pending')) {
    return <PaymentPendingPage onLogout={logout} />;
  }

  if (location.pathname.includes('/app/inactive')) {
    return <InactiveUserPage onLogout={logout} />;
  }

  if (location.pathname.includes('/app/no-access')) {
    return <NoAccessPage onLogout={logout} />;
  }

  // Business Layout
  const realRole = user?.role || user?.userType || 'user';
  return <BusinessLayout userRole={realRole} />;
}

// =============================================
// COMPONENTE PARA RUTAS /app/*
// =============================================
function AppRouter() {
  const {
    user,
    isAuthenticated,
    requiresBranchSelection
  } = useSession();
  
  // Si es admin, redirigir al dashboard
  if (isAuthenticated && isAdminUser(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (isAuthenticated && isOwnerUser(user)) {
    return <Navigate to="/owner/idon-news" replace />;
  }
  
  // Si no está autenticado, redirigir al login
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requiresBranchSelection) {
    return <Navigate to="/login" replace />;
  }
  // Usuario de negocio
  return <AppRoutesWrapper />;
}

function RegisterPageWrapper() {
  const navigate = useNavigate();
  return (
    <RegisterPage
      onRegisterSuccess={() => {}}
      onNavigateToLogin={() => navigate('/login')}
    />
  );
}

// =============================================
// COMPONENTE DE RUTAS CON PERSISTENCIA
// =============================================
function AppRoutes() {
  const {
    user,
    logout,
    isAuthenticated,
    requiresBusinessSelection,
    requiresBranchSelection
  } = useSession();
  const location = useLocation();

  // NO redirigir en estas páginas de autenticación
  const isAuthPage = location.pathname === '/login' || 
                     location.pathname === '/register' ||
                     location.pathname === '/forgot-password' ||
                     location.pathname === '/reset-password';
  
  const shouldRedirectFromAuthPage = isAuthenticated &&
    !requiresBusinessSelection &&
    !requiresBranchSelection &&
    isAuthPage;
  const shouldRedirectAuthenticated = isAuthenticated &&
    !requiresBusinessSelection &&
    !requiresBranchSelection;
  
  
  const getRedirectPath = () => {
    if (isAdminUser(user)) {
      return '/admin/dashboard';
    }
    if (isOwnerUser(user)) {
      if (['suspended', 'payment_pending'].includes(
        String(user.businessStatus || '').toLowerCase()
      )) {
        return '/app/payment-pending';
      }
      return '/owner/idon-news';
    }
    return '/app/idon-news';
  };

  return (
    <Routes>
      {/* Rutas públicas */}
      <Route path="/:slug/qr" element={<PublicOrderPage />} />
      <Route path="/:slug/menu" element={<PublicOrderPage />} />
      <Route path="/alertas-notificaciones" element={<NotificationsRedirect />} />

      {/* Ruta de Pago Completado */}
      <Route path="/pago-completado" element={<PagoCompletado />} />
      
      {/* Ruta de Pago Cancelado */}
      <Route path="/pago-cancelado" element={<PagoCancelado />} />

      {/* Login */}
      <Route
        path="/login"
        element={
          shouldRedirectFromAuthPage ? (
            <Navigate to={getRedirectPath()} replace />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route 
        path="/forgot-password" 
        element={<ForgotPasswordPage />

        } 
      />
      
      <Route 
        path="/reset-password" 
        element={<ResetPasswordPage />

        } 
      />

      {/* Register */}
      <Route
        path="/register"
        element={
          shouldRedirectFromAuthPage ? (
            <Navigate to={getRedirectPath()} replace />
          ) : (
            <RegisterPageWrapper />
          )
        }
      />
      <Route
        path="/"
        element={
          isAuthenticated
            ? <Navigate
                to={
                  requiresBusinessSelection ||
                  requiresBranchSelection
                    ? '/login'
                    : getRedirectPath()
                }
                replace
              />
            : <PublicLayout><LandingPage /></PublicLayout>
        }
      />
      <Route path="/precios" element={<PublicLayout><PreciosPage /></PublicLayout>} />
      <Route path="/contacto" element={<PublicLayout><ContactoPage /></PublicLayout>} />
      <Route path="/blog" element={<PublicLayout><BlogPage /></PublicLayout>} />
      <Route path="/terms-and-conditions" element={<PublicLayout><TermsAndConditions /></PublicLayout>} />
      <Route path="/privacy-policy" element={<PublicLayout><PrivacyPolicy /></PublicLayout>} />

      {/* Páginas de estado */}
      <Route
        path="/pending-approval"
        element={
          isAuthenticated ? <PendingApprovalPage onLogout={logout} /> : <Navigate to="/login" replace />
        }
      />
      <Route
        path="/app/inactive"
        element={<InactiveUserPage onLogout={logout} />}
      />
      <Route
        path="/app/no-access"
        element={
          isAuthenticated ? <NoAccessPage onLogout={logout} /> : <Navigate to="/login" replace />
        }
      />
      <Route
        path="/app/payment-pending"
        element={
          isAuthenticated ? <PaymentPendingPage onLogout={logout} /> : <Navigate to="/login" replace />
        }
      />
      <Route
        path="/app/business-suspended"
        element={<BusinessSuspendedPage />}
      />

      {/* Dashboard genérico */}
      <Route
        path="/dashboard"
        element={
          shouldRedirectAuthenticated ? (
            <Navigate to={getRedirectPath()} replace />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      {/* Owner Mode */}
      <Route element={<OwnerRouter />}>
        <Route element={<BusinessLayout />}>
          <Route path="/owner">
            <Route path="dashboard" element={<OwnerDashboardPage />} />
            <Route path="idon-news" element={<IdonNewsPage />} />
            <Route path="alertas-notificaciones" element={<AlertasNotificaciones />} />
            <Route path="branches" element={<BranchesPage />} />
            <Route path="warehouses" element={<OwnerWarehousesRedirect />} />
            <Route path="emission-points" element={<OwnerModulePlaceholder title="Puntos de Emisión" />} />
            <Route path="users" element={<CoreUsersPage />} />
            <Route path="profile" element={<OwnerAccountPage />} />
            <Route path="reports" element={<OwnerModulePlaceholder title="Reportes" />} />
            <Route path="settings" element={<Navigate to="/owner/settings/general" replace />} />
            <Route path="settings/general" element={<GeneralSettingsPage />} />
            <Route path="settings/sri" element={<AccountingSriPage />} />
            <Route
              path="features/:businessId/:moduleCode/:pageCode"
              element={<OwnerBusinessFeaturePage />}
            />
            <Route path="retail-dashboard" element={<Navigate to="/owner/dashboard" replace />} />
            <Route path="audit" element={<CoreAuditLogsPage />} />
            <Route path="roles" element={<CoreRolesPage />} />
            <Route index element={<Navigate to="idon-news" replace />} />
            <Route path="*" element={<Navigate to="dashboard" replace />} />
          </Route>
          <Route
            path="/reports/:pageCode"
            element={<OwnerBusinessFeaturePage moduleCode="reports" />}
          />
          <Route
            path="/einvoicing/:pageCode"
            element={<OwnerBusinessFeaturePage moduleCode="einvoicing" />}
          />
        </Route>
      </Route>

      {/* Admin IDON */}
      <Route path="/admin/*" element={
        <PlatformAdminRouteGuard>
          <AdminLayout user={user} onLogout={logout}>
            <ErrorBoundary>
              <Suspense fallback={<RouteContentFallback />}>
                <Routes>
              {/* ===== DASHBOARD ===== */}
              <Route path="dashboard" element={<AdminDashboard user={user} onLogout={logout} />} />

              {/* ===== NEGOCIOS ===== */}
              <Route path="requests" element={<Requests />} />
              <Route path="businesses" element={<Clientes />} />
              <Route path="business-types" element={<BusinessTypes />} />
              <Route path="business-stats" element={<BusinessStats />} />

              {/* ===== SISTEMA ===== */}
              <Route path="modules" element={<Modulos />} />
              <Route path="features" element={<Features />} />
              <Route path="versions" element={<VersionsManager />} />
              <Route path="updates" element={<UpdatesManager />} />

              {/* ===== COMERCIAL ===== */}
              <Route path="plans" element={<Plans />} />
              <Route path="payments" element={<Payments />} />
              <Route path="einvoicing" element={<PlatformEinvoicingPage />} />
              <Route path="einvoicing/invoices" element={<PlatformInvoicesPage />} />
              <Route path="pending-payments" element={<PendingPayments />} />
              <Route path="email-templates" element={<EmailTemplatesPage />} />
              <Route path="idon_news" element={<AdminIdonNews />} />

              {/* ===== USUARIOS ===== */}
              <Route path="users" element={<Users />} />
              <Route path="roles" element={<Roles />} />
              <Route path="activity-logs" element={<ActivityLogs />} />

              {/* ===== GLOBAL ===== */}
              <Route path="settings" element={<Settings />} />
              <Route path="audit" element={<Audit />} />
              <Route path="backups" element={<BackupsManager />} />
              <Route path="reports" element={<ReportsGenerator />} />

              {/* ===== PERFIL ===== */}
              <Route path="profile" element={<ProfilePage user={user} />} />

              {/* ===== REDIRECCIÓN ===== */}
              <Route path="" element={<Navigate to="dashboard" replace />} />
              <Route path="*" element={<Navigate to="dashboard" replace />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </AdminLayout>
        </PlatformAdminRouteGuard>
      } />

      {/* App Business */}
      <Route
        path="/app/*"
        element={
          <ErrorBoundary>
            <Suspense fallback={<RouteContentFallback />}>
              <AppRouter />
            </Suspense>
          </ErrorBoundary>
        }
      >
        {businessRoutes}
      </Route>

      {/* 404 */}
      <Route
        path="*"
        element={
          isAuthenticated ? (
            <Navigate to={getRedirectPath()} replace />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  );
}

// =============================================
// COMPONENTE CONTENT CON PERSISTENCIA
// =============================================
function AppContent() {
  const { loading, isAuthenticated, user } = useSession();
  const location = useLocation();
  const [generalStylesError, setGeneralStylesError] = useState(null);

  useRoutePersistence();
  useRouteRestorer();

  const isPublicRoute = location.pathname === '/' ||
                        location.pathname === '/login' ||
                        location.pathname === '/register' ||
                        location.pathname === '/forgot-password' ||
                        location.pathname === '/reset-password' ||
                        location.pathname === '/precios' ||
                        location.pathname === '/contacto' ||
                        location.pathname === '/blog' ||
                        location.pathname === '/terms-and-conditions' ||
                        location.pathname === '/privacy-policy' ||
                        location.pathname.startsWith('/pending-approval') ||
                        location.pathname.startsWith('/app/inactive') ||
                        location.pathname.startsWith('/app/no-access') ||
                        location.pathname.startsWith('/app/business-suspended') ||
                        location.pathname.endsWith('/qr') ||
                        location.pathname.endsWith('/menu');

  useEffect(() => {
    if (isPublicRoute) {
      setGeneralStylesError(null);
      return undefined;
    }

    let active = true;
    setGeneralStylesError(null);
    import('./styles/General/index.css')
      .catch(error => {
        console.error('No se pudieron cargar los estilos de la aplicación:', error);
        if (active) setGeneralStylesError(error);
      });

    return () => {
      active = false;
    };
  }, [isPublicRoute]);

  if (!isPublicRoute && generalStylesError) {
    return (
      <div
        role="alert"
        style={{
          position: 'fixed',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: '#ffffff',
          color: '#334155',
          textAlign: 'center',
        }}
      >
        <div>
          <p>No se pudieron cargar los estilos. Recarga la página para intentarlo de nuevo.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Recargar página
          </button>
        </div>
      </div>
    );
  }

  if (!isPublicRoute && loading) {
    return <LoadingOverlay message="" />;
  }

  return (
    <ErrorBoundary>
      <DrawerProvider>
        <Suspense fallback={<RouteContentFallback />}>
          <AppRoutes />
        </Suspense>
        {!isPublicRoute && <GlobalExpenseBubble />}
      </DrawerProvider>
    </ErrorBoundary>
  );
}

// =============================================
// APP SHELL
// =============================================
function AppShell() {
  const location = useLocation();
  return (
    <>
      <AppUpdateNotice />
      {location.pathname === '/terms-and-conditions'
        ? <TermsAndConditions />
        : location.pathname === '/privacy-policy'
          ? <PrivacyPolicy />
          : <AppContent />}
    </>
  );
}

// =============================================
// APP PRINCIPAL
// =============================================
function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ConfirmProvider>
        <SessionProvider>
          <>
            <AppNavigationBridge />
            <AppShell />
            <NetworkStatusBanner />
          </>
        </SessionProvider>
      </ConfirmProvider>
    </BrowserRouter>
  );
}

export default App;