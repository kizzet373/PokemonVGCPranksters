import React, { lazy, Suspense, useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Grid3X3, LayoutList, Shield, Swords, Trophy } from 'lucide-react';
import { getObservedSpread, spreadStats } from '../../data/championsSpreads';
import { formKey, indexPokemonStats, learnableMovesForRow } from '../../data/pokemonSearch';
import { loadChampionsSpreads, loadRawDocument } from '../../data/reportDataClient';
import {
  championStatLabels,
  championStatOrder,
  calcStatToChampionStat,
  getAdjustedChampionStats,
  getChampionStatMaxima,
  toId,
} from '../../utils/championStats';
import { formatNumber, formatPascalCase, formatPercent, formatScopeLabel } from '../../utils/format';
import { getPokedexSprite, getPokemonSprite, getTypeIcon } from '../../utils/assets';
import { typeList } from '../../utils/typeMatchups';
import { PokemonSetBreakdown } from '../breakdowns';
import { ModalShell } from '../common';
import { TypeLabel, TypeMatchupGroups } from '../common/TypeMatchupGroups';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { useViewParams } from '../../hooks/useViewParams';

const PokemonLearnset = lazy(() => import('./PokemonLearnset'));
const PokemonTopResults = lazy(() => import('./PokemonTopResults'));
const modalTabs = [
  { id: 'overview', label: 'Overview', Icon: LayoutList },
  { id: 'learnset', label: 'Learnset', Icon: BookOpen },
  { id: 'type-chart', label: 'Type Chart', Icon: Grid3X3 },
  { id: 'top-results', label: 'Top Results', Icon: Trophy },
];

function PokemonTypeChart({ types }) {
  if (!types.length) return <p className="pokemon-learnset__empty" role="status">Typing unavailable for this Pokemon.</p>;

  return <div className="pokemon-modal-type-chart">
    <section>
      <h3><Shield size={17} aria-hidden="true" />Defense</h3>
      <TypeMatchupGroups defenderTypes={types} heading="h4" />
    </section>
    <section>
      <h3><Swords size={17} aria-hidden="true" />Offense by Type</h3>
      <div className="pokemon-modal-type-chart__offense">
        {types.map((type) => <section key={type}>
          <h4><TypeLabel type={type} /></h4>
          <TypeMatchupGroups attackType={type} heading="h5" />
        </section>)}
      </div>
    </section>
  </div>;
}

function getChampionBaseStats(pokemon, pokemonStatsById) {
  const baseStats = pokemon?.baseStats ?? pokemonStatsById.get(toId(pokemon?.name))?.baseStats;

  return baseStats ? getAdjustedChampionStats(baseStats) : null;
}

function ChampionStatsStrip({ pokemon, pokemonEntries, pokemonStatsById, pokedex = false }) {
  const championStats = pokedex ? pokemon.baseStats : getChampionBaseStats(pokemon, pokemonStatsById);
  const championStatMaxima = pokedex ? {} : getChampionStatMaxima(pokemonEntries, pokemonStatsById);
  const title = pokedex ? 'Base Stats' : 'Champion Stats';

  if (!championStats) {
    return null;
  }

  return (
    <section className="pokemon-champion-stats" aria-label={title}>
      <header>
        <span>{title}</span>
      </header>
      <div className="pokemon-champion-stats__grid">
        {championStatOrder.map((stat) => {
          const max = championStatMaxima[stat] || championStats[stat] || 1;
          const meterWidth = Math.min(100, Math.max(0, ((championStats[stat] ?? 0) / max) * 100));

          return (
            <span className="pokemon-champion-stats__item" key={stat}>
              <span className="pokemon-champion-stats__value">
                <small>{championStatLabels[stat]}</small>
                <strong>{championStats[stat]}</strong>
              </span>
              {!pokedex && <span className="pokemon-champion-stats__meter" aria-hidden="true">
                <span style={{ width: `${meterWidth}%` }} />
              </span>}
            </span>
          );
        })}
      </div>
    </section>
  );
}

