const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const SUBTYPE_LABELS = {
  UNAUTHORIZED_ACCESS: 'Acceso no autorizado',
  LOGIN_FAILURE: 'Intentos de inicio de sesión fallidos',
  ROLE_OR_PERMISSION_CHANGED: 'Cambio de rol o permisos',
  CASH_VARIANCE: 'Diferencia en cierre de caja',
};

const FIELD_LABELS = {
  action: 'Acción',
  branchName: 'Sucursal',
  businessName: 'Negocio',
  changedFieldsLabels: 'Campos modificados',
  code: 'Código',
  counted: 'Total contado',
  count: 'Incidencias',
  description: 'Descripción',
  diff: 'Diferencia',
  expected: 'Total esperado',
  feature: 'Funcionalidad',
  firstSeenAt: 'Primera incidencia',
  lastSeenAt: 'Última incidencia',
  message: 'Descripción',
  newRoleName: 'Rol nuevo',
  occurredAt: 'Fecha y hora',
  oldRoleName: 'Rol anterior',
  productName: 'Producto',
  roleName: 'Rol afectado',
  severity: 'Severidad',
  statusCode: 'Respuesta',
  stockActual: 'Stock actual',
  stockMinimo: 'Stock mínimo',
  subtype: 'Tipo de evento',
  targetUserName: 'Usuario afectado',
  title: 'Evento',
  windowEnd: 'Fin del periodo',
  windowStart: 'Inicio del periodo',
};

const FIELD_VALUE_LABELS = {
  action: {
    close: 'Cierre',
    create: 'Creación',
    delete: 'Eliminación',
    login: 'Inicio de sesión',
    read: 'Consulta',
    update: 'Actualización',
  },
  feature: {
    'core.roles': 'Roles y permisos',
    'core.users': 'Usuarios',
    'notifications.email': 'Notificaciones por correo',
    'notifications.push': 'Notificaciones push',
    'pos.cash_register': 'Caja',
  },
};

const HIDDEN_KEYS = new Set([
  '_requiredPermissionGroups',
  'actorId',
  'businessId',
  'branchId',
  'changedFields',
  'closingId',
  'emissionPointId',
  'identifierHash',
  'ipHash',
  'method',
  'newRoleId',
  'oldRoleId',
  'previousBranchIds',
  'productId',
  'requestId',
  'route',
  'sessionId',
  'targetRoleId',
  'userAgentHash',
  'branchIds',
  'businessIds',
]);

const DATE_KEYS = new Set([
  'firstSeenAt',
  'lastSeenAt',
  'occurredAt',
  'windowEnd',
  'windowStart',
]);
const MONEY_KEYS = new Set(['counted', 'diff', 'expected']);
const CHANGED_FIELD_LABELS = {
  branch_assignments: 'Sucursales asignadas',
  description: 'Descripción',
  email: 'Correo',
  features: 'Funcionalidades',
  is_active: 'Estado',
  modules: 'Módulos',
  name: 'Nombre',
  permissions: 'Permisos',
  role_id: 'Rol',
};

function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function formatDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'No disponible';
  return new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

function formatMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'No disponible';
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

function changedFieldsValue(details) {
  const fields = Array.isArray(details.changedFieldsLabels)
    ? details.changedFieldsLabels
    : Array.isArray(details.changedFields)
      ? details.changedFields.map(field => CHANGED_FIELD_LABELS[field] || String(field))
      : [];
  return fields.length ? fields.join(', ') : 'No disponible';
}

function displayText(value) {
  if (typeof value !== 'string') return '';
  return isUuid(value) ? '' : value;
}

export function presentNotificationDetails(notification) {
  const details = notification?.details;
  if (!details || typeof details !== 'object' || Array.isArray(details)) return [];

  const rows = [];
  const consumed = new Set();
  const add = (key, label, value) => {
    rows.push({
      key,
      label,
      value: value == null || value === '' ? 'No disponible' : value,
    });
    consumed.add(key);
  };
  const actorName = displayText(details.actorName);
  const actorEmail = displayText(details.actorEmail);
  if (details.actorId || details.actorName || details.actorEmail) {
    add(
      'actor',
      'Usuario responsable',
      [actorName, actorEmail].filter(Boolean).join(' · ')
    );
    ['actorId', 'actorName', 'actorEmail'].forEach(key => consumed.add(key));
  }

  const businessName = displayText(details.businessName);
  if (details.businessId || details.businessName) {
    add('business', 'Negocio', businessName);
    consumed.add('businessId');
    consumed.add('businessName');
  }

  const targetUserName = displayText(details.targetUserName);
  if (details.targetUserId || details.targetUserName) {
    add('targetUser', 'Usuario afectado', targetUserName);
    consumed.add('targetUserId');
    consumed.add('targetUserName');
  }

  const isRoleDefinitionEvent =
    details.affectedRoleId != null || details.targetRoleId != null || details.roleId != null;
  for (const [idKey, nameKey, label] of [
    ['oldRoleId', 'oldRoleName', 'Rol anterior'],
    ['newRoleId', 'newRoleName', 'Rol nuevo'],
  ]) {
    if (details[idKey] != null || details[nameKey]) {
      if (!isRoleDefinitionEvent) {
        add(nameKey, label, displayText(details[nameKey]));
      }
      consumed.add(idKey);
      consumed.add(nameKey);
    }
  }

  const affectedRoleName = displayText(
    details.affectedRoleName || details.roleName
  );
  if (
    details.affectedRoleId != null ||
    details.targetRoleId != null ||
    details.roleId != null ||
    details.affectedRoleName ||
    details.roleName
  ) {
    add('affectedRole', 'Rol afectado', affectedRoleName);
    ['affectedRoleId', 'targetRoleId', 'roleId', 'affectedRoleName', 'roleName']
      .forEach(key => consumed.add(key));
  }

  if (details.changedFieldsLabels || details.changedFields) {
    add('changedFields', 'Campos modificados', changedFieldsValue(details));
    consumed.add('changedFields');
    consumed.add('changedFieldsLabels');
  }

  Object.entries(details).forEach(([key, rawValue]) => {
    if (consumed.has(key) || HIDDEN_KEYS.has(key) || /hash/i.test(key)) return;
    if (key.endsWith('Id') || rawValue == null || typeof rawValue === 'object') return;

    let value = rawValue;
    if (key === 'subtype') value = SUBTYPE_LABELS[value] || value;
    if (DATE_KEYS.has(key)) value = formatDate(value);
    if (MONEY_KEYS.has(key)) value = formatMoney(value);
    if (key === 'feature') value = FIELD_VALUE_LABELS.feature[value] || value.replace(/\./g, ' · ');
    if (key === 'action') value = FIELD_VALUE_LABELS.action[value] || value;
    if (key === 'statusCode') {
      value = Number(value) === 403 ? 'Acceso denegado (403)' : `Respuesta ${value}`;
    }
    if (typeof value === 'string' && isUuid(value)) return;

    const label = FIELD_LABELS[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, character => character.toUpperCase());
    rows.push({ key, label, value: String(value) });
  });

  return rows;
}

