import React from 'react';
import { ChevronDown } from 'lucide-react';
import { getTypeIcon } from '../../utils/assets';
import { formatPascalCase } from '../../utils/format';
import { groupTypeMatchups } from '../../utils/typeMatchups';

export const matchupEffects = {
  0: { tone: 'immune', symbol: '0', offense: 'No effect against', defense: 'Immune to', legend: 'Immune' },
  0.25: { tone: 'quarter', symbol: '\u00bc', offense: 'Double resisted by', defense: 'Double resists' },
  0.5: { tone: 'half', symbol: '\u00bd', offense: 'Resisted by', defense: 'Resists', legend: 'Resisted' },
  1: { tone: 'neutral', symbol: '1', offense: 'Neutral', defense: 'Neutral', legend: 'Neutral' },
  2: { tone: 'double', symbol: '2', offense: 'Super effective against', defense: 'Weak to', legend: 'Super effective' },
  4: { tone: 'quad', symbol: '4', offense: 'Double super effective against', defense: 'Double weak to' },
};

export function TypeLabel({ type }) {
  return <span className="type-chart__type">
    <img src={getTypeIcon(type)} alt="" width="19" height="19" />
    <span>{formatPascalCase(type)}</span>
  </span>;
}

export function EffectValue({ value, compact = false }) {
  const { tone, symbol } = matchupEffects[value];
  return <span className={`type-chart__value type-chart__value--${tone}`}>
    {compact && value === 1 ? <>
      <span className="type-chart__neutral-dot" aria-hidden="true" />
      <span className="type-chart__sr-only">1x</span>
    </> : `${symbol}\u00d7`}
  </span>;
}

export function TypeMatchupGroups({ attackType, defenderTypes, heading: Heading = 'h2', collapseNeutral = false }) {
  const direction = attackType ? 'offense' : 'defense';
  const groups = groupTypeMatchups({ attackType, defenderTypes });

  return <TypeEffectivenessGroups groups={groups} direction={direction} heading={Heading} collapseNeutral={collapseNeutral}
    label={attackType ? `${formatPascalCase(attackType)} outgoing damage multipliers` : 'Incoming damage multipliers'} />;
}

export function TypeEffectivenessGroups({ groups, direction, label, heading: Heading, collapseNeutral = false }) {
  return <ul className="type-chart__groups" aria-label={label}>
    {[4, 2, 0.5, 0.25, 0, 1].filter((value) => groups.has(value)).map((value) => {
      const types = groups.get(value);
      const list = <ul>{types.map((type) => <li key={type}><TypeLabel type={type} /></li>)}</ul>;
      return value === 1 && collapseNeutral ? (
        <li key={value}>
          <details className="type-chart__group type-chart__group--neutral">
            <summary className="type-chart__group-label">
              <EffectValue value={value} /> Neutral ({types.length}) <ChevronDown size={15} aria-hidden="true" />
            </summary>
            {list}
          </details>
        </li>
      ) : (
        <li key={value} className="type-chart__group">
          <Heading className="type-chart__group-label"><EffectValue value={value} />{matchupEffects[value][direction]}</Heading>
          {list}
        </li>
      );
    })}
  </ul>;
}
