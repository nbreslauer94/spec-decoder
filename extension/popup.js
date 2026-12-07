// Phrases that mark the start of a section that isn't about the product
// you're looking at (recommended items, reviews, Q&A, etc). We cut the page
// text off at the first one we see, so matches below it don't leak in.
// Add more here as you spot a retailer with different wording.
const SECTION_BOUNDARY_PHRASES = [
  "you may also like",
  "customers also bought",
  "customers also viewed",
  "complete your kit",
  "complete the look",
  "frequently bought together",
  "related products",
  "recommended for you",
  "customer reviews",
  "ratings & reviews",
  "ratings and reviews",
  "write a review",
  "questions & answers",
  "questions and answers",
  "people who bought this also bought",
];

const ICON_CHECK = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M6.5 10.3l2.4 2.4 4.6-5.4"/></svg>`;
const ICON_CAUTION = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.2l7.3 13a1 1 0 01-.9 1.5H3.6a1 1 0 01-.9-1.5l7.3-13a1 1 0 011.8 0z"/><path d="M10 8.2v3.6" stroke-linecap="round"/><circle cx="10" cy="14.3" r="0.9" fill="currentColor" stroke="none"/></svg>`;
const ICON_CHEVRON = `<svg class="chevron" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg>`;

// Each card is collapsed to just its name + byline by default; clicking the
// header reveals the rating bar, full explanation, and fit block. One
// delegated listener on the results container handles every card, since
// they're re-rendered as a batch of innerHTML on every decode.
document.getElementById("results").addEventListener("click", (event) => {
  const header = event.target.closest(".card-header");
  if (!header) return;
  const expanded = header.getAttribute("aria-expanded") === "true";
  header.setAttribute("aria-expanded", String(!expanded));
  header.nextElementSibling.hidden = expanded;
});

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function readPageText(tabId) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [SECTION_BOUNDARY_PHRASES],
    func: (boundaryPhrases) => {
      const fullText = document.body.innerText;
      const lower = fullText.toLowerCase();
      let cutoff = fullText.length;
      for (const phrase of boundaryPhrases) {
        const idx = lower.indexOf(phrase);
        if (idx !== -1 && idx < cutoff) cutoff = idx;
      }
      return fullText.slice(0, cutoff);
    },
  });
  return result;
}

// For each decoded spec, decides whether it's "good for" or "not ideal for"
// (or both). A spec with a numeric rating scale (fill power, waterproof mm,
// etc.) is judged by the actual level found on this page: a Great/Excellent
// rating counts as "good for", Basic/Good counts as "not ideal for". A spec
// with no numeric scale (a brand name, fabric type, etc.) has a tradeoff
// that doesn't come in degrees, so it shows both sides.
function computeFit(matches, category) {
  const { parseNumber, rateValue, SCALE_LABELS } = SpecDecoder;
  const seen = new Set();
  const fit = [];

  for (const m of matches) {
    if (seen.has(m.entry.id)) continue;
    seen.add(m.entry.id);
    const entry = m.entry;

    // Prefer a category-specific example (e.g. "pack" instead of the
    // default "tent" example for ripstop) when the page's product category
    // was recognized and this entry has one; otherwise fall back to the
    // entry's generic text. The *Teaser fields are optional hand-written
    // short versions for the collapsed card (see fitTeaserHtml); when an
    // entry doesn't have one, the collapsed view falls back to truncating
    // the full text algorithmically.
    const goodForText = (category && entry.goodForByCategory && entry.goodForByCategory[category]) || entry.goodFor;
    const watchOutForText = (category && entry.watchOutForByCategory && entry.watchOutForByCategory[category]) || entry.watchOutFor;
    const goodForTeaserText = (category && entry.goodForTeaserByCategory && entry.goodForTeaserByCategory[category]) || entry.goodForTeaser || null;
    const watchOutForTeaserText = (category && entry.watchOutForTeaserByCategory && entry.watchOutForTeaserByCategory[category]) || entry.watchOutForTeaser || null;

    let level = null;
    let levelLabel = null;
    let goodFor = null;
    let notIdealFor = null;
    let goodForTeaser = null;
    let notIdealForTeaser = null;

    if (entry.ratingType && m.numberCaptured != null) {
      const value = parseNumber(m.numberCaptured);
      level = Number.isNaN(value) ? null : rateValue(entry.ratingType, value);
      if (level != null) {
        levelLabel = SCALE_LABELS[level];
        if (level >= 2) {
          goodFor = goodForText;
          goodForTeaser = goodForTeaserText;
        } else {
          notIdealFor = watchOutForText;
          notIdealForTeaser = watchOutForTeaserText;
        }
      }
    }

    if (levelLabel == null) {
      goodFor = goodForText;
      notIdealFor = watchOutForText;
      goodForTeaser = goodForTeaserText;
      notIdealForTeaser = watchOutForTeaserText;
    }

    fit.push({ entry, level, levelLabel, goodFor, notIdealFor, goodForTeaser, notIdealForTeaser });
  }

  return fit;
}

