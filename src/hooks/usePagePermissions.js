import { useBusinessNavigation } from './useBusinessNavigation';

export default function usePagePermissions(moduleCode, pageCode) {
  const {
    hasAccess,
    getPagePermissions,
    getSpecialActions,
    canPerformSpecialAction,
  } = useBusinessNavigation();

  const permissions = getPagePermissions(moduleCode, pageCode);

  return {
    canView: permissions.canView === true,
    canCreate: permissions.canCreate === true,
    canUpdate: permissions.canEdit === true,
    canEdit: permissions.canEdit === true,
    canDelete: permissions.canDelete === true,
    hasAction: action => hasAccess(moduleCode, pageCode, action),
    specialActions: getSpecialActions(moduleCode, pageCode),
    canPerformSpecialAction: actionName =>
      canPerformSpecialAction(moduleCode, pageCode, actionName),
  };
}
