export function patchViewParams(params, changes) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value == null || value === '') next.delete(key);
    else next.set(key, String(value));
  }
  return next;
}

export function resolveViewScope(scopes, requestedId, defaultId) {
  return scopes.find(({ id }) => id === requestedId)
    ?? scopes.find(({ id }) => id === defaultId) ?? scopes[0] ?? null;
}

export function readViewSort(params, options, fallback) {
  const id = params.get('sort');
  const dir = params.get('dir');
  if (!options.some((option) => option.id === id) || !['asc', 'desc'].includes(dir)) return fallback;
  return { id, desc: dir === 'desc' };
}

export const rowDetailId = (row) => String(row.id ?? row.name);