function ratingBarHtml(level, levelLabel) {
  if (level == null) return "";
  const { SCALE_LABELS } = SpecDecoder;
  const segments = SCALE_LABELS.map((_, i) =>
    `<div class="segment ${i <= level ? "filled" : ""}"></div>`
  ).join("");
  return `
    <div class="rating-bar">${segments}</div>
    <div class="rating-label">${levelLabel}</div>
  `;
}

// Picks a short, coherent lead-in for the collapsed-card teaser instead of
// blindly cutting the full goodFor/watchOutFor sentence off at a fixed
// character count (which can land mid-word or mid-clause). Prefers the
// sentence's first natural clause (up to a dash, semicolon, or period), then
// falls back to trimming at the last whole word that fits. The collapsed
// teaser shows icon + text only (no "Good for:" label, which is sr-only
// there — the full label still appears when the card is expanded), so the
// whole budget goes to the text itself.
const TEASER_LINE_MAX_CHARS = 39;
const CLAUSE_BOUNDARIES = [" — ", " – ", "; ", ". "];

function teaserText(text, maxChars = TEASER_LINE_MAX_CHARS) {
  if (!text) return text;

  let clause = text;
  let cutoff = text.length;
  for (const boundary of CLAUSE_BOUNDARIES) {
    const idx = text.indexOf(boundary);
    if (idx !== -1 && idx < cutoff) cutoff = idx;
  }
  if (cutoff < text.length) clause = text.slice(0, cutoff);

  if (clause.length <= maxChars) return clause;

  const trimmed = clause.slice(0, maxChars);
  const lastSpace = trimmed.lastIndexOf(" ");
  const wordBoundaryCut = lastSpace > 0 ? trimmed.slice(0, lastSpace) : trimmed;
  return `${wordBoundaryCut.trimEnd()}…`;
}

function fitTeaserHtml(goodFor, notIdealFor, goodForTeaser, notIdealForTeaser) {
  const { escapeHtml } = SpecDecoder;
  if (!goodFor && !notIdealFor) return "";
  const good = goodFor
    ? `<div class="fit-teaser-item good"><span class="sr-only">Good for: </span>${ICON_CHECK}<span>${escapeHtml(goodForTeaser || teaserText(goodFor))}</span></div>`
    : "";
  const watch = notIdealFor
    ? `<div class="fit-teaser-item watch"><span class="sr-only">Not ideal for: </span>${ICON_CAUTION}<span>${escapeHtml(notIdealForTeaser || teaserText(notIdealFor))}</span></div>`
    : "";
  return `<div class="fit-teaser">${good}${watch}</div>`;
}

function fitBlockHtml(goodFor, notIdealFor) {
  const { escapeHtml } = SpecDecoder;
  if (!goodFor && !notIdealFor) return "";
  const good = goodFor
    ? `<div class="fit-item fit-good">${ICON_CHECK}<p><strong>Good for:</strong> ${escapeHtml(goodFor)}</p></div>`
    : "";
  const watch = notIdealFor
    ? `<div class="fit-item fit-watch">${ICON_CAUTION}<p><strong>Not ideal for:</strong> ${escapeHtml(notIdealFor)}</p></div>`
    : "";
  return `<div class="fit-block">${good}${watch}</div>`;
}

function renderResults(fit) {
  const { escapeHtml } = SpecDecoder;
  const resultsEl = document.getElementById("results");

  let html = "";
  for (const { entry, level, levelLabel, goodFor, notIdealFor, goodForTeaser, notIdealForTeaser } of fit) {
    html += `
      <div class="term-card">
        <button class="card-header" type="button" aria-expanded="false">
          <span class="header-text">
            <span class="category-tag">${escapeHtml(entry.category)}</span>
            <h3>${escapeHtml(entry.term)}</h3>
            <p class="short-explain">${escapeHtml(entry.short)}</p>
            ${fitTeaserHtml(goodFor, notIdealFor, goodForTeaser, notIdealForTeaser)}
          </span>
          ${ICON_CHEVRON}
        </button>
        <div class="card-body" hidden>
          ${ratingBarHtml(level, levelLabel)}
          <p class="full-explain">${escapeHtml(entry.explain)}</p>
          ${fitBlockHtml(goodFor, notIdealFor)}
        </div>
      </div>
    `;
  }
  resultsEl.innerHTML = html;
}

async function main() {
  const summaryEl = document.getElementById("summary");
  try {
    const [tab, glossaryResponse] = await Promise.all([
      getActiveTab(),
      fetch("glossary.json"),
    ]);
    const glossary = await glossaryResponse.json();

    const text = await readPageText(tab.id);
    // Exact matches only: scraped page text is the retailer's own precise
    // wording, never a typo, so the typo-tolerant fuzzy matching that helps
    // on the paste-and-decode website would only add false positives here.
    const matches = SpecDecoder.findMatches(glossary, text);

    if (matches.length === 0) {
      summaryEl.textContent = "No gear specs recognized on this page.";
      return;
    }

    const category = SpecDecoder.detectCategory(text);
    const fit = computeFit(matches, category);
    summaryEl.textContent = `${fit.length} spec${fit.length === 1 ? "" : "s"} found on this page`;
    renderResults(fit);
  } catch (err) {
    summaryEl.textContent = `Couldn't read this page: ${err.message}`;
  }
}

main();
