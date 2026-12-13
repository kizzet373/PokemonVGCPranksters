import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Gauge, Search } from 'lucide-react';
import { defaultMetaScope } from '../../data/metaScopes';
import { formKey } from '../../data/pokemonSearch';
import { resolveViewScope } from '../../data/viewParams';
import { useViewParams } from '../../hooks/useViewParams';
import { loadRawDocument, loadUsageIndex, loadUsageReport } from '../../data/reportDataClient';
import { NameWithSprite } from '../common/NameWithSprite';
import { formatMonth, formatNumber, formatPascalCase, formatTournamentFormat } from '../../utils/format';

const LEVEL = 50;
const MAX_SPEED_EV = 252;
const MIN_SPEED_EV = 0;
const MAX_IV = 31;
const SPEED_NATURE_MODIFIER = 1.1;
const MIN_SPEED_NATURE_MODIFIER = 0.9;
const MIN_SPEED_BASE_THRESHOLD = 90;
const MIN_TEAM_ENTRIES = 20;
const TOP_SPEED_MODIFIER_LIMIT = 5;
const MIN_VARIANT_USAGE_PERCENT = 1;
const speedItemModifiers = new Map([
  ['choicescarf', { label: 'choice scarf', multiplier: 1.5 }],
  ['ironball', { label: 'iron ball', multiplier: 0.5 }],
  ['machobrace', { label: 'macho brace', multiplier: 0.5 }],
  ['poweranklet', { label: 'power anklet', multiplier: 0.5 }],
  ['powerband', { label: 'power band', multiplier: 0.5 }],
  ['powerbelt', { label: 'power belt', multiplier: 0.5 }],
  ['powerbracer', { label: 'power bracer', multiplier: 0.5 }],
  ['powerlens', { label: 'power lens', multiplier: 0.5 }],
  ['powerweight', { label: 'power weight', multiplier: 0.5 }],
  ['quickpowder', { label: 'quick powder', multiplier: 2 }],
]);

const speedAbilityModifiers = new Map([
  ['chlorophyll', { label: 'chlorophyll', multiplier: 2 }],
  ['quarkdrive', { label: 'quark drive', multiplier: 1.5 }],
  ['quickfeet', { label: 'quick feet', multiplier: 1.5 }],
  ['sandrush', { label: 'sand rush', multiplier: 2 }],
  ['slowstart', { label: 'slow start', multiplier: 0.5 }],
  ['slushrush', { label: 'slush rush', multiplier: 2 }],
  ['surgesurfer', { label: 'surge surfer', multiplier: 2 }],
  ['swiftswim', { label: 'swift swim', multiplier: 2 }],
  ['unburden', { label: 'unburden', multiplier: 2 }],
  ['protosynthesis', { label: 'protosynthesis', multiplier: 1.5 }],
]);

