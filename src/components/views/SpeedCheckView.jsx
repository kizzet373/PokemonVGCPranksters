import React, { useEffect, useMemo, useState } from 'react';
import { NameWithSprite } from '../common/NameWithSprite';
import { loadRawDocument, loadUsageReport } from '../../data/reportDataClient';
import { useMetaScope } from '../../hooks/MetaScopeContext';
import { checkSpeedAnswer } from '../../data/speedCheckAnswers';
import { SPEED_CHECK_CONFIG, SPEED_STAGES } from '../../config/speedCheckConfig';
import { formatScopeLabel } from '../../utils/format';
import { useViewParams } from '../../hooks/useViewParams';

const stageMultiplier = { '-2': 0.5, '-1': 2 / 3, 0: 1, 1: 1.5, 2: 2 };
const stageMultiplierLabel = { '-2': '½', '-1': '⅔', 0: '1', 1: '3/2', 2: '2' };
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const ORDER_LABELS = ['First', 'Second', 'Third', 'Fourth'];
const SIDES = ['left', 'right'];

function championModifier() {
  return 20;
}

function estimatedBaseSpeed(poke) {
  const usage = poke.usagePercent / 100;
  const wr = poke.record.winRate / 100;
  return Math.max(30, Math.min(200, Math.round(55 + usage * 120 + (wr - 0.5) * 80)));
}

function baseSpeed(poke, pokemonStatsByName) {
  return poke.baseStats?.speed ?? pokemonStatsByName.get(poke.name)?.baseStats.speed ?? estimatedBaseSpeed(poke);
}

function canUseChoiceScarf(poke) {
  return poke.topSets?.some((set) => set.rank <= 5 && set.item === 'choice scarf') ?? false;
}

function rollTailwindSide(config, avgTarget = 0) {
  if (!config.modifiers.tailwind) return null;
  return Math.random() < Math.min(0.8, avgTarget / 3) ? pick(SIDES) : null;
}

function rollTargetedModifiers(poke, config, perPokemonTarget) {
  const modifierKeys = [
    config.modifiers.choiceScarf && canUseChoiceScarf(poke) ? 'choiceScarf' : null,
    config.modifiers.paralysis ? 'paralyzed' : null,
    config.modifiers.speedStage ? 'speedStage' : null,
  ].filter(Boolean);
  const out = { choiceScarf: false, paralyzed: false, speedStage: 0 };
  const rollChance = Math.min(0.95, Math.max(0, perPokemonTarget) / Math.max(modifierKeys.length, 1));

  modifierKeys.forEach((key) => {
    if (key === 'speedStage') {
      out.speedStage = Math.random() < rollChance ? pick(SPEED_STAGES.filter((x) => x !== 0)) : 0;
      return;
    }

    out[key] = Math.random() < rollChance;
  });

  return out;
}

function rollModifiers(poke, config, avgTarget = 0, existingModifiers = 0) {
  if (config.averageModifiersPerPokemon) {
    return rollTargetedModifiers(poke, config, config.averageModifiersPerPokemon - existingModifiers);
  }

  const boolKeys = [config.modifiers.choiceScarf && canUseChoiceScarf(poke) ? 'choiceScarf' : null, config.modifiers.paralysis ? 'paralyzed' : null].filter(Boolean);
  const out = { choiceScarf: false, paralyzed: false, speedStage: 0 };
  boolKeys.forEach((key) => {
    out[key] = Math.random() < Math.min(0.8, avgTarget / Math.max(boolKeys.length + (config.modifiers.speedStage ? 1 : 0), 1));
  });
  if (config.modifiers.speedStage) out.speedStage = Math.random() < Math.min(0.9, avgTarget * 0.5) ? pick(SPEED_STAGES.filter((x) => x !== 0)) : 0;
  return out;
}

function calcSpeed(poke, modifiers, sideTailwind, pokemonStatsByName) {
  const base = baseSpeed(poke, pokemonStatsByName);
  const champion = championModifier();
  const stageMult = stageMultiplier[String(modifiers.speedStage)] ?? 1;
  const tailwindMult = sideTailwind ? 2 : 1;
  const paraMult = modifiers.paralyzed ? 0.5 : 1;
  const scarfMult = modifiers.choiceScarf ? 1.5 : 1;
  const total = (base + champion) * stageMult * tailwindMult * paraMult * scarfMult;
  return { base, champion, stageMult, tailwindMult, paraMult, scarfMult, total };
}

function formatNumber(value) {
  const rounded = Math.round(value);
  if (Math.abs(value - rounded) < 0.000001) return String(rounded);
  const truncated = Math.trunc(value * 100) / 100;
  return truncated.toFixed(2).replace(/\.?0+$/, '');
}

