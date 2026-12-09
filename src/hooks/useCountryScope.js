import { useState, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { UK_TOKEN } from '../utils/countryScope';

export default function useCountryScope(deptKey) {
  const { user } = useAuth();
  const uid = user?._id || user?.id || 'anon';
  const storageKey = `ums_country_scope_${uid}_${deptKey}`;
  const wide = user?.role === 'super_admin' || user?.role === 'admin' || user?.allCountries === true;

  const [selected, setSelectedState] = useState(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      return wide ? [UK_TOKEN] : [];
    }
    return wide ? [UK_TOKEN] : [];
  });

  const setSelected = useCallback((next) => {
    const list = Array.isArray(next) ? next : [];
    setSelectedState(list);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(list));
    } catch (e) {
      return;
    }
  }, [storageKey]);

  return useMemo(() => ({ selected, setSelected, wide }), [selected, setSelected, wide]);
}
