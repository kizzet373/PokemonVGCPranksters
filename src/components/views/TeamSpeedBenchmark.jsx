import React, { useMemo, useState } from 'react';
import { ChevronDown, Gauge, X } from 'lucide-react';
import { getSpeedBenchmark, makeOpponentSpeedSet, speedAbilityEffect, speedItemMultiplier } from '../../data/speedBenchmark';
import { generation, maxPerStat, natures } from '../../data/teamBuilder';
import { formatPascalCase } from '../../utils/format';
import { toId } from '../../utils/championStats';
import { NativeDialog } from '../common/NativeDialog';
import { BenchmarkSetSource } from '../common/BenchmarkSetSource';

const pointsOptions = Array.from({ length: maxPerStat + 1 }, (_, points) => points);
const speedStages = Array.from({ length: 13 }, (_, index) => index - 6);
const initialSide = { tailwind: false, stage: 0, paralyzed: false, abilityActive: false };
const natureChoices = natures.filter(({ plus, minus }) => plus === 'spe' || minus === 'spe');
const optionNames = (...options) => [...new Map(options.filter(Boolean).map((name) => [toId(name), name])).values()];

function SpeedToggle({ label, checked, onChange }) {
  return <label className="tb-speed-toggle">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}
  </label>;
}

function SideModifiers({ ability, label, state, onChange, children }) {
  const effect = speedAbilityEffect(ability);
  const update = (key, value) => onChange({ ...state, [key]: value });

  return <fieldset className="tb-speed-side">
    <legend>{label}</legend>
    {children}
    <label className="tb-field">Speed stage<select aria-label={`${label} Speed stage`} value={state.stage}
      onChange={(event) => update('stage', Number(event.target.value))}>
      {speedStages.map((stage) => <option key={stage} value={stage}>{stage > 0 ? `+${stage}` : stage}</option>)}
    </select></label>
    <SpeedToggle label="Paralyzed" checked={state.paralyzed} onChange={(value) => update('paralyzed', value)} />
    {effect && <SpeedToggle label={`${formatPascalCase(ability)} ${effect[1]}`} checked={state.abilityActive}
      onChange={(value) => update('abilityActive', value)} />}
  </fieldset>;
}

function Results({ result, trickRoom }) {
  const order = result.order === 0 ? 'Speed tie' : result.order > 0 ? 'You move first' : 'Opponent moves first';
  const targetLabel = trickRoom ? 'Max Speed points to move first' : 'Min Speed points to move first';
  const tiePoints = result.ties.length === 0 ? null : result.ties.length === 1 ? `${result.ties[0]}`
    : `${Math.min(...result.ties)}\u2013${Math.max(...result.ties)}`;
  const detail = result.target == null ? 'Not possible with your current nature and modifiers.'
    : result.change > 0 ? `Add ${result.change} Speed ${result.change === 1 ? 'point' : 'points'}.`
      : result.change < 0 ? `Remove ${-result.change} Speed ${result.change === -1 ? 'point' : 'points'}.`
        : 'Your current investment meets the target.';

  return <div className="tb-speed-results" aria-live="polite" aria-atomic="true">
    <dl>
      <div><dt>Your Speed</dt><dd>{result.mine}</dd></div>
      <div><dt>Opponent Speed</dt><dd>{result.theirs}</dd></div>
    </dl>
    <p className="tb-speed-order" data-order={result.order}><strong>{order}</strong><small>Same move priority</small></p>
    <div className="tb-speed-target">
      <span>{targetLabel}</span><strong>{result.target ?? '\u2013'}</strong>
      <small>{detail}{result.toFree > 0 && ` Free ${result.toFree} ${result.toFree === 1 ? 'point' : 'points'} from other stats.`}</small>
    </div>
    {tiePoints !== null && <div className="tb-speed-target"><span>Speed points to tie</span><strong>{tiePoints}</strong></div>}
  </div>;
}

