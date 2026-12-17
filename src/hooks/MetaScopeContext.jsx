import React, { createContext, useContext, useEffect, useState } from 'react';
import { defaultMetaScopeId, selectableMetaScopes } from '../data/metaScopes';
import { loadUsageIndex } from '../data/reportDataClient';
import { resolveViewScope } from '../data/viewParams';
import { useViewParams } from './useViewParams';

const MetaScopeContext = createContext(null);
const scopeKey = 'vgc-meta-scope';

export function MetaScopeProvider({ children }) {
  const { params, updateParams } = useViewParams();
  const [state, setState] = useState({ scopes: [] });
  const [lastScope, setLastScope] = useState(() => {
    try { return sessionStorage.getItem(scopeKey); } catch { return null; }
  });
  const requestedScope = params.get('scope');
  const activeScope = resolveViewScope(state.scopes, requestedScope ?? lastScope, state.defaultScopeId);

  useEffect(() => {
    let ignored = false;
    loadUsageIndex().then((index) => {
      if (!ignored) setState({ scopes: selectableMetaScopes(index.scopes), defaultScopeId: defaultMetaScopeId(index.scopes) });
    }).catch(() => { if (!ignored) setState({ scopes: [], error: true }); });
    return () => { ignored = true; };
  }, []);

  useEffect(() => {
    if (!activeScope) return;
    setLastScope(activeScope.id);
    try { sessionStorage.setItem(scopeKey, activeScope.id); } catch { /* Storage is optional. */ }
    if (requestedScope !== activeScope.id) updateParams({ scope: activeScope.id }, { replace: true });
  }, [activeScope, requestedScope, updateParams]);

  return <MetaScopeContext.Provider value={{
    ...state, activeScope,
    changeScope: (scope) => updateParams({ scope, detail: null, tab: null, player: null, format: null }, { state: null }),
  }}>{children}</MetaScopeContext.Provider>;
}

export const useMetaScope = () => useContext(MetaScopeContext);
