import { formatCentsInput } from './amountInput';

describe('formatCentsInput', () => {
  it('formats entered digits as an amount with two decimal places', () => {
    expect(formatCentsInput('1000')).toBe('10.00');
    expect(formatCentsInput('45')).toBe('0.45');
  });

  it('returns an empty value when no non-zero digits were entered', () => {
    expect(formatCentsInput('')).toBe('');
    expect(formatCentsInput('000')).toBe('');
  });
});
