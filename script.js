let glossary = [];
let fuzzyIndex = [];
let activeCategory = "All";

const { SCALE_LABELS, escapeHtml, rateValue, parseNumber, scaleRangeLabels, decodeText } =
  SpecDecoder;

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
  const matches = decodeText(glossary, fuzzyIndex, text);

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
  fuzzyIndex = SpecDecoder.buildFuzzyIndex(glossary);

  renderCategoryChips();
  renderGlossary("");
  renderResults([]);
}

init();
