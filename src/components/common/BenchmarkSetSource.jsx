import React from 'react';
import { toId } from '../../utils/championStats';

const has = (edits, key) => Object.hasOwn(edits, key);

export function BenchmarkSetSource({ provenance, edits, move, showMoves = false, speed = false, item, ability }) {
  if (!provenance) return null;
  const points = has(edits, 'points') ? 'Custom' : provenance.points;
  const nature = has(edits, 'nature') ? 'Custom' : provenance.nature;
  const itemOrigin = has(edits, 'item') ? 'Custom' : provenance.item;
  const details = [
    [points, speed ? 'Speed points' : 'stat points'],
    [nature, 'nature'],
    [itemOrigin, itemOrigin === 'Unavailable' ? 'item (not applied)' : `item: ${item || 'none'}`],
    [has(edits, 'ability') ? 'Custom' : provenance.ability, `ability${ability ? `: ${ability}` : ': none'}`],
  ];
  if (showMoves) {
    const knownMove = move && provenance.scoutedMoves.some((name) => toId(name) === move.id);
    details.push([move ? knownMove ? provenance.origin : 'Estimated' : provenance.moves, move ? `move: ${move.name}` : 'moves']);
  }

  return <div className="tb-benchmark-source" role="group" aria-label="Opponent set sources">
    <ul>{details.map(([origin, label]) => <li key={label} data-estimated={origin === 'Estimated' || undefined}>{origin} {label}</li>)}</ul>
    {provenance.incompatibleEvs && <small>Traditional EVs are not Champions stat points.</small>}
  </div>;
}
