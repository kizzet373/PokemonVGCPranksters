import React, { useEffect, useMemo, useState } from 'react';
import { Boxes } from 'lucide-react';
import { Metric } from '.';
import { MetaScopePicker } from './MetaScopePicker';

export function CategoryDataView({ getMetrics, getRows, icon: Icon, label, loadScopeOptions, loadStats, renderTable, headerControls, hideMetrics = false }) {
  const [scopeId, setScopeId] = useState('');
  const [scopeOptions, setScopeOptions] = useState([]);
  const [stats, setStats] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const activeScope = scopeOptions.find((scope) => scope.id === scopeId) ?? scopeOptions[0] ?? null;

  useEffect(() => {
    let ignored = false;

    loadScopeOptions().then(({ defaultScopeId, scopes }) => {
      if (!ignored) {
        setScopeOptions(scopes);
        setScopeId((currentScopeId) => {
          if (scopes.some((scope) => scope.id === currentScopeId)) {
            return currentScopeId;
          }

          return defaultScopeId ?? scopes[0]?.id ?? '';
        });
      }
    });

    return () => {
      ignored = true;
    };
  }, [loadScopeOptions]);

  useEffect(() => {
    let ignored = false;

    if (!activeScope) {
      setStats(null);
      return () => {
        ignored = true;
      };
    }

    setStats(null);
    setLoadError(false);
    setSearch('');

    loadStats(activeScope).then((nextStats) => {
      if (!ignored) {
        setStats(nextStats);
      }
    }).catch(() => { if (!ignored) setLoadError(true); });

    return () => {
      ignored = true;
    };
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

        <MetaScopePicker scopes={scopeOptions} activeScope={activeScope} onChange={setScopeId} />
      </header>

      {!hideMetrics && <section className="metrics-grid" aria-label="Metagame totals">
        {metrics.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </section>}

      {stats || hideMetrics ? (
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
