const ROLE_LABELS = {
  owner: 'Dueño',
  admin: 'Administrador',
  superadmin: 'Superadministrador',
  super_admin: 'Superadministrador',
  admin_idon: 'Superadministrador',
  cashier: 'Cajero',
  cajero: 'Cajero',
  cajera: 'Cajera',
  manager: 'Gerente',
  gerente: 'Gerente',
  accountant: 'Contador',
  contador: 'Contador',
  seller: 'Vendedor',
  vendedor: 'Vendedor',
  employee: 'Empleado',
  empleado: 'Empleado',
  user: 'Usuario',
  usuario: 'Usuario',
};

const normalizeRole = role =>
  String(role || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

export const getRoleLabel = (role, fallback = 'Usuario') => {
  const normalized = normalizeRole(role);
  if (!normalized) return fallback;

  if (ROLE_LABELS[normalized]) return ROLE_LABELS[normalized];

  return String(role)
    .trim()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
};
