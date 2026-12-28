import {
  getBusinessStatusAccessRedirect,
  resolveBusinessStatusBusinessId,
} from './businessStatusRouting';

describe('resolveBusinessStatusBusinessId', () => {
  const ownerContext = {
    isOwner: true,
    pathname: '/owner/dashboard',
    search: '',
    selectedBusiness: null,
    user: {},
  };

  test('uses the owner URL businessId before session context', () => {
    expect(resolveBusinessStatusBusinessId({
      ...ownerContext,
      search: '?businessId=url-business',
      selectedBusiness: { id: 'selected-business' },
      user: { businessId: 'user-business' },
    })).toBe('url-business');
  });

  test('uses feature-route ID, then selected business and user context', () => {
    expect(resolveBusinessStatusBusinessId({
      ...ownerContext,
      pathname: '/owner/features/path-business/modules',
      selectedBusiness: { id: 'selected-business' },
      user: { businessId: 'user-business' },
    })).toBe('path-business');
    expect(resolveBusinessStatusBusinessId({
      ...ownerContext,
      selectedBusiness: { id: 42 },
      user: { businessId: 'user-business' },
    })).toBe('42');
    expect(resolveBusinessStatusBusinessId({
      ...ownerContext,
      user: { businessId: 'user-business' },
    })).toBe('user-business');
  });

  test('returns no owner context instead of inventing a business ID', () => {
    expect(resolveBusinessStatusBusinessId(ownerContext)).toBe('');
  });

  test('resolves employee business context from session', () => {
    expect(resolveBusinessStatusBusinessId({
      ...ownerContext,
      isOwner: false,
      selectedBusiness: { id: 42 },
      user: { businessId: 'user-business' },
    })).toBe('42');
  });
});

describe('getBusinessStatusAccessRedirect', () => {
  test('sends suspended employee access to the suspended page', () => {
    expect(getBusinessStatusAccessRedirect(403, false, {
      message: 'SYSTEM DESIGN: Business access denied or tenant schema is invalid',
    })).toBe('/app/business-suspended');
  });

  test('recognizes an explicit suspended business code', () => {
    expect(getBusinessStatusAccessRedirect(403, true, {
      code: 'BUSINESS_SUSPENDED',
    }, 'business-1')).toBe('/owner/idon-news?businessSuspendedId=business-1');
  });

  test('keeps an owner session and returns to the owner landing page on 403', () => {
    expect(getBusinessStatusAccessRedirect(403, true)).toBe('/owner/idon-news');
  });

  test('sends a non-owner with denied business access to no-access', () => {
    expect(getBusinessStatusAccessRedirect(403, false)).toBe('/app/no-access');
  });

  test('does not treat other failures as authorization redirects', () => {
    expect(getBusinessStatusAccessRedirect(500, true)).toBeNull();
    expect(getBusinessStatusAccessRedirect(401, true)).toBeNull();
  });
});
