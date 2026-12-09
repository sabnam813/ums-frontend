import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { checkImage, fetchImageBlob, downloadImage } from '../../utils/dailyReportImages';

export default function DailyReportImages({ entryId, images, canView, canUpload, max, onChange }) {
  const [thumbs, setThumbs] = useState({});
  const [previewId, setPreviewId] = useState(null);
  const [busy, setBusy] = useState(false);
  const urls = useRef({});
  const alive = useRef(false);

  useEffect(() => {
    alive.current = true;
    const store = urls.current;
    return () => {
      alive.current = false;
      Object.keys(store).forEach(k => {
        if (String(store[k]).startsWith('blob:')) URL.revokeObjectURL(store[k]);
        delete store[k];
      });
    };
  }, []);

  useEffect(() => {
    if (!canView) return;
    images.forEach(img => {
      if (urls.current[img._id] !== undefined) return;
      urls.current[img._id] = null;
      fetchImageBlob(img._id)
        .then(blob => {
          if (!alive.current) return;
          const url = URL.createObjectURL(blob);
          urls.current[img._id] = url;
          setThumbs(t => ({ ...t, [img._id]: url }));
        })
        .catch(() => {
          if (!alive.current) return;
          urls.current[img._id] = 'failed';
          setThumbs(t => ({ ...t, [img._id]: 'failed' }));
        });
    });
  }, [images, canView]);

  const loaded = images.filter(i => thumbs[i._id] && thumbs[i._id] !== 'failed');
  const previewIdx = loaded.findIndex(i => i._id === previewId);
  const preview = previewIdx >= 0 ? loaded[previewIdx] : null;

  useEffect(() => {
    if (!preview) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setPreviewId(null);
      if (e.key === 'ArrowRight' && loaded.length > 1) setPreviewId(loaded[(previewIdx + 1) % loaded.length]._id);
      if (e.key === 'ArrowLeft' && loaded.length > 1) setPreviewId(loaded[(previewIdx - 1 + loaded.length) % loaded.length]._id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, previewIdx, loaded]);

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const room = max - images.length;
    if (room <= 0) { toast.error(`Maximum ${max} images`); return; }
    setBusy(true);
    let next = images;
    for (const file of files.slice(0, room)) {
      try {
        const packed = await checkImage(file);
        const res = await axios.post(`/daily-report/${entryId}/images`, { name: packed.name, data: packed.dataUrl });
        next = [...next, res.data.image];
        onChange(next);
      } catch (err) {
        toast.error(err.response?.data?.message || err.message || 'Failed to add image');
      }
    }
    if (files.length > room) toast.error(`Maximum ${max} images`);
    setBusy(false);
  };

  const handleRemove = async (img) => {
    if (!window.confirm('Remove this image?')) return;
    try {
      await axios.delete(`/daily-report/images/${img._id}`);
      onChange(images.filter(i => i._id !== img._id));
      if (previewId === img._id) setPreviewId(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove image');
    }
  };

  const handleDownload = async (img) => {
    try { await downloadImage(img); } catch (err) { toast.error(err.response?.data?.message || 'Failed to download image'); }
  };

  return (
    <div className="dr-img-block">
      <div className="dr-img-row">
        {canView && images.map(img => (
          <div className="dr-img-thumb" key={img._id}>
            {thumbs[img._id] && thumbs[img._id] !== 'failed' ? (
              <img src={thumbs[img._id]} alt={img.name} onClick={() => setPreviewId(img._id)} />
            ) : (
              <div className="dr-img-ph">{thumbs[img._id] === 'failed' ? 'Expired' : ''}</div>
            )}
            <div className="dr-img-actions">
              <button type="button" title="Download" onClick={() => handleDownload(img)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
              </button>
              {canUpload && (
                <button type="button" title="Remove" onClick={() => handleRemove(img)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              )}
            </div>
          </div>
        ))}
        {canUpload && images.length < max && (
          <label className={`dr-img-add ${busy ? 'busy' : ''}`}>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleFiles} disabled={busy} />
            {busy ? 'Uploading…' : `Add image (${images.length}/${max})`}
          </label>
        )}
      </div>
      {preview && (
        <div className="dr-img-overlay" onClick={() => setPreviewId(null)}>
          <div className="dr-img-overlay-bar" onClick={e => e.stopPropagation()}>
            {loaded.length > 1 && (
              <button type="button" className="dr-img-overlay-btn" onClick={() => setPreviewId(loaded[(previewIdx - 1 + loaded.length) % loaded.length]._id)}>Prev</button>
            )}
            <button type="button" className="dr-img-overlay-btn" onClick={() => handleDownload(preview)}>Download</button>
            {loaded.length > 1 && (
              <button type="button" className="dr-img-overlay-btn" onClick={() => setPreviewId(loaded[(previewIdx + 1) % loaded.length]._id)}>Next</button>
            )}
            <button type="button" className="dr-img-overlay-btn" onClick={() => setPreviewId(null)}>Close</button>
          </div>
          <img src={thumbs[preview._id]} alt={preview.name} onClick={e => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
