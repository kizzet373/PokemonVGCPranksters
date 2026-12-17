import React, { useEffect, useMemo, useState } from 'react';
import { Boxes } from 'lucide-react';
import { Metric } from '.';
import { MetaScopePicker } from './MetaScopePicker';
import { useViewParams } from '../../hooks/useViewParams';
import { resolveViewScope } from '../../data/viewParams';

export function CategoryDataView({ getMetrics, getRows, icon: Icon, label, loadScopeOptions, loadStats, renderTable }) {
  const { params, updateParams } = useViewParams();
  const [{ scopes, defaultScopeId, error: scopeError }, setScopeConfig] = useState({ scopes: [] });
  const [report, setReport] = useState(null);
  const requestedScope = params.get('scope');
  const activeScope = resolveViewScope(scopes, requestedScope, defaultScopeId);
  const currentReport = report && report.scope === activeScope && report.loader === loadStats ? report : null;
  const stats = currentReport?.stats;
  const loadError = scopeError || currentReport?.error;
  const search = params.get('q') ?? '';
  const setSearch = (q) => updateParams({ q, pick: null, searchKind: null, scope: activeScope?.id }, { replace: true });

  useEffect(() => {
    if (activeScope && !requestedScope) updateParams({ scope: activeScope.id }, { replace: true });
  }, [activeScope, requestedScope, updateParams]);

  useEffect(() => {
    let ignored = false;
    loadScopeOptions().then((config) => {
      if (!ignored) setScopeConfig(config);
    }).catch(() => {
      if (!ignored) setScopeConfig({ scopes: [], error: true });
    });
    return () => { ignored = true; };
  }, [loadScopeOptions]);

  useEffect(() => {
    if (!activeScope) return;
    let ignored = false;
    loadStats(activeScope).then((nextStats) => {
      if (!ignored) setReport({ scope: activeScope, loader: loadStats, stats: nextStats });
    }).catch(() => {
      if (!ignored) setReport({ scope: activeScope, loader: loadStats, error: true });
    });
    return () => { ignored = true; };
  }, [activeScope, loadStats]);

  const rows = useMemo(() => getRows(stats), [getRows, stats]);
  const metrics = useMemo(
    () => (activeScope ? getMetrics({ activeScope, rows, stats }) : []),
    [activeScope, getMetrics, rows, stats],
  );

  return (
    <section className="workspace">
      <header className="workspace-header">
        <h1>
          <Icon size={34} aria-hidden="true" />
          {label}
        </h1>
        <MetaScopePicker scopes={scopes} activeScope={activeScope} onChange={(scope) =>
          updateParams({ scope, q: null, pick: null, searchKind: null, detail: null, tab: null, player: null, format: null })} />
      </header>

      <dl className="metrics-strip" aria-label="Metagame totals">
        {metrics.map((metric) => <Metric key={metric.label} {...metric} />)}
      </dl>

      {stats ? (
        renderTable({ rows, scope: activeScope, search, setSearch })
      ) : (
        <section className="table-panel table-panel--loading">
          <Boxes size={24} aria-hidden="true" />
          <strong>{loadError ? `Could not load ${label.toLowerCase()}` : `Loading ${label.toLowerCase()}`}</strong>
        </section>
      )}
    </section>
  );
}