export function notificationActionLabel(notification) {
  const subtype = notification?.details?.subtype;
  if (subtype === 'ROLE_OR_PERMISSION_CHANGED') return 'Ir a Roles y permisos';
  if (subtype === 'UNAUTHORIZED_ACCESS' || subtype === 'LOGIN_FAILURE') {
    return 'Ver en Auditoría';
  }
  if (subtype === 'CASH_VARIANCE') return 'Ir al cierre de caja';
  if (['INVENTORY_LOW_STOCK', 'INVENTORY_OUT_OF_STOCK'].includes(notification?.type)) {
    return 'Ir a Inventario';
  }
  return 'Ver información';
}

export function normalizeInboxActionUrl(value) {
  const legacyUrls = {
    '/app/pos/cash_register': '/pos/pos.cash_register',
    '/app/roles-permisos': '/core/core.roles',
    '/auditoria': '/core/core.audit_log',
    '/inventario': '/app/inventory',
    '/app/inventory': '/inventory',
  };
  if (legacyUrls[value]) return legacyUrls[value];
  if (value?.startsWith('/app/core/')) return value.slice(4);
  if (value?.startsWith('/app/pos/')) return value.slice(4);
  return value;
}

export function resolveInboxActionUrl(value, {
  ownerLayout = false,
  businessId = null,
  ownerBusinessNavigation = {},
} = {}) {
  const actionUrl = normalizeInboxActionUrl(value);
  if (!ownerLayout) {
    if (actionUrl === '/alertas-notificaciones') return '/app/alertas-notificaciones';
    if (
      actionUrl === '/inventory' ||
      actionUrl?.startsWith('/core/') ||
      actionUrl?.startsWith('/pos/') ||
      actionUrl?.startsWith('/notifications/')
    ) {
      return `/app${actionUrl}`;
    }
    return actionUrl;
  }

  const businessQuery = businessId
    ? `?businessId=${encodeURIComponent(businessId)}`
    : '';
  if (actionUrl === '/alertas-notificaciones') {
    return `/owner/alertas-notificaciones${businessQuery}`;
  }
  if (actionUrl === '/account/billing') {
    return `/owner/profile?section=billing${businessQuery ? `&${businessQuery.slice(1)}` : ''}`;
  }
  if (actionUrl === '/core/core.roles') return `/owner/roles${businessQuery}`;
  if (actionUrl === '/core/core.audit_log') return `/owner/audit${businessQuery}`;
  const ownerFeatureActions = {
    '/inventory': ['reports', 'reports.inventory'],
    '/pos/pos.sales': ['reports', 'reports.sales'],
    '/pos/pos.einvoicing': ['einvoicing', 'einvoicing.status'],
  };
  const ownerFeature = ownerFeatureActions[actionUrl];
  if (ownerFeature && businessId) {
    const [moduleCode, pageCode] = ownerFeature;
    const page = ownerBusinessNavigation[String(businessId)]
      ?.modules
      ?.find(module => module.code === moduleCode)
      ?.pages
      ?.find(candidate => candidate.code === pageCode);
    return page?.permissions?.canView === true
      ? `/owner/features/${encodeURIComponent(businessId)}/${moduleCode}/${pageCode}`
      : null;
  }
  if (actionUrl === '/pos/pos.cash_register') {
    const shiftsPage = ownerBusinessNavigation[String(businessId)]
      ?.modules
      ?.find(module => module.code === 'reports')
      ?.pages
      ?.find(page => page.code === 'reports.shifts');
    return shiftsPage?.permissions?.canView === true && businessId
      ? `/owner/features/${encodeURIComponent(businessId)}/reports/reports.shifts`
      : `/owner/audit${businessQuery}`;
  }
  if (actionUrl?.startsWith('/notifications/')) {
    const pageCode = actionUrl.slice('/notifications/'.length);
    const page = ownerBusinessNavigation[String(businessId)]
      ?.modules
      ?.find(module => module.code === 'notifications')
      ?.pages
      ?.find(candidate => candidate.code === pageCode);
    return page?.permissions?.canView === true && businessId
      ? `/owner/features/${encodeURIComponent(businessId)}/notifications/${encodeURIComponent(pageCode)}`
      : null;
  }
  if (actionUrl?.startsWith('/owner/')) return actionUrl;
  return null;
}
