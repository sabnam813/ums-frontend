import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { hasPermission } from '../../../utils/rbac';
import { isAdmin as checkIsAdmin } from '../../../utils/permissions';
import CountryFlag from '../../../components/shared/CountryFlag';
import BulkImportModal from '../../../components/shared/BulkImportModal';
import SelectColumnsModal from '../../../components/shared/SelectColumnsModal';
import { toastExcel, toastPDF, IconDownload, IconFile, IconPrint, IconSearch } from '../../../utils/exportHelpers';
import '../TrainingSchedule/TrainingSchedule.css';
import '../Counsellor/Counsellor.css';
import './CountryList.css';

const IMPORT_FIELDS = [
  { key: 'universityName', label: 'University Name', aliases: ['universityname', 'university', 'name', 'universities', 'college'] },
  { key: 'channelPartner', label: 'Channel Partner', aliases: ['channelpartner', 'partner', 'channel', 'agent'] },
  { key: 'startDate', label: 'Start Date', aliases: ['startdate', 'start', 'from', 'fromdate', 'begin'] },
  { key: 'endDate', label: 'End Date', aliases: ['enddate', 'end', 'to', 'todate', 'expiry', 'expirydate'] },
  { key: 'direct', label: 'Direct/Indirect', aliases: ['direct', 'isdirect', 'directindirect', 'type'] },
  { key: 'remarks', label: 'Remarks', aliases: ['remarks', 'remark', 'note', 'notes', 'comment', 'comments'] },
];

const EXPORT_COLUMNS = [
  { key: 'sn', label: 'SN' },
  { key: 'universityName', label: 'University Name', required: true },
  { key: 'channelPartner', label: 'Channel Partner' },
  { key: 'startDate', label: 'Start Date' },
  { key: 'endDate', label: 'End Date' },
  { key: 'direct', label: 'Direct/Indirect' },
  { key: 'remarks', label: 'Remarks' },
  { key: 'history', label: 'All Dates' },
];

