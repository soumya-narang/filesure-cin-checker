# FileSure CIN & LLPIN checker

A web page that checks Indian company CINs and LLP LLPINs in bulk. You paste one identifier per line. For each one, the page decodes listing status, state, year of incorporation and company type, and explains exactly what is wrong when something is.

**This is a format check.** It confirms that an identifier is built the way the Ministry of Corporate Affairs (MCA) builds them. It does **not** confirm that a company or LLP is registered, active, or still uses that number. The page says this up front, and every result is labelled "Official record: not checked by this tool", with a link to MCA master data. (MCA requires a free login to view master data.)

The format rules, their sources and the open questions are documented in [`docs/cin-research.md`](docs/cin-research.md).

## Run it locally

You need Node.js 18 or later. There are no dependencies to install.

```bash
npm start            # serves the page at http://localhost:8080
```

The page is plain HTML, CSS and JavaScript modules, so any static file server works (for example `python -m http.server 8080`). It has to be served rather than opened as a file, because browsers don't load JavaScript modules from `file://` URLs.

## Tests

```bash
npm test             # unit tests for the validator and CSV export (Node's built-in test runner)
npm start            # in one terminal…
npm run test:browser # …then end-to-end checks in headless Chrome, with screenshots
```

`test:browser` drives the real page in headless Chrome or Edge through the DevTools protocol, with no extra packages. It runs every scenario at four sizes: laptop 1366px, small laptop 1024px, tablet 768px and phone 390px. It saves screenshots to `screenshots/` (or to the folder you pass as an argument). Set `CHROME_PATH` if your browser is in an unusual place.

## Project layout

```
index.html              page structure and copy
styles.css              all styling (responsive; one colour per CIN segment)
src/codes.js            state codes and company type codes, with notes
src/validator.js        format checks: pure functions, no page or network code
src/export.js           CSV export (pure)
src/app.js              page behaviour: input, chunked checking, filters, rendering
scripts/serve.mjs       tiny local static server
scripts/browser-check.mjs  end-to-end browser test
tests/                  unit tests
docs/cin-research.md    research note on CIN / LLPIN formats, with sources
```

Format checks (`validator.js`, `codes.js`) are kept separate from presentation (`app.js`). Nothing in the validator can mark an identifier as registered or active.

## How it behaves

| Situation | Behaviour |
|---|---|
| Empty input | The results area explains what a CIN and an LLPIN look like and offers a mixed example. If you press Check with nothing entered, a message asks for at least one identifier. |
| Valid identifier | Shows the identifier with its segments colour-coded, plus the decoded fields: entity type, listing status, state, year, company type, industry code and registration number. |
| Invalid identifier | Gives the exact problem and character positions (e.g. *"Registration number (characters 16–21) should be digits, but character 16 is the letter "O"…"*), highlights the bad characters, and offers a one-click correction when the fix is obvious. |
| Valid but unusual | Marked "Valid format, review", e.g. listed (`L`) with a private-type code, an OPC dated before 2014, or a year before 1850. MCA's own records contain some of these, so they are warnings, not errors. |
| LLPIN | Entity type is LLP. Listing status and company type show "Not applicable"; state, year and industry show "Not in the LLPIN". |
| On a phone | Both input boxes use 16px text, so iPhones don't zoom in when you tap them. Buttons, filters and links are at least 44px tall on touch screens (24px minimum elsewhere). After checking, the page scrolls to the results. |
| Mixed list | CINs, LLPINs and anything else are checked together. The summary gives counts, and you can filter by All / Valid / To review / Invalid or search the results. |
| Duplicates | Compared after clean-up, so `aab4321` and `AAB-4321` count as the same. Each identifier is checked once and shown with every line it appears on (e.g. "Line 3 ×2, also line 4"). |
| Whitespace / blank lines | Blank lines are ignored and counted in the summary. Surrounding spaces, spaces inside an identifier, quotes and trailing commas from spreadsheets, and invisible characters are removed, with a note when that changes what you typed. |
| Long lists | Lists are checked in short time slices with a progress bar, so the page never freezes noticeably. Results are shown 100 at a time (50 on phones). On a laptop, 20,000 lines take about half a second. On a CPU slowed 4× to imitate a mid-range phone, a real Ctrl+V paste of 50,000 lines is checked in about 4 seconds, and the longest freeze is about 0.2 seconds. Up to 50,000 lines are checked; any beyond that are skipped, and the summary says so. |
| Lines copied from spreadsheets or documents | `L17110MH1973PLC019786⇥Reliance Industries`, `CIN: …`, `1. AAB-4321` and `… (Reliance)` work. The identifier is picked out, and a note says what was ignored. If a line holds two identifiers, you're asked to put one per line. |
| Other identifiers | A PAN, GSTIN or DIN gets a specific message saying what it looks like. |
| Editing | "Line N" selects that line in the input so you can fix it. If you edit the list after checking, a banner offers to check again. "Clear" resets everything. |
| Export | "Download CSV" exports the results currently shown, with every decoded field. Cells are protected against spreadsheet formula injection. |

Nothing you paste leaves the browser. The only external request is for web fonts.

## Assumptions and choices

These follow the recommendations in the research note:

- **Unusual combinations are warnings, not errors.** Examples are `L` with a private-type code, and an OPC dated before 2014. MCA's own data contains some of these.
- **State codes:** `PN` (ROC Pune) and `TZ` (ROC Coimbatore) are accepted, because they appear in MCA-issued CINs. `SK` and `LD` are accepted with a note saying they are unconfirmed. Common wrong guesses (`CG`, `OD`, `UK`, `TS`, `LA`, …) get a hint pointing to the code MCA actually uses.
- **The state field is labelled "registered office"**, not "state of incorporation". MCA re-issues a CIN when a company moves state.
- **Listing status carries "When this CIN was issued"** for the same reason.
- **The industry code is checked only for being 5 digits.** It is not looked up in a NIC table, because real MCA CINs contain codes such as `99999` and `00222`.
- **The year must not be later than the current year.** `9999` really does appear in MCA data, and it is flagged as invalid.
- **LLPINs without the hyphen, or in lowercase, are accepted** and normalised to `AAB-4321`, with a note.
- **Foreign LLP numbers (FLLPINs) are not validated.** No official format was found.
- **A whole-CIN correction is suggested only when every wrong character has an obvious look-alike** (O→0, I→1, …) and the corrected CIN passes every check.
- **Input is capped at 50,000 lines** to keep the browser responsive.
