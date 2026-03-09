# LinkedIn Networking Search

[BR](README-ptbr.md)

![License](https://img.shields.io/github/license/sr00t3d/linkedin-network-search) ![Javascript](https://img.shields.io/badge/language-javascript-green.svg)

<img width="700" src="linkedin-network-search-cover.webp" />

LinkedIn Networking Search is a Chrome extension for prospecting and networking on LinkedIn based on keyword matching in the headline.

It scans your network or the market, calculates profile affinity, and delivers an operational dashboard for screening, status tracking, and follow-up notes.

Current version: `0.1.1`

## Project Links

- Project page: https://perciocastelo.com.br/projetos/linkedin-network-search.html  
- Blog post: https://perciocastelo.com.br/blog/increase-your-linkedin-network-easy.html  
- Website: https://perciocastelo.com.br/  
- GitHub: https://github.com/sr00t3d/linkedin-network-search  
- Support/Donation: https://perciocastelo.com.br/doar.html  

## What the extension does

The extension helps you find profiles aligned with your niche through semantic headline matching and an affinity score.

Main features:

- Two operating contexts:
  - **Network**: flow within followers/connections.
  - **Market**: flow within people search results.
- Affinity score (`0-100`) per keyword.
- Compact lead list with avatar, name, headline, source, and actions.
- Relationship workflow per contact:
  - `New`, `Contacted`, `Follow-up`, `Qualified`.
  - Notes per contact with its own modal.
- Session operations:
  - Export CSV and JSON.
  - Copy visible links.
  - Clear visible notes.
  - Reset visible statuses.
- Sorting and filters for fast screening.
- Progress bar and mini dashboard:
  - Matches, scanned, match rate, time, new and repeated.
- Action queue (“Action today”) for follow-up prioritization.
- Bilingual PT/EN UI with persisted preference.

## Supported URLs

Use the extension on one of these pages:

- Network Mode:
  - `https://www.linkedin.com/mynetwork/network-manager/people-follow/followers/`
- Market Mode:
  - `https://www.linkedin.com/search/results/people/?origin=FACETED_SEARCH&network=%5B%22S%22%2C%22O%22%5D`

If you open it on another LinkedIn URL, the mode buttons help navigate to the correct route.

## Installation (user mode)

Go to: https://chromewebstore.google.com/detail/blmbbckkbmapidbgapalcgkcmdiblbml

## Installation (developer mode)

To install from the project folder:

1. Open `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the project folder.
5. Open LinkedIn and run the extension.

## Recommended usage flow

Use this workflow daily:

1. Open LinkedIn in **Network** or **Market** mode.
2. Open the extension panel.
3. Enter your niche (for example: `talent`, `recruiter`, `cybersecurity`).
4. Click **Search Network**.
5. Review leads sorted by affinity.
6. Update status and notes according to your prospecting.
7. Export or copy links when necessary.

## Technical approach

Data collection uses a hybrid strategy:

- Attempts Voyager/API when available.
- Uses DOM fallback when there is endpoint blocking/instability.
- Normalizes profile URLs before opening/copying.
- Validates navigation security (host and protocol).

## Privacy and data

The extension saves operational data locally in `chrome.storage.local`:

- UI preferences (for example, language and last niche).
- Contact metadata (status and note).

There is no mandatory backend for local operation of the extension.

## Limitations

As LinkedIn renders and paginates dynamically, behavior may vary due to account/layout. The DOM fallback exists to keep scanning functional when the API does not respond as expected.

## Next steps

Recommended roadmap after `0.1.1`:

1. Add automated smoke tests for Network and Market parsing.
2. Improve session diagnostics for partial loads.
3. Add an option for local note encryption.