import { spreadStats } from './championsSpreads.js';

export const emptyStatPoints = Object.fromEntries(spreadStats.map((stat) => [stat, 0]));
export const customNatureOptions = [
  { id: 'hpplusatkminus', name: 'HP+/Atk-', plus: 'hp', minus: 'atk' },
  { id: 'hpplusspaminus', name: 'HP+/SpA-', plus: 'hp', minus: 'spa' },
];
const natureByBoostDrop = new Map([
  ['atk:spa', 'Adamant'], ['atk:spe', 'Brave'], ['spa:atk', 'Modest'], ['spa:spe', 'Quiet'],
  ['spe:atk', 'Timid'], ['spe:spa', 'Jolly'], ['def:atk', 'Bold'], ['def:spa', 'Impish'],
  ['spd:atk', 'Calm'], ['spd:spa', 'Careful'], ['hp:atk', 'HP+/Atk-'], ['hp:spa', 'HP+/SpA-'],
]);

export function defaultChampionsSpread(base, statusMoveCount, itemId) {
  if (!base) return { nature: 'Serious', statPoints: { ...emptyStatPoints } };

  const attack = base.atk >= base.spa ? 'atk' : 'spa';
  const otherAttack = attack === 'atk' ? 'spa' : 'atk';
  const defense = base.def <= base.spd ? 'def' : 'spd';
  const otherDefense = defense === 'def' ? 'spd' : 'def';
  const spread = (first, second, plus, minus) => {
    const statPoints = { ...emptyStatPoints };
    statPoints[first] = statPoints[second] = 32;
    const third = ['hp', defense, otherDefense].find((stat) => !statPoints[stat]);
    statPoints[third] = 2;
    return { nature: natureByBoostDrop.get(`${plus}:${minus}`) ?? 'Serious', statPoints };
  };

  if (itemId === 'focussash') return spread('spe', attack, 'hp', otherAttack);
  if (itemId === 'choicescarf') return spread('spe', attack, 'spe', otherAttack);
  if (statusMoveCount >= 3) return spread('hp', defense, defense, otherAttack);
  if (base.spe <= 55) return spread('hp', attack, attack, 'spe');
  if (base.spe <= 80) return spread('hp', attack, attack, otherAttack);
  return spread(attack, 'spe', 'spe', otherAttack);
}
