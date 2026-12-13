import { useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { patchViewParams } from '../data/viewParams';

export function useViewParams() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const updateParams = useCallback((changes, { replace = false, state = location.state } = {}) => {
    const next = patchViewParams(params, changes).toString();
    if (next === params.toString()) return;
    navigate({ pathname: location.pathname, search: next ? `?${next}` : '' }, { replace, state });
  }, [location.pathname, location.state, navigate, params]);

  function openDetails(id, scope, changes) {
    updateParams({ ...changes, detail: id, scope: scope ?? params.get('scope'), tab: null, player: null }, { state: { openedDetails: true } });
  }

  function closeDetails() {
    if (location.state?.openedDetails) navigate(-1);
    else updateParams({ detail: null, tab: null, player: null }, { replace: true, state: null });
  }

  return { params, updateParams, openDetails, closeDetails };
}
