import React from 'react';
import LedgerFeature from './features/ledger';
import './styles/layout.css';

const App: React.FC = () => (
  <div className="app-shell">
    <header className="app-shell__header">
      <p className="app-shell__intro">SDD Cash Manager</p>
    </header>
    <main className="app-shell__grid">
      <section className="app-shell__panel app-shell__panel--flush">
        <LedgerFeature />
      </section>
    </main>
  </div>
);

export default App;
