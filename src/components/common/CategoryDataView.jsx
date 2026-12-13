import React, { useEffect, useMemo, useState } from 'react';
import { Boxes } from 'lucide-react';
import { Metric } from '.';
import { MetaScopePicker } from './MetaScopePicker';

export function CategoryDataView({ getMetrics, getRows, icon: Icon, label, loadScopeOptions, loadStats, renderTable, headerControls, unscoped = false }) {
  const [scopeId, setScopeId] = useState('');
  const [scopeOptions, setScopeOptions] = useState([]);
  const [stats, setStats] = useState(null);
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
    setSearch('');

    loadStats(activeScope).then((nextStats) => {
      if (!ignored) {
        setStats(nextStats);
      }
    });

    return () => {
      ignored = true;
    };
  }, [activeScope, loadStats]);

  const rows = useMemo(() => getRows(stats), [getRows, stats]);
  const metrics = useMemo(
    () => (activeScope ? getMetrics({ activeScope, rows, stats }) : []),
    [activeScope, getMetrics, rows, stats],
  );

  return (
    <section className={`workspace${unscoped ? ' workspace--unscoped' : ''}`}>
      <header className="workspace-header">
        <div className={headerControls ? 'workspace-header__with-controls' : undefined}>
          <h1>
            <Icon size={34} aria-hidden="true" />
            {label}
          </h1>
          {headerControls}
        </div>

        {!unscoped && <MetaScopePicker scopes={scopeOptions} activeScope={activeScope} onChange={setScopeId} />}
      </header>

      {!unscoped && <section className="metrics-grid" aria-label="Metagame totals">
        {metrics.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </section>}

      {stats || unscoped ? (
        renderTable({ rows, scope: activeScope, search, setSearch })
      ) : (
        <section className="table-panel table-panel--loading">
          <Boxes size={24} aria-hidden="true" />
          <strong>Loading {label.toLowerCase()}</strong>
        </section>
      )}
    </section>
  );
}
