export function resolveBusinessStatusBusinessId({
  isOwner,
  pathname,
  search,
  selectedBusiness,
  user,
}) {
  if (isOwner) {
    const businessIdFromQuery = new URLSearchParams(search).get('businessId');
    const businessIdFromPath = pathname.match(/^\/owner\/features\/([^/]+)/)?.[1];
    const businessId =
      businessIdFromQuery ||
      businessIdFromPath ||
      (selectedBusiness?.id ?? user?.businessId);

    return businessId == null ? '' : String(businessId);
  }

  const businessId = selectedBusiness?.id ?? user?.businessId;
  return businessId == null ? '' : String(businessId);
}

export function getBusinessStatusAccessRedirect(status, isOwner, payload, businessId) {
  const payloadText = [
    payload?.code,
    payload?.error,
    payload?.message,
    payload?.data?.code,
    payload?.data?.error,
    payload?.data?.message,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const isSuspendedOrInvalidTenant =
    payloadText.includes('business_suspended') ||
    payloadText.includes('negocio suspendido') ||
    payloadText.includes('suspended') ||
    payloadText.includes('business access denied') ||
    payloadText.includes('tenant schema is invalid');

  if (isSuspendedOrInvalidTenant) {
    if (isOwner) {
      return businessId
        ? `/owner/idon-news?businessSuspendedId=${encodeURIComponent(businessId)}`
        : '/owner/idon-news';
    }
    return '/app/business-suspended';
  }

  if (status !== 403) return null;
  return isOwner ? '/owner/idon-news' : '/app/no-access';
}