function ObservedSpreadStrip({ pokemon, scope }) {
  const [reports, setReports] = useState();

  useEffect(() => {
    let ignored = false;
    loadChampionsSpreads(scope).catch(() => null).then((data) => {
      if (!ignored) setReports(data);
    });
    return () => { ignored = true; };
  }, [scope]);

  const observed = getObservedSpread(reports, pokemon);
  if (!observed) return null;

  const { inferredMega, nature, naturePercent, natureSource, points, sampleCount, sampleTotal, source, spreadPercent } = observed;
  const paired = source.type === 'showdown';
  const shared = source.type === 'community';
  const title = shared && sampleCount === 1 ? 'Shared Stat Spread' : points ? 'Most Common Stat Spread' : 'Most Common Nature';
  const percent = (value) => Number.isFinite(value) ? ` (${value}%)` : '';

  return (
    <section className="pokemon-champion-stats pokemon-observed-spread" aria-label={title}>
      <header>
        <span>{title}</span>
        {nature ? <strong>{formatPascalCase(nature)}{percent(naturePercent)}</strong> : null}
      </header>
      {points ? (
        <div className="pokemon-observed-spread__points" aria-label="Stat points">
          {spreadStats.map((stat, index) => (
            <div key={stat}>
              <small>{championStatLabels[calcStatToChampionStat[stat]]}</small>
              <strong>{points[index]}</strong>
            </div>
          ))}
        </div>
      ) : null}
      <small className="pokemon-observed-spread__source">
        {paired ? (
          <><a href={source.url} target="_blank" rel="noreferrer">Showdown {source.url.includes('bo3-') ? 'BO3' : 'BO1'}</a> · {source.month} Reg {source.format.toUpperCase()} · Pair usage{percent(spreadPercent)}</>
        ) : shared ? (
          <><a href={source.url} target="_blank" rel="noreferrer">VGCPastes via MunchStats</a> · Reg {source.format.toUpperCase()} · {sampleCount} of {sampleTotal} shared {sampleTotal === 1 ? 'build' : 'builds'}</>
        ) : (
          <>
            {natureSource?.type === 'tournament' ? 'Nature from tournament top set' : null}
            {natureSource?.type === 'tournament' && source.type === 'ladder' ? ' · ' : null}
            {source.type === 'ladder' ? (
              <><a href={source.url} target="_blank" rel="noreferrer">MetaRoll</a> · Ranked Doubles {source.season.toUpperCase()}{inferredMega ? ' · Top Mega spread inferred from ladder usage' : points ? ` · Spread usage${percent(spreadPercent)}` : ''}{nature && points ? ' · Nature and spread counted separately' : ''}</>
            ) : null}
            {' · '}{source.month} Reg {source.format.toUpperCase()}
          </>
        )}
      </small>
    </section>
  );
}

