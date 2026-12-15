import { readStatPoints, tournamentPlayerKey } from './tournamentSpreads.js';

export const bringLimit = 4;
export const leadLimit = 2;
export const planNoteLimit = 2000;
const text = (value, max = 100) => typeof value === 'string' ? value.slice(0, max) : '';
const names = (values, max) => Array.isArray(values) ? [...new Set(values.map((value) => text(value)).filter(Boolean))].slice(0, max) : [];
const samePlace = (a, b) => String(a ?? '') === String(b ?? '');

export function standingReference(tournament, standing, index) {
  return { tournament: String(tournament.id), index, player: standing.name || standing.player || '', placing: standing.placing ?? null };
}

function readReference(value) {
  if (!/^[a-z0-9_-]{1,100}$/i.test(value?.tournament ?? '') || !Number.isSafeInteger(value.index) || value.index < 0) return null;
  const player = text(value.player);
  if (!player) return null;
  return { tournament: value.tournament, index: value.index, player, placing: value.placing == null ? null : String(value.placing).slice(0, 12) };
}

export function readStandingReference(raw) {
  if (!raw || raw.length > 500) return null;
  try { return readReference(JSON.parse(raw)); } catch { return null; }
}

export function resolvePrepStanding(standings, reference) {
  if (!reference) return null;
  const matches = (entry) => entry?.team?.length && samePlace(entry.placing, reference.placing)
    && [entry.name, entry.player].some((name) => tournamentPlayerKey(name) === tournamentPlayerKey(reference.player));
  const atIndex = standings?.[reference.index];
  if (matches(atIndex)) return atIndex;
  const candidates = (standings ?? []).filter(matches);
  return candidates.length === 1 ? candidates[0] : null;
}

export function prepStandingKey(source) {
  return source && `${source.tournament}:${tournamentPlayerKey(source.player)}:${source.placing ?? `index-${source.index}`}`;
}

export function makePrepPlan({ title = '', opponent = [], source = null } = {}) {
  const id = globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16)).join('-');
  return { id, title, opponent, source, likelyLeads: [], bring: [], leads: [], notes: '' };
}

export function cleanPrepOpponent(member) {
  const species = text(member?.species).trim();
  if (!species) return null;
  return { species, name: text(member.name), item: text(member.item), ability: text(member.ability), nature: text(member.nature),
    points: readStatPoints(member.points), moves: names(member.moves, 4),
    ...(member.evs && Array.isArray(member.evs) && member.evs.length === 6 && member.evs.every((value) => Number.isInteger(value) && value >= 0 && value <= 252)
      && member.evs.reduce((sum, value) => sum + value, 0) <= 510 && { evs: member.evs }),
  };
}

export function cleanPrepPlan(plan, slots) {
  const id = text(plan?.id);
  if (!id) return null;
  const opponent = (Array.isArray(plan.opponent) ? plan.opponent : []).map(cleanPrepOpponent).filter(Boolean).slice(0, 6);
  const source = readReference(plan.source);
  const roster = new Set(slots.map((slot) => slot?.species).filter(Boolean));
  const bring = names(plan.bring, bringLimit).filter((name) => roster.has(name));
  return { id, title: text(plan.title, 64), opponent,
    source: source ? { ...source, event: text(plan.source.event, 160), format: text(plan.source.format, 24), date: text(plan.source.date, 10) } : null,
    likelyLeads: [...new Set((Array.isArray(plan.likelyLeads) ? plan.likelyLeads : []).filter((index) => Number.isInteger(index)
      && index >= 0 && index < opponent.length))].slice(0, leadLimit),
    bring, leads: names(plan.leads, leadLimit).filter((name) => bring.includes(name)), notes: text(plan.notes, planNoteLimit) };
}

export function cleanPrepPlans(plans, slots) {
  return Array.isArray(plans) ? plans.map((plan) => cleanPrepPlan(plan, slots)).filter(Boolean) : [];
}

export function togglePrepPick(plan, kind, key) {
  const selected = plan[kind];
  if (selected.includes(key)) return { ...plan, [kind]: selected.filter((value) => value !== key),
    ...(kind === 'bring' && { leads: plan.leads.filter((value) => value !== key) }) };
  if (selected.length === (kind === 'bring' ? bringLimit : leadLimit) || (kind === 'leads' && !plan.bring.includes(key))) return plan;
  return { ...plan, [kind]: [...selected, key] };
}
