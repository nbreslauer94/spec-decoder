let glossary = [];
let activeCategory = "All";

const SCALE_LABELS = ["Basic", "Good", "Great", "Excellent"];

// Each ratingType has two ascending boundary values, splitting it into four
// bands (Basic / Good / Great / Excellent). `unit` is just for display.
const RATING_SCALES = {
  fillPower: { unit: "fp", bounds: [550, 650, 800] },
  waterproof: { unit: "mm", bounds: [5000, 10000, 20000] },
  breathability: { unit: "g/m²", bounds: [10000, 15000, 20000] },
  denier: { unit: "D", bounds: [10, 20, 40] },
  rvalue: { unit: "", bounds: [2, 4, 5.5] },
  upf: { unit: "", bounds: [15, 30, 50] },
  lumens: { unit: "lm", bounds: [100, 300, 600] },
  beamDistance: { unit: "m", bounds: [30, 80, 150] },
  // Smaller micron = finer filtration = better, so this scale is inverted.
  micron: { unit: "µ", bounds: [0.2, 1, 4], invert: true }
};

function rateValue(ratingType, value) {
  const scale = RATING_SCALES[ratingType];
  if (!scale) return null;
  const [b0, b1, b2] = scale.bounds;
  let level;
  if (value < b0) level = 0;
  else if (value < b1) level = 1;
  else if (value < b2) level = 2;
  else level = 3;
  return scale.invert ? 3 - level : level;
}

function formatBound(n) {
  return n >= 1000 ? n.toLocaleString() : String(n);
}

function scaleRangeLabels(ratingType) {
  const scale = RATING_SCALES[ratingType];
  if (!scale) return null;
  const [b0, b1, b2] = scale.bounds;
  const u = scale.unit;
  const raw = [
    `<${formatBound(b0)}${u}`,
    `${formatBound(b0)}–${formatBound(b1)}${u}`,
    `${formatBound(b1)}–${formatBound(b2)}${u}`,
    `${formatBound(b2)}+${u}`
  ];
  return scale.invert ? [raw[3], raw[2], raw[1], raw[0]] : raw;
}

function scaleLegendHtml(ratingType) {
  const labels = scaleRangeLabels(ratingType);
  if (!labels) return "";
  const cells = SCALE_LABELS.map(
    (level, i) => `
      <div class="scale-cell">
        <div class="scale-dot level-${i}"></div>
        <div class="scale-level">${level}</div>
        <div class="scale-range">${escapeHtml(labels[i])}</div>
      </div>
    `
  ).join("");
  return `<div class="scale-legend">${cells}</div>`;
}

function practicalTakeHtml(entry) {
  if (!entry.goodFor && !entry.watchOutFor) return "";
  const goodFor = entry.goodFor
    ? `<p class="good-for"><strong>Good for:</strong> ${escapeHtml(entry.goodFor)}</p>`
    : "";
  const watchOutFor = entry.watchOutFor
    ? `<p class="watch-out"><strong>Watch out for:</strong> ${escapeHtml(entry.watchOutFor)}</p>`
    : "";
  return `
    <div class="practical-take">
      <p class="practical-label">Do you need this?</p>
      ${goodFor}
      ${watchOutFor}
    </div>
  `;
}

// Words too generic/common in everyday English to safely fuzzy-match on their own.
const FUZZY_STOPWORDS = new Set([
  "event", "shell", "water", "power", "shield", "layer", "layers", "fabric",
  "fabrics", "liner", "proof", "rating", "ratings", "value", "wool", "sole",
  "soles", "coating", "coatings", "resistant", "standard", "standards", "type",
  "types", "tent", "tents", "pad", "pads", "heat", "tech", "gold", "silver",
  "black", "grid", "alpha", "stretch", "thermal", "pro", "active", "extreme",
  "tex", "wall", "walls", "down", "fill", "durable", "repellent", "membrane",
  "membranes", "brand", "brands", "insulation", "breathable", "breathability",
  "waterproof", "synthetic",
  // Added for the footwear / backpack / apparel / trail-accessories expansion —
  // common English words that would otherwise false-fuzzy-match unrelated text.
  "mesh", "foam", "plate", "drop", "height", "upper", "insole", "footbed",
  "collar", "tongue", "counter", "socks", "shoes", "boots", "running", "trail",
  "hiking", "pack", "packs", "frame", "frames", "closure", "closures", "strap",
  "straps", "chain", "chains", "system", "systems", "output", "volume",
  "length", "distance", "sleeve", "sleeves", "basket", "baskets", "lock",
  "locks", "spray", "scale", "regulated", "high", "wire", "hood", "storm",
  "flap", "back", "panel", "roll", "internal", "outer", "base", "anti",
  "treatment", "construction", "micro", "compatible", "adjustable", "seam",
  "seams", "sealed", "fully", "tablet", "tablets", "gravity", "beam", "meter",
  "meters", "resistance", "magnetic", "vault", "container", "protection",
  "factor", "liter", "liters", "litre", "litres", "sack", "tube",
  // Second pass: generic words found hiding inside otherwise-specific aliases
  // (e.g. "rock" from "rock plate", "rain" from "rain fly").
  "head", "shape", "design", "performance", "limit", "lower", "comfort",
  "points", "lines", "rain", "floor", "ground", "cloth", "single", "double",
  "self", "shoe", "wide", "snow", "load", "belt", "stack", "deep", "rock",
  "neck", "lever", "twist", "hard", "soft", "jacket", "jackets", "shirt",
  "wind", "size", "certified", "moisture", "vapor", "transmission", "column",
  "knees", "season", "seasons", "material", "with", "weight", "daisy"
]);

