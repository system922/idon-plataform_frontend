import usePagePermissions from '../../hooks/usePagePermissions';

export default function PermissionGate({
  moduleCode,
  pageCode,
  action = 'read',
  children,
  fallback = null,
}) {
  const permissions = usePagePermissions(moduleCode, pageCode);
  const allowed = permissions.hasAction(action);
  return allowed ? children : fallback;
}
