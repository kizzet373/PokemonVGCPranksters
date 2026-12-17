import React from 'react';
import { SideNav } from './SideNav';
import { MetaScopeProvider } from '../../hooks/MetaScopeContext';

export function AppShell({ children }) {
  return (
    <MetaScopeProvider>
      <main className="app-shell">
        <SideNav />
        {children}
      </main>
    </MetaScopeProvider>
  );
}
