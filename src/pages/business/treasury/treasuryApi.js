import { fetchWithAuth } from '../../../config/api';

export const TREASURY_METHODS = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'card', label: 'Tarjeta' },
  { value: 'transfer', label: 'Transferencia' },
  { value: 'other', label: 'Otro' },
];

export function buildConsolidatedRows(boxes = [], methodFilter = '', statusFilter = '') {
  const visibleBoxes = boxes.filter(box => {
    const status = box.reconciliation?.status || 'unreconciled';
    return !statusFilter || status === statusFilter;
  });
  if (!visibleBoxes.length) {
    return {
      rows: [],
      totals: {
        opening: 0,
        income: 0,
        expense: 0,
        operatingIn: 0,
        operatingOut: 0,
        internalTransferIn: 0,
        internalTransferOut: 0,
        internalTransferNet: 0,
        expected: 0,
        counted: null,
        difference: null,
      },
    };
  }

  const selectedMethods = TREASURY_METHODS.filter(method =>
    !methodFilter || method.value === methodFilter
  );
  const everyBoxConfirmed = visibleBoxes.every(
    box => box.reconciliation?.status === 'confirmed'
  );
  const rows = [];
  const methodRows = [];
  const totalsByMethod = {};

  visibleBoxes.forEach(box => {
    const boxMethods = TREASURY_METHODS.map(method => {
      const values = (box.methods || []).find(
        item => item.paymentMethod === method.value
      );
      if (!values) return null;
      const methodRow = {
        paymentMethod: method.value,
        paymentMethodLabel: method.label,
        opening: Number(values.opening) || 0,
        income: Number(values.income) || 0,
        expense: Number(values.expense) || 0,
        operatingIn: Number(values.operatingIn ?? values.income) || 0,
        operatingOut: Number(values.operatingOut ?? values.expense) || 0,
        internalTransferIn: Number(values.internalTransferIn) || 0,
        internalTransferOut: Number(values.internalTransferOut) || 0,
        internalTransferNet: Number(
          values.internalTransferNet ??
            ((Number(values.internalTransferIn) || 0) -
              (Number(values.internalTransferOut) || 0))
        ) || 0,
        expected: Number(values.expected) || 0,
        counted: values.counted == null ? null : Number(values.counted) || 0,
        difference: values.difference == null
          ? null
          : Number(values.difference) || 0,
      };
      methodRows.push(methodRow);
      return methodRow;
    });
    const selectedBoxMethods = boxMethods.filter(method =>
      method && selectedMethods.some(selected => selected.value === method.paymentMethod)
    );
    const sum = field => selectedBoxMethods.reduce(
      (total, method) => total + (method?.[field] || 0),
      0
    );
    rows.push({
      rowId: String(box.boxId),
      rowType: 'box',
      boxId: box.boxId,
      branchId: box.branchId ?? null,
      scopeType: box.scopeType,
      boxLabel: box.scopeType === 'business'
        ? `BUSINESS · ${box.name}`
        : `${box.branchName || 'Sucursal'} · ${box.name}`,
      periodFrom: box.reconciliation?.periodFrom || null,
      periodTo: box.reconciliation?.periodTo || null,
      status: box.reconciliation?.status || 'unreconciled',
      methods: boxMethods.filter(Boolean),
      opening: sum('opening'),
      income: sum('income'),
      expense: sum('expense'),
      operatingIn: sum('operatingIn'),
      operatingOut: sum('operatingOut'),
      internalTransferIn: sum('internalTransferIn'),
      internalTransferOut: sum('internalTransferOut'),
      internalTransferNet: sum('internalTransferNet'),
      expected: sum('expected'),
      counted: box.reconciliation?.status === 'confirmed' ? sum('counted') : null,
      difference: box.reconciliation?.status === 'confirmed' ? sum('difference') : null,
    });
  });

  selectedMethods.forEach(method => {
    const methodValues = methodRows.filter(row =>
      row.paymentMethod === method.value
    );
    const values = {
      opening: methodValues.reduce((sum, row) => sum + row.opening, 0),
      income: methodValues.reduce((sum, row) => sum + row.income, 0),
      expense: methodValues.reduce((sum, row) => sum + row.expense, 0),
      operatingIn: methodValues.reduce((sum, row) => sum + row.operatingIn, 0),
      operatingOut: methodValues.reduce((sum, row) => sum + row.operatingOut, 0),
      internalTransferIn: methodValues.reduce((sum, row) => sum + row.internalTransferIn, 0),
      internalTransferOut: methodValues.reduce((sum, row) => sum + row.internalTransferOut, 0),
      internalTransferNet: methodValues.reduce((sum, row) => sum + row.internalTransferNet, 0),
      expected: methodValues.reduce((sum, row) => sum + row.expected, 0),
      counted: everyBoxConfirmed
        ? methodValues.reduce((sum, row) => sum + (row.counted || 0), 0)
        : null,
      difference: everyBoxConfirmed
        ? methodValues.reduce((sum, row) => sum + (row.difference || 0), 0)
        : null,
    };
    totalsByMethod[method.value] = values;
  });

  const totals = Object.values(totalsByMethod).reduce((result, values) => ({
    opening: result.opening + values.opening,
    income: result.income + values.income,
    expense: result.expense + values.expense,
    operatingIn: result.operatingIn + values.operatingIn,
    operatingOut: result.operatingOut + values.operatingOut,
    internalTransferIn: result.internalTransferIn + values.internalTransferIn,
    internalTransferOut: result.internalTransferOut + values.internalTransferOut,
    internalTransferNet: result.internalTransferNet + values.internalTransferNet,
    expected: result.expected + values.expected,
    counted: everyBoxConfirmed ? result.counted + values.counted : null,
    difference: everyBoxConfirmed ? result.difference + values.difference : null,
  }), {
    opening: 0,
    income: 0,
    expense: 0,
    operatingIn: 0,
    operatingOut: 0,
    internalTransferIn: 0,
    internalTransferOut: 0,
    internalTransferNet: 0,
    expected: 0,
    counted: everyBoxConfirmed ? 0 : null,
    difference: everyBoxConfirmed ? 0 : null,
  });

  rows.push({
    rowId: 'total:all',
    rowType: 'grand-total',
    boxLabel: 'TOTAL EMPRESA',
    paymentMethod: 'Total general',
    status: '',
    ...totals,
  });
  return { rows, totals };
}

