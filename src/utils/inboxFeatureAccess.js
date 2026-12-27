function codesFrom(business, key, objectKey) {
  const directCodes = business?.[key];
  if (Array.isArray(directCodes)) {
    return directCodes.map(value => (
      typeof value === 'string' ? value : value?.code
    )).filter(Boolean);
  }

  const values = business?.[objectKey];
  return Array.isArray(values)
    ? values.map(value => typeof value === 'string' ? value : value?.code).filter(Boolean)
    : [];
}

export function getInboxPushFeatureSignature(business) {
  const modules = codesFrom(business, 'module_codes', 'modules').sort();
  const featureDetails = business?.feature_details || business?.features;
  const features = Array.isArray(featureDetails)
    ? featureDetails.map(feature => (
      typeof feature === 'string'
        ? [feature, null]
        : [feature?.code || '', feature?.is_premium ?? feature?.isPremium ?? null]
    )).sort(([codeA, premiumA], [codeB, premiumB]) =>
      codeA.localeCompare(codeB) || String(premiumA).localeCompare(String(premiumB))
    )
    : [];
  return JSON.stringify([modules, features]);
}

export function hasInboxPushEnabled(business) {
  const modules = codesFrom(business, 'module_codes', 'modules');
  if (!modules.includes('notifications')) return false;

  const featureDetails = business?.feature_details || business?.features;
  if (!Array.isArray(featureDetails)) return false;

  return featureDetails.some(feature =>
    typeof feature === 'object' &&
    feature?.code === 'notifications.push' &&
    (feature.is_premium === false || feature.isPremium === false)
  );
}

export function hasInboxNotificationsFeatureEnabled(business) {
  const modules = codesFrom(business, 'module_codes', 'modules');
  if (!modules.includes('notifications')) return false;

  const featureDetails = business?.feature_details || business?.features;
  if (!Array.isArray(featureDetails)) return false;

  return featureDetails.some(feature => {
    const code = typeof feature === 'string' ? feature : feature?.code;
    if (code === 'notifications.push') {
      return typeof feature === 'object' &&
        (feature.is_premium === false || feature.isPremium === false);
    }
    return code === 'notifications.email' || code === 'notifications.scheduled';
  });
}

export function hasAnyInboxPushEnabled(businesses) {
  return Array.isArray(businesses) && businesses.some(hasInboxPushEnabled);
}

export function applyInboxAccessToNavigation(navigation, access) {
  const modules = Array.isArray(navigation?.modules)
    ? navigation.modules.map(module => ({ ...module, pages: [...(module.pages || [])] }))
    : [];
  const canView = access?.canView === true || access?.enabledInbox === true;
  let notificationsModule = modules.find(module => module.code === 'notifications');

  if (!canView) {
    if (notificationsModule) {
      notificationsModule.pages = notificationsModule.pages.map(page =>
        page.code === 'notifications.push'
          ? { ...page, permissions: { ...page.permissions, canView: false } }
          : page
      );
    }
    return { ...navigation, modules };
  }

  if (!notificationsModule) {
    notificationsModule = {
      code: 'notifications',
      name: 'Notificaciones',
      pages: [],
    };
    modules.push(notificationsModule);
  }

  const pushPage = notificationsModule.pages.find(
    page => page.code === 'notifications.push'
  );
  if (pushPage) {
    pushPage.permissions = { ...pushPage.permissions, canView: true };
  } else {
    notificationsModule.pages.push({
      code: 'notifications.push',
      name: 'Notificaciones push',
      path: '/alertas-notificaciones',
      permissions: { canView: true },
    });
  }

  return { ...navigation, modules };
}
