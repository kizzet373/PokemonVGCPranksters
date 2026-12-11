import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { getObservedSpread, spreadStats } from '../../data/championsSpreads';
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
import { PokemonSetBreakdown } from '../breakdowns';
import { ModalShell } from '../common';

function getChampionBaseStats(pokemon, pokemonStatsById) {
  const baseStats = pokemon?.baseStats ?? pokemonStatsById.get(toId(pokemon?.name))?.baseStats;

  return baseStats ? getAdjustedChampionStats(baseStats) : null;
}

function ChampionStatsStrip({ pokemon, pokemonEntries, pokemonStatsById }) {
  const championStats = getChampionBaseStats(pokemon, pokemonStatsById);
  const championStatMaxima = getChampionStatMaxima(pokemonEntries, pokemonStatsById);

  if (!championStats) {
    return null;
  }

  return (
    <section className="pokemon-champion-stats" aria-label="Champion stats">
      <header>
        <span>Champion Stats</span>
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

export function PokemonSetsModal({ pokemon, pokemonEntries = [], scope, onClose }) {
  const [pokemonStatsData, setPokemonStatsData] = useState(null);
  const pokemonStatsById = useMemo(
    () => new Map((pokemonStatsData?.pokemon ?? []).map((entry) => [toId(entry.name), entry])),
    [pokemonStatsData],
  );

  useEffect(() => {
    let ignored = false;

    loadRawDocument('pokemon_stats').then((nextStats) => {
      if (!ignored) {
        setPokemonStatsData(nextStats);
      }
    });

    return () => {
      ignored = true;
    };
  }, []);

  if (!pokemon) {
    return null;
  }

  return createPortal(
    <ModalShell
      ariaLabel={`${formatPascalCase(pokemon.name)} sets`}
      className="pokemon-sets-modal"
      eyebrow={`${formatScopeLabel(scope)} set breakdown`}
      onClose={onClose}
      scrollBody
      title={formatPascalCase(pokemon.name)}
      stats={[
        { label: 'Usage', value: formatPercent(pokemon.usagePercent) },
        { label: 'Winrate', value: formatPercent(pokemon.record?.winRate) },
        { label: 'Teams', value: formatNumber(pokemon.count) },
        { label: 'Public sets', value: formatNumber(pokemon.topSets?.length ?? 0) },
      ]}
    >
      <ChampionStatsStrip pokemon={pokemon} pokemonEntries={pokemonEntries} pokemonStatsById={pokemonStatsById} />
      <ObservedSpreadStrip pokemon={pokemon} scope={scope} />
      <PokemonSetBreakdown pokemon={pokemon} />
    </ModalShell>,
    document.body,
  );
}
