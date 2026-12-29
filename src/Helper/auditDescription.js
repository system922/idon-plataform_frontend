export function normalizeAuditDescription(description) {
  let result = String(description || '').trim();
  if (!result) return 'Sin descripción';

  result = result
    .replace(/\s+por\s+usuario\s+(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d+)$/i, '')
    .replace(/^(Rol (?:actualizado|creado|eliminado): .+)\s+por\s+.+$/i, '$1')
    .trim();

  return result || 'Sin descripción';
}
