import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, X } from 'lucide-react';
import { groupMetaPeriods, metaPeriodId, scopeForMetaPeriod } from '../../data/metaScopes';
import { formatMonth, formatTournamentFormat } from '../../utils/format';
import { NativeDialog } from './NativeDialog';

export function MetaScopePicker({ scopes, activeScope, onChange }) {
  const periods = useMemo(() => groupMetaPeriods(scopes), [scopes]);
  const [draft, setDraft] = useState(null);
  const periodId = metaPeriodId(draft);
  const formatScopes = periods.get(periodId) ?? [];
  const activePeriod = metaPeriodId(activeScope);
  const monthLabel = activePeriod === 'full' ? 'Full' : activePeriod ? formatMonth(activePeriod) : 'Meta scope';
  const formatLabel = activeScope?.format ? `Reg ${formatTournamentFormat(activeScope.format)}` : activePeriod === 'full' ? 'All Formats' : null;
  const close = () => setDraft(null);

  return (
    <div className="scope-picker">
      <button className="scope-picker__trigger" type="button" aria-haspopup="dialog" aria-expanded={Boolean(draft)}
        aria-label={`Change meta scope: ${[monthLabel, formatLabel].filter(Boolean).join(', ')}`}
        disabled={!activeScope} onClick={(event) => { event.currentTarget.focus(); setDraft(activeScope); }}>
        <CalendarDays size={15} aria-hidden="true" />
        <span>{monthLabel}{formatLabel && <small>{formatLabel}</small>}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {draft && <NativeDialog className="scope-dialog" aria-label="Meta scope" onClose={close}>
        <form onSubmit={(event) => {
          event.preventDefault();
          close();
          if (draft.id !== activeScope?.id) onChange(draft.id);
        }}>
          <header>
            <h2>Meta Scope</h2>
            <button className="icon-button" type="button" data-dialog-close="" aria-label="Close meta scope" onClick={close}><X size={18} aria-hidden="true" /></button>
          </header>
          <div className="scope-dialog__fields">
            <label className="scope-select">
              <span>Month / Year</span>
              <select value={periodId} onChange={(event) => {
                const choices = periods.get(event.target.value);
                setDraft(scopeForMetaPeriod(choices, draft));
              }}>
                {[...periods.keys()].map((id) => <option key={id} value={id}>{id === 'full' ? 'Full' : formatMonth(id)}</option>)}
              </select>
            </label>
            <label className="scope-select">
              <span>Regulation</span>
              <select value={draft.id} disabled={formatScopes.length < 2}
                onChange={(event) => setDraft(formatScopes.find((scope) => scope.id === event.target.value))}>
                {formatScopes.map((scope) => <option key={scope.id} value={scope.id}>
                  {scope.format ? `Reg ${formatTournamentFormat(scope.format)}` : 'All Formats'}
                </option>)}
              </select>
            </label>
          </div>
          <button className="scope-dialog__apply" type="submit">Apply</button>
        </form>
      </NativeDialog>}
    </div>
  );
}
