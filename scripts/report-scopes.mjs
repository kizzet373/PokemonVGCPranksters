import { normalizeDataText } from './pokemon-normalization.mjs';

export const fullReportScope = { id: 'full', label: 'full metagame', type: 'full' };

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function tournamentReportScopes({ date, format = 'unknown' }) {
  format ??= 'unknown';
  const month = date.slice(0, 7);
  const firstDay = new Date(`${month}-01T00:00:00.000Z`);
  const monthLabel = Number.isFinite(firstDay.getTime()) ? monthFormatter.format(firstDay) : month;
  const segment = normalizeDataText(format).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
  const formatLabel = `Reg ${String(format).toUpperCase()}`;

  return [
    { id: `${month}-${segment}`, label: `${monthLabel} ${formatLabel}`, type: 'month', month, format },
    { id: `full-${segment}`, label: `Full / ${formatLabel}`, type: 'full', format },
  ];
}
