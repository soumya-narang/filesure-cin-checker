// CIN / LLPIN format validator.
//
// Pure functions only: no DOM, no network. Everything here is a FORMAT check.
// Nothing in this module can tell whether a company or LLP is registered,
// active, or whether an identifier was ever issued. See docs/cin-research.md.

import { STATE_CODES, STATE_CODE_HINTS, CLASS_CODES, PRIVATE_CLASS_CODES } from './codes.js';

export const CIN_LENGTH = 21;
export const EARLIEST_PLAUSIBLE_YEAR = 1850;
export const OPC_FIRST_YEAR = 2014; // One person companies arrived with the Companies Act 2013 (in force April 2014).

/** The six segments of a CIN, with 0-based start positions. */
export const CIN_SEGMENTS = [
  { key: 'listing', label: 'Listing status', start: 0, length: 1, kind: 'letter' },
  { key: 'industry', label: 'Industry code', start: 1, length: 5, kind: 'digit' },
  { key: 'state', label: 'State code', start: 6, length: 2, kind: 'letter' },
  { key: 'year', label: 'Year of incorporation', start: 8, length: 4, kind: 'digit' },
  { key: 'classification', label: 'Company type code', start: 12, length: 3, kind: 'letter' },
  { key: 'registration', label: 'Registration number', start: 15, length: 6, kind: 'digit' },
];

// Characters people commonly type in place of the one they meant.
const DIGIT_LOOKALIKES = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' };
const LETTER_LOOKALIKES = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 8: 'B' };

const isLetter = (c) => c >= 'A' && c <= 'Z';
const isDigit = (c) => c >= '0' && c <= '9';

// ---------------------------------------------------------------------------
// Line clean-up
// ---------------------------------------------------------------------------

/**
 * Turn one raw input line into a candidate identifier.
 * Returns { value, notes, multiple } where `multiple` lists the tokens if the
 * line seems to hold more than one identifier.
 */
