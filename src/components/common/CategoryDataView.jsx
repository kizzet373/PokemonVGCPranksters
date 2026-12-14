import React, { useEffect, useMemo, useState } from 'react';
import { Boxes } from 'lucide-react';
import { Metric } from '.';
import { MetaScopePicker } from './MetaScopePicker';
import { useViewParams } from '../../hooks/useViewParams';
import { resolveViewScope } from '../../data/viewParams';

export function CategoryDataView({ getMetrics, getRows, icon: Icon, label, loadScopeOptions, loadStats, renderTable, headerControls, hideMetrics = false }) {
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
    () => (activeScope && !hideMetrics ? getMetrics({ activeScope, rows, stats }) : []),
    [activeScope, getMetrics, hideMetrics, rows, stats],
  );

  return (
    <section className={`workspace${hideMetrics ? ' workspace--no-metrics' : ''}`}>
      <header className="workspace-header">
        <div className={headerControls ? 'workspace-header__with-controls' : undefined}>
          <h1>
            <Icon size={34} aria-hidden="true" />
            {label}
          </h1>
          {headerControls}
        </div>
        <MetaScopePicker scopes={scopes} activeScope={activeScope} onChange={(scope) =>
          updateParams({ scope, q: null, pick: null, searchKind: null, detail: null, tab: null, player: null, format: null })} />
      </header>

      {!hideMetrics && <section className="metrics-grid" aria-label="Metagame totals">
        {metrics.map((metric) => <Metric key={metric.label} {...metric} />)}
      </section>}

      {stats || hideMetrics ? (
        renderTable({ rows, scope: activeScope, search, setSearch, reportReady: Boolean(stats) })
      ) : (
        <section className="table-panel table-panel--loading">
          <Boxes size={24} aria-hidden="true" />
          <strong>{loadError ? `Could not load ${label.toLowerCase()}` : `Loading ${label.toLowerCase()}`}</strong>
        </section>
      )}
    </section>
  );
}
