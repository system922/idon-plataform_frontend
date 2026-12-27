export const REALTIME_CATALOG = Object.freeze({
  receipt: {
    primary: ['receipts'],
    dependents: ['purchase_orders', 'inventory', 'movements', 'suppliers', 'reports']
  },
  sale: {
    primary: ['sales', 'items', 'payments'],
    dependents: ['cash', 'receivable', 'invoicing', 'reports', 'inventory']
  },
  payment: {
    primary: ['receivable', 'payments'],
    dependents: ['cash', 'reports']
  },
  close: {
    primary: ['cash', 'journal'],
    dependents: ['inventory', 'reports']
  },
  transfer: {
    primary: ['stock', 'transfers', 'warehouse'],
    dependents: ['inventory', 'reports']
  },
  expense: {
    primary: ['expenses'],
    dependents: ['reports', 'cash']
  },
  crm: {
    primary: ['customers', 'segments', 'campaigns'],
    dependents: ['sales', 'receivable', 'reports']
  },
  employee: {
    primary: ['employees'],
    dependents: ['attendance', 'payroll', 'reports']
  },
  payroll: {
    primary: ['payroll'],
    dependents: ['employees', 'reports']
  },
  attendance: {
    primary: ['attendance'],
    dependents: ['employees', 'payroll', 'reports']
  }
});

export function expandRealtimeEntities(entities) {
  const input = Array.isArray(entities) ? entities : [entities];
  const expanded = new Set();
  input.filter(Boolean).forEach(entity => {
    expanded.add(entity);
    Object.values(REALTIME_CATALOG).forEach(operation => {
      if (operation.primary.includes(entity) || operation.dependents.includes(entity)) {
        operation.primary.forEach(value => expanded.add(value));
        operation.dependents.forEach(value => expanded.add(value));
      }
    });
  });
  return [...expanded];
}
