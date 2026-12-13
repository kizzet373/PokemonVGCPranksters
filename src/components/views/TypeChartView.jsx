import React, { useState } from 'react';
import { ArrowDown, ArrowRight, Grid3X3, Shield, Swords, X } from 'lucide-react';
import { getTypeIcon } from '../../utils/assets';
import { formatPascalCase } from '../../utils/format';
import { multiplierFor, typeList } from '../../utils/typeMatchups';

const effects = {
  0: { tone: 'immune', symbol: '0', offense: 'No effect against', defense: 'Immune to', legend: 'Immune' },
  0.25: { tone: 'quarter', symbol: '\u00bc', offense: 'Double resisted by', defense: 'Double resists' },
  0.5: { tone: 'half', symbol: '\u00bd', offense: 'Resisted by', defense: 'Resists', legend: 'Resisted' },
  1: { tone: 'neutral', symbol: '1', offense: 'Neutral', defense: 'Neutral', legend: 'Neutral' },
  2: { tone: 'double', symbol: '2', offense: 'Super effective against', defense: 'Weak to', legend: 'Super effective' },
  4: { tone: 'quad', symbol: '4', offense: 'Double super effective against', defense: 'Double weak to' },
};

function TypeLabel({ type }) {
  const label = formatPascalCase(type);
  return (
    <span className="type-chart__type">
      <img src={getTypeIcon(type)} alt="" width="19" height="19" />
      <span>{label}</span>
    </span>
  );
}

function EffectValue({ value, compact = false }) {
  const { tone, symbol } = effects[value];
  return (
    <span className={`type-chart__value type-chart__value--${tone}`}>
      {compact && value === 1 ? <span className="type-chart__neutral-dot" aria-hidden="true" /> : `${symbol}\u00d7`}
      {compact && value === 1 ? <span className="type-chart__sr-only">1x</span> : null}
    </span>
  );
}

function TypeMatrix() {
  const [attack, setAttack] = useState('');
  const [defense, setDefense] = useState('');

  return (
    <div className="type-chart__matrix-panel">
      <div className="type-chart__legend-bar">
        <ul className="type-chart__legend" aria-label="Multiplier legend">
          {[2, 1, 0.5, 0].map((value) => (
            <li key={value}><EffectValue value={value} compact />{effects[value].legend}</li>
          ))}
        </ul>
        <button className="type-chart__clear" type="button" title="Clear highlights" aria-label="Clear highlights" disabled={!attack && !defense} onClick={() => { setAttack(''); setDefense(''); }}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="type-chart__scroll" tabIndex={0} role="region" aria-label="Type effectiveness matrix">
        <table className="type-chart__matrix">
          <caption className="type-chart__sr-only">Damage multipliers by attacking type (rows) and defending type (columns)</caption>
          <thead>
            <tr>
              <th className="type-chart__corner">
                <span>Defend <ArrowRight size={12} aria-hidden="true" /></span>
                <span><ArrowDown size={12} aria-hidden="true" /> Attack</span>
              </th>
              {typeList.map((type) => (
                <th key={type} scope="col">
                  <button type="button" aria-label={`Highlight defending ${type}`} aria-pressed={defense === type} title={`Defending ${formatPascalCase(type)}`} onClick={() => setDefense(defense === type ? '' : type)}>
                    <TypeLabel type={type} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {typeList.map((attackType) => (
              <tr key={attackType}>
                <th scope="row">
                  <button type="button" aria-label={`Highlight attacking ${attackType}`} aria-pressed={attack === attackType} title={`Attacking ${formatPascalCase(attackType)}`} onClick={() => setAttack(attack === attackType ? '' : attackType)}>
                    <TypeLabel type={attackType} />
                  </button>
                </th>
                {typeList.map((defenseType) => {
                  const value = multiplierFor(attackType, [defenseType]);
                  return (
                    <td key={defenseType} data-attack={attackType === attack || undefined} data-defense={defenseType === defense || undefined} title={`${formatPascalCase(attackType)} into ${formatPascalCase(defenseType)}: ${value}x`}>
                      <EffectValue value={value} compact />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TypeSelect({ label, value, onChange, optional = false, excluded }) {
  return (
    <label className="type-chart__select">
      <span>{label}</span>
      <span className="type-chart__select-field">
        {value ? <img src={getTypeIcon(value)} alt="" width="19" height="19" /> : null}
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {optional ? <option value="">None</option> : null}
          {typeList.filter((type) => type !== excluded).map((type) => <option key={type} value={type}>{formatPascalCase(type)}</option>)}
        </select>
      </span>
    </label>
  );
}

function MatchupExplorer() {
  const [direction, setDirection] = useState('defense');
  const [primary, setPrimary] = useState('fire');
  const [secondary, setSecondary] = useState('');
  const isDefense = direction === 'defense';
  const defenderTypes = secondary ? [primary, secondary] : [primary];
  const matchups = new Map();
  for (const type of typeList) {
    const value = isDefense ? multiplierFor(type, defenderTypes) : multiplierFor(primary, [type]);
    if (!matchups.has(value)) matchups.set(value, []);
    matchups.get(value).push(type);
  }

  return (
    <div className="type-chart__explorer">
      <div className="type-chart__explorer-controls">
        <div className="type-chart__segments" role="group" aria-label="Matchup direction">
          <button type="button" aria-pressed={isDefense} onClick={() => setDirection('defense')}><Shield size={16} aria-hidden="true" /> Defense</button>
          <button type="button" aria-pressed={!isDefense} onClick={() => setDirection('offense')}><Swords size={16} aria-hidden="true" /> Offense</button>
        </div>
        <div className="type-chart__selects">
          <TypeSelect label={isDefense ? 'Defending type' : 'Attacking type'} value={primary} onChange={(type) => {
            setPrimary(type);
            if (secondary === type) setSecondary('');
          }} />
          {isDefense ? <TypeSelect label="Second type" value={secondary} onChange={setSecondary} optional excluded={primary} /> : null}
        </div>
      </div>

      <ul className="type-chart__groups" aria-label={isDefense ? 'Incoming damage multipliers' : 'Outgoing damage multipliers'}>
        {[4, 2, 0.5, 0.25, 0, 1].filter((value) => matchups.has(value)).map((value) => (
          <li key={value} className="type-chart__group">
            <h2><EffectValue value={value} />{effects[value][direction]}</h2>
            <ul>{matchups.get(value).map((type) => <li key={type}><TypeLabel type={type} /></li>)}</ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TypeChartView() {
  const [mode, setMode] = useState('chart');

  return (
    <section className="workspace type-chart" aria-labelledby="type-chart-title">
      <header className="workspace-header type-chart__header">
        <h1 id="type-chart-title"><Grid3X3 size={30} aria-hidden="true" /> Type Chart</h1>
        <div className="type-chart__segments" role="group" aria-label="Type chart view">
          <button type="button" aria-pressed={mode === 'chart'} onClick={() => setMode('chart')}><Grid3X3 size={16} aria-hidden="true" /> Full Chart</button>
          <button type="button" aria-pressed={mode === 'matchups'} onClick={() => setMode('matchups')}><Swords size={16} aria-hidden="true" /> Matchups</button>
        </div>
      </header>
      <div className="type-chart__content" hidden={mode !== 'chart'}><TypeMatrix /></div>
      <div className="type-chart__content" hidden={mode !== 'matchups'}><MatchupExplorer /></div>
    </section>
  );
}
