import { parseCentsInput } from './decimalInput';

test('interprets entered digits as cents', () => {
  expect(parseCentsInput('10').toFixed(2)).toBe('0.10');
  expect(parseCentsInput('1000').toFixed(2)).toBe('10.00');
});

test('empty cents input is zero', () => {
  expect(parseCentsInput('').toFixed(2)).toBe('0.00');
});
