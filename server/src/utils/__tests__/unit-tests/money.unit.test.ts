import { round2, roundAmount, toPaise } from '../../money';

it.each([
  [1.005, 101],
  [8.165, 817],
  [0.1 + 0.2, 30],
  [499.99, 49_999],
  [9_999_999.99, 999_999_999],
  ['12.5', 1250],
  [0, 0],
])('%p rupees are %p paise', (rupees, paise) => {
  expect(toPaise(rupees)).toBe(paise);
  expect(toPaise(-Number(rupees))).toBe(-paise || 0);
});

it('is never NaN or minus zero', () => {
  expect(toPaise(undefined)).toBe(0);
  expect(toPaise('abc')).toBe(0);
  expect(Object.is(toPaise(-0.001), 0)).toBe(true);
});

it('rounds rupees to the paisa', () => {
  expect(round2(1.005)).toBe(1.01);
  expect(round2(-1.005)).toBe(-1.01);
  expect(round2(33.333)).toBe(33.33);
});

it('rounds an amount the same way, and never turns a broken one into nothing', () => {
  expect(roundAmount(1.005)).toBe(1.01);
  expect(roundAmount(0)).toBe(0);
  expect(roundAmount(Number.NaN)).toBeNaN();
});
