/** One share or contract is 1,000 milli-units. */
export const QUANTITY_SCALE = 1000;

/**
 * Nearest cent, with halves rounded away from zero.
 * Product amounts use {@link scaledCents} so the multiply stays in integers.
 */
export function roundCents(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error('Cannot round a non-finite cent amount');
  }
  const negative = value < 0;
  const rounded = Math.round(Math.abs(value));
  const cents = negative ? -rounded : rounded;
  if (!Number.isSafeInteger(cents)) {
    throw new Error('Cent amount is outside the safe integer range');
  }
  return cents;
}

export function quantityToMilli(quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Quantity must be a finite number greater than zero');
  }
  const scaled = quantity * QUANTITY_SCALE;
  const milli = Math.round(scaled);
  if (!Number.isSafeInteger(milli) || milli <= 0) {
    throw new Error('Quantity is out of range');
  }
  if (Math.abs(scaled - milli) > 1e-6) {
    throw new Error('Quantity supports at most 3 decimal places');
  }
  return milli;
}

/**
 * `unitCents * quantity * multiplier`, rounded half away from zero.
 * The multiply uses quantity milli-units so a half cent is not lost to binary float.
 */
export function scaledCents(unitCents: number, quantity: number, multiplier: number): number {
  if (!Number.isSafeInteger(unitCents)) {
    throw new Error('Cent amount is outside the safe integer range');
  }
  if (!Number.isSafeInteger(multiplier) || multiplier <= 0) {
    throw new Error('Multiplier must be a positive integer');
  }
  const milli = quantityToMilli(quantity);
  const product = exactProduct(exactProduct(unitCents, milli), multiplier);
  return divideRoundHalfAway(product, QUANTITY_SCALE);
}

function exactProduct(left: number, right: number): number {
  const product = left * right;
  if (!Number.isSafeInteger(product)) {
    throw new Error('Cent amount is outside the safe integer range');
  }
  return product;
}

/** Integer division with halves rounded away from zero. */
export function divideRoundHalfAway(numerator: number, denominator: number): number {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new Error('Cannot divide a non-integer cent amount');
  }
  const negative = numerator < 0;
  const absolute = negative ? -numerator : numerator;
  const quotient = Math.floor(absolute / denominator);
  const remainder = absolute % denominator;
  const rounded = remainder * 2 >= denominator ? quotient + 1 : quotient;
  return negative ? -rounded : rounded;
}
