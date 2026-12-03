Spec Decoder — About This App
The idea
Outdoor gear product pages are full of jargon: "800-fill power," "20D ripstop," "Polartec Alpha," "20K/20K waterproof rating." Spec Decoder translates that jargon into plain English and practical meaning. For example:

* "Warmer than most jackets at this weight"
* "Fine for drizzle, not all-day rain"
* "Breathes well enough for uphill hiking"

Who it's for
Hikers and casual outdoor people shopping for clothing and gear who don't know the technical terms but want to buy the right thing. Mostly on their phone.
About me (the builder)

* I'm Noah, a coding novice. Explain steps simply, one at a time, and tell me exactly what to type or click.
* I prefer building for phone first.
* I want it simple enough to actually enjoy using, with the option to scale later.
* It must be free or close to free for me to run.

Version 1 scope (keep it small)

1. Paste and decode: I paste spec text copied from any product page. The app highlights the terms it recognizes and explains each one in plain English.
2. Glossary: a searchable list of common terms. Starting categories:
   * Insulation: down fill power, synthetic types
   * Waterproofing: ratings in mm, breathability in g/m²
   * Fabrics: denier, ripstop, DWR
   * Membranes and brand names: Gore-Tex, eVent, Polartec, PrimaLoft, etc.
3. Simple ratings: for key specs, show a scale from "basic" to "excellent" so people can see where a product sits.

Not in version 1

* Fetching product pages automatically from a link (needs a server).
* User accounts, saved items, price tracking.

Tech approach

* A static, mobile-friendly website: HTML, CSS and JavaScript. No server and no database.
* The glossary lives in one data file (`glossary.json`) that's easy to edit and grow.
* Hosted free on a static host (Cloudflare Pages, Netlify, GitHub Pages or Vercel).
* Code stored in its own GitHub repo.

Status: version 1 is done (paste-and-decode screen, tabbed glossary with category filters, rating scale bars, fuzzy matching).

Version 2 scope: Chrome extension

A desktop-only companion that decodes specs right on the product page the person is already looking at, instead of needing to paste text into the website.

1. Lives in an `extension/` folder in this same repo, as a Manifest V3 extension.
2. Permissions: `activeTab` only — no background access to browsing history or other tabs, and no host permissions needed since it only reads the page when the person clicks the icon.
3. Shares the glossary: reuses `glossary.json` (and as much of the existing matching logic in `script.js` as practical) rather than duplicating term data or regex patterns.
4. On click: reads the visible text of the current tab, runs it through the same decode logic as the website, and shows a popup with the specs it recognized and their plain-English explanations.
5. Adds a new "Is it right for you?" section to the popup, built from rule-based logic (no AI):
   * For each decoded spec, uses the glossary's existing `ratingType`/`goodFor`/`watchOutFor` fields plus the rating-scale logic from `script.js` to classify it as "Good for" or "Not ideal for" specific use cases.
   * Each list item stays tied back to the spec that produced it (e.g. "Good for: cold, dry trips — 800-fill power").
6. No fetching other pages, no AI calls, no accounts, no analytics. Everything happens locally in the browser from the page the person already has open.
7. Exact matching only, no fuzzy matching: real pages use precise, correctly-spelled terms, so the website's typo-tolerant fuzzy matching only adds false positives when scraping a page.
8. Page text is cut off at the first "related items" / "reviews" / "Q&A" section heading it finds (a small list of common phrases in `extension/popup.js`), so specs from unrelated recommended products or review text don't leak into results. This list may need new phrases added as more retailers are tested.

Making money later (ideas, not decided)

* Affiliate links to retailers when someone looks up a product type.

Open decisions

* App name (Spec Decoder is a working title).
* Whether to start with the paste-and-decode screen or the glossary.
* Chrome Web Store listing details (icon, description, whether to publish publicly or keep it unlisted) — to revisit once the extension works locally.

Decisions made

* Phone first for version 1; the Chrome extension is version 2, desktop-only, and lives in `extension/`.
* Version 1 has no backend.
* The extension uses rule-based logic only (no AI) and the `activeTab` permission only — no broader host permissions.
