import {
  formatDecimalInput,
  normalizeDecimalInput,
  parseCentsInput,
} from './decimalInput';

test('interprets entered digits as cents', () => {
  expect(parseCentsInput('10').toFixed(2)).toBe('0.10');
  expect(parseCentsInput('1000').toFixed(2)).toBe('10.00');
});

test('empty cents input is zero', () => {
  expect(parseCentsInput('').toFixed(2)).toBe('0.00');
});

test('decimal inputs can retain up to five fractional digits', () => {
  expect(normalizeDecimalInput('0.013856', 5)).toBe('0.01385');
  expect(normalizeDecimalInput('0,01385', 5)).toBe('0,01385');
});

test('decimal formatting preserves precision without unnecessary trailing zeroes', () => {
  expect(formatDecimalInput(0.01385)).toBe('0.01385');
  expect(formatDecimalInput(0.01)).toBe('0.01');
});
