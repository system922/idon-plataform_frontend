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

export function getBusinessStatusAccessRedirect(status, isOwner) {
  if (status !== 403) return null;
  return isOwner ? '/owner/idon-news' : '/app/no-access';
}
