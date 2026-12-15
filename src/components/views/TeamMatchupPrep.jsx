import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Crosshair, Gauge, Plus, Target, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { bringLimit, cleanPrepPlan, leadLimit, makePrepPlan, planNoteLimit, togglePrepPick } from '../../data/matchupPrep';
import { importPrepOpponent, statLabels } from '../../data/teamBuilder';
import { getPokemonSprite } from '../../utils/assets';
import { formatDate, formatPascalCase, formatTournamentFormat } from '../../utils/format';
import { NativeDialog } from '../common/NativeDialog';
import { loadChampionsSpreads } from '../../data/reportDataClient';
import { resolveTransferScope } from '../../data/setTransfer';
import { makePrepBenchmarkSet } from '../../data/prepBenchmark';
import { TeamSpeedBenchmark } from './TeamSpeedBenchmark';
import { TeamDamageBenchmark } from './TeamDamageBenchmark';

function PrepSprite({ entry, species }) {
  const src = getPokemonSprite(species?.showdownName) ?? getPokemonSprite(entry.species) ?? getPokemonSprite(entry.name);
  return src ? <img className="tb-sprite" src={src} alt="" loading="lazy" /> : <span className="tb-sprite" aria-hidden="true" />;
}

function PrepDialog({ title, onClose, children }) {
  return <NativeDialog className="tb-dialog tb-prep-dialog" aria-label={title} onClose={onClose}>
    <header><h2>{title}</h2><button className="tb-icon" type="button" data-dialog-close="" aria-label="Close" onClick={onClose}><X size={17} aria-hidden="true" /></button></header>
    {children}
  </NativeDialog>;
}

function PasteTeamDialog({ catalog, onLoad, onClose }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  return <PrepDialog title="Paste opponent team" onClose={onClose}>
    <form className="tb-prep-form" onSubmit={(event) => {
      event.preventDefault();
      try { onLoad(importPrepOpponent(text, catalog)); } catch (error) { setError(error.message); }
    }}>
      <label className="tb-field">Showdown paste or Pokemon names<textarea rows={8} maxLength={20000} value={text}
        onChange={(event) => { setText(event.target.value); setError(''); }} /></label>
      {error && <p className="tb-error" role="alert">{error}</p>}
      <div className="tb-actions"><button className="tb-button" type="button" onClick={onClose}>Cancel</button>
        <button className="tb-button tb-primary" type="submit" disabled={!text.trim()}><ClipboardList size={16} aria-hidden="true" />Load opponent</button></div>
    </form>
  </PrepDialog>;
}

function Pick({ label, name, selected, disabled, onClick, icon: Icon }) {
  return <button className="tb-button tb-prep-pick" type="button" aria-label={`${label}: ${name}`}
    aria-pressed={selected} disabled={disabled} onClick={onClick}>{Icon && <Icon size={14} aria-hidden="true" />}{label}</button>;
}

function OpponentRoster({ catalog, plan, onPick }) {
  return <section className="tb-prep-column" aria-label="Opponent roster">
    <header><h3>Opponent Roster</h3><span>Likely leads {plan.likelyLeads.length}/{leadLimit}</span></header>
    {!plan.opponent.length ? <p className="tb-muted">No opponent loaded.</p> : <ul className="tb-prep-roster">
      {plan.opponent.map((entry, index) => {
        const species = catalog.byId.get(entry.species);
        const name = species?.name ?? formatPascalCase(entry.name || entry.species);
        const isLead = plan.likelyLeads.includes(index);
        const hasSet = entry.item || entry.ability || entry.moves.length || entry.nature || entry.points;
        return <li key={`${entry.species}-${index}`} className="tb-prep-pokemon" data-picked={isLead || undefined}>
          <div className="tb-prep-pokemon__line">
            <PrepSprite species={species} entry={entry} /><strong>{name}</strong>
            <Pick label="Likely lead" name={name} selected={isLead} disabled={!isLead && plan.likelyLeads.length >= leadLimit}
              onClick={() => onPick('likelyLeads', index)} icon={Target} />
          </div>
          {(hasSet || entry.evs) && <details className="tb-prep-set"><summary>{[entry.item, entry.ability].filter(Boolean).map((value) => formatPascalCase(value)).join(' / ') || 'Set details'}</summary>
            {entry.moves.length > 0 && <p>{entry.moves.join(' / ')}</p>}
            {entry.nature && <p>{formatPascalCase(entry.nature)} Nature</p>}
            <p>{entry.points ? entry.points.map((points, i) => `${points} ${statLabels[i]}`).join(' / ')
              : entry.evs ? `Pasted EVs: ${entry.evs.map((points, i) => `${points} ${statLabels[i]}`).join(' / ')}`
              : plan.source ? 'Stat points not published' : 'Champions stat points unavailable'}</p>
          </details>}
        </li>;
      })}
    </ul>}
  </section>;
}

