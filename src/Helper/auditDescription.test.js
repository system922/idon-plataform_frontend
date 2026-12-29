import { normalizeAuditDescription } from './auditDescription';

describe('normalizeAuditDescription', () => {
  it('removes user id suffixes from historical descriptions', () => {
    expect(normalizeAuditDescription('Cierre de caja completado por usuario 832e0d25-5930-4f3e-8d19-9ff26f0f9f83'))
      .toBe('Cierre de caja completado');
  });

  it('removes actor suffixes from historical role descriptions', () => {
    expect(normalizeAuditDescription('Rol actualizado: admin por CAGUA FIGUEROA'))
      .toBe('Rol actualizado: admin');
  });

  it('preserves legitimate descriptions containing "por"', () => {
    expect(normalizeAuditDescription('Pago realizado por transferencia'))
      .toBe('Pago realizado por transferencia');
    expect(normalizeAuditDescription('Factura generada por usuario final'))
      .toBe('Factura generada por usuario final');
  });

  it('provides a fallback for empty descriptions', () => {
    expect(normalizeAuditDescription('  ')).toBe('Sin descripción');
  });
});
