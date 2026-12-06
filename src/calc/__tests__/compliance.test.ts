import { classifyCompliance, complianceScore } from '../compliance';

describe('complianceScore', () => {
  it('counts followed out of rated rules and ignores unset', () => {
    expect(complianceScore(['followed', 'broken', 'unset', 'followed'])).toEqual({
      followed: 2,
      broken: 1,
      rated: 3,
      rate: 2 / 3,
    });
  });

  it('is unrated when every mark is unset', () => {
    expect(complianceScore(['unset', 'unset'])).toEqual({
      followed: 0,
      broken: 0,
      rated: 0,
      rate: null,
    });
    expect(complianceScore([])).toEqual({
      followed: 0,
      broken: 0,
      rated: 0,
      rate: null,
    });
  });
});

describe('classifyCompliance', () => {
  it('is followed only when every rated rule was followed', () => {
    expect(classifyCompliance(['followed', 'unset', 'followed'])).toBe('followed');
    expect(classifyCompliance(['followed', 'broken'])).toBe('broken');
    expect(classifyCompliance(['unset'])).toBe('unrated');
    expect(classifyCompliance([])).toBe('unrated');
  });
});
