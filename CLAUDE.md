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

* A Chrome extension. That's a desktop-only idea for later, since phone browsers don't support extensions.
* Fetching product pages automatically from a link (needs a server).
* User accounts, saved items, price tracking.

Tech approach

* A static, mobile-friendly website: HTML, CSS and JavaScript. No server and no database.
* The glossary lives in one data file (`glossary.json`) that's easy to edit and grow.
* Hosted free on a static host (Cloudflare Pages, Netlify, GitHub Pages or Vercel).
* Code stored in its own GitHub repo.

Making money later (ideas, not decided)

* Affiliate links to retailers when someone looks up a product type.
* Later: a browser extension that decodes specs right on the product page.

Open decisions

* App name (Spec Decoder is a working title).
* Whether to start with the paste-and-decode screen or the glossary.

Decisions made

* Phone first; the Chrome extension comes later, if at all.
* Version 1 has no backend.
