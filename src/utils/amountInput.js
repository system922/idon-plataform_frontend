export function formatCentsInput(value) {
  const digits = String(value ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';

  const paddedDigits = digits.padStart(3, '0');
  return `${paddedDigits.slice(0, -2)}.${paddedDigits.slice(-2)}`;
}
