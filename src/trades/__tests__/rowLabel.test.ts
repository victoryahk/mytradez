import { tradeRowLabel } from '../format';

describe('tradeRowLabel', () => {
  it('includes the symbol, side, status, and P&L', () => {
    expect(tradeRowLabel('DEMO', 'Long', 'closed', '+$3.70')).toBe('DEMO, Long, closed, +$3.70');
    expect(tradeRowLabel('TEST', 'Short', 'open', 'Open')).toBe('TEST, Short, open, Open');
  });
});
