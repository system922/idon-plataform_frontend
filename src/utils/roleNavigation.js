export const BUSINESS_DASHBOARD_PATH = '/app/core/core.dashboard';

export function getRoleDashboardPath(user) {
  if (user?.userType === 'admin_idon') {
    return '/admin/dashboard';
  }

  const isOwner = user?.isOwner === true ||
    user?.is_owner === true ||
    user?.business?.isOwner === true ||
    user?.business?.is_owner === true ||
    [user?.roleCode, user?.role_code, user?.role, user?.userType]
      .some(role => typeof role === 'string' && role.trim().toLowerCase() === 'owner');

  return isOwner ? '/owner/dashboard' : BUSINESS_DASHBOARD_PATH;
}

export function resolveBusinessRoutePath(rawPath, fallback) {
  if (!rawPath) return fallback;
  const path = String(rawPath).trim();
  if (!path) return fallback;
  if (path === '/app' || path.startsWith('/app/')) return path;

  return `/app/${path.replace(/^\/+/, '')}`;
}
