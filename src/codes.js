// Code tables used by the CIN validator.
// Sources and confidence levels are documented in docs/cin-research.md.

/**
 * State / union territory codes seen in MCA-issued CINs.
 * `note` is shown to the user as an informational note (not an error).
 */
export const STATE_CODES = {
  AN: { name: 'Andaman and Nicobar Islands' },
  AP: { name: 'Andhra Pradesh' },
  AR: { name: 'Arunachal Pradesh' },
  AS: { name: 'Assam' },
  BR: { name: 'Bihar' },
  CH: { name: 'Chandigarh' },
  CT: { name: 'Chhattisgarh' },
  DD: { name: 'Daman and Diu' },
  DL: { name: 'Delhi' },
  DN: { name: 'Dadra and Nagar Haveli' },
  GA: { name: 'Goa' },
  GJ: { name: 'Gujarat' },
  HP: { name: 'Himachal Pradesh' },
  HR: { name: 'Haryana' },
  JH: { name: 'Jharkhand' },
  JK: { name: 'Jammu and Kashmir' },
  KA: { name: 'Karnataka' },
  KL: { name: 'Kerala' },
  LD: {
    name: 'Lakshadweep',
    note: 'LD is the expected code for Lakshadweep, but we have not confirmed it against an MCA-issued CIN.',
  },
  LH: { name: 'Ladakh' },
  MH: { name: 'Maharashtra' },
  ML: { name: 'Meghalaya' },
  MN: { name: 'Manipur' },
  MP: { name: 'Madhya Pradesh' },
  MZ: { name: 'Mizoram' },
  NL: { name: 'Nagaland' },
  OR: { name: 'Odisha' },
  PB: { name: 'Punjab' },
  PN: {
    name: 'Maharashtra (ROC Pune)',
    note: 'PN appears in MCA records for companies registered with the Registrar of Companies in Pune, Maharashtra.',
  },
  PY: { name: 'Puducherry' },
  RJ: { name: 'Rajasthan' },
  SK: {
    name: 'Sikkim',
    note: 'SK is the expected code for Sikkim, but we have not confirmed it against an MCA-issued CIN.',
  },
  TG: { name: 'Telangana' },
  TN: { name: 'Tamil Nadu' },
  TR: { name: 'Tripura' },
  TZ: {
    name: 'Tamil Nadu (ROC Coimbatore)',
    note: 'TZ appears in MCA records for companies registered with the Registrar of Companies in Coimbatore, Tamil Nadu.',
  },
  UP: { name: 'Uttar Pradesh' },
  UR: { name: 'Uttarakhand' },
  WB: { name: 'West Bengal' },
};

/** Common wrong guesses for state codes, mapped to the code MCA actually uses. */
export const STATE_CODE_HINTS = {
  CG: 'CT',
  OD: 'OR',
  UK: 'UR',
  UT: 'UR',
  UA: 'UR',
  TS: 'TG',
  LA: 'LH',
  PU: 'PY',
};

/**
 * Company classification ("ownership") codes, positions 13–15 of a CIN.
 * `type` is the broad category the brief asks for.
 */
export const CLASS_CODES = {
  PLC: { type: 'Public', label: 'Public limited company', detail: 'Indian, non-government' },
  PTC: { type: 'Private', label: 'Private limited company', detail: 'Indian, non-government' },
  OPC: { type: 'One person company', label: 'One person company', detail: 'Companies Act 2013' },
  GOI: { type: 'Government', label: 'Union government company', detail: 'Central government company' },
  SGC: { type: 'Government', label: 'State government company', detail: 'State government company' },
  FLC: {
    type: 'Public',
    label: 'Public limited company, foreign subsidiary',
    detail: 'Foreign company incorporated in India',
  },
  FTC: {
    type: 'Private',
    label: 'Private limited company, foreign subsidiary',
    detail: 'Foreign company incorporated in India',
  },
  ULL: { type: 'Public', label: 'Public unlimited company', detail: 'Unlimited liability' },
  ULT: { type: 'Private', label: 'Private unlimited company', detail: 'Unlimited liability' },
  GAP: { type: 'Public', label: 'Public company limited by guarantee', detail: 'Guarantee and association' },
  GAT: { type: 'Private', label: 'Private company limited by guarantee', detail: 'Guarantee and association' },
  NPL: {
    type: 'Not-for-profit',
    label: 'Not-for-profit company',
    detail: 'Section 8 of the Companies Act 2013 (Section 25 under the 1956 Act)',
  },
};

/** Codes for private-type companies; an "L" (listed) prefix with these is unusual. */
export const PRIVATE_CLASS_CODES = new Set(['PTC', 'FTC', 'ULT', 'GAT', 'OPC']);
