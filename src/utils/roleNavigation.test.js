import {
  BUSINESS_DASHBOARD_PATH,
  getRoleDashboardPath,
  resolveBusinessRoutePath,
} from './roleNavigation';

test('resolves dashboard destination in the authenticated role space', () => {
  expect(getRoleDashboardPath({ userType: 'admin_idon' })).toBe('/admin/dashboard');
  expect(getRoleDashboardPath({ isOwner: true })).toBe('/owner/dashboard');
  expect(getRoleDashboardPath({ userType: 'business', roleCode: 'admin' }))
    .toBe(BUSINESS_DASHBOARD_PATH);
});

test('normalizes configured and relative business paths to the app route space', () => {
  expect(resolveBusinessRoutePath('/app/core/core.dashboard', '/app/fallback'))
    .toBe(BUSINESS_DASHBOARD_PATH);
  expect(resolveBusinessRoutePath('/core/core.dashboard', '/app/fallback'))
    .toBe(BUSINESS_DASHBOARD_PATH);
  expect(resolveBusinessRoutePath('core/core.dashboard', '/app/fallback'))
    .toBe(BUSINESS_DASHBOARD_PATH);
  expect(resolveBusinessRoutePath('', '/app/fallback')).toBe('/app/fallback');
  expect(resolveBusinessRoutePath('  ', '/app/fallback')).toBe('/app/fallback');
});
