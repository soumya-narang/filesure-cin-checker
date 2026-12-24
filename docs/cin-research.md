# CIN & LLPIN research note

*Prepared 24 December 2026 as groundwork for the FileSure CIN / LLPIN checker. No code has been written yet.*

This note sets out what the official record says about the structure of Indian Corporate Identity Numbers (CINs) and LLP Identification Numbers (LLPINs). It also covers what real MCA data shows in practice, and which details the format cannot tell us. Every claim is tagged with how well it is supported:

- **[Official]**: stated in a Government of India document I read directly.
- **[Official data]**: observed in an MCA-published dataset I read directly. It shows what MCA actually issues, not a written rule.
- **[Secondary]**: from non-government sites (aggregators, blogs, consultancies). Treat with caution.
- **[Unverified]**: I could not confirm it. It is listed so we don't build on it by accident.

> **Important limitation.** `mca.gov.in` (and `pib.gov.in`) return **HTTP 403 Forbidden** to automated requests, including MCA's FAQs, instruction kits and master-data pages. I could not read any MCA page directly. The official material below comes from other Government of India publishers (MoSPI, NSWS) and from an archived copy of an MCA PDF. A human should open the MCA pages listed in [§7](#7-sources) in a browser to confirm, especially the LLPIN and OPC points.
>
> **Update (24 Dec 2026, checked in a real browser):** the LLPIN format is now confirmed by an MCA document (see §2.2). MCA master data requires a login (§3). The MCA OPC FAQ page no longer exists (it redirects to MCA's home page). The CIN state-code and OPC questions in §5 are still open.

---

## 1. CIN: structure

A CIN is a **21-character alphanumeric code** issued by the Ministry of Corporate Affairs (MCA) to companies registered under the Companies Act. **[Official]** (MoSPI ASI instruction manuals 2016-17 and 2023-24; NSWS user guide)

MoSPI's Annual Survey of Industries manual gives this structure. The 2023-24 table is quoted closely below. **[Official]**

| Positions | Length | Segment | Allowed chars | Official description |
|---|---|---|---|---|
| 1 | 1 | **Listing status** | `L` or `U` | "If Company is Listed it will start with 'L' and if Company is not Listed it will start with 'U'" |
| 2–6 | 5 | **Industry code** | digits | "Industry code … Based on NIC-2004" (National Industrial Classification) |
| 7–8 | 2 | **State code** | letters | "State code … i.e. MH for Maharashtra" |
| 9–12 | 4 | **Year of incorporation** | digits | "for Company formed in Calendar Year 2011 the same will be 2011" |
| 13–15 | 3 | **Ownership code** | letters | "PLC for Public Limited Company, PTC for Private Limited Company etc." |
| 16–21 | 6 | **ROC registration number** | digits | "ROC reg. i.e. 090868 for ROC- Mumbai" |

Worked example (from the brief): `L17110MH1973PLC019786`

| `L` | `17110` | `MH` | `1973` | `PLC` | `019786` |
|---|---|---|---|---|---|
| Listed | Industry code 17110 | Maharashtra | Incorporated 1973 | Public limited, Indian non-government | ROC registration no. 019786 |

**Regular expression for the strict shape:** `^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$`. Matching it is necessary but **not sufficient**. The state and ownership segments must also be checked against known code lists (see below).

**No check digit.** No source I found, official or secondary, describes a checksum in the CIN. A typo in the industry code or registration number therefore **cannot be detected from the format alone**. **[Unverified that none exists; no source mentions one]**

### 1.1 Segment 1: listing status (`L` / `U`)

- `L` = listed, `U` = unlisted. **[Official]**
- The letter shows the listing status **when the CIN was last issued**. MoSPI reports that a change in listing status is one of the reasons a CIN gets re-issued (9.12% of CIN changes in their analysis). **[Official]** The code is therefore only as current as the CIN the user has. A CIN that has since been replaced still shows the old status.
- MCA's own data contains combinations that look contradictory, e.g. `L` with `PTC` (private company): 6 cases in the MCA list I analysed, such as `L01403HR2006PTC036346`. **[Official data]** The checker should **warn, not reject**, on such combinations.

### 1.2 Segment 2: industry code (5 digits)

- MoSPI says it is "based on NIC-2004". **[Official]** An MCA instruction kit (seen only as a search snippet, since the page itself was blocked) refers to the company's "primary NIC code (used as CIN identifier)". **[Official, snippet only]**
- In practice the field is messy. In the MCA list I analysed (81,562 CINs):
  - 1,853 distinct codes appear.
  - 858 CINs use `99999` and 626 begin with `00` (e.g. `00003`, `00222`). These are not normal NIC activity classes. **[Official data]**
  - The example CIN's `17110` matches NIC-2004 ("spinning of cotton"). Some newer CINs appear to use NIC-2008-style codes (e.g. `74900`). **[Unverified which NIC edition applies to which period]**
- MoSPI also warns that the code reflects the activity **at registration** and is rarely updated when a business changes. In their analysis, only about a third of CIN changes were for activity. **[Official]**

**Implication:** validate that it is **5 digits**. We can show a description when the code matches a NIC table, but **do not mark a CIN invalid just because the code is not in NIC-2004/2008**. Real MCA-issued CINs would fail that test.

### 1.3 Segment 3: state code (2 letters)

No official complete table was accessible (MoSPI gives only "MH for Maharashtra"). The codes below were **observed in an MCA-published list** of 81,562 CINs (PDF created July 2011, archived by the Wayback Machine). **[Official data]**

| Code | State / UT | Count in MCA list | Notes |
|---|---|---|---|
| AN | Andaman & Nicobar Islands | 12 | |
| AP | Andhra Pradesh | 7,543 | Pre-2014 list, so includes present-day Telangana |
| AR | Arunachal Pradesh | 26 | |
| AS | Assam | 374 | |
| BR | Bihar | 1,635 | |
| CH | Chandigarh | 555 | |
| CT | Chhattisgarh | 438 | Note: `CT`, not `CG` |
| DD | Daman & Diu | 7 | Merged with DN into one UT in 2020; old codes still exist |
| DL | Delhi | 16,906 | |
| DN | Dadra & Nagar Haveli | 29 | |
| GA | Goa | 708 | |
| GJ | Gujarat | 3,797 | |
| HP | Himachal Pradesh | 241 | |
| HR | Haryana | 918 | |
| JH | Jharkhand | 572 | |
| JK | Jammu & Kashmir | 207 | |
| KA | Karnataka | 4,621 | |
| KL | Kerala | 1,950 | |
| MH | Maharashtra | 16,373 | |
| ML | Meghalaya | 46 | |
| MN | Manipur | 6 | |
| MP | Madhya Pradesh | 1,427 | |
| MZ | Mizoram | 16 | |
| NL | Nagaland | 13 | |
| OR | Odisha | 914 | Note: `OR` (old "Orissa"), not `OD` |
| PB | Punjab | 1,076 | |
| **PN** | **Maharashtra (ROC Pune), inferred** | 2,231 | Not a state code. Company names include Pune/Poona/Sangli. **[Inference]** |
| PY | Puducherry | 165 | |
| RJ | Rajasthan | 2,097 | |
| TN | Tamil Nadu | 5,883 | |
| TR | Tripura | 26 | |
| **TZ** | **Tamil Nadu (ROC Coimbatore), inferred** | 1,401 | Not a state code. Company names include Coimbatore/Kovai/Salem. **[Inference]** |
| UP | Uttar Pradesh | 2,354 | |
| UR | Uttarakhand | 229 | Note: `UR`, not `UK`/`UT` |
| WB | West Bengal | 6,766 | |

Codes **not present** in that 2011 list, with what I could find:

| Code | State / UT | Evidence | Status |
|---|---|---|---|
| TG | Telangana | Many state-government CINs, e.g. `U40109TG2000SGC034116` (TGSPDCL, as printed in its annual report per search snippet; I could not open the PDF), `U74999TG2014SGC096436` | **[Secondary]**, strongly consistent |
| LH | Ladakh | e.g. `U52100LH2020PTC011254` on directory sites | **[Secondary]**. `LA` is *not* supported by anything I found |
| SK | Sikkim | No example found; Sikkim-named companies I found are registered in Delhi (`DL`) | **[Unverified]** |
| LD | Lakshadweep | No example found (Kerala ROC covers it) | **[Unverified]** |

**Key finding: the state code shows the company's current state / ROC, not where it was incorporated.** The MCA list has `UR` CINs with years like 1986 (`L24111UR1986PLC015895`), `CT` with 1989, and `JH` with 1993. Uttarakhand, Chhattisgarh and Jharkhand did not exist until November 2000. Likewise `U40109TG2000SGC034116` carries Telangana's code with a year before Telangana existed (2014). MoSPI confirms that a change of state is the **most common** reason a CIN is re-issued (36.66% of changes). **[Official + Official data]** The UI should call this field "State (registered office, per this CIN)", not "state of incorporation".

**Implication:** keep an explicit allow-list. Treat `PN` and `TZ` as recognised codes (they are in MCA-issued CINs) with a note. Give `TG` and `LH` a "less certain" note in our own documentation. Decide as a team how to treat `SK`/`LD`. My recommendation is to accept them as "recognised but unconfirmed", since rejecting a real CIN is worse than missing a typo.

### 1.4 Segment 4: year of incorporation (4 digits)

- The calendar year of incorporation. **[Official]**
- MCA data contains junk: `U99999AP9999PLC048204` (year **9999**) appears in the official list. The oldest other year I saw was 1892 (`L17110MH1892PLC000089`). **[Official data]**
- Some companies are older than modern company law, e.g. the 1906 and 1909 CINs in the list. A low floor like 1850 seems safe. **[Inference]**

**Implication:** must be 4 digits. Mark **invalid** if later than the current year. Warn (don't reject) on years before roughly 1850. Remember the year is the incorporation year of the *company*. When a CIN is re-issued for a state or type change, the year appears to stay the same (see the pre-2000 `UR` examples). **[Inference from data]**

### 1.5 Segment 5: ownership / company classification code (3 letters)

The official list from the MoSPI ASI manuals (identical in the 2016-17 and 2023-24 editions). **[Official]**

| Code | Official meaning (MoSPI wording) | Count in MCA 2011 list |
|---|---|---|
| GOI | Union Government company | 19 |
| SGC | State Government company | 210 |
| PLC | Public limited Indian Non-government Company | 5,970 |
| PTC | Private limited Indian Non-government Company | 74,766 |
| FLC | Public limited foreign company incorporated in India | 8 |
| FTC | Private limited foreign company incorporated in India | 195 |
| ULL | Unlimited liabilities Public | 9 |
| ULT | Unlimited liabilities Private | 39 |
| GAP | Guarantee & Association Public | 42 |
| GAT | Guarantee & Association Private | 28 |
| NPL | "Section 25 company" (not-for-profit; Section 8 under the Companies Act 2013) | 276 |
| **OPC** | **One Person Company**: *not in the MoSPI list* | 0 (list predates OPCs) |

Notes:

- **FLC is not "Financial Lease Company".** Several secondary sites say it is. The official MoSPI list says "Public limited foreign company incorporated in India" (i.e. Indian-incorporated subsidiaries of foreign companies). **[Official contradicts Secondary]**
- **OPC**: the official NSWS user guide (Government of India's National Single Window System) shows `OPC` inside a CIN example, `L21091KA2019OPC141331`, and says CINs are assigned to "One Person Company" among others. **[Official]** One Person Companies were created by the Companies Act 2013, so an `OPC` CIN with a year before 2014 should be suspicious. **[Inference from law; MCA's old OPC FAQ page now redirects to the MCA home page]** Oddly, the NSWS example pairs `L` (listed) with `OPC`, which is implausible for a one-person company. Treat it as illustrative only.
- **Mapping to the brief's "company type"** (public / private / OPC / government / other):
  - Public: PLC, FLC, ULL, GAP
  - Private: PTC, FTC, ULT, GAT
  - One Person Company: OPC
  - Government: GOI (Union), SGC (State)
  - Not-for-profit: NPL
  - Secondary dimensions: foreign subsidiary (FLC/FTC), unlimited liability (ULL/ULT), limited by guarantee / association (GAP/GAT).
- **Government companies' public/private status is not in the code.** GOI/SGC don't say whether the company is public or private. **[Official: the list gives no such split]**
- **The code is only as current as the CIN.** MoSPI found that "type of company" changes account for 19.55% of CIN changes. In one secondary example, Sikkim Urja Ltd's CIN reportedly moved from `…SGC133875` to `…PLC133875`. **[Official + Secondary]**
- **Producer companies, Nidhi companies and small companies have no code of their own** in the official list, so we cannot detect them from the CIN. A Ladakh producer company I found uses `PTC`. **[Secondary / Unverified]**
- Any code not in the table above → **invalid** ("unrecognised company classification code").

### 1.6 Segment 6: ROC registration number (6 digits)

- The company's registration number with its Registrar of Companies. **[Official]**
- Range seen in MCA data: `000001` to `758630`. None were `000000`. **[Official data]**
- It is a sequence per ROC, not a global one, so two companies in different ROCs could in principle share the same 6 digits. **[Inference; not confirmed]**
- **Implication:** must be 6 digits. Warn (or reject; team decision) on `000000`.

### 1.7 Data-quality quirks seen in official MCA data

These are useful for tests and for wording error messages:

- `U63040GA2006PTCOO4531`: the letter **O** used instead of the digit **0** in the registration number. **[Official data]**
- `U0231TTZ2005PTC012332`: a letter misplaced into the industry code. **[Official data]**
- Year `9999`, `L`+`PTC`, `L`+`NPL`, `L`+`FTC` combinations (see above). **[Official data]**

These argue for **specific, position-level error messages**, e.g. "Character 19 should be a digit but is the letter O. Did you mean 0?"

---

## 2. LLPIN: structure

### 2.1 What the law says

- The LLP Rules, 2009, Rule 14(2): "Every LLP so registered shall be assigned a LLP identification number (LLPIN) **in one consecutive series**." Rule 3(2): every LLP must quote its LLPIN on forms. **[Official]** (read via the Indian Kanoon mirror of the Rules)
- **The Rules do not set out the character format.** **[Official: absence noted]**

### 2.2 Observed format

- Three uppercase letters, a hyphen, four digits: `AAA-1234`. Pattern: `^[A-Z]{3}-[0-9]{4}$`.
- Official example: **`AAB-4321`** in the NSWS user guide. **[Official]**
- **MCA's own notice confirms the format.** The Office of the Registrar of Companies, Mumbai, notice No. ROC(M)/LLP-24/Web Publication/Strike Off/871/2023-2024 dated 16.07.2024 (21 pages, served from mca.gov.in) lists LLPINs in an "LLP-IN" column, e.g. `AAF-7013`, `AAN-5151`, `AAB-6384`. These are 3 letters, a hyphen and 4 digits, written with the hyphen. **[Official]** (read in a browser on 24 Dec 2026; I sampled the first rows, not every page)
- Other examples: `AAA-0031`, `AAA-2260` (ROC Kerala notice, via a secondary reproduction). **[Secondary]**
- Recent LLPINs on directory sites show the series moving forward over time: `ACA-4376` (Mar 2023), `ACB-0259` (May 2023), `ACU-0562` (Jan 2026), `ADB-0402`/`ADB-6528` (Aug 2026). **[Secondary]** That ordering fits the "one consecutive series" rule.
- **The hyphen.** Every official and secondary example has the hyphen. Whether MCA treats `AAB4321` as the same number is **[Unverified]**. Recommendation: accept missing hyphens and lowercase letters, normalise to `AAB-4321`, and tell the user we did so.
- **FLLPIN (Foreign LLP Identification Number).** MCA LLP form instruction kits use the term (seen as search snippets). I found **no official example or format**. **[Unverified]** Recommendation: don't claim to validate FLLPINs. If an input looks like one, say it is out of scope rather than calling it invalid.

### 2.3 What an LLPIN tells you

| Field | From the LLPIN? | Why |
|---|---|---|
| Entity type = LLP | **Yes**, from the format | Only LLPs get this shape of number |
| Rough registration order | **Loosely**: a later series means a later registration | Rule 14(2) "consecutive series". The mapping from series to dates is **not published**, so don't show a year |
| Year of incorporation | **No** | Not encoded |
| State / ROC | **No** | Not encoded |
| Listing status | **Not applicable** | LLPs are not listed companies |
| Industry | **No** | Not encoded |
| Company type | **Not applicable** | LLPs aren't companies |

For the brief: an LLP result shows *Entity type: LLP* and *Validity*. Listing status, company type, industry code and registration-number fields are marked "Not applicable (LLP)". State and year are marked "Not encoded in LLPIN: check MCA records". These are two different reasons, so the UI should word them differently.

---

## 3. What needs official records, not the format

A format check can say only "this is shaped like a CIN/LLPIN MCA could issue". **It cannot tell you:**

1. **Whether the number was ever issued.** There is no check digit, so a well-formed but invented CIN passes.
2. **Whether the entity exists today**, or is Active, Struck Off, Under Liquidation, Dormant, Amalgamated, etc.
3. **Whether the CIN is still current.** CINs are re-issued when listing status, activity, state or company type changes. **[Official, MoSPI]** An old CIN stays well-formed forever.
4. **The company's real current listing status, state, or type**, for the same reason.
5. **What the company actually does now.** The NIC code reflects the activity at registration and is rarely updated. **[Official, MoSPI]**
6. **The exact incorporation date.** The CIN has only the year.
7. **The company's name, registered office, ROC, directors, capital, filings.**
8. **Sub-categories** such as producer company, Nidhi, small company, or Section 8 licence status beyond `NPL`.
9. **For LLPs: everything except "this is an LLP-shaped number"**, including the incorporation date, state/ROC and status.
10. **Whether an `L` company is actually listed on an exchange.** That needs stock-exchange records.

The authoritative check is MCA's *View Company / LLP Master Data* service on mca.gov.in. **It requires signing in:** opening the master-data page redirects to MCA's FO login page. **[Official, checked in a browser on 24 Dec 2026]** MCA's "Find LLPIN" page needs no login, but it only searches by company or LLP name and requires a captcha, so it cannot verify a number the user already has. The checker's copy should say something like: *"Format check only. Confirms the number is correctly structured, not that the company or LLP exists or is active. Verify on the MCA portal."*

---

## 4. Recommended validation rules (for review before coding)

| Check | Result if it fails |
|---|---|
| Trim whitespace, uppercase; ignore blank lines | (normalisation) |
| Length 21 (CIN) / pattern `AAA-1234` with optional hyphen (LLPIN) | Invalid: say the actual length or shape |
| Position-by-position character type (letter vs digit) | Invalid: name the position and character; suggest O↔0 / I↔1 fixes |
| Pos 1 ∈ {L, U} | Invalid |
| Pos 7–8 in the state allow-list (§1.3) | Invalid ("unrecognised state code") |
| Pos 9–12 ≤ current year | Invalid ("year is in the future") |
| Pos 9–12 < ~1850 | Warning |
| Pos 13–15 in the ownership list (§1.5) | Invalid ("unrecognised classification code") |
| `OPC` with year < 2014 | Warning |
| `L` with a private-type code (PTC/FTC/ULT/GAT/OPC) | Warning (MCA data contains such CINs) |
| Industry code not found in NIC table | **No error**: show "description unavailable" |
| Registration number `000000` | Warning |
| Input looks like DIN/PAN/GSTIN/FLLPIN | Invalid / out of scope, with a hint about what it might be |

---

## 5. Things I could not verify

- Anything on **mca.gov.in** directly (403 to automated requests). In particular: an MCA-authored CIN segment table, MCA's own state-code list, MCA's OPC FAQ, LLP form kits.
- An **official complete state-code table**. Mine is derived from MCA data plus secondary examples. `SK`, `LD` are unconfirmed; `TG`, `LH` are secondary-only.
- Whether **`PN` and `TZ`** are still issued today, or only in older CINs.
- **Which NIC edition** (1987 / 2004 / 2008) newer CINs use. MoSPI's 2023-24 manual still says NIC-2004.
- The **`OPC` code's** place in an official code list (seen only in the NSWS example).
- **FLLPIN** format.
- Whether MCA's systems accept an LLPIN typed **without** the hyphen. MCA writes it with the hyphen; the checker accepts both and normalises.
- Whether **any check digit** exists in either identifier (no source mentions one).

---

## 6. Suggested test inputs drawn from this research

| Input | Expected |
|---|---|
| `L17110MH1973PLC019786` | Valid: listed, MH, 1973, PLC |
| `U40109UR2001SGC025867` | Valid: unlisted, Uttarakhand, State Govt company |
| `L24111UR1986PLC015895` (`UR` with a pre-2000 year; from MCA data) | Valid: note that the state code shows the current state |
| `L21091KA2019OPC141331` | Valid shape (OPC), with a warning: listed + OPC |
| `U99999AP9999PLC048204` | Invalid: year 9999 is in the future (real MCA data!) |
| `U63040GA2006PTCOO4531` | Invalid: letter O at positions 16–17; suggest 0 |
| `l17110mh1973plc019786` (with spaces) | Valid after normalisation |
| `L17110XX1973PLC019786` | Invalid: unknown state code XX |
| `L17110MH1973ABC019786` | Invalid: unknown classification code ABC |
| `AAB-4321` / `aab4321` | Valid LLPIN (second one normalised) |
| `AB-12345`, `AAB-432` | Invalid LLPIN shape |

---

## 7. Sources

**Official (read directly)**

1. Ministry of Statistics & Programme Implementation (MoSPI), *Annual Survey of Industries 2023-24: Instruction Manual*, §3.3.3 (CIN structure and ownership codes). <https://www.mospi.gov.in/sites/default/files/publication_reports/ASI/Instruction-Manual-2023-24.pdf>
2. MoSPI, *ASI 2016-17: Instructions for filling Part I*, §9.3 (same table, earlier edition). <https://www.mospi.gov.in/sites/default/files/publication_reports/instruction_for_filling_part-I-II_ASI_Schd16-17.pdf>
3. MoSPI, *ASI Manual 2021-22* (same table). <https://mospi.gov.in/sites/default/files/publication_reports/ASI/ASI_Manual_2021-22.pdf>
4. MoSPI (Singh, Meera A. P., Mishra), *Classifying Non-Financial Private Corporate (NFPC) Sector: Issues and Efforts* (12.03.2021), Table 1 "Summary of Reasons for CIN Change". <https://mospi.gov.in/sites/default/files/publication_reports/Classifying%20Non-Financial%20Private%20Corporate%20%28NFPC%29Sector%20%E2%80%93%20Issues%20and%20Efforts%2012.03.2021.pdf>
5. National Single Window System (Govt. of India), *User Guide: Fill Common Registration Form* (CIN & LLPIN examples). <https://www.nsws.gov.in/s3fs/2022-05/Fill%20Common%20Registration%20Form.pdf>
6. The Limited Liability Partnership Rules, 2009, Rules 3(2) and 14(2), via the Indian Kanoon mirror. <https://indiankanoon.org/doc/7180886/>
7. PIB / Ministry of Corporate Affairs, *Corporate Identity Number* (4 Aug 2011): CIN mandatory for all companies (no structural detail). Archived: <http://web.archive.org/web/20250426012812/https://pib.gov.in/newsite/PrintRelease.aspx?relid=73930>

**Official data (MCA-published dataset, read via archive)**

8. MCA company list `CompanyListS_Z.pdf` (PDF created July 2011). <http://web.archive.org/web/20171031165704/http://www.mca.gov.in:80/LLP/dca/Defaulters_List/CompanyListS_Z.pdf>
9. MCA company list `CompanyListM_R.pdf`. <http://web.archive.org/web/20170329111409/http://www.mca.gov.in:80/LLP/dca/Defaulters_List/CompanyListM_R.pdf>

   (Sources 8 and 9 together give the 81,562 CINs used for the code tallies above.)

**Official but not readable by me (blocked: please check in a browser)**

10. MCA: Find LLPIN. <https://www.mca.gov.in/content/mca/global/en/mca/fo-llp-services/find-llpin.html>
11. MCA: Master Data Services. <https://www.mca.gov.in/content/mca/global/en/mca/master-data/MDS.html>
12. MCA: One Person Company FAQ. <https://www.mca.gov.in/mca/html/mcav2_en/home/helpandfaq/onepersoncompany/onepersoncompany.html>
13. MCA: Instruction Kit, LLP Form No. 8 (uses LLPIN / FLLPIN). <https://www.mca.gov.in/content/dam/mca-aem-forms/instructionkits/Instruction%20Kit_LLP%20Form%20No.%208.pdf>
14. MCA: ROC notice of LLP strike-off applications, 16.07.2024. <https://www.mca.gov.in/bin/dms/getdocument?mds=paVMD2P4ZlDVXV1dRJq9sw%3D%3D&type=open>

**Secondary (used only where flagged)**

15. TaxGuru: ROC Kerala & Lakshadweep LLP strike-off list (LLPINs `AAA-0031` etc.). <https://taxguru.in/corporate-law/roc-kerala-lakshwadeep-proposes-to-striking-off-of-names-of-27-llps-list-attached.html>
16. Telangana state-company CINs (`TG`): Tofler, e.g. <https://www.tofler.in/telangana-state-industrial-development-corporation-limited/company/U74999TG2014SGC096436>; TGSPDCL annual report (not opened). <https://www.tgsouthernpower.org/resources/PDF/AnnualReports/25th%20Annual%20Report%202024-25.pdf>
17. Ladakh `LH` example: InsiderBiz. <https://www.insiderbiz.in/company/SUMOOR-FED-DRY-FRUIT-PRODUCER-COMPANY-LIMITED>
18. Sikkim Urja SGC→PLC CIN change: TheCompanyCheck. <https://www.thecompanycheck.com/company/sikkim-urja-limited/U31200DL2005PLC133875>
19. Recent LLPIN series examples: FileSure <https://www.filesure.in/company/acecap-ventures-llp/ADB-0402>; Zauba <https://www.zaubacorp.com/ADB-GROUP-LLP-ACU-0562>; TheCompanyCheck <https://www.thecompanycheck.com/company/befinitive-education-llp/ACA-4376>
20. Secondary sites with the *incorrect* "FLC = Financial Lease Company" reading (for contrast): e.g. <https://corpbiz.io/cin-corporate-identification-number>
21. Wikipedia, *Corporate Identification Number* (names the six segments only; no codes). <https://en.wikipedia.org/wiki/Corporate_Identification_Number>
