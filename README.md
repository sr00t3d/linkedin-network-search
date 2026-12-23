# LinkedIn Networking Search

Find the right people in your LinkedIn network without scrolling for an hour.

Type a niche — `devops, sre -junior` — and the extension scans your
connections (or people search), scores each headline against your niche,
and gives you an organized list you can actually work: status, notes,
a "today" queue, and CSV/JSON export.

**Free, no subscription, no password, 100% local, open source.**
Nothing leaves your browser. No account, no server, no tracking.

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/linkedin-networking-searc/blmbbckkbmapidbgapalcgkcmdiblbml) ·
[Project page](https://perciocastelo.com.br/projetos/en/linkedin-network-search.html) ·
[Privacy](https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html) ·
[Português](README-ptbr.md)

## How it works

1. Click the extension icon. It opens the panel on your connections page
   (**Network**) or on people search (**Market**), in a new tab if needed.
2. Type the niche. Comma separates alternatives (OR), `-term` excludes:
   `recruiter, talent acquisition -intern`.
3. Click **Search Network**. Results appear as the reading progresses,
   with live counters; the **Stop** button keeps whatever already
   showed up as a partial result. When it finishes or you stop, the
   list ranks by affinity (0–100%).
4. Work the list: cycle each contact's status
   (New → Contacted → Follow-up → Qualified), add notes, copy profile
   links, export CSV/JSON, or back up your statuses and notes to a file.

## What it does not do

Honest limits, on purpose:

- It never sends messages, connection requests, or anything else for you.
- It reads only what your own signed-in LinkedIn session can already see:
  first the profiles on the page itself, scrolling gently. Only when the
  page yields too little does it try the same internal endpoint the
  LinkedIn web app uses, as an optional complement — if that fails, the
  scan still finishes with what the page gave. Pauses between pages and
  a cap of 20 requests per minute throughout. Once per panel session it
  also asks LinkedIn who you are (the same `/in/me` address your browser
  uses), so you never show up as your own lead; if that does not
  identify you, it makes one more identity request to your own session.
  Both count in the same cap, the answers never leave your browser, and
  your profile address is kept only in memory while the panel is open.
- A scan reads up to 500 profiles (Network) or 12–14 result pages
  (Market) and says so clearly when the result is partial — at the
  cap, or when the list stops loading before covering the total the
  page itself shows. Incomplete never presents itself as complete.
- Responsible use, enforced by the extension: after a large scan
  (300+ profiles) or a full Market scan it waits 15 minutes before
  the next one; if LinkedIn signals a limit or shows a
  verification/captcha, it stops at once and waits 24 hours. Scan
  now and then, without chaining scans, and use Market in
  moderation. This lowers the risk to your account; it does not
  make automated reading officially permitted.
- Statuses and notes live in your browser's local storage. Export the
  backup file if you switch computers.
- Not affiliated with LinkedIn or Microsoft.

## Privacy

Everything runs locally: scoring, statuses, and notes stay in
`chrome.storage.local`. The extension talks only to `linkedin.com`,
asks for two permissions (`scripting` to show the panel, `storage` to
remember your notes), and sends nothing to any server of ours — there
is no server. Full policy:
<https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html>

## Development

No dependencies. Node 24+ for tests and packaging.

```bash
npm run check     # syntax check
npm test          # unit tests (node --test)
npm run validate  # manifest + locales structure
npm run build     # dist/*.zip for Chrome/Edge and Firefox
```

- `shared.js` — pure helpers (matcher, query parser, backup validation,
  rate limiting), shared between the browser and the tests.
- `contentScript.js` / `contentScript.css` — the panel injected on LinkedIn.
- `background.js` — opens/toggles the panel, never hijacks your tab.
- `store/` — store listing texts (PT/EN/ES) and submission checklists.

## License

Apache-2.0. Built by [Percio Castelo](https://perciocastelo.com.br).

## What's new in 0.3.0

Colored tags with filtering, follow-up reminders with dates in the
"Today action" queue, saved searches (manual run), local bulk
actions, official Connections.csv import (name, URL, connection
date; the file has no email/company/title), and new/headline-changed
marks since the last scan of the same search. All local.
