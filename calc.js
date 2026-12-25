// Position sizing for a long swing trade.
// All inputs are BigInt "units" of 1/10000, so no floating-point rounding
// can change the share count.

export const SCALE = 10000n;
const MAX_UNITS = 1_000_000_000_000n * SCALE;

/**
 * Turns typed text into units, or null if it is not a valid positive number.
 * Both "." and "," work as the decimal point. Something that looks like a
 * thousands separator ("100,000" where the decimal point is ".") is rejected.
 */
export function parseNumber(text, decimalSeparator = '.') {
  const clean = text.replace(/\s/g, '');
  const groupSeparator = decimalSeparator === ',' ? '.' : ',';
  const looksGrouped = new RegExp(`^[1-9]\\d{0,2}\\${groupSeparator}\\d{3}$`);
  if (looksGrouped.test(clean)) return null;

  const match = /^(\d*)(?:[.,](\d{0,4}))?$/.exec(clean);
  if (!match) return null;

  const [, whole, fraction = ''] = match;
  if (whole + fraction === '') return null;

  const units = BigInt(whole || '0') * SCALE + BigInt(fraction.padEnd(4, '0'));
  return units > 0n && units <= MAX_UNITS ? units : null;
}

/** Requires positive inputs and stop below buy. */
export function positionSize({ portfolio, maxPosition, maxRisk, buy, stop }) {
  const riskPerShare = buy - stop;
  const divisor = 100n * SCALE;

  // BigInt division rounds down, which gives whole shares.
  const byPosition = (portfolio * maxPosition) / (divisor * buy);
  const byRisk = (portfolio * maxRisk) / (divisor * riskPerShare);
  const shares = byRisk < byPosition ? byRisk : byPosition;

  return {
    shares,
    invested: shares * buy,
    loss: shares * riskPerShare,
    limitedByRisk: byRisk <= byPosition,
  };
}

/** Profit if the whole position is sold at the target price. */
export const gain = (shares, buy, target) => shares * (target - buy);
