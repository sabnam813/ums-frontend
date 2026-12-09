import React from 'react';
import { ACTIONS } from '../../utils/rbac';

export default function DailyReportImageToggles({ value, onChange, mode }) {
  const cur = (value && value.dailyReportImages) || {};
  const upload = !!cur.create;
  const see = !!cur.view;
  const uploadLocked = mode === 'view';

  const set = (patch) => {
    const next = {};
    ACTIONS.forEach(({ key }) => { next[key] = false; });
    next.create = patch.create !== undefined ? patch.create : upload;
    next.view = patch.view !== undefined ? patch.view : see;
    next.access = next.create || next.view;
    onChange({ ...value, dailyReportImages: next });
  };

  return (
    <div className="ui-chip-block" style={{ marginTop: 10 }}>
      <strong>Images</strong>
      <div className="ui-chip-row">
        <label className={`ui-chip-check ${upload && !uploadLocked ? 'on' : ''}`} style={uploadLocked ? { opacity: 0.5 } : undefined}>
          <input type="checkbox" checked={upload && !uploadLocked} disabled={uploadLocked} onChange={e => set({ create: e.target.checked })} />
          Upload images
        </label>
        <label className={`ui-chip-check ${see ? 'on' : ''}`}>
          <input type="checkbox" checked={see} onChange={e => set({ view: e.target.checked })} />
          See images
        </label>
      </div>
    </div>
  );
}
