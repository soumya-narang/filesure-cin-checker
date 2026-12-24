import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, csvCell } from '../src/export.js';
import { checkText } from '../src/validator.js';

test('CSV has a header and one row per unique identifier, with decoded fields', () => {
  const { entries } = checkText('L17110MH1973PLC019786\nAAB-4321\naab4321\nbad', { currentYear: 2026 });
  const rows = toCsv(entries).split('\r\n');
  assert.equal(rows.length, 4);
  assert.match(rows[0], /^Line\(s\),Input,Normalised,Identifier type,Format check/);
  assert.match(rows[1], /^1,L17110MH1973PLC019786,L17110MH1973PLC019786,CIN,Valid format,Company,Listed,Maharashtra,1973,/);
  assert.match(rows[2], /^2 3,AAB-4321,AAB-4321,LLPIN,Valid format,LLP,Not applicable/);
  assert.match(rows[3], /Invalid/);
  assert.ok(rows.slice(1).every((r) => r.endsWith('Not checked (format check only)')));
});

test('cells are quoted and formula injection is neutralised', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+1'), "'+1");
  assert.equal(csvCell('-1'), "'-1");
  assert.equal(csvCell('@SUM'), "'@SUM");
});