export function cleanLine(raw) {
  const notes = [];
  let s = String(raw ?? '')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '') // invisible characters from copy/paste
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-') // typographic dashes -> hyphen
    .trim();

  const stripped = s.replace(/^["'`([{]+/, '').replace(/["'`)\]},;.:]+$/, '').trim();
  if (stripped !== s) {
    notes.push('Removed quotes or punctuation around the identifier.');
    s = stripped;
  }

  // Split on separators that never occur inside a CIN or LLPIN. This lets us
  // handle lines copied from spreadsheets or documents, such as
  // "L17110MH1973PLC019786<tab>Reliance Industries", "CIN: …" or "1. AAB-4321".
  const tokens = s.split(/[\s,;|:()[\]{}"'`.]+/).filter(Boolean);
  if (tokens.length > 1) {
    const idLike = tokens.filter(looksLikeIdentifier);
    if (idLike.length >= 2) {
      return { value: s.toUpperCase(), notes, multiple: idLike.map((t) => t.toUpperCase()) };
    }
    const candidates = tokens.filter(isCandidateToken);
    const picked = idLike.length === 1 ? idLike[0] : candidates.length === 1 ? candidates[0] : null;
    if (picked) {
      const pickedIndex = tokens.indexOf(picked);
      const rest = tokens.filter((_, i) => i !== pickedIndex).join(' ');
      notes.push(`Used ${picked.toUpperCase()} and ignored the rest of the line ("${truncate(rest, 40)}").`);
      s = picked;
    } else {
      // e.g. "L17110 MH 1973 PLC 019786": an identifier typed with spaces.
      s = tokens.join('');
      notes.push('Removed spaces inside the identifier.');
    }
  }

  return { value: s.toUpperCase(), notes, multiple: null };
}

function looksLikeIdentifier(token) {
  const t = token.toUpperCase();
  return /^[LU][A-Z0-9]{20}$/.test(t) || /^[A-Z]{3}-?\d{4}$/.test(t);
}

/** A token that could be a (possibly mistyped) identifier rather than a word or a row number. */
function isCandidateToken(token) {
  return /^[A-Za-z0-9-]{7,}$/.test(token) && (token.match(/\d/g) || []).length >= 4;
}

function truncate(s, n) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

// ---------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------

const OTHER_IDENTIFIERS = [
  { re: /^[A-Z]{5}\d{4}[A-Z]$/, message: 'This looks like a PAN (10 characters), not a CIN or LLPIN.' },
  {
    re: /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/,
    message: 'This looks like a GSTIN (15 characters), not a CIN or LLPIN.',
  },
  { re: /^\d{8}$/, message: 'This looks like a DIN or DPIN (8 digits), which identifies a person, not a company or LLP.' },
  {
    re: /^[A-Z]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/,
    message: null, // handled by the CIN path (bad first letter), listed here so it is not mistaken for something else
  },
];

/** Decide which validator should explain this value: 'cin', 'llpin' or 'unknown'. */
export function detectKind(value) {
  if (/^[A-Z]{3}-?\d{4}$/.test(value)) return 'llpin';
  if (value.length >= 15 && /^[A-Z0-9]+$/.test(value) && /\d{4}/.test(value)) {
    for (const other of OTHER_IDENTIFIERS) if (other.message && other.re.test(value)) return 'unknown';
    return 'cin';
  }
  if (/^[LU]/.test(value) && value.length >= 12 && !value.includes('-')) return 'cin';
  if (/^[A-Z0-9]{1,5}-+[A-Z0-9]{1,6}$/.test(value)) return 'llpin';
  if (/^[A-Z]{2,4}\d{3,5}$/.test(value)) return 'llpin';
  return 'unknown';
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Check a single line of input.
 * @param {string} raw
 * @param {{ currentYear?: number }} [options]
 */
export function checkIdentifier(raw, options = {}) {
  const currentYear = options.currentYear ?? new Date().getFullYear();
  const cleaned = cleanLine(raw);
  const input = String(raw ?? '').trim();

  if (cleaned.multiple) {
    return finish({
      input,
      normalized: cleaned.value,
      kind: 'unknown',
      errors: [
        err(
          `This line holds ${cleaned.multiple.length} values. Put one CIN or LLPIN on each line.`
        ),
      ],
      notes: cleaned.notes.map(note),
    });
  }

  const value = cleaned.value;
  if (!value) {
    return finish({ input, normalized: '', kind: 'unknown', errors: [err('This line is empty.')] });
  }

  const kind = detectKind(value);
  let result;
  if (kind === 'cin') result = checkCin(value, currentYear);
  else if (kind === 'llpin') result = checkLlpin(value);
  else result = checkUnknown(value);

  result.input = input;
  result.notes = [...cleaned.notes.map(note), ...(result.notes || [])];
  return finish(result);
}

function finish(r) {
  const errors = r.errors || [];
  const warnings = r.warnings || [];
  return {
    input: r.input ?? '',
    normalized: r.normalized ?? '',
    kind: r.kind,
    status: errors.length ? 'invalid' : warnings.length ? 'warning' : 'valid',
    errors,
    warnings,
    notes: r.notes || [],
    fields: r.fields || [],
    segments: r.segments || null,
    suggestion: r.suggestion || null,
  };
}

const err = (message, positions) => ({ message, positions: positions || null });
const warn = (message, positions) => ({ message, positions: positions || null });
const note = (message) => ({ message });

// ---------------------------------------------------------------------------
// Unknown
// ---------------------------------------------------------------------------

function checkUnknown(value) {
  for (const other of OTHER_IDENTIFIERS) {
    if (other.message && other.re.test(value)) {
      return { normalized: value, kind: 'unknown', errors: [err(other.message)] };
    }
  }
  const bad = [...value].filter((c) => !isLetter(c) && !isDigit(c) && c !== '-');
  const extra = bad.length
    ? ` It also contains characters that never appear in either: ${describeChars(bad)}.`
    : '';
  return {
    normalized: value,
    kind: 'unknown',
    errors: [
      err(
        `Not recognised as a CIN (21 characters, like L17110MH1973PLC019786) or an LLPIN (like AAB-1234). This has ${plural(value.length, 'character')}.${extra}`
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// CIN
// ---------------------------------------------------------------------------

function checkCin(value, currentYear) {
  const errors = [];
  const warnings = [];
  const notes = [];

  if (value.length !== CIN_LENGTH) {
    errors.push(...explainCinLength(value));
    return { normalized: value, kind: 'cin', errors };
  }

  // 1. Character types, position by position.
  const badSegments = new Set();
  let suggestion = value.split('');
  let suggestionUsable = true;

  for (const seg of CIN_SEGMENTS) {
    const wrong = [];
    for (let i = seg.start; i < seg.start + seg.length; i++) {
      const c = value[i];
      const ok = seg.kind === 'digit' ? isDigit(c) : isLetter(c);
      if (!ok) {
        wrong.push(i);
        const fix = seg.kind === 'digit' ? DIGIT_LOOKALIKES[c] : LETTER_LOOKALIKES[c];
        if (fix) suggestion[i] = fix;
        else suggestionUsable = false;
      }
    }
    if (wrong.length) {
      badSegments.add(seg.key);
      const { text, hint } = describeTypeError(seg, value, wrong);
      errors.push({ ...err(text, [wrong[0], wrong[wrong.length - 1]]), hint });
    }
  }

  const part = (key) => {
    const seg = CIN_SEGMENTS.find((s) => s.key === key);
    return value.slice(seg.start, seg.start + seg.length);
  };
  const range = (key) => {
    const seg = CIN_SEGMENTS.find((s) => s.key === key);
    return [seg.start, seg.start + seg.length - 1];
  };

  // 2. Recognised values for each segment that has the right character types.
  const listing = part('listing');
  const stateCode = part('state');
  const year = part('year');
  const classCode = part('classification');
  const reg = part('registration');

  if (!badSegments.has('listing') && listing !== 'L' && listing !== 'U') {
    errors.push(
      err(`Character 1 must be L (listed) or U (unlisted), not "${listing}".`, range('listing'))
    );
    badSegments.add('listing');
  }

  const state = STATE_CODES[stateCode];
  if (!badSegments.has('state') && !state) {
    const hint = STATE_CODE_HINTS[stateCode];
    errors.push(
      err(
        `"${stateCode}" (characters 7–8) is not a recognised state or union territory code.` +
          (hint ? ` MCA uses ${hint} for ${STATE_CODES[hint].name}.` : ''),
        range('state')
      )
    );
    badSegments.add('state');
  } else if (state?.note) {
    notes.push(note(state.note));
  }

  const yearNum = Number(year);
  if (!badSegments.has('year')) {
    if (yearNum > currentYear) {
      errors.push(
        err(`The year of incorporation, ${year}, is in the future.`, range('year'))
      );
      badSegments.add('year');
    } else if (yearNum < EARLIEST_PLAUSIBLE_YEAR) {
      warnings.push(
        warn(
          `The year of incorporation, ${year}, is earlier than any CIN we know of. Check characters 9–12.`,
          range('year')
        )
      );
    }
  }

  const cls = CLASS_CODES[classCode];
  if (!badSegments.has('classification') && !cls) {
    errors.push(
      err(
        `"${classCode}" (characters 13–15) is not a company type code MCA uses. Recognised codes: ${Object.keys(CLASS_CODES).join(', ')}.`,
        range('classification')
      )
    );
    badSegments.add('classification');
  }

  if (!badSegments.has('registration') && reg === '000000') {
    warnings.push(warn('The registration number is 000000, which MCA does not normally issue.', range('registration')));
  }

  // 3. Combinations that are unusual but do occur in MCA's own records.
  if (!badSegments.has('listing') && !badSegments.has('classification') && listing === 'L' && PRIVATE_CLASS_CODES.has(classCode)) {
    warnings.push(
      warn(
        `Marked as listed (L), but ${classCode} is a private-type company code. Some MCA records contain this combination; the CIN may be out of date.`
      )
    );
  }
  if (!badSegments.has('classification') && !badSegments.has('year') && classCode === 'OPC' && yearNum < OPC_FIRST_YEAR) {
    warnings.push(
      warn(`One person companies were introduced by the Companies Act 2013, but this CIN shows ${year}.`)
    );
  }

  // 4. Segments and decoded fields for display.
  const segments = CIN_SEGMENTS.map((seg) => ({
    key: seg.key,
    label: seg.label,
    start: seg.start,
    length: seg.length,
    text: value.slice(seg.start, seg.start + seg.length),
    ok: !badSegments.has(seg.key),
  }));

  const ok = (key) => !badSegments.has(key);
  const fields = [
    field('entity', 'Entity type', 'Company', 'ok'),
    field(
      'listing',
      'Listing status',
      ok('listing') ? (listing === 'L' ? 'Listed' : 'Unlisted') : 'Unreadable',
      ok('listing') ? 'ok' : 'error',
      ok('listing') ? `When this CIN was issued` : null
    ),
    field(
      'state',
      'State',
      ok('state') ? state.name : 'Unreadable',
      ok('state') ? 'ok' : 'error',
      ok('state') ? `Code ${stateCode}, registered office` : null
    ),
    field('year', 'Year of incorporation', ok('year') ? year : 'Unreadable', ok('year') ? 'ok' : 'error'),
    field(
      'companyType',
      'Company type',
      ok('classification') ? cls.label : 'Unreadable',
      ok('classification') ? 'ok' : 'error',
      ok('classification') ? `${classCode}, ${cls.detail}` : null
    ),
    field(
      'industry',
      'Industry code',
      ok('industry') ? part('industry') : 'Unreadable',
      ok('industry') ? 'ok' : 'error',
      ok('industry') ? 'NIC code given at registration' : null
    ),
    field('registration', 'Registration number', ok('registration') ? reg : 'Unreadable', ok('registration') ? 'ok' : 'error'),
  ];

  // Offer a corrected CIN only if every character-type error has an obvious fix
  // and the corrected value passes the full check.
  let suggested = null;
  const hadTypeErrors = suggestion.join('') !== value;
  if (hadTypeErrors && suggestionUsable) {
    const candidate = suggestion.join('');
    const recheck = checkCin(candidate, currentYear);
    if (!recheck.errors.length) suggested = candidate;
  }
  for (const e of errors) {
    if (e.hint && !suggested) e.message += e.hint;
    delete e.hint;
  }

  return {
    normalized: value,
    kind: 'cin',
    errors,
    warnings,
    notes,
    segments,
    fields,
    suggestion: suggested,
  };
}

/** Explain a CIN of the wrong length as precisely as possible. */
function explainCinLength(value) {
  const n = value.length;
  const diff = n - CIN_LENGTH;
  const base = `A CIN has 21 characters; this has ${n} (${Math.abs(diff)} ${diff > 0 ? 'too many' : 'too few'}).`;

  const nonAlnum = [...value].filter((c) => !isLetter(c) && !isDigit(c));
  if (nonAlnum.length) {
    return [err(`${base} It also contains characters a CIN never has: ${describeChars(nonAlnum)}.`)];
  }

  // Split into runs of letters / digits and compare with the expected layout:
  // letter(1) digits(5) letters(2) digits(4) letters(3) digits(6).
  const runs = value.match(/[A-Z]+|\d+/g) || [];
  const expected = [1, 5, 2, 4, 3, 6];
  const kinds = ['letter', 'digit', 'letter', 'digit', 'letter', 'digit'];
  const startsWithLetter = runs.length && isLetter(runs[0][0]);

  if (runs.length === 6 && startsWithLetter) {
    const details = [];
    runs.forEach((run, i) => {
      if (run.length !== expected[i]) {
        const seg = CIN_SEGMENTS[i];
        details.push(
          `${seg.label} has ${plural(run.length, kinds[i])} ("${run}"); it should have ${expected[i]}`
        );
      }
    });
    if (details.length) return [err(`${base} ${details.join('. ')}.`)];
  }

  if (runs.length === 5 && !startsWithLetter && n === 20) {
    return [err(`${base} It starts with a digit, so the listing letter (L or U) looks to be missing from the front.`)];
  }

  return [err(base)];
}

function describeTypeError(seg, value, positions) {
  const want = seg.kind === 'digit' ? 'digits' : 'letters';
  const span =
    seg.length === 1 ? `character ${seg.start + 1}` : `characters ${seg.start + 1}–${seg.start + seg.length}`;
  const listed = positions.map((i) => `character ${i + 1} is ${describeChar(value[i])}`);
  const fixes = positions
    .map((i) => {
      const fix = seg.kind === 'digit' ? DIGIT_LOOKALIKES[value[i]] : LETTER_LOOKALIKES[value[i]];
      return fix ? `"${value[i]}" → "${fix}"` : null;
    })
    .filter(Boolean);
  const hint = fixes.length ? ` Did you mean ${[...new Set(fixes)].join(', ')}?` : '';
  if (seg.key === 'listing') {
    return { text: `Character 1 must be L (listed) or U (unlisted), but it is ${describeChar(value[0])}.`, hint: '' };
  }
  return { text: `${seg.label} (${span}) should be ${want}, but ${joinList(listed)}.`, hint };
}

// ---------------------------------------------------------------------------
// LLPIN
// ---------------------------------------------------------------------------

function checkLlpin(value) {
  const errors = [];
  const notes = [];

  let letters;
  let digits;
  const hyphens = (value.match(/-/g) || []).length;
  if (hyphens > 1) {
    errors.push(err(`An LLPIN has one hyphen (like AAB-1234); this has ${hyphens}.`));
    return { normalized: value, kind: 'llpin', errors };
  }
  if (hyphens === 1) {
    [letters, digits] = value.split('-');
  } else {
    const m = value.match(/^([A-Z]*)(.*)$/);
    letters = m[1];
    digits = m[2];
  }

  if (letters.length !== 3) {
    errors.push(err(`An LLPIN starts with 3 letters; this has ${letters.length} before the number ("${letters}").`));
  } else {
    const badL = [...letters].map((c, i) => [c, i]).filter(([c]) => !isLetter(c));
    if (badL.length) {
      errors.push(
        err(
          `The first 3 characters of an LLPIN must be letters, but ${joinList(badL.map(([c, i]) => `character ${i + 1} is ${describeChar(c)}`))}.`
        )
      );
    }
  }

  if (digits.length !== 4) {
    errors.push(err(`An LLPIN ends with 4 digits; this has ${plural(digits.length, 'character')} after the letters ("${digits}").`));
  } else {
    const offset = letters.length + (hyphens ? 1 : 0);
    const badD = [...digits].map((c, i) => [c, i]).filter(([c]) => !isDigit(c));
    if (badD.length) {
      const fixes = badD.map(([c]) => DIGIT_LOOKALIKES[c] && `"${c}" → "${DIGIT_LOOKALIKES[c]}"`).filter(Boolean);
      errors.push(
        err(
          `The last 4 characters of an LLPIN must be digits, but ${joinList(badD.map(([c, i]) => `character ${offset + i + 1} is ${describeChar(c)}`))}.` +
            (fixes.length ? ` Did you mean ${[...new Set(fixes)].join(', ')}?` : '')
        )
      );
    }
  }

  if (errors.length) return { normalized: value, kind: 'llpin', errors };

  const normalized = `${letters}-${digits}`;
  if (!hyphens) notes.push(note(`Added the hyphen. LLPINs are written ${normalized}.`));

  return {
    normalized,
    kind: 'llpin',
    errors,
    notes,
    fields: [
      field('entity', 'Entity type', 'LLP', 'ok', 'Limited liability partnership'),
      field('listing', 'Listing status', 'Not applicable', 'na', 'LLPs are not listed'),
      field('state', 'State', 'Not in the LLPIN', 'absent', 'Check MCA records'),
      field('year', 'Year of incorporation', 'Not in the LLPIN', 'absent', 'Check MCA records'),
      field('companyType', 'Company type', 'Not applicable', 'na', 'Applies to companies only'),
      field('industry', 'Industry code', 'Not in the LLPIN', 'absent', null),
      field('registration', 'Registration number', normalized, 'ok', 'Issued in one running series'),
    ],
  };
}

// ---------------------------------------------------------------------------
// Batch processing
// ---------------------------------------------------------------------------

/**
 * Incremental batch checker so the UI can process very long lists in chunks.
 * Duplicates (same identifier after clean-up) are merged into one entry that
 * remembers every line it appeared on.
 */
export function createBatch(options = {}) {
  const byKey = new Map();
  const entries = [];
  let totalLines = 0;
  let blankLines = 0;

  return {
    add(rawLine, lineNumber) {
      totalLines++;
      if (!String(rawLine ?? '').trim()) {
        blankLines++;
        return;
      }
      const result = checkIdentifier(rawLine, options);
      const key = result.normalized || result.input;
      const existing = byKey.get(key);
      if (existing) {
        existing.lines.push(lineNumber);
        return;
      }
      const entry = { id: entries.length, result, lines: [lineNumber] };
      byKey.set(key, entry);
      entries.push(entry);
    },
    get entries() {
      return entries;
    },
    summary() {
      return summarize(entries, totalLines, blankLines);
    },
  };
}

/** Check a whole block of text (one identifier per line). */
export function checkText(text, options = {}) {
  const batch = createBatch(options);
  splitLines(text).forEach((line, i) => batch.add(line, i + 1));
  return { entries: batch.entries, summary: batch.summary() };
}

export function splitLines(text) {
  return String(text ?? '').split(/\r\n|\r|\n/);
}

function summarize(entries, totalLines, blankLines) {
  const s = {
    totalLines,
    blankLines,
    checked: totalLines - blankLines,
    unique: entries.length,
    duplicates: 0,
    valid: 0,
    warning: 0,
    invalid: 0,
    cin: 0,
    llpin: 0,
  };
  for (const e of entries) {
    s.duplicates += e.lines.length - 1;
    s[e.result.status]++;
    if (e.result.kind === 'cin') s.cin++;
    if (e.result.kind === 'llpin') s.llpin++;
  }
  return s;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function field(key, label, value, state, detail = null) {
  return { key, label, value, state, detail };
}

function describeChar(c) {
  if (c === ' ') return 'a space';
  if (isDigit(c)) return `the digit "${c}"`;
  if (isLetter(c)) return `the letter "${c}"`;
  return `"${c}"`;
}

function describeChars(chars) {
  return [...new Set(chars)].map((c) => (c === ' ' ? 'a space' : `"${c}"`)).join(', ');
}

function joinList(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
