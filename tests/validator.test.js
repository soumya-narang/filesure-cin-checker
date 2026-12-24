import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { checkIdentifier, checkText, cleanLine, detectKind } from '../src/validator.js';

const YEAR = 2026;
const check = (s) => checkIdentifier(s, { currentYear: YEAR });
const fieldValue = (r, key) => r.fields.find((f) => f.key === key)?.value;
const messages = (list) => list.map((x) => x.message).join(' | ');

describe('valid CINs', () => {
  test('brief example decodes every segment', () => {
    const r = check('L17110MH1973PLC019786');
    assert.equal(r.status, 'valid', messages(r.errors));
    assert.equal(r.kind, 'cin');
    assert.equal(fieldValue(r, 'entity'), 'Company');
    assert.equal(fieldValue(r, 'listing'), 'Listed');
    assert.equal(fieldValue(r, 'state'), 'Maharashtra');
    assert.equal(fieldValue(r, 'year'), '1973');
    assert.equal(fieldValue(r, 'companyType'), 'Public limited company');
    assert.equal(fieldValue(r, 'industry'), '17110');
    assert.equal(fieldValue(r, 'registration'), '019786');
    assert.deepEqual(
      r.segments.map((s) => s.text),
      ['L', '17110', 'MH', '1973', 'PLC', '019786']
    );
  });

  test('unlisted state government company in Uttarakhand', () => {
    const r = check('U40109UR2001SGC025867');
    assert.equal(r.status, 'valid');
    assert.equal(fieldValue(r, 'listing'), 'Unlisted');
    assert.equal(fieldValue(r, 'state'), 'Uttarakhand');
    assert.equal(fieldValue(r, 'companyType'), 'State government company');
  });

  test('pre-2000 year with a post-2000 state code is still valid (state code is current state)', () => {
    assert.equal(check('L24111UR1986PLC015895').status, 'valid');
  });

  test('every recognised classification code is accepted', () => {
    for (const code of ['PLC', 'PTC', 'OPC', 'GOI', 'SGC', 'FLC', 'FTC', 'ULL', 'ULT', 'GAP', 'GAT', 'NPL']) {
      const r = check(`U72200KA2016${code}012345`);
      assert.equal(r.status, 'valid', `${code}: ${messages(r.errors)}`);
    }
  });

  test('ROC-level codes PN and TZ are accepted with a note', () => {
    const r = check('L15114PN1990PLC055440');
    assert.equal(r.status, 'valid');
    assert.match(messages(r.notes), /Pune/);
    assert.equal(check('L17111TZ1934PLC000174').status, 'valid');
  });

  test('unconfirmed state codes SK / LD are accepted with a note', () => {
    const r = check('U40100SK2010PTC000123');
    assert.equal(r.status, 'valid');
    assert.match(messages(r.notes), /not confirmed/);
  });

  test('current year is allowed', () => {
    assert.equal(check(`U62099DL${YEAR}PTC123456`).status, 'valid');
  });
});

describe('CIN warnings (valid format, but worth checking)', () => {
  test('listed + OPC warns', () => {
    const r = check('L21091KA2019OPC141331');
    assert.equal(r.status, 'warning');
    assert.match(messages(r.warnings), /private-type/);
  });

  test('OPC before 2014 warns', () => {
    const r = check('U72900DL2010OPC123456');
    assert.equal(r.status, 'warning');
    assert.match(messages(r.warnings), /Companies Act 2013/);
  });

  test('implausibly old year warns', () => {
    assert.equal(check('U17110MH1801PLC000001').status, 'warning');
  });

  test('registration number 000000 warns', () => {
    assert.equal(check('U17110MH1990PLC000000').status, 'warning');
  });
});

