import React from 'react';
import { isTokenSelected, UK_TOKEN, UK_RX } from '../../utils/countryScope';
import './CountryScopeBar.css';

export default function CountryScopeBar({ scope, names }) {
  const list = [...new Set((names || []).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (list.length < 2) return null;
  const { selected, setSelected } = scope;
  const allActive = selected.length === 0;

  const toggle = (name) => {
    const active = isTokenSelected(selected, name);
    const base = selected.map(t => (t === UK_TOKEN ? list.find(n => UK_RX.test(n)) || t : t));
    if (active) setSelected(base.filter(t => String(t).toLowerCase() !== name.toLowerCase()));
    else setSelected([...base, name]);
  };

  return (
    <div className="csb-bar">
      <button type="button" className={`csb-chip ${allActive ? 'active' : ''}`} onClick={() => setSelected([])}>All</button>
      {list.map(n => (
        <button key={n} type="button" className={`csb-chip ${isTokenSelected(selected, n) ? 'active' : ''}`} onClick={() => toggle(n)}>{n}</button>
      ))}
    </div>
  );
}
