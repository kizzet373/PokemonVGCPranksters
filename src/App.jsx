import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout';
import {
  AttacksView,
  ItemsView,
  PlayersView,
  PokemonView,
  SpeedCheckView,
  TournamentsView,
  TypeCheckView,
} from './components/views';

const DamageCalcView = lazy(() => import('./components/views/DamageCalcView').then((module) => ({
  default: module.DamageCalcView,
})));
const SpeedTiersView = lazy(() => import('./components/views/SpeedTiersView').then((module) => ({
  default: module.SpeedTiersView,
})));
const TeamsView = lazy(() => import('./components/views/TeamsView').then((module) => ({
  default: module.TeamsView,
})));
const TeamBuilderView = lazy(() => import('./components/views/TeamBuilderView').then((module) => ({
  default: module.TeamBuilderView,
})));
const TypeChartView = lazy(() => import('./components/views/TypeChartView').then((module) => ({
  default: module.TypeChartView,
})));

export function App() {
  const { search } = useLocation();
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to={{ pathname: '/pokemon', search }} replace />} />
        <Route path="/pokemon" element={<PokemonView />} />
        <Route path="/items" element={<ItemsView />} />
        <Route path="/moves" element={<AttacksView />} />
        <Route path="/players" element={<PlayersView />} />
        <Route path="/tournaments" element={<TournamentsView />} />
        <Route
          path="/damage-calc"
          element={(
            <Suspense fallback={<div className="empty-state">Loading...</div>}>
              <DamageCalcView />
            </Suspense>
          )}
        />
        <Route
          path="/speed-tiers"
          element={(
            <Suspense fallback={<div className="empty-state">Loading...</div>}>
              <SpeedTiersView />
            </Suspense>
          )}
        />
        <Route
          path="/teams"
          element={(
            <Suspense fallback={<div className="empty-state">Loading...</div>}>
              <TeamsView />
            </Suspense>
          )}
        />
        <Route path="/speed-check" element={<SpeedCheckView />} />
        <Route path="/team-builder" element={<Suspense fallback={<div className="empty-state">Loading Team Builder...</div>}><TeamBuilderView /></Suspense>} />
        <Route path="/type-check" element={<TypeCheckView />} />
        <Route path="/type-chart" element={<Suspense fallback={<div className="empty-state">Loading Type Chart...</div>}><TypeChartView /></Suspense>} />
        <Route path="*" element={<Navigate to={{ pathname: '/pokemon', search }} replace />} />
      </Routes>
    </AppShell>
  );
}
