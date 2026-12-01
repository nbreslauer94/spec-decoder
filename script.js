let glossary = [];

const SCALE_LABELS = ["Basic", "Good", "Great", "Excellent"];

const RATING_RULES = {
  fillPower: (value) => {
    if (value < 550) return 0;
    if (value < 650) return 1;
    if (value < 800) return 2;
    return 3;
  },
  waterproof: (value) => {
    if (value < 5000) return 0;
    if (value < 10000) return 1;
    if (value < 20000) return 2;
    return 3;
  },
  breathability: (value) => {
    if (value < 10000) return 0;
    if (value < 15000) return 1;
    if (value < 20000) return 2;
    return 3;
  },
  denier: (value) => {
    if (value < 10) return 0;
    if (value < 20) return 1;
    if (value < 40) return 2;
    return 3;
  },
  rvalue: (value) => {
    if (value < 2) return 0;
    if (value < 4) return 1;
    if (value < 5.5) return 2;
    return 3;
  }
};

// Words too generic/common in everyday English to safely fuzzy-match on their own.
const FUZZY_STOPWORDS = new Set([
  "event", "shell", "water", "power", "shield", "layer", "layers", "fabric",
  "fabrics", "liner", "proof", "rating", "ratings", "value", "wool", "sole",
  "soles", "coating", "coatings", "resistant", "standard", "standards", "type",
  "types", "tent", "tents", "pad", "pads", "heat", "tech", "gold", "silver",
  "black", "grid", "alpha", "stretch", "thermal", "pro", "active", "extreme",
  "tex", "wall", "walls", "down", "fill", "durable", "repellent", "membrane",
  "membranes", "brand", "brands", "insulation", "breathable", "breathability",
  "waterproof", "synthetic"
]);

let fuzzyIndex = [];

function buildFuzzyIndex() {
  const seen = new Set();
  fuzzyIndex = [];
  for (const entry of glossary) {
    const sources = [entry.term, ...(entry.aliases || [])];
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
  const rule = RATING_RULES[ratingType];
  if (!rule) return "";
  const value = parseNumber(numberCaptured);
  if (Number.isNaN(value)) return "";
  const level = rule(value);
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

function renderGlossary(filter) {
  const container = document.getElementById("glossary-list");
  const query = (filter || "").trim().toLowerCase();

  const filtered = glossary.filter((entry) => {
    if (!query) return true;
    const haystack = [entry.term, entry.category, entry.short, ...(entry.aliases || [])]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  if (filtered.length === 0) {
    container.innerHTML = `<p class="empty-state">No terms match "${escapeHtml(filter)}".</p>`;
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
          <p class="full-explain">${escapeHtml(entry.explain)}</p>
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
  document.getElementById("glossary-search").addEventListener("input", (e) => {
    renderGlossary(e.target.value);
  });

  const response = await fetch("glossary.json");
  glossary = await response.json();
  buildFuzzyIndex();

  renderGlossary("");
  renderResults([]);
}

init();
