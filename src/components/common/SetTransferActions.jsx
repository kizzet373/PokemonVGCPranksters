import React from 'react';
import { Calculator, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { setTransferLabel, spreadOriginLabels } from '../../data/setTransfer';
import { formatPascalCase, formatScopeLabel } from '../../utils/format';
import { useMetaScope } from '../../hooks/MetaScopeContext';

export function SpreadOrigin({ origin, scope }) {
  const label = spreadOriginLabels[origin];
  if (!label) return null;
  const scopeLabel = scope?.id === 'full' ? 'Full / All Formats'
    : scope?.format && (scope.id || scope.month) ? formatScopeLabel(scope) : null;
  return <p className="spread-origin" data-origin={origin}>{label}{scopeLabel && <small>{scopeLabel}</small>}</p>;
}

export function SetTransferActions({ transfer, compact = false, hideNatureOnlyLabel = false }) {
  const { activeScope } = useMetaScope();
  const search = `?${new URLSearchParams({ ...(activeScope && { scope: activeScope.id }), set: JSON.stringify(transfer) })}`;
  const name = formatPascalCase(transfer.name ?? transfer.species);
  return <div className={`set-transfer${compact ? ' set-transfer--compact' : ''}`}>
    {(!hideNatureOnlyLabel || transfer.points || !transfer.nature) && <small>{setTransferLabel(transfer)}</small>}
    <div className="set-transfer__actions">
      <Link to={{ pathname: '/damage-calc', search }} aria-label={`Open in Damage Calc: ${name}`} title="Open in Damage Calc"><Calculator size={14} aria-hidden="true" /><span>Open in Damage Calc</span></Link>
      <Link to={{ pathname: '/team-builder', search }} aria-label={`Add to Team Builder: ${name}`} title="Add to Team Builder"><Plus size={15} aria-hidden="true" /><span>Add to Team Builder</span></Link>
    </div>
  </div>;
}
