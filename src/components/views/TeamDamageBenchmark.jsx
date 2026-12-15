import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Crosshair, X } from 'lucide-react';
import { getBenchmarkMove, isBenchmarkMove, isSpreadBenchmarkMove, makeBenchmarkCombatant, resolveBenchmarkHits } from '../../data/damageBenchmark';
import { championsDamageGeneration, statusOptions, terrainOptions, weatherOptions } from '../../data/championsDamage';
import { spreadStats } from '../../data/championsSpreads';
import { makeMetaBenchmarkSet, maxPerStat, maxPoints, moveOptions, natures, statLabels, totalPoints } from '../../data/teamBuilder';
import { toId } from '../../utils/championStats';
import { NativeDialog } from '../common/NativeDialog';
import { BenchmarkSetSource } from '../common/BenchmarkSetSource';

const stages = Array.from({ length: 13 }, (_, index) => index - 6);
const blankSide = { hpPercent: 100, boosts: {}, battleModifiers: {} };
const statValue = Object.fromEntries(spreadStats.map((stat, index) => [stat, statLabels[index]]));
const defenderFlags = [['isReflect', 'Reflect'], ['isLightScreen', 'Light Screen']];
const attackerFlags = [['isHelpingHand', 'Helping Hand'], ['isCrit', 'Critical Hit'], ['isFireBoost', 'Fire Boost']];

function Select({ label, value, options, onChange }) {
  return <label className="tb-field">{label}<select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
    {options.map((option) => {
      const [value, name] = Array.isArray(option) ? option : [option, option || 'None'];
      return <option key={value} value={value}>{name}</option>;
    })}
  </select></label>;
}

function Toggle({ label, checked, onChange }) {
  return <label className="tb-speed-toggle"><input type="checkbox" checked={Boolean(checked)}
    onChange={(event) => onChange(event.target.checked)} />{label}</label>;
}

function SideConditions({ label, side, setSide, flags }) {
  const updateBattle = (key, value) => setSide({ ...side, battleModifiers: { ...side.battleModifiers, [key]: value } });
  return <fieldset className="tb-speed-side">
    <legend>{label}</legend>
    <div className="tb-damage-side-fields">
      <Select label={`${label} status`} value={side.battleModifiers.status ?? ''} options={statusOptions} onChange={(value) => updateBattle('status', value)} />
      <label className="tb-field">{label} HP %<input type="number" inputMode="numeric" min="1" max="100"
        value={side.hpPercent} onChange={(event) => setSide({ ...side, hpPercent: event.target.value === '' ? '' : Math.min(100, Math.max(1, Number(event.target.value))) })} /></label>
    </div>
    <div className="tb-damage-stage-fields">
      {spreadStats.filter((stat) => stat !== 'hp').map((stat) => <Select key={stat} label={`${statValue[stat]} stage`} value={side.boosts[stat] ?? 0}
        options={stages.map((stage) => [stage, stage > 0 ? `+${stage}` : stage])}
        onChange={(value) => setSide({ ...side, boosts: { ...side.boosts, [stat]: Number(value) } })} />)}
    </div>
    {flags.map(([key, name]) => <Toggle key={key} label={name} checked={side.battleModifiers[key]} onChange={(value) => updateBattle(key, value)} />)}
  </fieldset>;
}

function moveChoices(names, additional = []) {
  const all = [...names.map(getBenchmarkMove), ...additional.map(({ name }) => getBenchmarkMove(name))];
  return [...new Map(all.filter(isBenchmarkMove).map((move) => [move.id, move])).values()];
}

function spreadText(points) {
  return Object.entries(points).map(([stat, points]) => `${points} ${statValue[stat]}`).join(' / ');
}

function DamageRange({ range }) {
  const pct = (value) => (value * 100 / range.maxHp).toFixed(1);
  return <span>{range.min}{'\u2013'}{range.max} HP ({pct(range.min)}%{'\u2013'}{pct(range.max)}%) {'\u00b7'} {range.currentHp} HP before hit</span>;
}

const hitLabel = (count) => `${count} ${count === 1 ? 'hit' : 'hits'}`;

function BenchmarkResult({ result, mode }) {
  if (!result) return null;
  if (result.error) return <p className="tb-muted" role="status">{result.error}</p>;
  const { current, target } = result;
  const isKo = mode === 'ko';
  const success = isKo ? current.ko : current.survive;
  const usedHits = hitLabel(current.hitCount ?? result.hits);
  const guarantee = isKo ? 'Guaranteed KO' : 'Guaranteed survival';
  const conditional = isKo ? `KO if ${usedHits} ${current.hitCount === 1 ? 'lands' : 'land'}` : `Survives ${usedHits}`;
  const label = success ? result.conditional ? conditional : guarantee : isKo ? 'KO not guaranteed' : 'Survival not guaranteed';
  const shield = target?.damage.shield || current.shield;
  return <div className="tb-damage-results" role="status">
    <div className="tb-damage-result-line"><span>Current spread</span><strong className={success ? 'tb-positive' : 'tb-negative'}>{label}</strong>
      <small><DamageRange range={current} /> {'\u00b7'} {usedHits}</small></div>
    <div className="tb-damage-result-line"><span>{isKo ? 'Minimum for KO' : 'Minimum to survive'}{result.conditional && ` at ${usedHits}`}</span>
      <strong>{target ? `${target.total} SP` : 'Not reachable'}</strong>
      {target ? <>
        {Object.keys(target.points).length > 0 && <span className="tb-damage-allocation">{spreadText(target.points)}</span>}
        {target.toFree > 0 && <small className="tb-damage-budget">Free {target.toFree} SP from other stats to fit the 66-point budget.</small>}
        <small><DamageRange range={target.damage} /> {'\u00b7'} {hitLabel(target.damage.hitCount ?? result.hits)}</small>
      </> : <small>No legal investment reaches this benchmark with the selected sets and conditions.</small>}
    </div>
    {shield && <small className="tb-damage-budget">Accounts for {shield} at full HP. Damage ranges are before its effect.</small>}
  </div>;
}

