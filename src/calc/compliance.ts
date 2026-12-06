export type RuleMark = 'followed' | 'broken' | 'unset';

export type ComplianceScore = {
  followed: number;
  broken: number;
  /** Followed plus broken. Unset marks are not rated. */
  rated: number;
  /** Followed divided by rated. Null when nothing is rated. */
  rate: number | null;
};

/** How a whole trade sits against the rules that were rated. */
export type TradeCompliance = 'followed' | 'broken' | 'unrated';

export function complianceScore(marks: readonly RuleMark[]): ComplianceScore {
  let followed = 0;
  let broken = 0;
  for (const mark of marks) {
    switch (mark) {
      case 'followed':
        followed += 1;
        break;
      case 'broken':
        broken += 1;
        break;
      case 'unset':
        break;
      default: {
        const unexpected: never = mark;
        throw new Error(`Unknown rule mark: ${String(unexpected)}`);
      }
    }
  }
  const rated = followed + broken;
  return {
    followed,
    broken,
    rated,
    rate: rated === 0 ? null : followed / rated,
  };
}

/**
 * Followed means every rated rule was followed.
 * Broken means at least one rated rule was broken.
 * Unrated means nothing was rated, so a later filter can leave the trade out.
 */
export function classifyCompliance(marks: readonly RuleMark[]): TradeCompliance {
  const score = complianceScore(marks);
  if (score.rated === 0) {
    return 'unrated';
  }
  if (score.broken > 0) {
    return 'broken';
  }
  return 'followed';
}
