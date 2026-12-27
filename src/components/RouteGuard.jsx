// src/components/RouteGuard.jsx
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import { useBusinessNavigation } from '../hooks/useBusinessNavigation';
import AccessDeniedPage from '../pages/business/AccessDeniedPage';
import LoadingOverlay from './General/LoadingOverlay';


/**
 * Componente que protege las rutas verificando si el usuario tiene acceso
 * al módulo/página que está intentando visitar.
 */
export default function RouteGuard({
  children,
  moduleCode,
  pageCode,
  pageCodes = [],
  action = 'read',
}) {
  const { isAuthenticated, loading } = useSession();
  const location = useLocation();
  const { hasAccess, isLoading } = useBusinessNavigation();
  const resolvedPageCode = pageCode ||
    location.pathname.split('/').filter(Boolean).pop();
  const hasAccessToAlternativePage = pageCodes.some(code =>
    hasAccess(moduleCode, code, action)
  );
  const authorized = (!moduleCode && !resolvedPageCode) ||
    hasAccess(moduleCode, resolvedPageCode, action) ||
    hasAccessToAlternativePage ||
    (moduleCode === 'einvoicing' &&
      ['einvoicing.status', 'einvoicing.credit_notes', 'einvoicing.debit_notes', 'einvoicing.void']
        .includes(resolvedPageCode) &&
      action === 'read' &&
      hasAccess('accounting', 'accounting.sri', 'read'));

  // Si no está autenticado, redirigir al login
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (loading || isLoading) {
    return <LoadingOverlay message="" />;
  }

  // Si no tiene acceso, mostrar página de Acceso Denegado (con auditoría)
  if (!authorized) {
    return (
      <AccessDeniedPage 
        moduleCode={moduleCode}
        pageCode={resolvedPageCode}
        attemptedPath={location.pathname}
      />
    );
  }

  return children;
}

export function PlatformAdminRouteGuard({ children }) {
  const { user, isAuthenticated, loading } = useSession();
  const location = useLocation();

  if (loading) {
    return <LoadingOverlay message="" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user?.userType !== 'admin_idon') {
    const isOwner = user?.isOwner === true ||
      user?.is_owner === true ||
      user?.userType === 'owner';
    return <Navigate to={isOwner ? '/owner/idon-news' : '/app/idon-news'} replace />;
  }

  return children;
}