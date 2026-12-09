export const UK_TOKEN = '__UK__';
export const UK_RX = /^(uk|u\.k\.?|united kingdom|great britain|england)$/i;

export function tokenMatches(token, name) {
  if (token === UK_TOKEN) return UK_RX.test(String(name || '').trim());
  return String(token || '').trim().toLowerCase() === String(name || '').trim().toLowerCase();
}

export function resolveSelection(selected, names) {
  if (!selected || selected.length === 0) return [];
  return (names || []).filter(n => selected.some(t => tokenMatches(t, n)));
}

export function isTokenSelected(selected, name) {
  return (selected || []).some(t => tokenMatches(t, name));
}
