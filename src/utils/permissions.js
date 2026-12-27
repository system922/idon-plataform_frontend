// src/utils/permissions.js

export const ROLES = {
  ADMIN: 'Administrador/a', // Administrador
  MANAGER: 'manager',    // Jefe de Caja
  CASHIER: 'cashier',    // Cajero/a
  SECRETARY: 'secreatary', // Secrectaria/o
  WAITER: 'waiter',      // Mesero/a
};

// Mapa de permisos: cada clave es una acción, y el valor es un array de roles que pueden realizarla.
const PERMISSION_MAP = {
  // ─── Usuarios ──────────────────────────────────────
  viewUsers: [ROLES.ADMIN, ROLES.MANAGER],
  createUser: [ROLES.ADMIN],
  editUser: [ROLES.ADMIN, ROLES.MANAGER],
  deleteUser: [ROLES.ADMIN],

  // ─── Productos ──────────────────────────────────────
  viewProducts: [ROLES.ADMIN, ROLES.MANAGER, ROLES.CASHIER, ROLES.WAITER],
  createProduct: [ROLES.ADMIN, ROLES.MANAGER],
  editProduct: [ROLES.ADMIN, ROLES.MANAGER],
  deleteProduct: [ROLES.ADMIN],
  adjustStock: [ROLES.ADMIN, ROLES.MANAGER],

  // ─── Inventarios ────────────────────────────────────
  viewInventoryList: [ROLES.ADMIN, ROLES.MANAGER, ROLES.CASHIER, ROLES.WAITER],
  viewInventoryDetail: [ROLES.ADMIN, ROLES.MANAGER],
  createInventory: [ROLES.ADMIN, ROLES.MANAGER],
  openInventory: [ROLES.ADMIN, ROLES.MANAGER, ROLES.CASHIER, ROLES.WAITER],
  closeInventory: [ROLES.ADMIN, ROLES.MANAGER],
  recountInventory: [ROLES.ADMIN, ROLES.MANAGER],
  viewClosedInventory: [ROLES.ADMIN, ROLES.MANAGER],
  deleteInventory: [ROLES.ADMIN],

  // ─── Ventas / Pedidos ──────────────────────────────
  viewSales: [ROLES.ADMIN, ROLES.MANAGER, ROLES.CASHIER],
  createSale: [ROLES.ADMIN, ROLES.MANAGER, ROLES.CASHIER],
  cancelSale: [ROLES.ADMIN, ROLES.MANAGER],
  viewReports: [ROLES.ADMIN, ROLES.MANAGER],
  // ... añade todas las acciones que necesites
};

/**
 * Función principal: verifica si el rol actual puede realizar una acción.
 * @param {string} userRole - El rol del usuario (ej: 'admin', 'cashier')
 * @param {string} action - La acción a verificar (ej: 'createUser')
 * @returns {boolean} - true si tiene permiso
 */
export const hasPermission = (userRole, action) => {
  if (!userRole) return false;
  const allowedRoles = PERMISSION_MAP[action];
  if (!allowedRoles) return false; // acción no definida
  return allowedRoles.includes(userRole);
};

/**
 * Devuelve un objeto con todas las capacidades para el rol dado.
 * Útil para pasar a componentes o para depuración.
 */
export const getPermissionsForRole = (userRole) => {
  const result = {};
  for (const [action, roles] of Object.entries(PERMISSION_MAP)) {
    result[action] = roles.includes(userRole);
  }
  return result;
};

export const PERMISSION_ACTIONS = Object.freeze([
  'read',
  'create',
  'update',
  'delete',
]);

const ACTION_SET = new Set(PERMISSION_ACTIONS);
const FULL_ACCESS = [...PERMISSION_ACTIONS];

function parseRolePermissions(raw) {
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function normalizePermissions(raw) {
  const parsed = parseRolePermissions(raw);
  if (!Array.isArray(parsed)) return [];

  const modules = new Map();
  for (const modulePermission of parsed) {
    if (
      !modulePermission ||
      typeof modulePermission.modulo !== 'string' ||
      !Array.isArray(modulePermission.features)
    ) {
      continue;
    }

    let features = modules.get(modulePermission.modulo);
    if (!features) {
      features = new Map();
      modules.set(modulePermission.modulo, features);
    }

    for (const feature of modulePermission.features) {
      const id = typeof feature === 'string' ? feature : feature?.id;
      if (typeof id !== 'string' || !id) continue;

      const actions = typeof feature === 'string'
        ? FULL_ACCESS
        : Object.prototype.hasOwnProperty.call(feature, 'actions')
          ? (Array.isArray(feature.actions)
            ? feature.actions.filter(action => ACTION_SET.has(action))
            : [])
          : ['read'];
      features.set(id, [...new Set([...(features.get(id) || []), ...actions])]);
    }
  }

  return [...modules.entries()].map(([modulo, features]) => ({
    modulo,
    features: [...features.entries()].map(([id, actions]) => ({ id, actions })),
  }));
}

export function getFeatureActions(permissions, featureIdOrCode) {
  if (typeof featureIdOrCode !== 'string' || !featureIdOrCode) return [];
  const granted = new Set();
  for (const modulePermission of normalizePermissions(permissions)) {
    for (const feature of modulePermission.features) {
      if (feature.id === featureIdOrCode) {
        feature.actions.forEach(action => granted.add(action));
      }
    }
  }
  return PERMISSION_ACTIONS.filter(action => granted.has(action));
}

export function buildModuleMap(permissions) {
  return new Map(
    normalizePermissions(permissions).map(modulePermission => [
      modulePermission.modulo,
      new Map(modulePermission.features.map(feature => [
        feature.id,
        new Set(feature.actions),
      ])),
    ])
  );
}

export function normalizePermissionsForModules(raw, modules = []) {
  return normalizePermissions(raw).map(modulePermission => {
    const module = modules.find(item =>
      String(item.id) === modulePermission.modulo || item.code === modulePermission.modulo
    );
    return {
      modulo: String(module?.id ?? modulePermission.modulo),
      features: modulePermission.features.map(feature => {
        const knownFeature = module?.features?.find(item =>
          String(item.id) === feature.id || item.code === feature.id
        );
        return {
          ...feature,
          id: String(knownFeature?.id ?? feature.id),
        };
      }),
    };
  });
}