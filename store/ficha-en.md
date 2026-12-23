# Store listing — English

## Name (max. 45 characters)

LinkedIn Networking Search — triage

## Summary (max. 132 characters)

Find connections by headline and organize them with status and notes. Free, no subscription, no password, 100% local.

## Long description

The right people are already in your LinkedIn network. The hard part is
finding who is who among hundreds of connections without scrolling for
an hour.

LinkedIn Networking Search fixes that: type a niche, for example
`devops, sre -junior`, and the extension scans your connections (or
people search), scores every headline against your niche, and gives you
an organized list you can actually work.

What you get:

- **A prioritized list** by affinity (0–100%), without opening profile
  after profile.
- **Search your way**: comma separates alternatives (OR) and `-term`
  excludes whoever does not fit, such as junior, intern, or any word.
- **A mini-CRM in the panel**: colored **tags with filtering**,
  **follow-up reminders with dates** feeding the "Today action" queue
  by due date (overdue first), **local bulk actions** (status/tag/
  export selected — organization in your browser, nothing on your
  account), **saved searches** run manually with one click, import of
  LinkedIn's official **Connections.csv** (name, URL, connection date;
  the official file has no email, company, or title), and **new /
  headline-changed** marks since the last scan of the same search.
  Status per contact (New, Contacted,
  Follow-up, Qualified), personal notes, and a "Today action" queue with
  who deserves attention.
- **Export** to CSV and JSON, copy profile links, and back up statuses
  and notes to a file you can restore on another computer.
- **Free, no subscription, no password, no account**: nothing to subscribe to,
  no profile to create.
- **100% local**: scoring, statuses, and notes stay in your browser.
  No data is sent to any server — there is no server.
- **Open source** (Apache-2.0): anyone can audit what the extension does.

How it works, no fine print: the extension reads only what your own
signed-in LinkedIn session can already see: first the profiles on the
page itself, scrolling gently. The internal lookup the LinkedIn web app
itself uses only joins as an optional complement when the page yields
too little — if it fails, the scan still finishes with the page reading.
Pauses between pages and a cap of 20 requests per minute so your account
is not overloaded. Once per panel session, the extension asks LinkedIn
who you are (the same `/in/me` address your browser uses), so you never
show up as your own lead; if that does not identify you, it makes one
more identity request to your own session. Both count in the same cap
and nothing leaves your browser.
One scan reads up to 500 profiles (Network) or 12–14 result pages
(Market) and clearly says when the result is partial — at that cap, or
when the list stops loading before covering the total the page shows. Results
appear as the reading progresses, with live counters, and the Stop
button keeps whatever already showed up as a partial result — a big
network is never a blind wait.

Responsible use, enforced by the extension to protect your account:
after a large scan (300+ profiles) or a full Market scan, it waits
15 minutes before the next one; if LinkedIn signals a limit or shows
a verification/captcha, it stops at once and waits 24 hours. Scan
now and then, without chaining scans, and use Market in moderation.

What it never does: send messages, connection requests, or anything else
on your behalf. You decide who to approach; it only organizes the list.

Install it, click the icon, type your niche, and find who you were
looking for.

## Suggested category

Tools / Productivity (Chrome: "Tools"; Edge: "Productivity";
Firefox: tools category as available in the form).

## Single purpose

Triage and organize LinkedIn contacts by headline keyword, with status,
notes, and export, all locally in the browser.

## Permission justifications

- **scripting**: show the extension panel over the LinkedIn page when the
  user clicks the icon. Without it there is no interface.
- **storage**: keep the user's statuses, notes, and preferences locally
  (`chrome.storage.local`). Nothing leaves the browser.
- **host `https://www.linkedin.com/*`**: read, in the user's own session,
  the connections and search results they can already see, and show the
  panel on those pages. No other site is accessed.

## Privacy and support

- Privacy policy: https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html
- Project page: https://perciocastelo.com.br/projetos/en/linkedin-network-search.html
- Support: contato@perciocastelo.com.br
- Source code: https://github.com/sr00t3d/linkedin-network-search

## Data declaration (store forms)

- Data collection: **none**. No telemetry, no analytics, no server.
- Personal data handled only locally: name/headline/public URL of
  profiles visible in the user's session, plus statuses and notes the
  user writes themselves.
- Sale or sharing of data: none.

## What's new in 0.3.0 (store text)

Local organization: colored tags with filtering, follow-up reminders
with dates in the Today action queue (overdue first), saved searches
run manually, local bulk actions, official Connections.csv import
(name, URL, and date — the file has no email/company/title), and
new/headline-changed marks since the last scan of the same search.
All in your browser, no action on your account.

## What's new in 0.2.0 (store text)

Professional relaunch: safety pauses between pages and a per-minute
request cap, an honest notice when a scan stops at its limit, advanced
search with alternatives and exclusions (`devops, sre -junior`), status
and notes backup, a first-use guide, plain-language errors, and name and
description in Portuguese, English, and Spanish.

## Disclaimer

Independent extension, not affiliated with LinkedIn or Microsoft.
LinkedIn is a trademark of its respective owners.