describe('invalid CINs', () => {
  test('future year (real MCA record U99999AP9999PLC048204)', () => {
    const r = check('U99999AP9999PLC048204');
    assert.equal(r.status, 'invalid');
    assert.match(messages(r.errors), /9999, is in the future/);
  });

  test('letter O instead of zero gives exact position and a suggestion', () => {
    const r = check('U63040GA2006PTCOO4531');
    assert.equal(r.status, 'invalid');
    assert.match(messages(r.errors), /character 16 is the letter "O" and character 17 is the letter "O"/);
    assert.equal(r.suggestion, 'U63040GA2006PTC004531');
    assert.deepEqual(r.errors[0].positions, [15, 16]);
  });

  test('unknown state code', () => {
    const r = check('L17110XX1973PLC019786');
    assert.match(messages(r.errors), /"XX" \(characters 7–8\) is not a recognised state/);
    assert.equal(fieldValue(r, 'state'), 'Unreadable');
    assert.equal(fieldValue(r, 'year'), '1973', 'other segments still decode');
  });

  test('common wrong state code gets a hint', () => {
    assert.match(messages(check('U17110CG2005PTC000111').errors), /MCA uses CT for Chhattisgarh/);
    assert.match(messages(check('U17110TS2015PTC000111').errors), /MCA uses TG for Telangana/);
  });

  test('unknown company type code', () => {
    assert.match(messages(check('L17110MH1973ABC019786').errors), /"ABC" \(characters 13–15\)/);
  });

  test('first character must be L or U', () => {
    assert.match(messages(check('X17110MH1973PLC019786').errors), /must be L \(listed\) or U \(unlisted\), not "X"/);
    assert.match(messages(check('117110MH1973PLC019786').errors), /Character 1 must be L/);
  });

  test('too short, with the segment that is short', () => {
    const r = check('L1711MH1973PLC019786');
    assert.equal(r.status, 'invalid');
    assert.match(messages(r.errors), /this has 20 \(1 too few\)/);
    assert.match(messages(r.errors), /Industry code has 4 digits/);
  });

  test('too long', () => {
    assert.match(messages(check('L17110MH1973PLC0197861').errors), /22 \(1 too many\).*Registration number has 7 digits/);
  });

  test('missing listing letter', () => {
    assert.match(messages(check('17110MH1973PLC019786').errors), /listing letter .* missing/);
  });

  test('symbol inside a CIN', () => {
    const r = check('L17110MH1973PLC01978$');
    assert.equal(r.status, 'invalid');
    assert.match(messages(r.errors), /character 21 is "\$"/);
  });

  test('letters in the year', () => {
    const r = check('L17110MH19A3PLC019786');
    assert.match(messages(r.errors), /Year of incorporation \(characters 9–12\) should be digits, but character 11 is the letter "A"/);
  });

  test('misplaced letter in the industry code (real MCA record U0231TTZ2005PTC012332)', () => {
    const r = check('U0231TTZ2005PTC012332');
    assert.equal(r.status, 'invalid');
    assert.match(messages(r.errors), /Industry code \(characters 2–6\)/);
  });

  test('no suggestion when the fix would still be invalid', () => {
    assert.equal(check('L17110MH1973PLC0197#6').suggestion, null);
  });

  test('character-level hint is kept when no whole-CIN suggestion is possible', () => {
    // "O" in the year has an obvious fix, but the state code XX is still wrong,
    // so no full suggestion is offered and the per-character hint stays.
    const r = check('L17110XX19O3PLC019786');
    assert.equal(r.suggestion, null);
    assert.match(messages(r.errors), /Did you mean "O" → "0"\?/);
  });

  test('character-level hint is dropped when a whole-CIN suggestion is shown', () => {
    assert.doesNotMatch(messages(check('U63040GA2006PTCOO4531').errors), /Did you mean/);
  });
});

describe('LLPINs', () => {
  test('official example', () => {
    const r = check('AAB-4321');
    assert.equal(r.status, 'valid');
    assert.equal(r.kind, 'llpin');
    assert.equal(fieldValue(r, 'entity'), 'LLP');
    assert.equal(fieldValue(r, 'listing'), 'Not applicable');
    assert.equal(fieldValue(r, 'companyType'), 'Not applicable');
    assert.equal(fieldValue(r, 'state'), 'Not in the LLPIN');
    assert.equal(fieldValue(r, 'year'), 'Not in the LLPIN');
  });

  test('lowercase without hyphen is normalised, with a note', () => {
    const r = check('  aab4321 ');
    assert.equal(r.status, 'valid');
    assert.equal(r.normalized, 'AAB-4321');
    assert.match(messages(r.notes), /Added the hyphen/);
  });

  test('typographic dash is accepted', () => {
    assert.equal(check('AAB–4321').normalized, 'AAB-4321');
  });

  test('wrong shapes are explained', () => {
    assert.match(messages(check('AB-12345').errors), /starts with 3 letters; this has 2/);
    assert.match(messages(check('AB-12345').errors), /ends with 4 digits; this has 5 characters/);
    assert.match(messages(check('AAB-432').errors), /this has 3 characters/);
    assert.match(messages(check('AAB-43O1').errors), /character 7 is the letter "O".*"O" → "0"/);
    assert.match(messages(check('AAB--4321').errors), /one hyphen/);
    assert.match(messages(check('A1B-4321').errors), /character 2 is the digit "1"/);
  });
});

