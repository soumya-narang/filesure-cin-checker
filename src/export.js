// CSV export of checked entries. Pure function: entries in, CSV text out.

const KIND_LABEL = { cin: 'CIN', llpin: 'LLPIN', unknown: 'Not recognised' };
const STATUS_LABEL = { valid: 'Valid format', warning: 'Valid format, review notes', invalid: 'Invalid' };

const COLUMNS = [
  ['Line(s)', (e) => e.lines.join(' ')],
  ['Input', (e) => e.result.input],
  ['Normalised', (e) => e.result.normalized],
  ['Identifier type', (e) => KIND_LABEL[e.result.kind]],
  ['Format check', (e) => STATUS_LABEL[e.result.status]],
  ['Entity type', (e) => fieldText(e, 'entity')],
  ['Listing status', (e) => fieldText(e, 'listing')],
  ['State', (e) => fieldText(e, 'state')],
  ['Year of incorporation', (e) => fieldText(e, 'year')],
  ['Company type', (e) => fieldText(e, 'companyType')],
  ['Industry code', (e) => fieldText(e, 'industry')],
  ['Registration number', (e) => fieldText(e, 'registration')],
  ['Problems', (e) => e.result.errors.map((x) => x.message).join(' ')],
  ['Review notes', (e) => [...e.result.warnings, ...e.result.notes].map((x) => x.message).join(' ')],
  ['Suggested correction', (e) => e.result.suggestion || ''],
  ['Official record', () => 'Not checked (format check only)'],
];

function fieldText(entry, key) {
  const f = entry.result.fields.find((x) => x.key === key);
  if (!f) return '';
  return f.detail && f.state === 'ok' && key === 'companyType' ? `${f.value} (${f.detail})` : f.value;
}

/** Quote a CSV cell and neutralise spreadsheet formula injection. */
export function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(entries) {
  const rows = [COLUMNS.map(([h]) => h)];
  for (const e of entries) rows.push(COLUMNS.map(([, get]) => get(e)));
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
