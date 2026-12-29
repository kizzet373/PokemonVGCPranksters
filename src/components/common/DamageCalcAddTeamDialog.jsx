import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { NativeDialog } from './NativeDialog';
import { readLibrary, saveDamageCalcMember, teamDestinationBlocker } from '../../data/teamBuilder';

export function DamageCalcAddTeamDialog({ member, name, itemChanged, onClose, onSave }) {
  const [initial] = useState(() => {
    try { return { library: readLibrary(window.localStorage) }; }
    catch { return { error: 'Saved teams could not be read. No changes were made.' }; }
  });
  const { library } = initial;
  const options = (library?.teams ?? []).map((team) => ({ ...team, blocker: teamDestinationBlocker(team, member) }));
  const eligible = options.filter(({ blocker }) => !blocker);
  const [teamId, setTeamId] = useState(() => eligible.find(({ id }) => id === library?.active)?.id ?? eligible[0]?.id ?? '');
  const [error, setError] = useState(initial.error);

  function submit(event) {
    event.preventDefault();
    if (initial.error) return;
    try {
      const team = saveDamageCalcMember(window.localStorage, teamId, member, name);
      onSave(team.name);
    } catch (failure) {
      setError(failure.message || 'Could not save this Pokemon. No changes were made.');
    }
  }

  return <NativeDialog className="tb-dialog damage-calc-add-team-dialog" aria-label={`Add ${name} to Team`} onClose={onClose}>
    <header>
      <h2>Add {name} to Team</h2>
      <button type="button" className="tb-icon" data-dialog-close="" aria-label="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
    </header>
    <form className="tb-add-set" onSubmit={submit}>
      {itemChanged && <p className="tb-muted">This Mega form will hold {member.item} in Team Builder.</p>}
      <label className="tb-field">Destination team
        <select value={teamId} onChange={(event) => { setTeamId(event.target.value); setError(null); }} disabled={Boolean(initial.error)}>
          {options.map((team) => <option key={team.id} value={team.id} disabled={Boolean(team.blocker)}>
            {team.name} ({team.slots.filter(Boolean).length}/6){team.blocker ? ` - ${team.blocker}` : ''}
          </option>)}
          <option value="">New team</option>
        </select>
      </label>
      {error && <p className="tb-error" role="alert">{error}</p>}
      <div className="tb-actions">
        <button type="button" className="tb-button" onClick={onClose}>Cancel</button>
        <button type="submit" className="tb-button tb-primary" disabled={Boolean(initial.error)}><Plus size={16} aria-hidden="true" />Add Pokemon</button>
      </div>
    </form>
  </NativeDialog>;
}