describe('other inputs', () => {
  test('PAN, GSTIN and DIN are recognised as something else', () => {
    assert.match(messages(check('ABCDE1234F').errors), /PAN/);
    assert.match(messages(check('27AAACR5055K1ZK').errors), /GSTIN/);
    assert.match(messages(check('01234567').errors), /DIN/);
  });

  test('random text', () => {
    const r = check('hello world');
    assert.equal(r.status, 'invalid');
    assert.match(messages(r.errors), /Not recognised/);
  });

  test('two identifiers on one line', () => {
    const r = check('L17110MH1973PLC019786, AAB-4321');
    assert.match(messages(r.errors), /holds 2 values/);
  });

  test('spaces inside a CIN are removed', () => {
    const r = check('L17110 MH 1973 PLC 019786');
    assert.equal(r.status, 'valid');
    assert.match(messages(r.notes), /Removed spaces/);
  });

  test('quotes / trailing commas from spreadsheets are removed', () => {
    const r = check('"L17110MH1973PLC019786",');
    assert.equal(r.status, 'valid');
    assert.equal(r.normalized, 'L17110MH1973PLC019786');
  });

  test('identifier is picked out of a line copied from a spreadsheet or document', () => {
    const cases = [
      ['L17110MH1973PLC019786\tReliance Industries Limited', 'L17110MH1973PLC019786', /Reliance Industries Limited/],
      ['L17110MH1973PLC019786 (Reliance)', 'L17110MH1973PLC019786', /Reliance/],
      ['CIN: L17110MH1973PLC019786', 'L17110MH1973PLC019786', /"CIN"/],
      ['1. AAB-4321', 'AAB-4321', /"1"/],
      ['12\tAcme Advisors LLP\taab4321\tMumbai', 'AAB-4321', /Acme Advisors LLP Mumbai/],
    ];
    for (const [line, normalized, ignored] of cases) {
      const r = check(line);
      assert.equal(r.status, 'valid', `${line}: ${messages(r.errors)}`);
      assert.equal(r.normalized, normalized);
      assert.match(messages(r.notes), /ignored the rest of the line/);
      assert.match(messages(r.notes), ignored);
    }
  });

  test('a mistyped identifier next to other text is still explained, not merged with the text', () => {
    const r = check('L1711MH1973PLC019786\tReliance Industries');
    assert.equal(r.normalized, 'L1711MH1973PLC019786');
    assert.match(messages(r.errors), /Industry code has 4 digits/);
  });

  test('identifier typed with spaces is still joined', () => {
    assert.equal(check('U72200KA2016 PTC012345').normalized, 'U72200KA2016PTC012345');
    assert.equal(check('AAB 4321').normalized, 'AAB-4321');
  });

  test('two identifiers plus a name: counts only the identifiers', () => {
    assert.match(messages(check('L17110MH1973PLC019786, AAB-4321, Reliance').errors), /holds 2 values/);
  });

  test('zero-width characters are ignored', () => {
    assert.equal(check('L17110MH1973\u200BPLC019786').status, 'valid');
  });

  test('cleanLine and detectKind basics', () => {
    assert.equal(cleanLine('  l17110mh1973plc019786\t').value, 'L17110MH1973PLC019786');
    assert.equal(detectKind('AAB-4321'), 'llpin');
    assert.equal(detectKind('L17110MH1973PLC019786'), 'cin');
  });

  test('never claims registration or activity', () => {
    const all = ['L17110MH1973PLC019786', 'AAB-4321', 'U99999AP9999PLC048204'].map(check);
    const text = JSON.stringify(all).toLowerCase();
    assert.doesNotMatch(text, /\bis registered\b|\bis active\b|\bexists\b/);
  });
});

describe('batches', () => {
  test('blank lines ignored, whitespace trimmed, duplicates merged with line numbers', () => {
    const text = ['', 'L17110MH1973PLC019786', '   ', 'aab4321', 'AAB-4321', ' l17110mh1973plc019786 ', 'bad', ''].join('\n');
    const { entries, summary } = checkText(text, { currentYear: YEAR });
    assert.equal(summary.totalLines, 8);
    assert.equal(summary.blankLines, 3);
    assert.equal(summary.checked, 5);
    assert.equal(summary.unique, 3);
    assert.equal(summary.duplicates, 2);
    assert.deepEqual(entries[0].lines, [2, 6]);
    assert.deepEqual(entries[1].lines, [4, 5]);
    assert.equal(summary.valid, 2);
    assert.equal(summary.invalid, 1);
    assert.equal(summary.cin, 1);
    assert.equal(summary.llpin, 1);
  });

  test('handles Windows and old Mac line endings', () => {
    const { summary } = checkText('L17110MH1973PLC019786\r\nAAB-4321\rAAB-4322', { currentYear: YEAR });
    assert.equal(summary.unique, 3);
  });

  test('empty input', () => {
    const { entries, summary } = checkText('   \n\n', { currentYear: YEAR });
    assert.equal(entries.length, 0);
    assert.equal(summary.checked, 0);
  });

  test('50,000 lines in well under a second', () => {
    const lines = [];
    for (let i = 0; i < 50000; i++) {
      const reg = String(i).padStart(6, '0');
      lines.push(i % 3 === 0 ? `AAB-${String(i % 10000).padStart(4, '0')}` : `U72200KA2016PTC${reg}`);
    }
    const t0 = performance.now();
    const { summary } = checkText(lines.join('\n'), { currentYear: YEAR });
    const ms = performance.now() - t0;
    assert.equal(summary.checked, 50000);
    assert.ok(ms < 1500, `took ${ms.toFixed(0)} ms`);
  });
});