export function buildCountedByMethod(counts = {}) {
  return Object.fromEntries(TREASURY_METHODS.map(({ value, label }) => {
    const amount = Number(counts[value] ?? 0);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error(`El conteo de ${label} debe ser un número mayor o igual a cero.`);
    }
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-8) {
      throw new Error(`El conteo de ${label} debe tener máximo dos decimales.`);
    }
    return [value, Math.round(amount * 100) / 100];
  }));
}

export function groupTreasuryMovements(movements = []) {
  const groups = new Map();

  movements.forEach(movement => {
    const isClosing = movement.movement_type === 'journey_close' ||
      movement.source_type === 'cash_register_closing';
    const closingId = movement.closing_id
      ? `closing:${movement.closing_id}`
      : movement.session_id
        ? `session:${movement.session_id}`
        : null;
    const groupId = isClosing && closingId
      ? closingId
      : `movement:${movement.id}`;
    let group = groups.get(groupId);

    if (!group) {
      group = {
        id: groupId,
        isClosing,
        created_at: movement.created_at,
        user_name: movement.closing_user_name || movement.user_name || null,
        amountCents: 0,
        items: [],
      };
      groups.set(groupId, group);
    }

    group.amountCents += Math.round((Number(movement.amount) || 0) * 100);
    group.items.push(movement);
    group.user_name = group.user_name ||
      movement.closing_user_name ||
      movement.user_name ||
      null;
  });

  return Array.from(groups.values(), ({ amountCents, ...group }) => ({
    ...group,
    amount: amountCents / 100,
  }));
}

export async function treasuryRequest(path, options = {}) {
  const response = await fetchWithAuth(`/treasury${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data?.error || data?.message || 'Error en Tesorería');
    error.status = response.status;
    error.code = data?.code;
    error.details = data?.details;
    throw error;
  }
  return data;
}

export function treasuryErrorMessage(error) {
  if (error?.status === 403) {
    return error.message || 'No tiene permiso o alcance para esta operación.';
  }
  if (error?.status === 409) {
    return error.message || 'La operación entra en conflicto con un registro existente.';
  }
  if (error?.status === 400) {
    return error.message || 'Revise los datos ingresados.';
  }
  return error?.message || 'No se pudo completar la operación de Tesorería.';
}

export function formatTreasuryMoney(value) {
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(Number(value) || 0);
}

export function formatTreasuryTransferStatus(status) {
  const labels = {
    draft: 'Borrador',
    completed: 'Completada',
    pending: 'Pendiente',
    processing: 'En proceso',
    failed: 'Fallida',
    cancelled: 'Cancelada',
    canceled: 'Cancelada',
    voided: 'Anulada',
  };
  const normalized = String(status || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(labels, normalized)
    ? labels[normalized]
    : status || 'Completada';
}

export function treasuryDateInputValue(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function treasuryDateBoundary(value, endOfDay = false) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00'}`);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

export function treasuryQuery(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== '') {
      const normalizedValue = key === 'from'
        ? treasuryDateBoundary(String(value))
        : key === 'to'
          ? treasuryDateBoundary(String(value), true)
          : value;
      search.set(key, String(normalizedValue));
    }
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}
