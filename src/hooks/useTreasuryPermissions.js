import { useMemo } from 'react';
import { useSession } from '../context/SessionContext';
import { useBusinessNavigation } from './useBusinessNavigation';

const ACTION_KEYS = {
  read: 'canView',
  create: 'canCreate',
  update: 'canEdit',
  delete: 'canDelete',
};
const EMPTY_PERMISSIONS = {
  canView: false,
  canCreate: false,
  canEdit: false,
  canDelete: false,
};

function roleMatches(user, roles) {
  const candidates = [
    user?.roleCode,
    user?.role_code,
    user?.roleName,
    user?.role_name,
    user?.role,
    user?.userType,
  ];
  return candidates.some(value =>
    typeof value === 'string' && roles.includes(value.trim().toLowerCase())
  );
}

export function useTreasuryPermissions(featureCode) {
  const { user } = useSession();
  const { navData, getPagePermissions, isLoading } = useBusinessNavigation();
  const pageExists = Boolean(navData?.modules
    ?.find(module => module.code === 'accounting')
    ?.pages?.some(page => page.code === featureCode));
  const isOwner = user?.isOwner === true ||
    user?.is_owner === true ||
    roleMatches(user, ['owner']);
  const isAdministrator = roleMatches(user, [
    'admin',
    'administrator',
    'administrador',
    'administrador de negocio',
    'administrador del negocio',
    'business_admin',
    'business-administrator',
    'admin_business',
  ]);
  const isCashier = roleMatches(user, ['cashier', 'cajero', 'cajera', 'cashier_clerk']);
  const permissions = pageExists
    ? getPagePermissions('accounting', featureCode)
    : EMPTY_PERMISSIONS;

  return useMemo(() => ({
    isLoading,
    isOwner,
    isAdministrator,
    isBusinessWide: isOwner || isAdministrator,
    isCashier,
    pageExists,
    can(action = 'read') {
      const actionKey = ACTION_KEYS[action];
      if (!actionKey || !pageExists) return false;
      return isOwner ||
        (isAdministrator && action === 'read') ||
        permissions[actionKey] === true;
    },
  }), [
    isLoading,
    isOwner,
    isAdministrator,
    isCashier,
    pageExists,
    permissions,
  ]);
}
