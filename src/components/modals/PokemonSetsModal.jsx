import React, { lazy, Suspense, useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Grid3X3, LayoutList, Swords, Trophy } from 'lucide-react';
import { getObservedSpread, spreadStats } from '../../data/championsSpreads';
import { formKey, indexPokemonStats, learnableMovesForRow } from '../../data/pokemonSearch';
import { loadChampionsSpreads, loadRawDocument } from '../../data/reportDataClient';
import {
  championStatLabels,
  championStatOrder,
  calcStatToChampionStat,
  getChampionStatMaxima,
  getPokemonChampionStats,
  toId,
} from '../../utils/championStats';
import { formatNumber, formatPascalCase, formatPercent, formatScopeLabel } from '../../utils/format';
import { getPokedexSprite, getPokemonSprite, getTypeIcon } from '../../utils/assets';
import { typeList } from '../../utils/typeMatchups';
import { PokemonSetBreakdown } from '../breakdowns';
import { ModalShell } from '../common';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { useViewParams } from '../../hooks/useViewParams';
import { makeSetTransfer } from '../../data/setTransfer';
import { SetTransferActions } from '../common/SetTransferActions';

const PokemonLearnset = lazy(() => import('./PokemonLearnset'));
const PokemonTopResults = lazy(() => import('./PokemonTopResults'));
const PokemonTypeChart = lazy(() => import('./PokemonTypeChart'));
const PokemonTournamentMatchups = lazy(() => import('./PokemonTournamentMatchups'));
const modalTabs = [
  { id: 'overview', label: 'Overview', Icon: LayoutList },
  { id: 'learnset', label: 'Learnset', Icon: BookOpen },
  { id: 'type-chart', label: 'Type Chart', Icon: Grid3X3 },
  { id: 'matchup', label: 'Matchup', Icon: Swords },
  { id: 'top-results', label: 'Top Results', Icon: Trophy },
];

function ChampionStatsStrip({ pokemon, pokemonEntries, pokemonStatsById }) {
  const championStats = getPokemonChampionStats(pokemon, pokemonStatsById.get(toId(pokemon.name))?.baseStats);

  if (!championStats) {
    return null;
  }
  const championStatMaxima = getChampionStatMaxima(pokemonEntries, pokemonStatsById);

  return (
    <section className="pokemon-champion-stats" aria-label="Champions Stats">
      <header>
        <span>Champions Stats</span>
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
              <span className="pokemon-champion-stats__meter" aria-hidden="true">
                <span style={{ width: `${meterWidth}%` }} />
              </span>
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

  const { nature, naturePercent, points, sampleCount, source, spreadPercent } = observed;
  const title = source.type === 'community' && sampleCount === 1 ? 'Shared Stat Spread' : points ? 'Most Common Stat Spread' : 'Most Common Nature';
  const percent = (value) => Number.isFinite(value) ? ` (${value}%)` : '';

  return (
    <section className="pokemon-champion-stats pokemon-observed-spread" aria-label={title}>
      <header>
        <div className="pokemon-observed-spread__title">
          <span>{title}</span>
          {points && Number.isFinite(spreadPercent) ? <strong>{percent(spreadPercent).trim()}</strong> : null}
        </div>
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
    </section>
  );
}

export function PokemonSetsModal({ pokemon, pokemonEntries = [], scope, onClose, separateMegas = false }) {
  const [pokemonStatsData, setPokemonStatsData] = useState(null);
  const { params, updateParams } = useViewParams();
  const tab = modalTabs.find(({ id }) => id === params.get('tab'))?.id ?? 'overview';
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
  const meta = pokemon.count > 0 ? pokemon : null;
  const moves = learnableMovesForRow(pokemon, stats, learnsets);
  const sprite = pokemon.dexNumber ? getPokedexSprite(pokemon.id, pokemon.pokeApiId)
    : getPokemonSprite(pokemon.id) ?? getPokemonSprite(stats?.pokeApiName) ?? getPokemonSprite(pokemon.name);
  const title = pokemon.dexNumber ? pokemon.name : formatPascalCase(pokemon.name);
  const reportedTypes = pokemon.typing?.length ? pokemon.typing : pokemon.catalog?.typing ?? stats?.typing ?? [];
  const types = [...new Set(reportedTypes.map(toId))].filter((type) => typeList.includes(type));

  function selectTab(next) {
    if (next === tab) return;
    updateParams({ tab: next === 'overview' ? null : next }, { replace: true });
    document.getElementById(`${id}-panel`)?.scrollTo({ top: 0 });
  }

  function openPokemon(pokemonId) {
    if (!pokemonId || pokemonId === pokemon.id) return;
    updateParams({ detail: pokemonId, scope: scope?.id, tab: null }, { replace: true });
  }

  return createPortal(
    <ModalShell
      ariaLabel={`${title} details`}
      className="pokemon-sets-modal"
      eyebrow={meta && scope ? formatScopeLabel(scope) : pokemon.dexNumber ? `#${pokemon.dexNumber}` : undefined}
      onClose={onClose}
      scrollBody
      title={title}
      fitTitle
      portrait={<span className="pokemon-modal-portrait">
        {sprite && <img className="pokemon-modal-portrait__sprite" src={sprite} alt="" onError={pokemon.dexNumber ? (event) => { event.currentTarget.hidden = true; } : undefined} />}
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
          <ChampionStatsStrip pokemon={pokemon} pokemonEntries={pokemonEntries} pokemonStatsById={pokemonStatsById} />
          {meta && scope && <ObservedSpreadStrip pokemon={meta} scope={scope} />}
        </div>
        {!meta?.topSets?.length && <SetTransferActions transfer={makeSetTransfer(meta ?? pokemon, null, { scope })} />}
        {meta ? <PokemonSetBreakdown pokemon={meta} scope={scope} /> : <>
          <p className="pokemon-learnset__empty">No tournament data for this Pokemon in the selected scope.</p>
          {pokemon.abilities?.length > 0 && <section className="pokemon-champion-stats pokemon-dex-abilities" aria-label="Abilities">
          <header><span>Abilities</span></header>
          <ul>{pokemon.abilities.map((ability) => <li key={ability}>
            <ChampionsDescription kind="abilities" name={ability}>{formatPascalCase(ability)}</ChampionsDescription>
          </li>)}</ul>
          </section>}
        </>}
      </> : tab === 'type-chart' ? (
        <Suspense fallback={<p className="pokemon-learnset__empty" role="status">Loading matchups...</p>}>
          <PokemonTypeChart types={types} pokemon={meta} opponents={pokemonEntries} statsByName={statsByName} onOpenPokemon={openPokemon} />
        </Suspense>
      ) : tab === 'matchup' ? (
        <Suspense fallback={<p className="pokemon-learnset__empty" role="status">Loading tournament matchups...</p>}>
          <PokemonTournamentMatchups pokemonId={meta?.id ?? pokemon.id} scopeId={scope?.id} separateMegas={separateMegas} onOpenPokemon={openPokemon} />
        </Suspense>
      ) : tab === 'top-results' ? (
        <Suspense fallback={<p className="pokemon-learnset__empty" role="status">Loading results...</p>}>
          <PokemonTopResults pokemonId={meta?.id ?? pokemon.id} scopeId={scope?.id} separateMegas={separateMegas} onOpenPokemon={openPokemon} />
        </Suspense>
      ) : <Suspense fallback={<p className="pokemon-learnset__empty">Loading learnset...</p>}>
        <PokemonLearnset moveIds={moves} loading={learnsets === undefined} />
      </Suspense>}
    </ModalShell>,
    document.body,
  );
}
