import { roundCents, scaledCents } from '../money';

describe('roundCents', () => {
  it('rounds halves away from zero', () => {
    expect(roundCents(1.5)).toBe(2);
    expect(roundCents(-1.5)).toBe(-2);
    expect(roundCents(0.5)).toBe(1);
    expect(roundCents(-0.5)).toBe(-1);
  });

  it('leaves whole cents unchanged', () => {
    expect(roundCents(0)).toBe(0);
    expect(roundCents(125)).toBe(125);
    expect(roundCents(-40)).toBe(-40);
  });

  it('rejects non-finite amounts', () => {
    expect(() => roundCents(Number.NaN)).toThrow(/non-finite/);
    expect(() => roundCents(Number.POSITIVE_INFINITY)).toThrow(/non-finite/);
  });

  it('rejects amounts outside the safe integer range', () => {
    expect(() => roundCents(Number.MAX_VALUE)).toThrow(/safe integer/);
  });
});

describe('scaledCents', () => {
  it('rounds the QA half-cent products away from zero', () => {
    // quantityMilli 1001 and a 500¢ gap is exactly 500.5¢.
    expect(scaledCents(500, 1.001, 1)).toBe(501);
    expect(scaledCents(-500, 1.001, 1)).toBe(-501);
    expect(scaledCents(500, 1001 / 1000, 1)).toBe(501);
    // 0.009 shares with a $15 gap is 13.5¢. 1.003 shares is 1504.5¢.
    expect(scaledCents(1500, 0.009, 1)).toBe(14);
    expect(scaledCents(1500, 1.003, 1)).toBe(1505);
  });
});