let fuzzyIndex = [];

function buildFuzzyIndex() {
  const seen = new Set();
  fuzzyIndex = [];
  for (const entry of glossary) {
    // Only curated aliases feed the fuzzy index — entry.term is often a
    // descriptive, prose-like title ("Adjustable Hood with Wire Brim") whose
    // connector words would otherwise leak in as accidental fuzzy keys.
    const sources = entry.aliases || [];
    for (const source of sources) {
      const words = source.match(/[A-Za-z][A-Za-z0-9'-]*/g) || [];
      for (const word of words) {
        const norm = word.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (norm.length < 4 || FUZZY_STOPWORDS.has(norm) || /^\d+$/.test(norm)) continue;
        const dedupeKey = norm + "::" + entry.id;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        fuzzyIndex.push({ key: norm, entry });
      }
    }
  }
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;
  let prev = new Array(bl + 1);
  let curr = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[bl];
}

function fuzzyThreshold(keyLength) {
  return keyLength <= 6 ? 1 : 2;
}

function findFuzzyMatches(text, exactMatches) {
  const isCovered = (start, end) =>
    exactMatches.some((m) => start < m.end && end > m.start);

  const wordRegex = /[A-Za-z][A-Za-z0-9'-]*/g;
  const results = [];
  let m;
  while ((m = wordRegex.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isCovered(start, end)) continue;

    const norm = m[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    if (norm.length < 4) continue;

    let best = null;
    for (const candidate of fuzzyIndex) {
      if (Math.abs(candidate.key.length - norm.length) > 2) continue;
      // Require the first letter to match: real typos rarely land on the
      // very first character, and this alone rules out most accidental
      // collisions between ordinary words and unrelated glossary terms
      // (e.g. "wear" vs. "bear", "built" vs. "quilt").
      if (candidate.key[0] !== norm[0]) continue;
      const dist = levenshtein(norm, candidate.key);
      if (dist <= fuzzyThreshold(candidate.key.length) && (!best || dist < best.dist)) {
        best = { dist, entry: candidate.entry, key: candidate.key };
      }
    }
    if (best) {
      results.push({
        start,
        end,
        text: m[0],
        entry: best.entry,
        numberCaptured: null,
        isFuzzy: best.dist > 0
      });
    }
  }
  return results;
}

function parseNumber(str) {
  return parseFloat(str.replace(/,/g, ""));
}

function buildRegex(entry) {
  const parts = [];
  if (entry.pattern) parts.push(entry.pattern);
  if (entry.aliases) {
    for (const alias of entry.aliases) {
      parts.push(alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    }
  }
  if (parts.length === 0) return null;
  return new RegExp(parts.join("|"), "gi");
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function findMatches(text) {
  const matches = [];
  for (const entry of glossary) {
    const regex = buildRegex(entry);
    if (!regex) continue;
    let m;
    while ((m = regex.exec(text)) !== null) {
      matches.push({
        start: m.index,
        end: m.index + m[0].length,
        text: m[0],
        entry,
        numberCaptured: m[1] || m[2] || null
      });
    }
  }
  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const kept = [];
  let lastEnd = -1;
  for (const m of matches) {
    if (m.start >= lastEnd) {
      kept.push(m);
      lastEnd = m.end;
    }
  }
  return kept;
}

function renderHighlighted(text, matches) {
  const el = document.getElementById("highlighted-output");
  if (matches.length === 0) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  let html = "";
  let cursor = 0;
  for (const m of matches) {
    html += escapeHtml(text.slice(cursor, m.start));
    const cls = m.isFuzzy ? ' class="fuzzy"' : "";
    const title = m.isFuzzy ? `Possible match: ${m.entry.term}` : m.entry.term;
    html += `<mark${cls} title="${escapeHtml(title)}">${escapeHtml(m.text)}</mark>`;
    cursor = m.end;
  }
  html += escapeHtml(text.slice(cursor));
  el.innerHTML = html;
  el.hidden = false;
}

function ratingBarHtml(ratingType, numberCaptured) {
  if (!ratingType || numberCaptured == null) return "";
  const value = parseNumber(numberCaptured);
  if (Number.isNaN(value)) return "";
  const level = rateValue(ratingType, value);
  if (level == null) return "";
  const segments = SCALE_LABELS.map((_, i) =>
    `<div class="segment ${i <= level ? "filled" : ""}"></div>`
  ).join("");
  return `
    <div class="rating-bar">${segments}</div>
    <div class="rating-label">${SCALE_LABELS[level]}</div>
  `;
}

function renderResults(matches) {
  const container = document.getElementById("results-list");
  if (matches.length === 0) {
    container.innerHTML = `<p class="empty-state">Paste some spec text above and tap Decode to see what it means.</p>`;
    return;
  }

  const seen = new Set();
  let html = "";
  for (const m of matches) {
    if (seen.has(m.entry.id)) continue;
    seen.add(m.entry.id);
    const entry = m.entry;
    const fuzzyNote = m.isFuzzy
      ? `<p class="fuzzy-note">Matched as a likely misspelling of "${escapeHtml(entry.term)}" (you typed "${escapeHtml(m.text)}")</p>`
      : "";
    html += `
      <div class="term-card">
        <span class="category-tag">${escapeHtml(entry.category)}</span>
        <h3>${escapeHtml(entry.term)}</h3>
        ${fuzzyNote}
        <p class="short-explain">${escapeHtml(entry.short)}</p>
        ${ratingBarHtml(entry.ratingType, m.numberCaptured)}
        <p class="full-explain">${escapeHtml(entry.explain)}</p>
        ${practicalTakeHtml(entry)}
      </div>
    `;
  }
  container.innerHTML = html;
}

function decode() {
  const text = document.getElementById("spec-input").value;
  const exactMatches = findMatches(text);
  const fuzzyMatches = findFuzzyMatches(text, exactMatches);

  const combined = [...exactMatches, ...fuzzyMatches].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (!!a.isFuzzy !== !!b.isFuzzy) return a.isFuzzy ? 1 : -1;
    return b.end - b.start - (a.end - a.start);
  });

  const matches = [];
  let lastEnd = -1;
  for (const m of combined) {
    if (m.start >= lastEnd) {
      matches.push(m);
      lastEnd = m.end;
    }
  }

  renderHighlighted(text, matches);
  renderResults(matches);
}

function renderCategoryChips() {
  const container = document.getElementById("glossary-filters");
  const categories = ["All", ...new Set(glossary.map((entry) => entry.category))];

  container.innerHTML = categories
    .map(
      (category) => `
        <button class="chip${category === activeCategory ? " active" : ""}" data-category="${escapeHtml(category)}">
          ${escapeHtml(category)}
        </button>
      `
    )
    .join("");

  container.querySelectorAll(".chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = btn.dataset.category;
      renderCategoryChips();
      renderGlossary(document.getElementById("glossary-search").value);
    });
  });
}

function renderGlossary(filter) {
  const container = document.getElementById("glossary-list");
  const query = (filter || "").trim().toLowerCase();

  const filtered = glossary.filter((entry) => {
    if (activeCategory !== "All" && entry.category !== activeCategory) return false;
    if (!query) return true;
    const haystack = [entry.term, entry.category, entry.short, ...(entry.aliases || [])]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  if (filtered.length === 0) {
    container.innerHTML = `<p class="empty-state">No terms match${query ? ` "${escapeHtml(filter)}"` : ""}${activeCategory !== "All" ? ` in ${escapeHtml(activeCategory)}` : ""}.</p>`;
    return;
  }

  const byCategory = {};
  for (const entry of filtered) {
    (byCategory[entry.category] = byCategory[entry.category] || []).push(entry);
  }

  let html = "";
  for (const category of Object.keys(byCategory)) {
    html += `<div class="glossary-category">${escapeHtml(category)}</div>`;
    for (const entry of byCategory[category]) {
      html += `
        <div class="term-card">
          <h3>${escapeHtml(entry.term)}</h3>
          <p class="short-explain">${escapeHtml(entry.short)}</p>
          ${scaleLegendHtml(entry.ratingType)}
          <p class="full-explain">${escapeHtml(entry.explain)}</p>
          ${practicalTakeHtml(entry)}
        </div>
      `;
    }
  }
  container.innerHTML = html;
}

function setupTabs() {
  const buttons = document.querySelectorAll(".tab-btn");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");

      document.querySelectorAll(".tab-panel").forEach((panel) => {
        panel.classList.toggle("active", panel.id === btn.dataset.tab);
      });
    });
  });
}

async function init() {
  setupTabs();
  document.getElementById("decode-btn").addEventListener("click", decode);
  document.getElementById("spec-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      decode();
    }
  });
  document.getElementById("glossary-search").addEventListener("input", (e) => {
    renderGlossary(e.target.value);
  });

  const response = await fetch("glossary.json");
  glossary = await response.json();
  buildFuzzyIndex();

  renderCategoryChips();
  renderGlossary("");
  renderResults([]);
}

init();
