import {
  SCALE, parseNumber, positionSize, gain, priceFromPercent, percentFromPrice, formatUnits,
} from './calc.js';

const EMPTY = '—';
const STORAGE_KEY = 'riskCalculator.settings';
const REMEMBERED = ['portfolio', 'maxPosition', 'maxRisk'];

const FIELDS = {
  portfolio: 'Portfolio',
  maxPosition: 'Max position',
  maxRisk: 'Max risk per trade',
  buy: 'Buying rate',
  stop: 'Stop-loss',
  target1: 'Profit target 1',
  target2: 'Profit target 2',
  stopPercent: 'Stop-loss %',
  target1Percent: 'Profit target 1 %',
  target2Percent: 'Profit target 2 %',
};
const PERCENT_FIELDS = ['maxPosition', 'maxRisk'];

// Each price is linked to a percentage of the buying rate. `source` is the
// input typed in last; the other one follows it, also when the rate changes.
const LINKS = [
  { price: 'stop', percent: 'stopPercent', direction: -1n, source: 'stop' },
  { price: 'target1', percent: 'target1Percent', direction: 1n, source: 'target1' },
  { price: 'target2', percent: 'target2Percent', direction: 1n, source: 'target2' },
];

const byId = (id) => document.getElementById(id);

const decimalSeparator = new Intl.NumberFormat()
  .formatToParts(1.5)
  .find((part) => part.type === 'decimal').value;

const twoDecimals = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const money = (units) => twoDecimals.format(Number(units) / Number(SCALE));

function syncLinks(editedId) {
  const read = (id) => parseNumber(byId(id).value, decimalSeparator);
  const buy = read('buy');

  for (const link of LINKS) {
    const { price, percent, direction } = link;
    if (editedId === price || editedId === percent) link.source = editedId;

    const fromPrice = link.source === price;
    const value = read(link.source);
    let result = null;
    if (buy !== null && value !== null) {
      if (fromPrice) {
        if (direction * (value - buy) > 0n) result = percentFromPrice(buy, value, direction);
      } else if (direction > 0n || value < 100n * SCALE) {
        result = priceFromPercent(buy, value, direction);
      }
    }
    byId(fromPrice ? percent : price).value = result === null
      ? '' : formatUnits(result, decimalSeparator);
  }
}

function readInputs(errors) {
  const values = {};
  for (const [id, name] of Object.entries(FIELDS)) {
    const input = byId(id);
    let value = null;
    if (input.value.trim() !== '') {
      value = parseNumber(input.value, decimalSeparator);
      const isPercent = PERCENT_FIELDS.includes(id);
      if (value !== null && isPercent && value > 100n * SCALE) value = null;
      if (value === null) {
        errors.push(isPercent
          ? `${name} must be a number above 0 and at most 100.`
          : `${name} must be a positive number, with no thousands separators and at most 4 decimals.`);
      }
    }
    input.setAttribute('aria-invalid', String(value === null && input.value.trim() !== ''));
    values[id] = value;
  }
  return values;
}

function recalculate() {
  const errors = [];
  const v = readInputs(errors);
  const has = (...ids) => ids.every((id) => v[id] !== null);

  if (has('buy', 'stop') && v.stop >= v.buy) errors.push('Stop-loss must be below the buying rate.');
  if (has('stopPercent') && v.stopPercent >= 100n * SCALE) {
    errors.push('Stop-loss % must be below 100.');
  }
  for (const id of ['target1', 'target2']) {
    if (has('buy', id) && v[id] <= v.buy) errors.push(`${FIELDS[id]} must be above the buying rate.`);
  }

  for (const output of document.querySelectorAll('output')) output.textContent = EMPTY;
  byId('limit').textContent = '';
  byId('message').textContent = errors.join('\n');

  // The stop distance only depends on the two prices.
  if (!has('buy', 'stop') || v.stop >= v.buy) return;

  const distance = v.buy - v.stop;
  const percent = (Number(distance) / Number(v.buy)) * 100;
  byId('distance').textContent = `${twoDecimals.format(percent)}% (${money(distance)})`;

  if (!has('portfolio', 'maxPosition', 'maxRisk')) return;

  const result = positionSize(v);
  byId('shares').textContent = new Intl.NumberFormat().format(result.shares);
  byId('invested').textContent = money(result.invested);
  byId('loss').textContent = money(result.loss);

  for (const [input, output] of [['target1', 'gain1'], ['target2', 'gain2']]) {
    if (has(input) && v[input] > v.buy) {
      byId(output).textContent = money(gain(result.shares, v.buy, v[input]));
    }
  }

  const limit = result.limitedByRisk ? 'max risk per trade' : 'max position';
  byId('limit').textContent = result.shares === 0n
    ? `Your ${limit} does not allow even one share.`
    : `Share count is limited by your ${limit}.`;
}

// Storage can be unavailable (for example in some private modes); the
// calculator still works, it just doesn't remember anything.
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
    for (const id of REMEMBERED) byId(id).value = saved[id] ?? '';
  } catch { /* nothing to restore */ }
}

function save() {
  try {
    const values = Object.fromEntries(REMEMBERED.map((id) => [id, byId(id).value]));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch { /* not remembered */ }
}

byId('trade').addEventListener('input', (event) => {
  save();
  syncLinks(event.target.id);
  recalculate();
});
byId('trade').addEventListener('submit', (event) => event.preventDefault());
byId('clear').addEventListener('click', () => {
  byId('buy').value = '';
  for (const { price, percent } of LINKS) {
    byId(price).value = '';
    byId(percent).value = '';
  }
  recalculate();
});

restore();
recalculate();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