const DEFAULT_EXPORT_KEYS = ['sn', 'universityName', 'channelPartner', 'startDate', 'endDate', 'direct', 'remarks'];

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function fmtDate(d) {
  if (!d) return '';
  const date = new Date(d);
  if (isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function historyText(row) {
  return (row.periods || []).map(p => `${fmtDate(p.startDate) || '-'} to ${fmtDate(p.endDate) || '-'}`).join('; ');
}

const EXPIRY_DAYS = 30;

function isExpiring(row) {
  if (!row || !row.latestEnd) return false;
  const end = new Date(row.latestEnd);
  if (isNaN(end.getTime())) return false;
  return end.getTime() <= Date.now() + EXPIRY_DAYS * 24 * 60 * 60 * 1000;
}

function historyList(row) {
  return [...(row.periods || [])].sort((a, b) => {
    const ak = a.startDate ? new Date(a.startDate).getTime() : 0;
    const bk = b.startDate ? new Date(b.startDate).getTime() : 0;
    return ak - bk;
  });
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function CountryListForm({ row, partners, onSave, onClose }) {
  const [form, setForm] = useState(() => ({
    universityName: row?.universityName || '',
    channelPartner: row?.channelPartner || '',
    direct: !!row?.direct,
    remarks: row?.remarks || '',
    periods: row && row.periods && row.periods.length
      ? row.periods.map(p => ({ startDate: fmtDate(p.startDate), endDate: fmtDate(p.endDate) }))
      : [{ startDate: '', endDate: '' }],
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setPeriod = (i, k, v) => setForm(f => ({ ...f, periods: f.periods.map((p, idx) => (idx === i ? { ...p, [k]: v } : p)) }));
  const addPeriod = () => setForm(f => ({ ...f, periods: [...f.periods, { startDate: '', endDate: '' }] }));
  const removePeriod = (i) => setForm(f => ({ ...f, periods: f.periods.length > 1 ? f.periods.filter((_, idx) => idx !== i) : [{ startDate: '', endDate: '' }] }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.universityName.trim()) { setError('University name is required'); return; }
    const bad = form.periods.find(p => p.startDate && p.endDate && p.endDate < p.startDate);
    if (bad) { setError('End date cannot be before start date'); return; }
    setSaving(true);
    try {
      await onSave(form);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ts-overlay" onClick={e => e.target === e.currentTarget && !saving && onClose()}>
      <div className="ts-modal ts-modal-sm animate-fade">
        <div className="ts-modal-header">
          <div className="ts-title-group"><div><h3>{row ? 'Edit University List' : 'Add University List'}</h3></div></div>
          <button type="button" className="ts-close" onClick={onClose} disabled={saving}><CloseIcon /></button>
        </div>
        <form onSubmit={submit}>
          <div className="ts-modal-body">
            {error && <div className="ts-error">{error}</div>}
            <div className="ts-field">
              <label>University Name *</label>
              <input className="cn-input" type="text" value={form.universityName} onChange={e => set('universityName', e.target.value)} />
            </div>
            <div className="ts-field">
              <label>Channel Partner</label>
              <input className="cn-input" type="text" list="cl-partner-list" value={form.channelPartner} onChange={e => set('channelPartner', e.target.value)} />
              <datalist id="cl-partner-list">
                {partners.map(p => <option key={p} value={p} />)}
              </datalist>
            </div>
            <div className="ts-field">
              <label>Remarks</label>
              <input className="cn-input" type="text" value={form.remarks} onChange={e => set('remarks', e.target.value)} />
            </div>
            <div className="ts-field">
              <label className="cl-dir-row">
                <input type="checkbox" className="cl-dir" checked={form.direct} onChange={e => set('direct', e.target.checked)} />
                Direct/Indirect
              </label>
            </div>
            <div className="ts-field">
              <label>Dates</label>
              <div className="cl-periods">
                <div className="cl-period-head"><span>Start Date</span><span>End Date</span><span /></div>
                {form.periods.map((p, i) => (
                  <div className="cl-period-row" key={i}>
                    <input type="date" value={p.startDate} onChange={e => setPeriod(i, 'startDate', e.target.value)} />
                    <input type="date" value={p.endDate} onChange={e => setPeriod(i, 'endDate', e.target.value)} />
                    <button type="button" className="cl-remove" title="Remove" onClick={() => removePeriod(i)}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14" /></svg>
                    </button>
                  </div>
                ))}
                <button type="button" className="cl-add-period" onClick={addPeriod}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
                  Add dates
                </button>
              </div>
            </div>
          </div>
          <div className="ts-modal-footer">
            <button type="button" className="ts-btn-cancel" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="ts-btn-save" disabled={saving}>{saving ? 'Saving…' : row ? 'Save' : 'Add'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CountryListBulkEdit({ count, partners, onSave, onClose }) {
  const [enabled, setEnabled] = useState({ channelPartner: false, dates: false, direct: false });
  const [vals, setVals] = useState({ channelPartner: '', startDate: '', endDate: '', direct: false });
  const [saving, setSaving] = useState(false);
  const toggle = (k) => setEnabled(e => ({ ...e, [k]: !e[k] }));
  const setVal = (k, v) => setVals(x => ({ ...x, [k]: v }));
  const enabledCount = Object.values(enabled).filter(Boolean).length;

  const save = async () => {
    const updates = {};
    if (enabled.channelPartner && vals.channelPartner.trim()) updates.channelPartner = vals.channelPartner;
    if (enabled.dates && (vals.startDate || vals.endDate)) { updates.startDate = vals.startDate; updates.endDate = vals.endDate; }
    if (enabled.direct) updates.direct = vals.direct;
    if (!Object.keys(updates).length) { toast.error('Fill at least one selected field'); return; }
    setSaving(true);
    try { await onSave(updates); } finally { setSaving(false); }
  };

  return (
    <div className="ts-overlay" onClick={e => e.target === e.currentTarget && !saving && onClose()}>
      <div className="ts-modal ts-modal-sm animate-fade">
        <div className="ts-modal-header">
          <div className="ts-title-group"><div><h3>Bulk Edit University List</h3><p>Updating <strong>{count}</strong> row{count > 1 ? 's' : ''}</p></div></div>
          <button type="button" className="ts-close" onClick={onClose} disabled={saving}><CloseIcon /></button>
        </div>
        <div className="ts-modal-body">
          <div className="ts-be-row">
            <input type="checkbox" checked={enabled.channelPartner} onChange={() => toggle('channelPartner')} />
            <span className="ts-be-label">Channel Partner</span>
            {enabled.channelPartner && (
              <>
                <input className="ts-be-input" type="text" list="cl-bulk-partner-list" value={vals.channelPartner} onChange={e => setVal('channelPartner', e.target.value)} />
                <datalist id="cl-bulk-partner-list">{partners.map(p => <option key={p} value={p} />)}</datalist>
              </>
            )}
          </div>
          <div className="ts-be-row">
            <input type="checkbox" checked={enabled.dates} onChange={() => toggle('dates')} />
            <span className="ts-be-label">Add Dates</span>
            {enabled.dates && (
              <>
                <input className="ts-be-input" type="date" value={vals.startDate} onChange={e => setVal('startDate', e.target.value)} aria-label="Start date" />
                <input className="ts-be-input" type="date" value={vals.endDate} onChange={e => setVal('endDate', e.target.value)} aria-label="End date" />
              </>
            )}
          </div>
          <div className="ts-be-row">
            <input type="checkbox" checked={enabled.direct} onChange={() => toggle('direct')} />
            <span className="ts-be-label">Direct/Indirect</span>
            {enabled.direct && <input type="checkbox" className="cl-dir" checked={vals.direct} onChange={e => setVal('direct', e.target.checked)} />}
          </div>
          <span className="ts-be-enabled-count">{enabledCount} field{enabledCount !== 1 ? 's' : ''} selected</span>
        </div>
        <div className="ts-modal-footer">
          <button type="button" className="ts-btn-cancel" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="ts-btn-save" onClick={save} disabled={saving || enabledCount === 0}>{saving ? 'Saving…' : 'Apply'}</button>
        </div>
      </div>
    </div>
  );
}

export default function CountryListPage() {
  const { user } = useAuth();
  const { countryId } = useParams();
  const base = checkIsAdmin(user) ? '/admin/country-list' : '/country-list';
  const [country, setCountry] = useState(null);
  const canView = hasPermission(user, 'countryList', 'view');
  const canCreate = hasPermission(user, 'countryList', 'create');
  const canEdit = hasPermission(user, 'countryList', 'edit');
  const canDelete = hasPermission(user, 'countryList', 'delete');
  const canImport = hasPermission(user, 'countryList', 'import');
  const canExportExcel = hasPermission(user, 'countryList', 'exportExcel');
  const canExportPdf = hasPermission(user, 'countryList', 'exportPdf');
  const canPrint = hasPermission(user, 'countryList', 'print');
  const canBulkEdit = hasPermission(user, 'countryList', 'bulkEdit');

  const [rows, setRows] = useState([]);
  const [directFilter, setDirectFilter] = useState('');
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [partnerFilter, setPartnerFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [openHistory, setOpenHistory] = useState(new Set());
  const [showForm, setShowForm] = useState(false);
  const [editRow, setEditRow] = useState(null);
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [columnPickerFor, setColumnPickerFor] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: 'universityName', dir: 'asc' });
  const debounce = useRef(null);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const params = { country: countryId, q: search || undefined, channelPartner: partnerFilter || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, direct: directFilter || undefined };
      const [res, opt] = await Promise.all([
        axios.get('/country-lists', { params }),
        axios.get('/country-lists/options', { params: { country: countryId } }),
      ]);
      setRows(res.data.rows || []);
      setPartners(opt.data.channelPartners || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load university list');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [countryId, search, partnerFilter, dateFrom, dateTo, directFilter]);

  useEffect(() => {
    if (!canView) return undefined;
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(fetchRows, 300);
    return () => clearTimeout(debounce.current);
  }, [canView, fetchRows]);

  useEffect(() => {
    if (!canView) return;
    axios.get('/country-lists/countries')
      .then(res => setCountry((res.data.countries || []).find(c => c._id === countryId) || null))
      .catch(() => setCountry(null));
  }, [canView, countryId, rows.length]);

  const sortedRows = useMemo(() => {
    const k = sortConfig.key;
    const val = (r) => {
      if (k === 'startDate') return r.latestStart ? new Date(r.latestStart).getTime() : 0;
      if (k === 'endDate') return r.latestEnd ? new Date(r.latestEnd).getTime() : 0;
      if (k === 'direct') return r.direct ? 1 : 0;
      return String(r[k] || '').toLowerCase();
    };
    return [...rows].sort((a, b) => {
      const av = val(a);
      const bv = val(b);
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortConfig.dir === 'asc' ? cmp : -cmp;
    });
  }, [rows, sortConfig]);

  const toggleSort = (key) => setSortConfig(prev => (prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  const toggleHistory = (id) => setOpenHistory(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleSelect = (id) => setSelectedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => {
    if (selectedIds.size === sortedRows.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(sortedRows.map(r => r._id)));
  };

  const handleSave = async (form) => {
    if (editRow) {
      await axios.put(`/country-lists/${editRow._id}`, form);
      toast.success('Entry updated');
    } else {
      await axios.post('/country-lists', { ...form, country: countryId });
      toast.success('Entry added');
    }
    setShowForm(false);
    setEditRow(null);
    fetchRows();
  };

  const toggleDirect = async (r) => {
    if (!canEdit) return;
    const next = !r.direct;
    setRows(prev => prev.map(x => (x._id === r._id ? { ...x, direct: next } : x)));
    try {
      await axios.put(`/country-lists/${r._id}`, { direct: next });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update');
      fetchRows();
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Move this row to trash?')) return;
    try {
      await axios.delete(`/country-lists/${id}`);
      setSelectedIds(prev => { const n = new Set(prev); n.delete(id); return n; });
      toast.success('Moved to trash');
      fetchRows();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete row');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`Move ${selectedIds.size} selected row${selectedIds.size > 1 ? 's' : ''} to trash?`)) return;
    try {
      await axios.delete('/country-lists/bulk-delete', { data: { ids: Array.from(selectedIds) } });
      setSelectedIds(new Set());
      toast.success('Selected rows moved to trash');
      fetchRows();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk delete failed');
      fetchRows();
    }
  };

  const handleBulkSave = async (updates) => {
    if (!window.confirm(`Update ${selectedIds.size} selected row${selectedIds.size > 1 ? 's' : ''}?`)) return;
    try {
      const ids = Array.from(selectedIds);
      await axios.post('/country-lists/bulk-edit', { ids, updates });
      toast.success(`${ids.length} row${ids.length > 1 ? 's' : ''} updated`);
      setSelectedIds(new Set());
      setShowBulkEdit(false);
      fetchRows();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk update failed');
    }
  };

  const handleBulkImport = async (importRows) => {
    if (!importRows || importRows.length === 0) {
      toast.error('No valid data to import');
      return { total: 0, created: 0, failed: 0, failures: [] };
    }
    setBulkImporting(true);
    try {
      const prepared = importRows.map(r => ({ universityName: r.universityName || '', channelPartner: r.channelPartner || '', startDate: r.startDate || '', endDate: r.endDate || '', direct: r.direct || '', remarks: r.remarks || '' }));
      const res = await axios.post('/country-lists/bulk-import', { country: countryId, rows: prepared });
      const summary = { total: res.data.total ?? importRows.length, created: res.data.created, failed: res.data.failed ?? 0, failures: res.data.failures || [] };
      if (summary.failed > 0) toast(`${res.data.added} added, ${res.data.updated} updated, ${summary.failed} skipped`, { icon: '!' });
      else toast.success(`${res.data.added} added, ${res.data.updated} updated`);
      fetchRows();
      return summary;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk import failed');
      throw err;
    } finally {
      setBulkImporting(false);
    }
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['University Name', 'Channel Partner', 'Start Date', 'End Date', 'Direct/Indirect', 'Remarks'],
      ['Sample University', 'Sample Partner', '2026-01-01', '2026-12-31', 'Yes', ''],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'University List');
    XLSX.writeFile(wb, 'University_List_Template.xlsx');
  };

  const exportSource = () => (selectedIds.size > 0 ? sortedRows.filter(r => selectedIds.has(r._id)) : sortedRows);
  const pickColumns = (keys) => keys.map(k => EXPORT_COLUMNS.find(c => c.key === k)).filter(Boolean);
  const cellOf = (r, key, idx) => {
    if (key === 'sn') return String(idx + 1);
    if (key === 'startDate') return fmtDate(r.latestStart);
    if (key === 'endDate') return fmtDate(r.latestEnd);
    if (key === 'history') return historyText(r);
    if (key === 'direct') return r.direct ? 'Direct' : 'Indirect';
    return r[key] || '';
  };

  const exportExcel = (keys) => {
    const cols = pickColumns(keys);
    const src = exportSource();
    const wb = XLSX.utils.book_new();
    const body = src.map((r, i) => cols.map(c => cellOf(r, c.key, i)));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cols.map(c => c.label), ...body]), 'University List');
    XLSX.writeFile(wb, `University_List_${country ? `${country.name}_` : ''}${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    toastExcel();
  };

  const exportPDF = (keys) => {
    const cols = pickColumns(keys);
    const src = exportSource();
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`University List${country ? ` ${country.name}` : ''}`, 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${format(new Date(), 'PPP')}  |  Rows: ${src.length}`, 14, 22);
    doc.autoTable({
      startY: 26,
      head: [cols.map(c => c.label)],
      body: src.map((r, i) => cols.map(c => cellOf(r, c.key, i) || '-')),
      styles: { fontSize: 8.5, cellPadding: 2, halign: 'center' },
      headStyles: { fillColor: [46, 79, 143], textColor: 255, fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: [245, 248, 255] },
      columnStyles: Object.fromEntries(cols.map((c, i) => [i, c.key === 'universityName' ? { halign: 'left' } : {}])),
      margin: { left: 10, right: 10 },
    });
    doc.save(`University_List_${country ? `${country.name}_` : ''}${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    toastPDF();
  };

  const handlePrint = (keys) => {
    const cols = pickColumns(keys);
    const src = exportSource();
    const head = cols.map(c => `<th>${escapeHtml(c.label)}</th>`).join('');
    const body = src.map((r, i) => `<tr>${cols.map(c => `<td${c.key === 'universityName' ? ' class="l"' : ''}>${escapeHtml(cellOf(r, c.key, i) || '-')}</td>`).join('')}</tr>`).join('');
    const html = `<!DOCTYPE html>
<html><head><title>University List${country ? ` ${escapeHtml(country.name)}` : ''}</title>
<style>
@page { size: A4 landscape; margin: 10mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: Arial, sans-serif; font-size: 11px; margin: 0; color: #000; }
h2 { margin: 0 0 6px; font-size: 15px; }
p { margin: 0 0 8px; color: #555; font-size: 10px; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: center; }
td.l { text-align: left; }
th { background: #f0f0f0; font-weight: 600; }
tr:nth-child(even) { background: #fafafa; }
tr { page-break-inside: avoid; }
thead { display: table-header-group; }
</style></head><body>
<h2>University List${country ? ` ${escapeHtml(country.name)}` : ''}</h2>
<p>Printed ${escapeHtml(new Date().toLocaleDateString())} &middot; ${src.length} row${src.length !== 1 ? 's' : ''}</p>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
</body></html>`;
    const win = window.open('', '_blank');
    if (!win) { toast.error('Pop-up blocked. Please allow pop-ups to print.'); return; }
    win.document.write(html);
    win.document.close();
    win.onload = () => { win.focus(); win.print(); };
    win.onafterprint = () => win.close();
  };

  const handleColumnsConfirm = (keys) => {
    const target = columnPickerFor;
    setColumnPickerFor(null);
    if (target === 'excel') exportExcel(keys);
    else if (target === 'pdf') exportPDF(keys);
    else if (target === 'print') handlePrint(keys);
  };

  if (!canView) {
    return <div className="ts-page"><div className="ts-empty-hint">You do not have permission to view University List.</div></div>;
  }

  const cols = [
    { key: 'sn', label: 'SN', sortable: false },
    { key: 'universityName', label: 'University Name', sortable: true },
    { key: 'channelPartner', label: 'Channel Partner', sortable: true },
    { key: 'startDate', label: 'Start Date', sortable: true },
    { key: 'endDate', label: 'End Date', sortable: true },
    { key: 'direct', label: 'Direct/Indirect', sortable: true },
    { key: 'remarks', label: 'Remarks', sortable: true },
  ];

  const filterCount = [search, partnerFilter, dateFrom, dateTo, directFilter].filter(Boolean).length;
  const directCount = sortedRows.filter(r => r.direct).length;

  return (
    <div className="ts-page">
      <div className="ts-page-header">
        <div>
          <div className="cl-breadcrumb"><Link to={base}>University List</Link></div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {country && <CountryFlag country={country} size={26} rounded={5} />}
            {country ? country.name : 'University List'}
          </h2>
        </div>
        <div className="ts-header-actions">
          {canImport && <button className="ts-btn-outline" onClick={() => setShowBulkImport(true)}><IconFile /> Import</button>}
          {canExportExcel && <button className="ts-btn-outline" onClick={() => setColumnPickerFor('excel')}><IconDownload /> Excel</button>}
          {canExportPdf && <button className="ts-btn-outline" onClick={() => setColumnPickerFor('pdf')}><IconDownload /> PDF</button>}
          {canPrint && <button className="ts-btn-outline" onClick={() => setColumnPickerFor('print')}><IconPrint /> Print</button>}
          {canCreate && (
            <button className="ts-btn-primary" onClick={() => { setEditRow(null); setShowForm(true); }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
              Add
            </button>
          )}
        </div>
      </div>

      <div className="ts-toolbar">
        <div className="ts-search-box">
          <IconSearch />
          <input type="text" placeholder="Search university, channel partner…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="ts-filter-select" value={partnerFilter} onChange={e => setPartnerFilter(e.target.value)}>
          <option value="">All channel partners</option>
          {partners.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <div className="cl-date-filter">
          <span>Start</span>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} aria-label="Start from" />
          <span>to</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} aria-label="Start to" />
        </div>
        <select className="ts-filter-select" value={directFilter} onChange={e => setDirectFilter(e.target.value)}>
          <option value="">All</option>
          <option value="direct">Direct</option>
          <option value="indirect">Indirect</option>
        </select>
        {canImport && <button className="ts-btn-outline" onClick={downloadTemplate}><IconDownload /> Template</button>}
      </div>

      {selectedIds.size > 0 && (
        <div className="ts-bulk-bar">
          <span>{selectedIds.size} selected</span>
          {canBulkEdit && <button onClick={() => setShowBulkEdit(true)}>Bulk Edit</button>}
          {canDelete && <button className="ts-danger" onClick={handleBulkDelete}>Delete Selected</button>}
          <button className="ts-link-btn" onClick={() => setSelectedIds(new Set())}>Clear selection</button>
        </div>
      )}

      <div className="ts-table-wrap">
        <table className="ts-table">
          <thead>
            <tr>
              <th className="ts-th-check">
                <input type="checkbox" checked={sortedRows.length > 0 && selectedIds.size === sortedRows.length} onChange={toggleAll} />
              </th>
              {cols.map(c => (
                <th
                  key={c.key}
                  className={`cl-center ${c.sortable ? 'sortable' : ''} ${sortConfig.key === c.key ? 'sorted' : ''}`}
                  onClick={c.sortable ? () => toggleSort(c.key) : undefined}
                >
                  <span className="th-content">
                    {c.label}
                    {c.sortable && <span className="sort-icon">{sortConfig.key === c.key ? (sortConfig.dir === 'asc' ? '▲' : '▼') : '⇅'}</span>}
                  </span>
                </th>
              ))}
              {(canEdit || canDelete) && <th className="ts-th-actions cl-center">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={9} className="ts-empty-hint">Loading…</td></tr>}
            {!loading && sortedRows.length === 0 && <tr><td colSpan={9} className="ts-empty-hint">No records found.</td></tr>}
            {!loading && sortedRows.map((r, idx) => {
              const red = isExpiring(r);
              const hist = historyList(r);
              const open = openHistory.has(r._id);
              const colSpan = cols.length + 1 + ((canEdit || canDelete) ? 1 : 0);
              return (
                <React.Fragment key={r._id}>
                  <tr className={red ? 'cl-row-red' : ''}>
                    <td><input type="checkbox" checked={selectedIds.has(r._id)} onChange={() => toggleSelect(r._id)} /></td>
                    <td className="cl-sn">{idx + 1}</td>
                    <td className="ts-td-name td-left">
                      <span className="cl-name-wrap">
                        <span>{r.universityName}</span>
                        {hist.length > 0 && (
                          <button type="button" className={`cl-hist-btn ${open ? 'open' : ''}`} title="History" onClick={() => toggleHistory(r._id)}>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M9 18l6-6-6-6" /></svg>
                            {hist.length > 1 && <span>{hist.length}</span>}
                          </button>
                        )}
                      </span>
                    </td>
                    <td className="cl-center">{r.channelPartner || '-'}</td>
                    <td className="cl-center">{fmtDate(r.latestStart) || '-'}</td>
                    <td className="cl-center">{fmtDate(r.latestEnd) || '-'}</td>
                    <td className="cl-center">
                      <input type="checkbox" className="cl-dir" checked={!!r.direct} disabled={!canEdit} onChange={() => toggleDirect(r)} />
                    </td>
                    <td className="cl-center">{r.remarks || '-'}</td>
                    {(canEdit || canDelete) && (
                      <td className="ts-td-actions">
                        {canEdit && (
                          <button className="ts-icon-sm" title="Edit" onClick={() => { setEditRow(r); setShowForm(true); }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                          </button>
                        )}
                        {canDelete && (
                          <button className="ts-icon-sm ts-danger" title="Delete" onClick={() => handleDelete(r._id)}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                  {open && (
                    <tr className="cl-hist-row">
                      <td colSpan={colSpan}>
                        <div className="cl-hist">
                          {hist.map((p, i) => {
                            const prev = i > 0 ? hist[i - 1] : null;
                            const latest = i === hist.length - 1;
                            return (
                              <div key={i} className={`cl-hist-item ${latest ? 'latest' : ''}`}>
                                <span className="cl-hist-tag">{latest ? 'Latest' : prev ? 'Old' : 'First'}</span>
                                <span className="cl-hist-dates">{fmtDate(p.startDate) || '-'} to {fmtDate(p.endDate) || '-'}</span>
                                {prev && (
                                  <span className="cl-hist-change">
                                    {fmtDate(prev.endDate) || '-'} → {fmtDate(p.endDate) || '-'}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="ts-footer">
        <span>{sortedRows.length} row{sortedRows.length !== 1 ? 's' : ''}{filterCount > 0 ? ' (filtered)' : ''}</span>
      </div>
      <div className="cl-totals">
        <span>Total <strong>{sortedRows.length}</strong></span>
        <span><span className="cl-dot cl-dot-direct" />Direct <strong>{directCount}</strong></span>
        <span><span className="cl-dot cl-dot-indirect" />Indirect <strong>{sortedRows.length - directCount}</strong></span>
        <span><span className="cl-dot cl-dot-red" />Ending soon <strong>{sortedRows.filter(isExpiring).length}</strong></span>
      </div>

      {showForm && (
        <CountryListForm row={editRow} partners={partners} onSave={handleSave} onClose={() => { setShowForm(false); setEditRow(null); }} />
      )}
      {showBulkEdit && <CountryListBulkEdit count={selectedIds.size} partners={partners} onSave={handleBulkSave} onClose={() => setShowBulkEdit(false)} />}
      {showBulkImport && (
        <BulkImportModal
          isOpen={showBulkImport}
          onClose={() => setShowBulkImport(false)}
          onImport={handleBulkImport}
          loading={bulkImporting}
          title="Bulk Import University List"
          fields={IMPORT_FIELDS}
          requiredField={{ key: 'universityName', label: 'University Name' }}
          dateFields={['startDate', 'endDate']}
        />
      )}
      {columnPickerFor && (
        <SelectColumnsModal
          columns={EXPORT_COLUMNS}
          initialSelected={DEFAULT_EXPORT_KEYS}
          title={columnPickerFor === 'excel' ? 'Export to Excel' : columnPickerFor === 'pdf' ? 'Export to PDF' : 'Print University List'}
          actionLabel={columnPickerFor === 'print' ? 'Print' : 'Export'}
          onConfirm={handleColumnsConfirm}
          onClose={() => setColumnPickerFor(null)}
        />
      )}
    </div>
  );
}
