import React, { useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { groupMetaPeriods, metaPeriodId, scopeForMetaPeriod } from '../../data/metaScopes';
import { formatMonth, formatTournamentFormat } from '../../utils/format';

export function MetaScopePicker({ scopes, activeScope, onChange }) {
  const periods = useMemo(() => groupMetaPeriods(scopes), [scopes]);
  const periodId = metaPeriodId(activeScope);
  const formatScopes = periodId === 'full' ? [] : periods.get(periodId) ?? [];

  return (
    <div className="scope-picker">
      <label className="scope-select">
        <span>Month / Year</span>
        <select aria-label="Month / Year" value={periodId} disabled={!periods.size} onChange={(event) => {
          const next = scopeForMetaPeriod(periods.get(event.target.value), activeScope);
          if (next) onChange(next.id);
        }}>
          {!periods.size && <option value="">Loading...</option>}
          {[...periods.keys()].map((id) => (
            <option key={id} value={id}>{id === 'full' ? 'Full' : formatMonth(id)}</option>
          ))}
        </select>
        <ChevronDown size={17} aria-hidden="true" />
      </label>
      <label className="scope-select">
        <span>Regulation</span>
        <select aria-label="Regulation" value={formatScopes.length ? activeScope.id : ''} disabled={formatScopes.length < 2}
          onChange={(event) => onChange(event.target.value)}>
          {!formatScopes.length && <option value="">{periodId === 'full' ? 'All Formats' : 'Loading...'}</option>}
          {formatScopes.map((scope) => (
            <option key={scope.id} value={scope.id}>Reg {formatTournamentFormat(scope.format)}</option>
          ))}
        </select>
        <ChevronDown size={17} aria-hidden="true" />
      </label>
    </div>
  );
}
