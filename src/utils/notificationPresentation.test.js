import {
  notificationActionLabel,
  normalizeInboxActionUrl,
  presentNotificationDetails,
  resolveInboxActionUrl,
} from './notificationPresentation';

test('presents security details with translated labels and without raw identifiers or JSON', () => {
  const rows = presentNotificationDetails({
    type: 'CUSTOM',
    details: {
      subtype: 'ROLE_OR_PERMISSION_CHANGED',
      actorId: '123e4567-e89b-12d3-a456-426614174002',
      actorName: 'Ana Pérez',
      actorEmail: 'ana@example.test',
      businessId: '123e4567-e89b-12d3-a456-426614174001',
      businessName: 'Negocio de prueba',
      oldRoleId: 1,
      oldRoleName: 'Cajero',
      newRoleId: 2,
      newRoleName: 'Administrador',
      changedFields: ['permissions', 'name'],
      changedFieldsLabels: ['Permisos', 'Nombre'],
      firstSeenAt: '2026-12-23T13:19:00-05:00',
      lastSeenAt: '2026-12-23T13:21:00-05:00',
      ipHash: 'secret-hash',
    },
  });
  const content = rows.map(row => `${row.label}: ${row.value}`).join('\n');

  expect(content).toContain('Usuario responsable: Ana Pérez · ana@example.test');
  expect(content).toContain('Negocio: Negocio de prueba');
  expect(content).toContain('Rol anterior: Cajero');
  expect(content).toContain('Rol nuevo: Administrador');
  expect(content).toContain('Campos modificados: Permisos, Nombre');
  expect(content).toContain('23/12/2026');
  expect(content).not.toContain('123e4567-e89b-12d3-a456-426614174');
  expect(content).not.toContain('["permissions"');
  expect(content).not.toContain('secret-hash');
});

test('provides a type-specific action label and normalizes legacy internal routes', () => {
  expect(notificationActionLabel({
    details: { subtype: 'ROLE_OR_PERMISSION_CHANGED' },
  })).toBe('Ir a Roles y permisos');
  expect(normalizeInboxActionUrl('/app/roles-permisos')).toBe('/core/core.roles');
  expect(normalizeInboxActionUrl('/inventario')).toBe('/app/inventory');
});

test('resolves canonical inbox action routes in the active app or owner layout', () => {
  expect(resolveInboxActionUrl('/core/core.roles')).toBe('/app/core/core.roles');
  expect(resolveInboxActionUrl('/core/core.roles', {
    ownerLayout: true,
    businessId: 'business-1',
  })).toBe('/owner/roles?businessId=business-1');
  expect(resolveInboxActionUrl('/core/core.audit_log', {
    ownerLayout: true,
    businessId: 'business-1',
  })).toBe('/owner/audit?businessId=business-1');
});