export function TeamSpeedBenchmark({ catalog, member, species, onClose, prepOpponents, initialOpponent }) {
  const opponents = useMemo(() => prepOpponents
    ? prepOpponents.map((entry) => ({ ...entry, points: entry.points.spe }))
    : catalog.matchupOpponents.map((entry) => makeOpponentSpeedSet(catalog, entry)).filter(Boolean), [catalog, prepOpponents]);
  const [opponentId, setOpponentId] = useState(initialOpponent ?? (opponents[0]?.key || opponents[0]?.species.id || ''));
  const [edits, setEdits] = useState({});
  const [yours, setYours] = useState(initialSide);
  const [theirs, setTheirs] = useState(initialSide);
  const [trickRoom, setTrickRoom] = useState(false);
  const preset = opponents.find((entry) => (entry.key ?? entry.species.id) === opponentId);
  const opponent = preset && { ...preset, ...edits };
  const result = getSpeedBenchmark(member, species, opponent, { yours, theirs, trickRoom });
  const yourAbility = species.mega ? species.megaAbility : member.ability;
  const speedItems = useMemo(() => [...generation.items].filter(({ name, isNonstandard }) => !isNonstandard && speedItemMultiplier(name, 'ditto') !== 1)
    .map(({ name }) => name).sort(), []);

  return <NativeDialog className="tb-dialog tb-speed-dialog" aria-label="Speed Benchmark" onClose={onClose}>
    <header>
      <div><h2><Gauge size={18} aria-hidden="true" />Speed Benchmark</h2><span>{member.nickname || species.name}</span></div>
      <button type="button" className="tb-icon" data-dialog-close="" aria-label="Close speed benchmark" title="Close" onClick={onClose}><X size={17} aria-hidden="true" /></button>
    </header>
    {opponent && result ? <div className="tb-speed-benchmark">
      <div className="tb-speed-fields">
        <label className="tb-field tb-speed-opponent">Opponent<select aria-label="Opponent" value={opponentId} onChange={(event) => {
          setOpponentId(event.target.value); setEdits({}); setTheirs({ ...theirs, abilityActive: false });
        }}>
          {opponents.map(({ species: entry, key }) => <option key={key ?? entry.id} value={key ?? entry.id}>{entry.name}</option>)}
        </select></label>
        <label className="tb-field">Opponent nature<select aria-label="Opponent nature" value={opponent.nature} onChange={(event) => setEdits({ ...edits, nature: event.target.value })}>
          {[...new Set([preset.nature, 'Serious', ...(prepOpponents ? natures : natureChoices).map(({ name }) => name)])].map((name) => <option key={name} value={name}>{name}</option>)}
        </select></label>
        <label className="tb-field">Speed points<select aria-label="Opponent Speed points" value={opponent.points} onChange={(event) => setEdits({ ...edits, points: Number(event.target.value) })}>
          {pointsOptions.map((points) => <option key={points} value={points}>{points}</option>)}
        </select></label>
      </div>
      {preset.provenance ? <BenchmarkSetSource provenance={preset.provenance} edits={edits} speed item={opponent.item} ability={opponent.ability} /> :
        <p className="tb-speed-source">
          {edits.nature !== undefined || edits.points !== undefined ? 'Custom opponent spread' : 'Estimated opponent spread'}
          {speedItemMultiplier(opponent.item, opponent.species.id) !== 1 && ` / Opponent: ${formatPascalCase(opponent.item)}`}
          {speedItemMultiplier(member.item, species.id) !== 1 && ` / Yours: ${formatPascalCase(member.item)}`}
        </p>}
      <div className="tb-speed-scenario" role="group" aria-label="Speed control">
        <SpeedToggle label="Your Tailwind" checked={yours.tailwind} onChange={(tailwind) => setYours({ ...yours, tailwind })} />
        <SpeedToggle label="Opponent Tailwind" checked={theirs.tailwind} onChange={(tailwind) => setTheirs({ ...theirs, tailwind })} />
        <SpeedToggle label="Trick Room" checked={trickRoom} onChange={setTrickRoom} />
      </div>
      <Results result={result} trickRoom={trickRoom} />
      <details className="tb-speed-advanced">
        <summary>Stages, status &amp; abilities <ChevronDown size={15} aria-hidden="true" /></summary>
        <div className="tb-speed-sides">
          <SideModifiers label="Your side" ability={yourAbility} state={yours} onChange={setYours} key={toId(yourAbility)} />
          <SideModifiers label="Opponent side" ability={opponent.ability} state={theirs} onChange={setTheirs}>
            {opponent.species.mega ? null : <>
              <label className="tb-field">Opponent item<select value={opponent.item} onChange={(event) => {
                setEdits({ ...edits, item: event.target.value });
              }}>
                <option value="">None</option>
                {optionNames(...speedItems.filter((name) => speedItemMultiplier(name, opponent.species.id) !== 1), preset.item).map((name) => (
                  <option key={name} value={name}>{formatPascalCase(name)}</option>
                ))}
              </select></label>
              <label className="tb-field">Opponent ability<select value={opponent.ability} onChange={(event) => {
                setEdits({ ...edits, ability: event.target.value }); setTheirs({ ...theirs, abilityActive: false });
              }}>
                <option value="">None</option>
                {optionNames(...opponent.species.abilities, preset.ability).map((name) => (
                  <option key={name} value={name}>{formatPascalCase(name)}</option>
                ))}
              </select></label>
            </>}
          </SideModifiers>
        </div>
      </details>
    </div> : <p className="tb-muted">No Speed data available for this comparison.</p>}
  </NativeDialog>;
}