export function PokemonSetsModal({ pokemon, pokemonEntries = [], scope, onClose, pokedex = false, separateMegas = false }) {
  const [pokemonStatsData, setPokemonStatsData] = useState(null);
  const { params, updateParams } = useViewParams();
  const tab = modalTabs.find(({ id }) => id === params.get('tab'))?.id ?? 'overview';
  const panelRef = React.useRef(null);
  const [learnsets, setLearnsets] = useState();
  const id = useId();
  const pokemonStatsById = useMemo(
    () => new Map((pokemonStatsData?.pokemon ?? []).map((entry) => [toId(entry.name), entry])),
    [pokemonStatsData],
  );
  const statsByName = useMemo(() => indexPokemonStats(pokemonStatsData?.pokemon), [pokemonStatsData]);

  useEffect(() => {
    let ignored = false;

    loadRawDocument('pokemon_stats').then((nextStats) => {
      if (!ignored) {
        setPokemonStatsData(nextStats);
      }
    }).catch(() => {});
    loadRawDocument('champions_learnsets').then((data) => {
      if (!ignored) setLearnsets(data);
    }).catch(() => {
      if (!ignored) setLearnsets(null);
    });

    return () => {
      ignored = true;
    };
  }, []);

  if (!pokemon) {
    return null;
  }

  const stats = statsByName.get(formKey(pokemon.name));
  const meta = pokedex ? pokemon.meta : pokemon;
  const dexMoves = learnableMovesForRow(pokemon, stats, learnsets);
  const moves = dexMoves.length || !pokedex || !meta ? dexMoves : learnableMovesForRow(meta, stats, learnsets);
  const sprite = pokedex ? getPokedexSprite(pokemon.id, pokemon.pokeApiId)
    : getPokemonSprite(pokemon.id) ?? getPokemonSprite(stats?.pokeApiName) ?? getPokemonSprite(pokemon.name);
  const title = pokedex ? pokemon.name : formatPascalCase(pokemon.name);
  const reportedTypes = meta?.typing?.length ? meta.typing : pokemon.typing?.length ? pokemon.typing : stats?.typing ?? [];
  const types = [...new Set(reportedTypes.map(toId))].filter((type) => typeList.includes(type));

  function selectTab(next) {
    if (next === tab) return;
    updateParams({ tab: next === 'overview' ? null : next }, { replace: true });
    document.getElementById(`${id}-panel`)?.scrollTo({ top: 0 });
  }

  return createPortal(
    <ModalShell
      ariaLabel={`${title} ${pokedex ? 'details' : 'sets'}`}
      className="pokemon-sets-modal"
      eyebrow={meta && scope ? formatScopeLabel(scope) : `Pok\u00e9dex #${pokemon.dexNumber}`}
      onClose={onClose}
      scrollBody
      title={title}
      portrait={<span className="pokemon-modal-portrait">
        {sprite && <img className="pokemon-modal-portrait__sprite" src={sprite} alt="" onError={pokedex ? (event) => { event.currentTarget.hidden = true; } : undefined} />}
        <span>{types.map((type) => <img key={type} src={getTypeIcon(type)} alt={formatPascalCase(type)} title={formatPascalCase(type)} />)}</span>
      </span>}
      bodyId={`${id}-panel`}
      bodyLabelledBy={`${id}-${tab}`}
      toolbar={<div className="pokemon-modal-tabs" role="tablist" aria-label="Pokemon details">
        {modalTabs.map(({ id: key, label, Icon }, index) => <button key={key} id={`${id}-${key}`} type="button" role="tab"
          aria-selected={tab === key} aria-controls={`${id}-panel`} tabIndex={tab === key ? 0 : -1} onClick={() => selectTab(key)}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const offset = event.key === 'ArrowLeft' ? -1 : 1;
            const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? modalTabs.length - 1
              : (index + offset + modalTabs.length) % modalTabs.length;
            const next = modalTabs[nextIndex].id;
            selectTab(next);
            document.getElementById(`${id}-${next}`)?.focus();
          }}><Icon size={16} aria-hidden="true" />{label}{key === 'learnset' && moves.length > 0 && <small>{moves.length}</small>}</button>)}
      </div>}
      stats={tab === 'overview' && meta ? [
        { label: 'Usage', value: formatPercent(meta.usagePercent) },
        { label: 'Winrate', value: formatPercent(meta.record?.winRate) },
        { label: 'Teams', value: formatNumber(meta.count) },
        { label: 'Public sets', value: formatNumber(meta.topSets?.length ?? 0) },
      ] : null}
    >
      {tab === 'overview' ? <>
        <div className="pokemon-modal-stats">
          <ChampionStatsStrip pokemon={meta ?? pokemon} pokemonEntries={pokemonEntries} pokemonStatsById={pokemonStatsById} pokedex={!meta} />
          {meta && scope && <ObservedSpreadStrip pokemon={meta} scope={scope} />}
        </div>
        {meta ? <PokemonSetBreakdown pokemon={meta} /> : <>
          <p className="pokemon-learnset__empty">No tournament data for this Pokemon in the selected scope.</p>
          {pokemon.abilities?.length > 0 && <section className="pokemon-champion-stats pokemon-dex-abilities" aria-label="Abilities">
          <header><span>Abilities</span></header>
          <ul>{pokemon.abilities.map((ability) => <li key={ability}>
            <ChampionsDescription kind="abilities" name={ability}>{formatPascalCase(ability)}</ChampionsDescription>
          </li>)}</ul>
          </section>}
        </>}
      </> : tab === 'type-chart' ? <PokemonTypeChart types={types} /> : tab === 'top-results' ? (
        <Suspense fallback={<p className="pokemon-learnset__empty" role="status">Loading results...</p>}>
          <PokemonTopResults pokemonId={meta?.id ?? pokemon.id} scopeId={scope?.id} separateMegas={separateMegas} />
        </Suspense>
      ) : <Suspense fallback={<p className="pokemon-learnset__empty">Loading learnset...</p>}>
        <PokemonLearnset moveIds={moves} loading={learnsets === undefined} />
      </Suspense>}
    </ModalShell>,
    document.body,
  );
}
