import React, { useEffect, useMemo, useState } from 'react';
import { Boxes } from 'lucide-react';
import { Metric } from '.';
import { useMetaScope } from '../../hooks/MetaScopeContext';
import { useViewParams } from '../../hooks/useViewParams';

export function CategoryDataView({ getMetrics, getRows, icon: Icon, label, loadStats, renderTable }) {
  const { params, updateParams } = useViewParams();
  const { activeScope, error: scopeError } = useMetaScope();
  const [report, setReport] = useState(null);
  const currentReport = report && report.scope === activeScope && report.loader === loadStats ? report : null;
  const stats = currentReport?.stats;
  const loadError = scopeError || currentReport?.error;
  const search = params.get('q') ?? '';
  const setSearch = (q) => updateParams({ q, pick: null, searchKind: null, scope: activeScope?.id }, { replace: true });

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
    () => (activeScope ? getMetrics({ activeScope: stats?.totals ? { ...activeScope, totals: stats.totals } : activeScope, rows, stats }) : []),
    [activeScope, getMetrics, rows, stats],
  );

  return (
    <section className="workspace">
      <header className="workspace-header">
        <h1>
          <Icon size={34} aria-hidden="true" />
          {label}
        </h1>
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
