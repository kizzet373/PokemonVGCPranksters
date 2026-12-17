export const defaultScopeMinimumTournaments = 15;

export function isRegulationMonthScope(scope) {
  return scope?.type === 'month' && Boolean(scope.month) && Boolean(scope.format);
}

export function isFullScope(scope) {
  return scope?.type === 'full' || scope?.id === 'full' || Boolean(scope?.id?.startsWith('full-'));
}

export function isAllFormatsScope(scope) {
  return isFullScope(scope) && !scope.format;
}

export function matchesMetaScope({ date, format }, scope) {
  return (isFullScope(scope) || date?.slice(0, 7) === (scope.month ?? scope.id))
    && (!scope.format || format?.toLowerCase() === scope.format.toLowerCase());
}

export function scopeSortKey(scope) {
  return `${scope.month ?? scope.id}-${scope.format ?? ''}`;
}

export function selectableMetaScopes(scopes = []) {
  const fullScopes = scopes.filter(isFullScope)
    .sort((a, b) => (a.format ?? '').localeCompare(b.format ?? ''));
  const monthScopes = scopes
    .filter(isRegulationMonthScope)
    .sort((a, b) => scopeSortKey(a).localeCompare(scopeSortKey(b)));

  return [...fullScopes, ...monthScopes];
}

export function defaultMetaScope(scopes = [], minimumTournaments = defaultScopeMinimumTournaments) {
  const selectableScopes = selectableMetaScopes(scopes).filter(isRegulationMonthScope);

  return selectableScopes
    .filter((scope) => (scope.totals?.tournaments ?? 0) >= minimumTournaments)
    .at(-1) ?? selectableScopes.at(-1) ?? selectableMetaScopes(scopes)[0] ?? null;
}

export function defaultMetaScopeId(scopes = [], minimumTournaments = defaultScopeMinimumTournaments) {
  return defaultMetaScope(scopes, minimumTournaments)?.id ?? '';
}

export function metaPeriodId(scope) {
  return isFullScope(scope) ? 'full' : scope?.month ?? '';
}

export function groupMetaPeriods(scopes = []) {
  const periods = new Map();

  for (const scope of selectableMetaScopes(scopes)) {
    const id = metaPeriodId(scope);
    if (!periods.has(id)) periods.set(id, []);
    periods.get(id).push(scope);
  }

  return periods;
}

export function scopeForMetaPeriod(scopes = [], currentScope) {
  const currentFormat = currentScope?.format?.toLowerCase();
  return scopes.find((scope) => currentFormat && scope.format?.toLowerCase() === currentFormat)
    ?? defaultMetaScope(scopes);
}
