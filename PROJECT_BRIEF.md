# FileSure — CIN & LLPIN Checker

## Project brief

Build a polished, responsive web page for **FileSure (filesure.in)** that allows users to validate and decode Indian company CINs and LLPINs in bulk.

The intended audience includes chartered accountants, lawyers, business owners, and anyone who needs to interpret Indian corporate identification numbers.

## What the application should do

Users should be able to paste multiple identifiers into a text area, with **one CIN or LLPIN per line**, and receive a clear result for each entry.

For every identifier, display:

- **Validity:** valid or invalid. For invalid entries, explain exactly what is wrong.
- **Entity type:** company or LLP.
- **Listing status:** listed or unlisted (where applicable).
- **State:** the state or union territory code decoded from the identifier.
- **Year of incorporation:** the incorporation year encoded in the identifier.
- **Company type:** for example, public, private, one-person company, government company, or another applicable category.

For LLPs, show the fields that can be reliably determined from the LLPIN format and clearly mark company-only fields as not applicable.

## Identifier formats and research

Research the official CIN and LLPIN structures before implementing the checker. Use reliable sources, preferably official Ministry of Corporate Affairs (MCA) material.

### CIN

A Corporate Identity Number (CIN) is a 21-character identifier. Example:

```text
L17110MH1973PLC019786
```

The checker should decode the relevant parts of the CIN, including:

- Listing status indicator.
- Industry / economic activity code.
- State code.
- Year of incorporation.
- Company classification code.
- Registration number.

Validate the expected length, character positions, allowed character types, and recognised code values. Do not label an identifier valid merely because it has 21 characters and matches a loose pattern.

### LLPIN

An LLP Identification Number (LLPIN) identifies a Limited Liability Partnership. Example supplied in the brief:

```text
AAA-1234
```

Research and verify the actual LLPIN structure and validation rules before implementation. Do not assume the example alone defines the complete official format. Explain which fields can and cannot be decoded from an LLPIN.

## User experience and design expectations

Design the page as if it were going live on **filesure.in tomorrow**. The visual quality matters as much as the code.

The experience should be:

- Clear and pleasant for a first-time visitor, without requiring instructions.
- Professional and trustworthy for CAs, lawyers, and business owners.
- Carefully laid out, with strong typography, considered spacing, and a restrained colour palette.
- Fully responsive on both mobile phones and desktop/laptop screens.

Consider and implement the following states:

1. **Empty state:** make it obvious what the user should enter, with a helpful example.
2. **Valid input:** show decoded fields in a scannable format.
3. **Invalid input:** identify the exact issue, rather than displaying only a generic error.
4. **Mixed input:** handle valid and invalid identifiers together.
5. **Long input:** remain usable and performant with a large list of identifiers.
6. **Duplicate input:** decide how duplicates should be handled and communicate that behaviour.
7. **Whitespace / blank lines:** ignore blank lines and sensibly trim surrounding whitespace.

Make the primary action obvious. Provide useful feedback while processing and a clear way to reset or edit the input.

## Technical expectations

- Build a working web page, not just a static mock-up.
- Implement the CIN and LLPIN parsing and validation logic.
- Keep parsing logic separate from presentation where practical.
- Handle malformed, incomplete, incorrectly sized, and unsupported identifiers safely.
- Avoid claiming that a format-only check proves a company or LLP is currently active or officially registered. Make the scope of validation clear.
- Use accessible labels, readable contrast, keyboard-friendly controls, and responsive layouts.
- Include sensible error handling and test the checker with normal and tricky inputs.

## Deployment

Publish the completed page on a free hosting platform, such as:

- GitHub Pages
- Vercel
- Netlify

The live page must be publicly accessible and must open without requiring visitors to sign in.

## What to submit

### 1. Live website

Provide the public URL of the deployed CIN / LLPIN checker. Verify that it opens for anyone without signing in.

### 2. Public GitHub repository

Provide a public GitHub repository link containing all project source code and relevant project files.

### 3. Full AI chat history

Provide the complete, unedited AI conversations used during the task.

- For ChatGPT or Claude.ai, share links to the conversations.
- Also save each conversation as a file inside a folder named `ai-chats` in the repository.
- A chat-export browser extension may be used to export the conversation as Markdown or PDF.
- Alternatively, open the chat and use **Ctrl+P** (Windows) or **Cmd+P** (Mac), then choose **Save as PDF**.
- Check that the exported file includes your own messages in full.
- Do not ask an AI assistant to recreate or rewrite the conversation. The submitted chat must be the original conversation.
- For Claude Code, Cursor, or another editor, export the relevant chat history into the same `ai-chats` folder.

**Important:** AI chat history is mandatory. A share link alone may not be accessible to reviewers, so include the exported files in the repository as well.

### 4. Demonstration video

Submit a video of **10 minutes or less** that includes your screen, face, and voice.

In the video:

1. Demonstrate the page working with sample CINs and LLPINs.
2. Explain one design decision you are particularly proud of.
3. Walk through the code and explain how the important parts work.
4. Show at least one instance where an AI tool made a mistake and explain how you identified and corrected it.

## Evaluation criteria

The project will be reviewed for:

### Functionality

- Does the checker work correctly?
- Does it handle tricky, malformed, and unexpected identifiers?
- Are invalid inputs explained accurately?

### Design and usability

- Is the interface visually polished?
- Can a first-time visitor understand how to use it immediately?
- Are layout, typography, spacing, and colour handled thoughtfully?
- Does it work well on both phones and laptops?
- Are empty, invalid, mixed, and very long input states handled well?

### Understanding and ownership

- Can you explain the code and the decisions behind it?
- Do you understand the CIN and LLPIN formats you implemented?
- Can you identify and discuss an AI-generated mistake and how you caught it?

## Final submission checklist

- [ ] CIN format researched and implemented.
- [ ] LLPIN format researched and implemented.
- [ ] Valid and invalid cases tested, including tricky inputs.
- [ ] Exact validation errors shown.
- [ ] Company / LLP classification displayed correctly.
- [ ] Listing status, state, incorporation year, and company type decoded where applicable.
- [ ] Empty, mixed, duplicate, whitespace, and long-input states tested.
- [ ] Responsive design checked on mobile and desktop.
- [ ] Public deployment completed and tested without sign-in.
- [ ] All source code pushed to a public GitHub repository.
- [ ] Original, unedited AI chats exported into the repository's `ai-chats/` folder.
- [ ] AI chat share links included in the submission.
- [ ] Demonstration video (10 minutes or less) recorded with screen, face, and voice.
- [ ] Video includes a working demo, a design decision, a code walkthrough, and an AI mistake you caught.

---

**Deliverables:** public live link + public GitHub repository + original AI chat exports and share links + demonstration video.