function modifierPills(modifiers, sideTailwind) {
  return [
    modifiers.speedStage ? {
      className: modifiers.speedStage > 0 ? 'mod-pos' : 'mod-neg',
      label: `Speed ${modifiers.speedStage > 0 ? `+${modifiers.speedStage}` : modifiers.speedStage}`,
    } : null,
    sideTailwind ? { label: 'Tailwind' } : null,
    modifiers.paralyzed ? { label: 'Paralyzed' } : null,
  ].filter(Boolean);
}

function equationParts(racer) {
  const { mods, result, sideTailwind } = racer;
  return [
    mods.speedStage ? `${stageMultiplierLabel[String(mods.speedStage)]}(Speed${mods.speedStage > 0 ? `+${mods.speedStage}` : mods.speedStage})` : null,
    sideTailwind ? '2(Tailwind)' : null,
    mods.paralyzed ? '½(Paralysis)' : null,
    mods.choiceScarf ? `${formatNumber(result.scarfMult)}(Choice Scarf)` : null,
  ].filter(Boolean);
}

function SpeedEquation({ racer }) {
  const parts = equationParts(racer);

  return <div className="speed-equation">
    <span>( {racer.result.base}(stat) + {racer.result.champion}(champions modifier) )</span>
    {parts.map((part) => <React.Fragment key={part}> <span>× {part}</span></React.Fragment>)}
    <span> = </span>
    <span className="speed-equation__total">{formatNumber(racer.result.total)}</span>
  </div>;
}

export function SpeedCheckView() {
  const { params, updateParams } = useViewParams();
  const { activeScope, error } = useMetaScope();
  const requested = params.get('mode');
  const mode = Object.hasOwn(SPEED_CHECK_CONFIG, requested) ? requested : 'easy';
  return <SpeedCheckGame key={`${mode}:${activeScope?.id}`} mode={mode} metaScope={activeScope} scopeError={error}
    onModeChange={(next) => updateParams({ mode: next === 'easy' ? null : next })} />;
}