function BringRoster({ team, catalog, plan, onPick }) {
  const roster = [...new Map(team.slots.filter(Boolean).map((entry) => [entry.species, entry])).values()];
  return <section className="tb-prep-column" aria-label="Bring four">
    <header><h3>Bring Four</h3><span>{plan.bring.length}/{bringLimit} picked &middot; {plan.leads.length}/{leadLimit} leads</span></header>
    {roster.length ? <ul className="tb-prep-roster">{roster.map((entry) => {
      const species = catalog.byId.get(entry.species);
      const name = entry.nickname || species?.name || formatPascalCase(entry.species);
      const isPicked = plan.bring.includes(entry.species);
      const isLead = plan.leads.includes(entry.species);
      return <li key={entry.species} className="tb-prep-pokemon" data-picked={isPicked || undefined}>
        <div className="tb-prep-pokemon__line">
          <PrepSprite species={species} entry={entry} /><strong>{name}</strong>
          <div className="tb-prep-picks">
            <Pick label="Bring" name={name} selected={isPicked} disabled={!isPicked && plan.bring.length >= bringLimit}
              onClick={() => onPick('bring', entry.species)} />
            <Pick label="Lead" name={name} selected={isLead} disabled={!isPicked || (!isLead && plan.leads.length >= leadLimit)}
              onClick={() => onPick('leads', entry.species)} />
          </div>
        </div>
      </li>;
    })}</ul> : <p className="tb-muted">No Pokemon on this team yet.</p>}
  </section>;
}

function PrepBenchmarks({ team, plan, catalog }) {
  const [dialog, setDialog] = useState('');
  const [memberId, setMemberId] = useState('');
  const [opponentId, setOpponentId] = useState('');
  const roster = team.slots.filter((member) => member && catalog.byId.has(member.species));
  const member = roster.find((entry) => entry.species === memberId)
    ?? plan.leads.map((id) => roster.find((entry) => entry.species === id)).find(Boolean)
    ?? plan.bring.map((id) => roster.find((entry) => entry.species === id)).find(Boolean) ?? roster[0];
  const species = catalog.byId.get(member?.species);
  const date = plan.source?.date;
  const format = plan.source?.format;
  const [report, setReport] = useState();
  const scope = date && format && resolveTransferScope(catalog.scopes ?? [], { month: date.slice(0, 7), format });
  const loading = Boolean(scope && report?.id !== scope.id);
  const reports = date && format ? (report?.id === scope?.id ? report?.data : null) ?? null : catalog.spreads;

  useEffect(() => {
    if (!scope) return;
    let ignored = false;
    loadChampionsSpreads(scope).catch(() => null).then((data) => { if (!ignored) setReport({ id: scope.id, data }); });
    return () => { ignored = true; };
  }, [scope]);

  const opponents = useMemo(() => plan.opponent.map((entry, index) => makePrepBenchmarkSet(catalog, entry,
    { source: plan.source, index, reports })).filter(Boolean), [catalog, plan.opponent, plan.source, reports]);
  const opponent = opponents.find(({ key }) => key === opponentId)
    ?? plan.likelyLeads.map((index) => opponents.find(({ key }) => key === `prep-${index}`)).find(Boolean) ?? opponents[0];
  if (!plan.opponent.length) return null;
  const ready = Boolean(member && opponent && !loading);
  const open = (event, kind) => { event.currentTarget.focus({ preventScroll: true }); setDialog(kind); };
  const props = ready && { catalog, member, species, prepOpponents: opponents, initialOpponent: opponent.key, onClose: () => setDialog('') };

  return <section className="tb-prep-benchmarks" aria-label="Matchup benchmarks">
    <h3>Benchmarks</h3>
    <div className="tb-prep-benchmarks__fields">
      <label className="tb-field">Your Pokemon<select aria-label="Your Pokemon" value={member?.species ?? ''} onChange={(event) => setMemberId(event.target.value)} disabled={!roster.length}>
        {!roster.length && <option value="">No team members</option>}
        {roster.map((entry) => <option key={entry.species} value={entry.species}>{entry.nickname || catalog.byId.get(entry.species)?.name}</option>)}
      </select></label>
      <label className="tb-field">Opponent<select aria-label="Opponent" value={opponent?.key ?? ''} onChange={(event) => setOpponentId(event.target.value)} disabled={!opponents.length}>
        {!opponents.length && <option value="">No supported opponents</option>}
        {opponents.map((entry) => <option key={entry.key} value={entry.key}>{entry.species.name}</option>)}
      </select></label>
      <div className="tb-actions">
        <button type="button" className="tb-button" aria-haspopup="dialog" disabled={!ready} onClick={(event) => open(event, 'speed')}><Gauge size={16} aria-hidden="true" />Speed Benchmark</button>
        <button type="button" className="tb-button" aria-haspopup="dialog" disabled={!ready} onClick={(event) => open(event, 'damage')}><Crosshair size={16} aria-hidden="true" />KO &amp; Survival Benchmark</button>
      </div>
    </div>
    {loading && <small className="tb-muted" role="status">Loading benchmark spreads...</small>}
    {ready && dialog === 'speed' && <TeamSpeedBenchmark {...props} />}
    {ready && dialog === 'damage' && <TeamDamageBenchmark {...props} />}
  </section>;
}

