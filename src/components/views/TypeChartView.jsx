import React, { useSyncExternalStore } from 'react';
import { ArrowDown, ArrowRight, Grid3X3, Shield, Swords, X } from 'lucide-react';
import { getTypeIcon } from '../../utils/assets';
import { formatPascalCase } from '../../utils/format';
import { multiplierFor, typeList } from '../../utils/typeMatchups';
import { EffectValue, matchupEffects, TypeLabel, TypeMatchupGroups } from '../common/TypeMatchupGroups';
import { useViewParams } from '../../hooks/useViewParams';

const validType = (value, fallback = '') => typeList.includes(value) ? value : fallback;
const mobileTypeChartQuery = '(max-width: 700px)';
const getMobileTypeChart = () => window.matchMedia(mobileTypeChartQuery).matches;
function subscribeMobileTypeChart(onChange) {
  const query = window.matchMedia(mobileTypeChartQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function TypeMatrix() {
  const { params, updateParams } = useViewParams();
  const attack = validType(params.get('attack'));
  const defense = validType(params.get('defense'));

  return (
    <div className="type-chart__matrix-panel">
      <div className="type-chart__legend-bar">
        <ul className="type-chart__legend" aria-label="Multiplier legend">
          {[2, 1, 0.5, 0].map((value) => (
            <li key={value}><EffectValue value={value} compact />{matchupEffects[value].legend}</li>
          ))}
        </ul>
        <button className="type-chart__clear" type="button" title="Clear highlights" aria-label="Clear highlights" disabled={!attack && !defense} onClick={() => updateParams({ attack: null, defense: null })}>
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
                  <button type="button" aria-label={`Highlight defending ${type}`} aria-pressed={defense === type} title={`Defending ${formatPascalCase(type)}`} onClick={() => updateParams({ defense: defense === type ? null : type })}>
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
                  <button type="button" aria-label={`Highlight attacking ${attackType}`} aria-pressed={attack === attackType} title={`Attacking ${formatPascalCase(attackType)}`} onClick={() => updateParams({ attack: attack === attackType ? null : attackType })}>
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
  const { params, updateParams } = useViewParams();
  const updateMatchup = (changes) => updateParams({ mode: 'matchups', ...changes });
  const isDefense = params.get('direction') !== 'offense';
  const primary = validType(params.get('primary'), 'fire');
  const secondary = params.get('secondary') !== primary ? validType(params.get('secondary')) : '';
  const defenderTypes = secondary ? [primary, secondary] : [primary];

  return (
    <div className="type-chart__explorer">
      <div className="type-chart__explorer-controls">
        <div className="type-chart__segments" role="group" aria-label="Matchup direction">
          <button type="button" aria-pressed={isDefense} onClick={() => updateMatchup({ direction: null })}><Shield size={16} aria-hidden="true" /> Defense</button>
          <button type="button" aria-pressed={!isDefense} onClick={() => updateMatchup({ direction: 'offense' })}><Swords size={16} aria-hidden="true" /> Offense</button>
        </div>
        <div className="type-chart__selects">
          <TypeSelect label={isDefense ? 'Defending type' : 'Attacking type'} value={primary}
            onChange={(type) => updateMatchup({ primary: type, secondary: secondary === type ? null : secondary })} />
          {isDefense ? <TypeSelect label="Second type" value={secondary} onChange={(type) => updateMatchup({ secondary: type })} optional excluded={primary} /> : null}
        </div>
      </div>

      {isDefense ? <TypeMatchupGroups defenderTypes={defenderTypes} /> : <TypeMatchupGroups attackType={primary} />}
    </div>
  );
}

export function TypeChartView() {
  const { params, updateParams } = useViewParams();
  const isMobile = useSyncExternalStore(subscribeMobileTypeChart, getMobileTypeChart);
  const requestedMode = params.get('mode');
  const hasMatrixHighlight = validType(params.get('attack')) || validType(params.get('defense'));
  const mode = requestedMode === 'chart' || requestedMode === 'matchups' ? requestedMode
    : isMobile && !hasMatrixHighlight ? 'matchups' : 'chart';
  const setMode = (next) => { if (mode !== next) updateParams({ mode: next }); };

  return (
    <section className="workspace type-chart" aria-labelledby="type-chart-title">
      <header className="workspace-header type-chart__header">
        <h1 id="type-chart-title"><Grid3X3 size={30} aria-hidden="true" /> Type Chart</h1>
        <div className="type-chart__segments" role="group" aria-label="Type chart view">
          <button type="button" aria-pressed={mode === 'chart'} onClick={() => setMode('chart')}><Grid3X3 size={16} aria-hidden="true" /> Full Chart</button>
          <button type="button" aria-pressed={mode === 'matchups'} onClick={() => setMode('matchups')}><Swords size={16} aria-hidden="true" /> Matchups</button>
        </div>
      </header>
      <div className="type-chart__content">{mode === 'chart' ? <TypeMatrix /> : <MatchupExplorer />}</div>
    </section>
  );
}
