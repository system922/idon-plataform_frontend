import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../context/SessionContext';
import { useBusinessNavigation } from './useBusinessNavigation';

const BUSINESS_WIDE_ROLE_CODES = new Set([
  'admin',
  'administrator',
  'administrador',
  'business_admin',
  'business-administrator',
  'admin_business',
]);

function hasBusinessWideSalesAccess(user) {
  if (
    user?.isOwner === true ||
    user?.is_owner === true ||
    user?.business?.isOwner === true ||
    user?.business?.is_owner === true ||
    String(user?.userType || '').toLowerCase() === 'owner'
  ) {
    return true;
  }

  const role = [user?.roleCode, user?.role_code, user?.role]
    .find(value => typeof value === 'string' && value.trim());
  return BUSINESS_WIDE_ROLE_CODES.has(String(role || '').trim().toLowerCase());
}

export default function useEinvoicingPageAccess(pageCode, moduleCode = 'einvoicing') {
  const {
    user,
    activeBranchId,
    activeEmissionPointId,
    activeCashSession,
    selectedBusiness,
  } = useSession();
  const { hasAccess, getPagePermissions } = useBusinessNavigation();
  const [branchFilter, setBranchFilter] = useState('all');
  useEffect(() => {
    setBranchFilter('all');
  }, [selectedBusiness?.id]);
  const hasBusinessWideRole = hasBusinessWideSalesAccess(user);
  const hasAccountingSriRead = moduleCode === 'einvoicing' &&
    hasAccess('accounting', 'accounting.sri', 'read');
  const pagePermissions = getPagePermissions(moduleCode, pageCode);
  const canRead = pagePermissions.canView === true || hasAccountingSriRead;
  const canCreate = pagePermissions.canCreate === true;
  const canUpdate = pagePermissions.canEdit === true;
  const canDelete = pagePermissions.canDelete === true;

  const withReadScope = useCallback(path => {
    const [pathname, existingQuery = ''] = path.split('?');
    const params = new URLSearchParams(existingQuery);

    if (hasBusinessWideRole) {
      if (branchFilter !== 'all') params.set('branch_id', branchFilter);
    } else if (!hasAccountingSriRead) {
      const branchId = activeCashSession?.branch_id ??
        activeCashSession?.branchId ?? activeBranchId;
      const emissionPointId = activeCashSession?.emission_point_id ??
        activeCashSession?.emissionPointId ?? activeEmissionPointId;
      if (branchId) params.set('branch_id', String(branchId));
      if (emissionPointId) params.set('emission_point_id', String(emissionPointId));
    }
    if (hasAccountingSriRead) params.set('accounting_sri_scope', '1');

    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }, [
    activeBranchId,
    activeCashSession,
    activeEmissionPointId,
    branchFilter,
    hasAccountingSriRead,
    hasBusinessWideRole,
    selectedBusiness?.id,
  ]);

  return {
    canRead,
    canCreate,
    canUpdate,
    canDelete,
    branchFilter,
    setBranchFilter,
    showBranchFilter: hasBusinessWideRole && moduleCode === 'einvoicing',
    businessId: selectedBusiness?.id,
    withReadScope,
  };
}
