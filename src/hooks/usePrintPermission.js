import { useBusinessNavigation } from './useBusinessNavigation';

export function usePrintPermission(moduleCode, pageCode, action = 'create') {
  const { hasAccess } = useBusinessNavigation();
  return hasAccess(moduleCode, pageCode, action);
}
