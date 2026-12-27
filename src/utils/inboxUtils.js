export function sortInboxPreview(items = []) {
  return [...items].sort((a, b) => {
    if (Boolean(a.isRead) !== Boolean(b.isRead)) return a.isRead ? 1 : -1;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export function groupInboxPreview(items = [], windowMs = 5 * 60 * 1000) {
  const groups = [];
  const groupsByType = new Map();

  items.forEach(item => {
    const type = String(item.type || '');
    const subtype = String(item.details?.subtype || item.subtype || '');
    const timestamp = Date.parse(item.createdAt);

    if ((!type && !subtype) || !Number.isFinite(timestamp)) {
      groups.push({
        key: `${item.source}:${item.id}`,
        items: [item],
      });
      return;
    }

    const typeKey = `${item.source}:${type}:${subtype}`;
    const matchingGroups = groupsByType.get(typeKey) || [];
    let group = matchingGroups.find(candidate => (
      Math.max(candidate.latestTimestamp, timestamp)
        - Math.min(candidate.earliestTimestamp, timestamp) <= windowMs
    ));

    if (!group) {
      group = {
        key: `${typeKey}:${item.id}`,
        items: [],
        earliestTimestamp: timestamp,
        latestTimestamp: timestamp,
      };
      matchingGroups.push(group);
      groupsByType.set(typeKey, matchingGroups);
      groups.push(group);
    }

    group.items.push(item);
    group.earliestTimestamp = Math.min(group.earliestTimestamp, timestamp);
    group.latestTimestamp = Math.max(group.latestTimestamp, timestamp);
  });

  return groups;
}

export function formatInboxTime(value, now = Date.now()) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.round((timestamp - now) / 1000);
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  const formatter = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return formatter.format(Math.round(seconds / size), unit);
    }
  }
  return formatter.format(seconds, 'second');
}

export function isAllowedInboxActionUrl(value) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /[\r\n]/.test(value)
  ) return false;
  return [
    '/app',
    '/owner',
    '/alertas-notificaciones',
    '/core',
    '/pos',
    '/account/billing',
  ]
    .some(prefix => value === prefix || value.startsWith(`${prefix}/`) || value.startsWith(`${prefix}?`));
}

export function formatInboxDetailValue(value) {
  if (value == null || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}
