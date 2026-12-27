import React from 'react';

const ACTION_COLUMN_NAMES = new Set(['actions', 'acciones']);

export function isActionsColumn(column) {
  const field = column.accessor || column.key || column.field;
  const label = column.label || column.header;
  return column.isActionsColumn === true ||
    ACTION_COLUMN_NAMES.has(String(field || '').trim().toLowerCase()) ||
    ACTION_COLUMN_NAMES.has(String(label || '').trim().toLowerCase());
}

export function hasInteractiveAction(node) {
  if (node == null || typeof node === 'boolean') return false;
  if (Array.isArray(node)) return node.some(hasInteractiveAction);
  if (!React.isValidElement(node)) return false;
  if (node.type === React.Fragment) {
    return hasInteractiveAction(node.props.children);
  }

  const typeName = typeof node.type === 'string'
    ? node.type
    : node.type?.displayName || node.type?.name || '';
  if (
    typeName.toLowerCase() === 'button' ||
    typeName.toLowerCase() === 'a' ||
    typeName.toLowerCase() === 'link' ||
    typeName.toLowerCase().endsWith('button') ||
    typeof node.props.onClick === 'function' ||
    node.props.to
  ) {
    return true;
  }

  return hasInteractiveAction(node.props.children);
}

export function isTableActionVisible(action, row) {
  if (typeof action.visible === 'function') return action.visible(row);
  return action.visible !== false;
}

export function hasVisibleTableActions(actions, rows) {
  if (!actions.length) return false;
  if (!rows.length) {
    return actions.some(action =>
      typeof action.visible !== 'function' && action.visible !== false
    );
  }
  return rows.some(row => actions.some(action => isTableActionVisible(action, row)));
}