export function TeamMatchupPrep({ team, catalog, onEdit }) {
  const [dialog, setDialog] = useState('');
  const plans = team.plans ?? [];
  const active = plans.find((entry) => entry.id === team.activePlan) ?? plans[0];
  const plan = active && cleanPrepPlan(active, team.slots);
  const close = () => setDialog('');
  const add = (newPlan) => onEdit((entry) => ({ plans: [...(entry.plans ?? []), newPlan], activePlan: newPlan.id }));
  const patch = (update) => onEdit((entry) => ({ plans: entry.plans.map((item) => item.id === plan.id ? update(cleanPrepPlan(item, entry.slots)) : item) }));
  const remove = () => {
    onEdit((entry) => {
      const rest = entry.plans.filter(({ id }) => id !== plan.id);
      return { plans: rest, activePlan: rest[0]?.id };
    });
    close();
  };

  return <section className="tb-prep" aria-labelledby="tb-prep-title">
    <header className="tb-prep-header">
      <h2 id="tb-prep-title"><ClipboardList size={19} aria-hidden="true" />Matchup Prep</h2>
      <div className="tb-actions">
        <button type="button" className="tb-button" onClick={() => add(makePrepPlan())}><Plus size={16} aria-hidden="true" />New plan</button>
        <button type="button" className="tb-button tb-primary" aria-haspopup="dialog" onClick={() => setDialog('paste')}><ClipboardList size={16} aria-hidden="true" />Paste opponent</button>
      </div>
    </header>
    {plan ? <>
      <div className="tb-prep-controls">
        <label className="tb-field">Saved plans<select value={plan.id} onChange={(event) => onEdit(() => ({ activePlan: event.target.value }))}>
          {plans.map(({ id, title }, index) => <option key={id} value={id}>{title || `Untitled plan ${index + 1}`}</option>)}
        </select></label>
        <label className="tb-field">Plan name<input value={plan.title} maxLength={64} onChange={(event) => patch((entry) => ({ ...entry, title: event.target.value }))} /></label>
        <button type="button" className="tb-icon tb-danger" aria-label="Delete plan" title="Delete plan" onClick={() => setDialog('delete')}><Trash2 size={16} aria-hidden="true" /></button>
      </div>
      {plan.source && <div className="tb-prep-source">
        <Link to={{ pathname: '/tournaments', search: `?${new URLSearchParams({ scope: 'full', detail: plan.source.tournament, player: plan.source.player })}` }}>
          {formatPascalCase(plan.source.player)} &middot; {formatPascalCase(plan.source.event)}</Link>
        {plan.source.date && <span>{formatDate(plan.source.date)}</span>}
        {plan.source.format && <span>Reg {formatTournamentFormat(plan.source.format)}</span>}
      </div>}
      <PrepBenchmarks key={plan.id} team={team} plan={plan} catalog={catalog} />
      <div className="tb-prep-board">
        <OpponentRoster catalog={catalog} plan={plan} onPick={(kind, key) => patch((entry) => togglePrepPick(entry, kind, key))} />
        <BringRoster catalog={catalog} team={team} plan={plan} onPick={(kind, key) => patch((entry) => togglePrepPick(entry, kind, key))} />
      </div>
      <label className="tb-field tb-prep-notes">Game plan<textarea rows={4} maxLength={planNoteLimit} value={plan.notes}
        onChange={(event) => patch((entry) => ({ ...entry, notes: event.target.value }))} /></label>
    </> : <div className="tb-prep-empty"><p className="tb-muted">No saved matchup plans.</p><Link className="tb-button" to="/tournaments">Browse standings</Link></div>}
    {dialog === 'paste' && <PasteTeamDialog catalog={catalog} onClose={close} onLoad={({ opponent, title }) => {
      if (plan && !plan.opponent.length) patch((entry) => ({ ...entry, opponent, title: entry.title || title || '' }));
      else add(makePrepPlan({ opponent, title }));
      close();
    }} />}
    {dialog === 'delete' && <PrepDialog title="Delete matchup plan?" onClose={close}>
      <p className="tb-delete-name">{plan.title || 'Untitled plan'}</p>
      <div className="tb-actions"><button className="tb-button" type="button" onClick={close}>Cancel</button>
        <button className="tb-button tb-danger" type="button" onClick={remove}><Trash2 size={16} aria-hidden="true" />Delete plan</button></div>
    </PrepDialog>}
  </section>;
}
