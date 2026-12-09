import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../../../context/AuthContext';
import { isAdmin as checkIsAdmin } from '../../../utils/permissions';
import CountryFlag from '../../../components/shared/CountryFlag';
import '../../commission/Commission.css';
import './CountryList.css';

export default function CountryListHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const base = checkIsAdmin(user) ? '/admin/country-list' : '/country-list';
  const [countries, setCountries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get('/country-lists/countries');
      setCountries(res.data.countries || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load countries');
      setCountries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const q = search.trim().toLowerCase();
  const filtered = q ? countries.filter(c => c.name.toLowerCase().includes(q)) : countries;
  const total = countries.reduce((n, c) => n + c.count, 0);
  const direct = countries.reduce((n, c) => n + c.direct, 0);

  return (
    <div className="cms-page">
      <div className="cms-page-head">
        <div>
          <h2>University List</h2>
          <p className="cms-page-sub">{`${total} record${total === 1 ? '' : 's'}`}</p>
        </div>
      </div>

      <div className="cms-searchbar cms-searchbar-narrow">
        <input type="text" placeholder="Search countries…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="cms-tile-grid">
        {loading ? (
          <p className="cms-muted">Loading countries…</p>
        ) : filtered.length === 0 ? (
          <p className="cms-muted">{countries.length === 0 ? 'No countries assigned.' : 'No countries match your search.'}</p>
        ) : filtered.map(c => (
          <button key={c._id} className="cms-tile" onClick={() => navigate(`${base}/${c._id}`)}>
            <span className="cms-tile-icon"><CountryFlag country={c} size={28} rounded={5} /></span>
            <span className="cms-tile-label">{c.name}{c.expiring > 0 && <span className="cl-tile-red">{c.expiring}</span>}</span>
            <span className="cms-tile-sub">{c.count} record{c.count === 1 ? '' : 's'}</span>
            <span className="cl-tile-meta">
              <span className="cl-dot cl-dot-direct" />{c.direct}
              <span className="cl-dot cl-dot-indirect" />{c.indirect}
            </span>
          </button>
        ))}
      </div>

      {!loading && countries.length > 0 && (
        <div className="cl-totals">
          <span>Total <strong>{total}</strong></span>
          <span><span className="cl-dot cl-dot-direct" />Direct <strong>{direct}</strong></span>
          <span><span className="cl-dot cl-dot-indirect" />Indirect <strong>{total - direct}</strong></span>
        </div>
      )}
    </div>
  );
}
