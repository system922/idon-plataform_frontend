export function normalizeDecimalInput(value) {
  const input = String(value ?? '');
  const separatorIndex = input.search(/[.,]/);
  const whole = (separatorIndex < 0 ? input : input.slice(0, separatorIndex))
    .replace(/\D/g, '');

  if (separatorIndex < 0) return whole;

  const separator = input[separatorIndex];
  const fraction = input.slice(separatorIndex + 1).replace(/\D/g, '');
  return `${whole || '0'}${separator}${fraction}`;
}

export function parseDecimalInput(value) {
  const normalized = normalizeDecimalInput(value).replace(',', '.');
  if (!normalized) return null;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseCentsInput(value) {
  const digits = String(value ?? '').replace(/\D/g, '') || '0';
  return Number(digits) / 100;
}
