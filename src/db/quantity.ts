import { QUANTITY_SCALE, quantityToMilli } from '../calc/money';

export { QUANTITY_SCALE, quantityToMilli };

export function milliToQuantity(quantityMilli: number): number {
  return quantityMilli / QUANTITY_SCALE;
}