function toId(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function getSpeed(baseSpeed, speedEv, natureModifier = 1) {
  const evContribution = Math.floor(speedEv / 4);
  const raw = Math.floor(((2 * baseSpeed + MAX_IV + evContribution) * LEVEL) / 100) + 5;

  return Math.floor(raw * natureModifier);
}

function applySpeedModifiers(speed, modifiers) {
  return modifiers.reduce((total, modifier) => Math.floor(total * modifier.multiplier), speed);
}

function topRelevantSpeedItems(pokemon) {
  return (pokemon.topItems ?? [])
    .filter((item) => (item.rank ?? Infinity) <= TOP_SPEED_MODIFIER_LIMIT)
    .map((item) => ({ modifier: speedItemModifiers.get(toId(item.item)), name: item.item }))
    .filter((item) => item.modifier);
}

function topRelevantSpeedAbilities(pokemon) {
  return (pokemon.topAbilities ?? [])
    .filter((ability) => (ability.rank ?? Infinity) <= TOP_SPEED_MODIFIER_LIMIT)
    .map((ability) => ({ modifier: speedAbilityModifiers.get(toId(ability.ability)), name: ability.ability }))
    .filter((ability) => ability.modifier);
}

function getRecordPokemonUsagePercent(record, pokemonCount) {
  if (Number.isFinite(record?.pokemonUsagePercent)) {
    return record.pokemonUsagePercent;
  }

  if (Number.isFinite(record?.usagePercent)) {
    return record.usagePercent;
  }

  if (Number.isFinite(record?.count) && pokemonCount > 0) {
    return (record.count / pokemonCount) * 100;
  }

  return 0;
}

function recordMatchesSpeedVariant(record, itemId, abilityId, speedItemIds, speedAbilityIds) {
  const recordItemId = toId(record.item);
  const recordAbilityId = toId(record.ability);
  const itemMatches = itemId ? recordItemId === itemId : !speedItemIds.has(recordItemId);
  const abilityMatches = abilityId ? recordAbilityId === abilityId : !speedAbilityIds.has(recordAbilityId);

  return itemMatches && abilityMatches;
}

function getSpeedVariantUsagePercent(pokemon, itemOption, abilityOption, speedItemIds, speedAbilityIds) {
  const itemId = toId(itemOption?.name);
  const abilityId = toId(abilityOption?.name);
  const pokemonCount = pokemon.count ?? 0;
  const matchingAbilityItems = (pokemon.topAbilityItems ?? [])
    .filter((record) => recordMatchesSpeedVariant(record, itemId, abilityId, speedItemIds, speedAbilityIds));

  if (matchingAbilityItems.length) {
    return matchingAbilityItems.reduce(
      (total, record) => total + getRecordPokemonUsagePercent(record, pokemonCount),
      0,
    );
  }

  return (pokemon.topSets ?? [])
    .filter((record) => recordMatchesSpeedVariant(record, itemId, abilityId, speedItemIds, speedAbilityIds))
    .reduce((total, record) => total + getRecordPokemonUsagePercent(record, pokemonCount), 0);
}

function makeSpeedTierEntries(pokemonUsageStats, pokemonStatsById) {
  const entries = [];

  for (const pokemon of pokemonUsageStats?.pokemon ?? []) {
    const speciesStats = pokemonStatsById.get(toId(pokemon.name));
    const baseSpeed = pokemon.baseStats?.speed ?? speciesStats?.baseStats?.speed;

    if (!Number.isFinite(baseSpeed) || (pokemon.count ?? 0) < MIN_TEAM_ENTRIES) {
      continue;
    }

    const seenVariantKeys = new Set();
    const itemOptions = [null, ...topRelevantSpeedItems(pokemon)];
    const abilityOptions = [null, ...topRelevantSpeedAbilities(pokemon)];
    const speedItemIds = new Set(itemOptions.filter(Boolean).map((item) => toId(item.name)));
    const speedAbilityIds = new Set(abilityOptions.filter(Boolean).map((ability) => toId(ability.name)));

    for (const itemOption of itemOptions) {
      for (const abilityOption of abilityOptions) {
        const hasSpeedBoostingAbility = (abilityOption?.modifier.multiplier ?? 1) > 1;
        const variantKey = `${toId(itemOption?.name) || 'none'}:${toId(abilityOption?.name) || 'none'}`;

        if (seenVariantKeys.has(variantKey)) {
          continue;
        }

        seenVariantKeys.add(variantKey);

        if (
          getSpeedVariantUsagePercent(pokemon, itemOption, abilityOption, speedItemIds, speedAbilityIds)
          < MIN_VARIANT_USAGE_PERCENT
        ) {
          continue;
        }

        const speedProfiles = [
          { key: 'neutral', label: '', natureModifier: 1, speedEv: MAX_SPEED_EV },
          { key: 'speed-nature', label: 'Speed Nature', natureModifier: SPEED_NATURE_MODIFIER, speedEv: MAX_SPEED_EV },
        ];

        if (baseSpeed <= MIN_SPEED_BASE_THRESHOLD && toId(itemOption?.name) !== 'choicescarf' && !hasSpeedBoostingAbility) {
          speedProfiles.push({
            key: 'min-speed',
            label: 'Min Speed',
            natureModifier: MIN_SPEED_NATURE_MODIFIER,
            speedEv: MIN_SPEED_EV,
          });
        }

        for (const speedProfile of speedProfiles) {
          entries.push({
            ability: abilityOption?.name ?? '',
            item: itemOption?.name ?? '',
            key: `${pokemon.id}:${variantKey}:${speedProfile.key}`,
            pokemon,
            speed: applySpeedModifiers(
              getSpeed(baseSpeed, speedProfile.speedEv, speedProfile.natureModifier),
              [itemOption?.modifier, abilityOption?.modifier].filter(Boolean),
            ),
            speedLabel: speedProfile.label,
            usage: pokemon.count ?? 0,
          });
        }
      }
    }
  }

  return entries.sort((a, b) => {
    if (b.speed !== a.speed) {
      return b.speed - a.speed;
    }

    if (b.usage !== a.usage) {
      return b.usage - a.usage;
    }

    return a.pokemon.name.localeCompare(b.pokemon.name);
  });
}

function groupEntriesBySpeed(entries) {
  const groups = [];

  for (const entry of entries) {
    const lastGroup = groups[groups.length - 1];

    if (lastGroup?.speed === entry.speed) {
      lastGroup.entries.push(entry);
      continue;
    }

    groups.push({ entries: [entry], speed: entry.speed });
  }

  return groups;
}

function SpeedTierEntry({ entry }) {
  const hasDetails = entry.item || entry.ability || entry.speedLabel;

  return (
    <li className="speed-tier-entry">
      <NameWithSprite kind="pokemon" id={entry.pokemon.id} name={entry.pokemon.name} />
      {hasDetails ? (
        <span className="speed-tier-entry__details">
          {entry.item ? (
            <span className="speed-tier-entry__detail speed-tier-entry__detail--item">
              <NameWithSprite kind="items" name={entry.item} />
            </span>
          ) : null}
          {entry.ability ? (
            <span className="speed-tier-entry__detail">{formatPascalCase(entry.ability)}</span>
          ) : null}
          {entry.speedLabel ? (
            <span className="speed-tier-entry__detail">{entry.speedLabel}</span>
          ) : null}
        </span>
      ) : null}
    </li>
  );
}

export function SpeedTiersView() {
  const [pokemonUsageStats, setPokemonUsageStats] = useState(null);
  const [pokemonStatsData, setPokemonStatsData] = useState(null);
  const [scope, setScope] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const { params, updateParams } = useViewParams();
  const requestedScope = params.get('scope');
  const search = params.get('q') ?? '';
  const listRef = useRef(null);
  const query = formKey(search);
  const pokemonStatsById = useMemo(
    () => new Map((pokemonStatsData?.pokemon ?? []).map((pokemon) => [toId(pokemon.name), pokemon])),
    [pokemonStatsData],
  );
  const entries = useMemo(
    () => (pokemonUsageStats && pokemonStatsData
      ? makeSpeedTierEntries(pokemonUsageStats, pokemonStatsById)
      : []),
    [pokemonStatsById, pokemonStatsData, pokemonUsageStats],
  );
  const visibleTiers = useMemo(() => {
    const matches = query ? entries.filter(({ pokemon }) =>
      formKey(pokemon.name).includes(query) || formKey(pokemon.id).includes(query)) : entries;
    return { count: matches.length, groups: groupEntriesBySpeed(matches) };
  }, [entries, query]);

  useEffect(() => {
    let ignored = false;

    Promise.all([
      loadUsageIndex().then(async (index) => {
        const scope = resolveViewScope(index.scopes, requestedScope, defaultMetaScope(index.scopes)?.id);
        if (!scope) throw new Error('No meta scope available');
        return { scope, usageStats: await loadUsageReport(scope, 'pokemon', { separateMegas: true }) };
      }),
      loadRawDocument('pokemon_stats'),
    ]).then(([{ scope, usageStats }, statsData]) => {
      if (!ignored) {
        setScope(scope);
        setPokemonUsageStats(usageStats);
        setPokemonStatsData(statsData);
      }
    }).catch(() => {
      if (!ignored) setLoadError(true);
    });

    return () => {
      ignored = true;
    };
  }, [requestedScope]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [query]);

  const isReady = Boolean(pokemonUsageStats && pokemonStatsData);

  return (
    <section className="workspace speed-tiers-workspace">
      <header className="workspace-header speed-tiers__head">
        <div>
          <h1>
            <Gauge size={34} aria-hidden="true" />
            Speed Tiers
          </h1>
          {scope && <p className="speed-tiers__scope">
            {scope.month ? formatMonth(scope.month) : 'Full'}
            {scope.format ? ` · Reg ${formatTournamentFormat(scope.format)}` : ' · All Regulations'}
          </p>}
        </div>
        <div className="speed-tiers__controls">
          <label className="search-box">
            <Search size={17} aria-hidden="true" />
            <input type="search" aria-label="Search Pokemon" placeholder="Search Pokemon" value={search}
              onChange={(event) => updateParams({ q: event.target.value, scope: scope?.id }, { replace: true })} />
          </label>
          <div className="speed-tiers__summary" role="status">
            <strong>{isReady ? formatNumber(visibleTiers.count) : '\u2013'}</strong>
            <span>{visibleTiers.count === 1 ? 'tier entry' : 'tier entries'}</span>
          </div>
        </div>
      </header>

      <div className="speed-tiers" ref={listRef}>
        {loadError ? <p className="empty-state">Could not load Speed Tiers.</p> : !isReady
          ? <p className="empty-state">Loading speed tiers...</p> : visibleTiers.count === 0
            ? <p className="empty-state">{query ? 'No matching Pokemon.' : 'No speed tier entries.'}</p> : null}
        {visibleTiers.groups.map((group) => (
          <section className="speed-tier-block" key={group.speed} aria-label={`Speed ${group.speed}`}>
            <header className="speed-tier-block__header">
              <span>Speed</span>
              <strong>{formatNumber(group.speed)}</strong>
            </header>
            <ul className="speed-tier-block__list">
              {group.entries.map((entry) => <SpeedTierEntry entry={entry} key={entry.key} />)}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