export function TeamDamageBenchmark({ catalog, member, species, onClose, prepOpponents, initialOpponent }) {
  const opponents = useMemo(() => prepOpponents ?? catalog.matchupOpponents.filter((entry) => championsDamageGeneration.species.get(entry.id))
    .map((entry) => makeMetaBenchmarkSet(catalog, entry)).filter(Boolean), [catalog, prepOpponents]);
  const [mode, setMode] = useState('ko');
  const [opponentId, setOpponentId] = useState(initialOpponent ?? (opponents[0]?.key || opponents[0]?.species.id || ''));
  const [moveId, setMoveId] = useState('');
  const [edits, setEdits] = useState({});
  const [yours, setYours] = useState(blankSide);
  const [theirs, setTheirs] = useState(blankSide);
  const [field, setField] = useState({ weather: '', terrain: '', hits: 0, singleTarget: false, splitDarts: true });
  const [request, setRequest] = useState(null);
  const [completed, setCompleted] = useState(null);
  const preset = opponents.find((entry) => (entry.key ?? entry.species.id) === opponentId);
  const enemy = preset && { ...preset, ...edits };
  const own = makeBenchmarkCombatant(species, member);
  const opponent = makeBenchmarkCombatant(enemy?.species, enemy);
  const isKo = mode === 'ko';
  const knownMoves = new Set(preset?.provenance?.scoutedMoves.map(toId));
  const moves = isKo ? moveChoices(member.moves) : moveChoices(enemy?.moves ?? [],
    preset?.provenance?.scoutedMoves.length === 4 ? [] : moveOptions(catalog, enemy?.species));
  const chosen = moves.find(({ id }) => id === moveId) ?? moves[0];
  const attacker = isKo ? own : opponent;
  const hitScenario = attacker && chosen ? resolveBenchmarkHits(mode, attacker, chosen, field) : null;
  const isCalculating = Boolean(request && request !== completed?.request);
  const result = request && request === completed?.request ? completed.result : null;
  const change = (setter, value) => { setter(value); setRequest(null); };

  useEffect(() => {
    if (!request) return;
    let worker;
    let active = true;
    const complete = (result) => {
      if (!active) return;
      active = false;
      worker?.terminate();
      setCompleted({ request, result });
    };
    const fail = () => complete({ error: 'The benchmark could not run. Try calculating again.' });

    try {
      worker = new Worker(new URL('../../data/damageBenchmark.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => complete(data);
      worker.onerror = (event) => { event.preventDefault(); fail(); };
      worker.onmessageerror = fail;
      worker.postMessage(request);
    } catch {
      fail();
    }

    return () => {
      if (active) worker?.terminate();
      active = false;
    };
  }, [request]);

  return <NativeDialog className="tb-dialog tb-speed-dialog tb-damage-dialog" aria-label="KO & Survival Benchmark" onClose={onClose}>
    <header><div><h2><Crosshair size={18} aria-hidden="true" />KO &amp; Survival Benchmark</h2><span>{member.nickname || species.name}</span></div>
      <button type="button" className="tb-icon" data-dialog-close="" aria-label="Close damage benchmark" title="Close" onClick={onClose}><X size={17} aria-hidden="true" /></button>
    </header>
    {own && opponent ? <form className="tb-damage-form" onSubmit={(event) => {
      event.preventDefault();
      if (chosen) setRequest({ mode, member: { ...own, ...yours, hpPercent: Number(yours.hpPercent) || 100 },
        opponent: { ...opponent, ...theirs, hpPercent: Number(theirs.hpPercent) || 100 }, moveId: chosen.id,
        field: { ...field, singleTarget: isSpreadBenchmarkMove(chosen) && field.singleTarget } });
    }}>
      <div className="tb-segment" role="group" aria-label="Benchmark goal">
        <button type="button" aria-pressed={isKo} onClick={() => { if (!isKo) { change(setMode, 'ko'); setMoveId(''); setField({ ...field, hits: 0 }); } }}>KO</button>
        <button type="button" aria-pressed={!isKo} onClick={() => { if (isKo) { change(setMode, 'survive'); setMoveId(''); setField({ ...field, hits: 0 }); } }}>Survive</button>
      </div>
      <div className="tb-damage-controls">
        <Select label="Threat" value={opponentId} options={opponents.map(({ species, key }) => [key ?? species.id, species.name])}
          onChange={(id) => { change(setOpponentId, id); setEdits({}); if (!isKo) { setMoveId(''); setField({ ...field, hits: 0 }); } }} />
        <Select label={isKo ? 'Your move' : 'Threat move'} value={chosen?.id ?? ''} options={moves.length ? moves.map((move) =>
          [move.id, `${move.id === 'lastrespects' ? 'Last Respects (1 death)' : move.name}${!isKo && preset?.provenance && !knownMoves.has(move.id) ? ' (estimated)' : ''}`])
          : [['', 'No supported damaging move']]}
          onChange={(id) => { change(setMoveId, id); setField({ ...field, hits: 0 }); }} />
        <Select label="Weather" value={field.weather} options={weatherOptions} onChange={(weather) => change(setField, { ...field, weather })} />
        <Select label="Terrain" value={field.terrain} options={terrainOptions} onChange={(terrain) => change(setField, { ...field, terrain })} />
        {hitScenario?.options.length > 1 && <Select label="Hits" value={hitScenario.options.includes(field.hits) ? field.hits : 0}
          options={[[0, `${isKo ? 'Minimum' : 'Maximum'} (${hitLabel(hitScenario.defaultHits)})`], ...hitScenario.options.map((n) => [n, hitLabel(n)])]}
          onChange={(value) => change(setField, { ...field, hits: Number(value) })} />}
        {chosen && isSpreadBenchmarkMove(chosen) && <Toggle label="One target" checked={field.singleTarget}
          onChange={(singleTarget) => change(setField, { ...field, singleTarget })} />}
        {chosen?.id === 'dragondarts' && <Toggle label="Darts hit both foes" checked={field.splitDarts}
          onChange={(splitDarts) => change(setField, { ...field, splitDarts })} />}
      </div>
      {preset.provenance ? <BenchmarkSetSource provenance={preset.provenance} edits={edits} move={chosen} showMoves={!isKo} item={enemy.item} ability={enemy.ability} /> :
        <p className="tb-speed-source">{edits.points || edits.nature ? 'Custom threat spread' : 'Estimated threat spread'}{enemy.ability && ` \u00b7 ${enemy.ability}`}{enemy.item && ` \u00b7 ${enemy.item}`}</p>}
      <div className="tb-actions">
        <button type="submit" className="tb-button tb-primary tb-damage-run" disabled={!chosen || isCalculating} aria-busy={isCalculating}>
          <Crosshair size={16} aria-hidden="true" />{isCalculating ? 'Calculating...' : 'Calculate Benchmark'}
        </button>
        {isCalculating && <button type="button" className="tb-button" onClick={() => setRequest(null)}>Cancel</button>}
      </div>
      <BenchmarkResult result={result} mode={mode} />
      <p className="tb-speed-source">One use, assuming the first hit lands. No recovery, other chance-based effects, or end-of-turn damage.</p>
      <details className="tb-speed-advanced"><summary>Battle conditions <ChevronDown size={15} aria-hidden="true" /></summary>
        <div className="tb-speed-sides tb-damage-sides">
          <SideConditions label="Your side" side={yours} setSide={(value) => change(setYours, value)} flags={isKo ? attackerFlags : defenderFlags} />
          <SideConditions label="Threat side" side={theirs} setSide={(value) => change(setTheirs, value)} flags={isKo ? defenderFlags : attackerFlags} />
        </div>
      </details>
      <details className="tb-speed-advanced"><summary>Threat spread <ChevronDown size={15} aria-hidden="true" /></summary>
        <div className="tb-damage-threat">
          <Select label="Threat nature" value={enemy.nature} options={natures.map(({ name }) => name)} onChange={(nature) => change(setEdits, { ...edits, nature })} />
          {!enemy.species.mega && <div className="tb-damage-controls">
            <Select label="Threat ability" value={enemy.ability} options={['', ...new Map([...enemy.species.abilities, preset.ability]
              .filter(Boolean).map((ability) => [toId(ability), ability])).values()]} onChange={(ability) => change(setEdits, { ...edits, ability })} />
            <Select label="Threat item" value={enemy.item} options={['', ...new Map([...catalog.items, preset.item]
              .filter(Boolean).map((item) => [toId(item), item])).values()]} onChange={(item) => change(setEdits, { ...edits, item })} />
          </div>}
          <div className="tb-damage-stage-fields tb-damage-threat-points">
            {spreadStats.map((stat) => <Select key={stat} label={`${statValue[stat]} SP`} value={enemy.points[stat]}
              options={Array.from({ length: Math.min(maxPerStat, maxPoints - totalPoints(enemy.points) + enemy.points[stat]) + 1 }, (_, points) => [points, points])}
              onChange={(value) => change(setEdits, { ...edits, points: { ...enemy.points, [stat]: Number(value) } })} />)}
          </div>
        </div>
      </details>
    </form> : <p className="tb-muted">No damage data available for this comparison.</p>}
  </NativeDialog>;
}
