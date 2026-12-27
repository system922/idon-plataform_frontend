import {
  applyInboxAccessToNavigation,
  hasAnyInboxPushEnabled,
  hasInboxNotificationsFeatureEnabled,
  hasInboxPushEnabled,
} from './inboxFeatureAccess';

const enabledBusiness = {
  module_codes: ['notifications'],
  feature_details: [{ code: 'notifications.push', is_premium: false }],
};

test('requires the notifications module and its non-premium push feature', () => {
  expect(hasInboxPushEnabled(enabledBusiness)).toBe(true);
  expect(hasInboxPushEnabled({
    ...enabledBusiness,
    module_codes: [],
  })).toBe(false);
  expect(hasInboxPushEnabled({
    ...enabledBusiness,
    feature_details: [{ code: 'notifications.push', is_premium: true }],
  })).toBe(false);
  expect(hasInboxPushEnabled({
    module_codes: ['notifications'],
    feature_codes: ['notifications.push'],
  })).toBe(false);
});

test('detects an eligible business in a consolidated list', () => {
  expect(hasAnyInboxPushEnabled([
    { module_codes: ['inventory'], feature_details: [] },
    enabledBusiness,
  ])).toBe(true);
  expect(hasAnyInboxPushEnabled([
    { module_codes: ['notifications'], feature_details: [] },
  ])).toBe(false);
});

test('allows an active notification feature to trigger the role access check', () => {
  expect(hasInboxNotificationsFeatureEnabled({
    module_codes: ['notifications'],
    feature_details: [{ code: 'notifications.email', is_premium: false }],
  })).toBe(true);
  expect(hasInboxNotificationsFeatureEnabled({
    module_codes: ['notifications'],
    feature_details: [{ code: 'notifications.scheduled', is_premium: false }],
  })).toBe(true);
  expect(hasInboxNotificationsFeatureEnabled({
    module_codes: ['notifications'],
    feature_details: [{ code: 'notifications.push', is_premium: true }],
  })).toBe(false);
  expect(hasInboxNotificationsFeatureEnabled({
    module_codes: ['inventory'],
    feature_details: [{ code: 'notifications.email', is_premium: false }],
  })).toBe(false);
});

test('navigation visibility follows inbox access and adds the owner-authorized push page', () => {
  const navigation = { modules: [{ code: 'core', pages: [] }] };
  const enabled = applyInboxAccessToNavigation(navigation, { canView: true });

  expect(enabled.modules.find(module => module.code === 'notifications').pages)
    .toEqual([expect.objectContaining({
      code: 'notifications.push',
      permissions: { canView: true },
    })]);

  const disabled = applyInboxAccessToNavigation({
    modules: [{
      code: 'notifications',
      pages: [{
        code: 'notifications.push',
        permissions: { canView: true },
      }],
    }],
  }, { canView: false });
  expect(disabled.modules[0].pages[0].permissions.canView).toBe(false);
});