function SpeedCheckGame({ mode, onModeChange, metaScope, scopeError }) {
  const [monthUsage, setMonthUsage] = useState(null);
  const [pokemonStatsData, setPokemonStatsData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [round, setRound] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState([]);
  const [result, setResult] = useState(null);
  const [score, setScore] = useState(0);
  const config = SPEED_CHECK_CONFIG[mode];
  const pokemonStatsByName = useMemo(
    () => new Map((pokemonStatsData?.pokemon ?? []).map((pokemon) => [pokemon.name, pokemon])),
    [pokemonStatsData],
  );

  useEffect(() => {
    if (!metaScope) return;
    let ignored = false;

    Promise.all([
      loadUsageReport(metaScope, 'pokemon', { separateMegas: true }),
      loadRawDocument('pokemon_stats'),
    ]).then(([usage, statsData]) => {
      if (!ignored) {
        setMonthUsage(usage);
        setPokemonStatsData(statsData);
      }
    }).catch(() => { if (!ignored) setLoadError(true); });

    return () => {
      ignored = true;
    };
  }, [metaScope]);

  useEffect(() => {
    if (monthUsage && pokemonStatsData && !round) {
      setRound(buildRound(mode));
    }
  }, [mode, monthUsage, pokemonStatsData, round]);

  function buildRound(modeKey, rerolls = 0) {
    const cfg = SPEED_CHECK_CONFIG[modeKey];
    const pool = (monthUsage?.pokemon ?? []).slice(0, cfg.pokemonCount);

    if (!pool.length) {
      return null;
    }

    const trickRoom = cfg.modifiers.trickRoom ? Math.random() < 0.35 : false;
    const avgTarget = modeKey === 'normal' ? 1 : cfg.averageModifiersPerPokemon ?? 0;
    const tailwindSide = rollTailwindSide(cfg, avgTarget);
    const left = Array.from({ length: cfg.teamSizePerSide }, () => pick(pool));
    const right = Array.from({ length: cfg.teamSizePerSide }, () => pick(pool));
    const racers = [
      ...left.map((poke, idx) => {
        const sideTailwind = tailwindSide === 'left';
        const existingModifiers = Number(trickRoom) + Number(sideTailwind);
        return { id: `L${idx}`, side: 'left', poke, sideTailwind, mods: rollModifiers(poke, cfg, avgTarget, existingModifiers) };
      }),
      ...right.map((poke, idx) => {
        const sideTailwind = tailwindSide === 'right';
        const existingModifiers = Number(trickRoom) + Number(sideTailwind);
        return { id: `R${idx}`, side: 'right', poke, sideTailwind, mods: rollModifiers(poke, cfg, avgTarget, existingModifiers) };
      }),
    ].map((r) => ({ ...r, result: calcSpeed(r.poke, r.mods, r.sideTailwind, pokemonStatsByName) }));
    racers.sort((a, b) => (trickRoom ? a.result.total - b.result.total : b.result.total - a.result.total));
    const lead = racers[0].result.total;
    const trail = racers[racers.length - 1].result.total;
    const deviation = Math.abs(lead - trail) / Math.max(lead, 1);
    const tie = racers.some((racer, index) => index > 0 && racer.result.total === racers[index - 1].result.total);
    if (!cfg.allowSpeedTieGeneration && tie) return rerolls < 99 ? buildRound(modeKey, rerolls + 1) : null;
    if (rerolls < 99 && (deviation < cfg.deviationRange.min || deviation > cfg.deviationRange.max)) return buildRound(modeKey, rerolls + 1);
    return { racers, mods: { trickRoom, tailwindSide }, cfg };
  }

  const togglePick = (id) => {
    if (result) return;
    setResult(null);
    if (config.teamSizePerSide === 1) return setSelectedOrder([id]);
    setSelectedOrder((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev));
  };
  const selectTie = () => {
    if (result) return;
    setResult(null);
    setSelectedOrder(['tie']);
  };
  const pickOrderLabel = (id) => (selectedOrder.indexOf(id) >= 0 ? ORDER_LABELS[selectedOrder.indexOf(id)] : null);
  const next = (newMode = mode, resetScore = false) => {
    if (newMode !== mode) {
      onModeChange(newMode);
      return;
    }
    setSelectedOrder([]);
    setResult(null);
    if (resetScore) setScore(0);
    setRound(buildRound(newMode));
  };
  const submit = () => {
    const correct = checkSpeedAnswer(round.racers, selectedOrder);
    if (correct === null) return;
    setScore((prev) => (correct ? prev + 1 : 0));
    setResult({ correct, label: correct ? 'Correct!' : 'Not quite!' });
  };

  if (!round || !metaScope) {
    return <section className="speed-check"><p className="empty-state">{scopeError || loadError ? 'Could not load Speed Check.'
      : monthUsage && pokemonStatsData ? 'No rounds available for this scope.' : 'Loading Speed Check...'}</p></section>;
  }

  return <section className="speed-check">
    <header className="speed-check__head"><h2>Speed Check!</h2><p>Meta scope: {formatScopeLabel(metaScope)}</p><span className="speed-check__score">Score: {score}</span></header>
    <div className="speed-check__modes">{Object.values(SPEED_CHECK_CONFIG).map((m)=><button key={m.id} className={m.id===mode?'active':''} onClick={()=>next(m.id, true)}>{m.label}</button>)}</div>
    {round.mods.trickRoom ? <p className="speed-check__global">Trick Room is active (slowest goes first).</p> : null}
    <div className="speed-check__sides">{SIDES.map((side)=><div key={side} className="speed-check__side"><div className={`speed-check__grid ${config.teamSizePerSide===1?'speed-check__grid--single':'speed-check__grid--hell'}`}>{round.racers.filter((r)=>r.side===side).map((r)=><div key={r.id} className="speed-check__slot"><button className={`speed-card ${selectedOrder.includes(r.id)?'selected':''}`} onClick={()=>togglePick(r.id)}><NameWithSprite kind="pokemon" id={r.poke.id} name={r.poke.name} /><div className="speed-card__item">Item: <NameWithSprite kind="items" name={r.mods.choiceScarf?'choice scarf':'none'} /></div><div className="speed-mod-list">{modifierPills(r.mods, r.sideTailwind).map((mod) => <span key={mod.label} className={mod.className}>{mod.label}</span>)}</div>{pickOrderLabel(r.id) ? <span className="speed-card__order">{pickOrderLabel(r.id)}</span> : null}</button>{result ? <SpeedEquation racer={r} /> : null}</div>)}</div></div>)}</div>
    {config.allowTieChoice ? <div className="speed-check__tie-wrap"><button className="speed-check__tie" aria-pressed={selectedOrder[0] === 'tie'} onClick={selectTie}>Tie</button></div> : null}
    <div className="speed-check__actions">{result ? <button onClick={()=>next(mode, !result.correct)}>{result.correct ? 'Next Pokemon' : 'New Game'}</button> : <button disabled={checkSpeedAnswer(round.racers, selectedOrder) === null} onClick={submit}>Submit</button>}</div>
    {config.teamSizePerSide===2 ? <p>Choose the full order from 1st to 4th by clicking in sequence.</p> : null}
    {result ? <p className={`speed-check__result ${result.correct ? 'speed-check__result--correct' : 'speed-check__result--wrong'}`}>{result.label}</p> : null}
  </section>;
}
