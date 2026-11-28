// FridayFinds — render, search, filters, shortlist, ledger view, deal modal.
// Deals come from data.js only; nothing is fetched from the network.
// Note: this file uses string concatenation only (no template literals),
// so the kit dossier scanner reads the dynamic import below exactly.
import { DEALS, META, STORES } from "./data.js";

const $ = (s) => document.querySelector(s);
const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const slug = (s) => s.replace(/[^A-Za-z]/g, "");
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.8 5.9 6.5.9-4.7 4.5 1.1 6.4L12 17.2l-5.7 3.1 1.1-6.4L2.7 9.4l6.5-.9Z" fill="currentColor"/></svg>';
const WARN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 23 21H1Z" fill="currentColor"/><path d="M11 8h2v6.5h-2zM11 16.8h2V19h-2z" fill="#fff"/></svg>';
// Star/warning are inline SVG, not ★/⚠ characters: the Linux Chromium font
// here has no glyphs for U+2605/U+26A0 (they rendered as "[26 05]"/"[26 A0]"
// tofu boxes), and the same font lacks ▦/▤/✕, so those are plain text too.
const VERDICT_LABEL = { "new-low": STAR + " NEW LOW", strong: "Strong deal", routine: "Routine sale", inflated: WARN + " Inflated — skip" };
const best = (d) => Math.min.apply(null, d.offers.map((o) => o.price));
const cheapest = (d) => d.offers.reduce((a, o) => (o.price < a.price ? o : a), d.offers[0]);
// Verdict rule (honest by construction, from the price data only):
// NEW LOW: the price equals the all-time low AND the cut is deep —
// 40%+ off list and 15%+ below the 90-day average street price.
// Routine sale: a small cut (under 13% off list), or a price above its
// all-time low with a cut under 20%, or the same all-time-low price
// already seen earlier in the sale (a repeat) with a cut under 30%.
// Strong deal: a real cut that is neither a fresh deep low nor routine.
// Inflated verdicts are never upgraded.
const verdictOf = (d) => {
  if (d.verdict === "inflated") return "inflated";
  const b = best(d);
  if (b === d.atl && pctList(d) >= 40 && pct90(d) >= 15) return "new-low";
  const repeat = d.hist.slice(0, -1).some((h) => h[1] === b);
  if (pctList(d) < 13 || (b > d.atl && pctList(d) < 20) || (repeat && b === d.atl && pctList(d) < 30)) return "routine";
  return "strong";
};
const pctList = (d) => Math.round((1 - best(d) / d.msrp) * 100);
const pct90 = (d) => Math.round((1 - best(d) / d.street) * 100);
const savedAmt = (d) => d.msrp - best(d);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const state = { q: "", cat: "", store: "", disc: "", budget: "", sort: "featured", chip: "all", hideBad: false, hideRoutine: false, view: "grid", shortOnly: false };
let shortlist = new Set([]);
try { shortlist = new Set(JSON.parse(localStorage.getItem("ff-shortlist") || "[]")); } catch (e) { shortlist = new Set([]); }

function initControls() {
  const catSel = $("#cat"), storeSel = $("#store");
  Array.from(new Set(DEALS.map((d) => d.cat))).sort().forEach((c) => catSel.add(new Option(c, c)));
  STORES.forEach((s) => storeSel.add(new Option(s, s)));
  const params = new URLSearchParams(location.search);
  if (params.get("q")) state.q = params.get("q");
  if (params.get("chip")) state.chip = params.get("chip");
  if (params.get("view")) state.view = params.get("view");
  if (params.get("cat")) state.cat = params.get("cat");
  if (params.get("store")) state.store = params.get("store");
  $("#q").value = state.q; $("#cat").value = state.cat; $("#store").value = state.store;
  $("#q").addEventListener("input", (e) => { state.q = e.target.value; render(); });
  $("#cat").addEventListener("change", (e) => { state.cat = e.target.value; render(); });
  $("#store").addEventListener("change", (e) => { state.store = e.target.value; render(); });
  $("#disc").addEventListener("change", (e) => { state.disc = e.target.value; render(); });
  $("#budget").addEventListener("change", (e) => { state.budget = e.target.value; render(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  $("#hideBad").addEventListener("change", (e) => { state.hideBad = e.target.checked; render(); });
  $("#hideRoutine").addEventListener("change", (e) => { state.hideRoutine = e.target.checked; render(); });
  document.querySelectorAll(".pill").forEach((p) => p.addEventListener("click", () => {
    state.chip = p.dataset.chip;
    document.querySelectorAll(".pill").forEach((x) => x.classList.toggle("on", x === p));
    render();
  }));
  document.querySelector('.pill[data-chip="' + state.chip + '"]')?.classList.add("on");
  $("#viewBtn").textContent = state.view === "grid" ? "Table" : "Cards";
  $("#viewBtn").addEventListener("click", () => {
    state.view = state.view === "grid" ? "table" : "grid";
    $("#viewBtn").textContent = state.view === "grid" ? "Table" : "Cards";
    render();
  });
  $("#filterBtn").addEventListener("click", (e) => {
    const c = $("#controls"); c.classList.toggle("open");
    e.target.setAttribute("aria-expanded", c.classList.contains("open"));
  });
  $("#shortBtn").addEventListener("click", () => { state.shortOnly = !state.shortOnly; render(); });
  $("#clearBtn").addEventListener("click", () => {
    state.q = ""; state.cat = ""; state.store = ""; state.disc = ""; state.budget = "";
    state.sort = "featured"; state.chip = "all"; state.hideBad = false; state.hideRoutine = false; state.shortOnly = false;
    $("#q").value = ""; $("#cat").value = ""; $("#store").value = ""; $("#disc").value = ""; $("#budget").value = ""; $("#sort").value = "featured";
    $("#hideBad").checked = false; $("#hideRoutine").checked = false;
    document.querySelectorAll(".pill").forEach((x) => x.classList.toggle("on", x.dataset.chip === "all"));
    render();
  });
  if (params.get("deal")) openModal(params.get("deal"));
}

function filtered() {
  let list = DEALS.slice();
  const q = state.q.trim().toLowerCase();
  if (q) list = list.filter((d) => (d.name + " " + d.cat + " " + d.offers.map((o) => o.store).join(" ")).toLowerCase().includes(q));
  if (state.cat) list = list.filter((d) => d.cat === state.cat);
  if (state.store) list = list.filter((d) => d.offers.some((o) => o.store === state.store));
  if (state.disc) list = list.filter((d) => pctList(d) >= +state.disc);
  if (state.budget) list = list.filter((d) => best(d) < +state.budget);
  if (state.chip === "new-low") list = list.filter((d) => verdictOf(d) === "new-low");
  if (state.chip === "multi") list = list.filter((d) => d.offers.length >= 2);
  if (state.chip === "cyber") list = list.filter((d) => d.cyber);
  if (state.chip === "under100") list = list.filter((d) => best(d) < 100);
  if (state.chip === "inflated") list = list.filter((d) => verdictOf(d) === "inflated");
  if (state.hideBad) list = list.filter((d) => verdictOf(d) !== "inflated");
  if (state.hideRoutine) list = list.filter((d) => verdictOf(d) !== "routine");
  if (state.shortOnly) list = list.filter((d) => shortlist.has(d.id));
  if (state.sort === "price-asc") list.sort((a, b) => best(a) - best(b));
  if (state.sort === "price-desc") list.sort((a, b) => best(b) - best(a));
  if (state.sort === "disc") list.sort((a, b) => pctList(b) - pctList(a));
  if (state.sort === "save") list.sort((a, b) => savedAmt(b) - savedAmt(a));
  return list;
}

function storeChip(store) { return '<span class="storechip ' + slug(store) + '">' + esc(store) + "</span>"; }

function rangeBar(d) {
  const lo = Math.min(d.atl, best(d)), hi = Math.max(d.msrp, d.street);
  let inner;
  if (hi <= lo) {
    // Every price is the same: one dot in the middle, never NaN.
    inner = '<i style="left:50%"></i><i style="left:50%"></i><b style="left:50%"></b>';
  } else {
    const pos = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
    // The blue "now" dot is clamped so it never overhangs the bar's ends.
    const dot = Math.max(4, Math.min(96, pos(best(d))));
    inner = '<i style="left:' + pos(d.atl) + '%"></i><i style="left:' + pos(d.street) + '%"></i>' +
      '<b style="left:' + dot + '%"></b>';
  }
  return '<div class="range" title="All-time low ' + money(d.atl) + " · now " + money(best(d)) + " · 90-day avg " + money(d.street) + " · list " + money(d.msrp) + '">' + inner + "</div>" +
    '<div class="rangelabels"><span>Low ' + money(d.atl) + "</span><span>Now " + money(best(d)) + "</span><span>List " + money(d.msrp) + "</span></div>";
}

function priceLine(d) {
  const b = best(d), p = pctList(d), p90 = pct90(d);
  if (p <= 0) {
    return '<div class="prices"><span class="now">' + money(b) + '</span><span class="flat">Full price — no discount</span></div>';
  }
  const off90 = p90 > 0
    ? '<span class="off90">−' + p90 + "% vs 90-day avg</span>"
    : '<span class="off90">0% vs 90-day avg</span>';
  return '<div class="prices"><span class="now">' + money(b) + '</span><span class="was">' + money(d.msrp) + '</span>' +
    '<span class="off">−' + p + "% list</span>" + off90 + "</div>";
}

function cardHTML(d) {
  const b = best(d), cheap = cheapest(d), multi = d.offers.length >= 2, v = verdictOf(d);
  let strip = "";
  if (multi) {
    const rows = d.offers.map((o) => {
      const diff = o.price - b;
      const tag = diff === 0
        ? '<span class="best">' + STAR + ' Best price</span>'
        : '<span class="diff">+' + money(diff) + " vs best</span>";
      return '<div class="mrow"><span>' + storeChip(o.store) + " " + money(o.price) + "</span>" + tag + "</div>";
    }).join("");
    strip = '<div class="multistrip">' + rows + "</div>";
  }
  const where = multi
    ? "Best price at " + esc(cheap.store) + " · also at " + d.offers.filter((o) => o !== cheap).map((o) => esc(o.store)).join(", ")
    : (pctList(d) > 0 ? "Best price at " + esc(cheap.store) : "Only at " + esc(cheap.store) + " — full price, no discount");
  return '<article class="card' + (v === "inflated" ? " bad" : "") + '">' +
    '<div class="toprow"><span class="cat">' + esc(d.cat) + (d.cyber ? " · Cyber Mon" : "") + '</span><span class="verdict v-' + v + '">' + VERDICT_LABEL[v] + "</span></div>" +
    '<h3 data-open="' + d.id + '">' + esc(d.name) + "</h3>" +
    priceLine(d) +
    "<div>" + storeChip(cheap.store) + ' <span class="src">' + where + "</span></div>" +
    rangeBar(d) +
    strip +
    '<div class="note">' + esc(d.note) + "</div>" +
    '<div class="src">Price via ' + esc(d.source) + " · Checked " + esc(META.checked) + "</div>" +
    '<div class="actions">' +
    '<a class="btn" href="' + esc(cheap.url) + '" target="_blank" rel="noopener">View at ' + esc(cheap.store) + " →</a>" +
    '<button class="btn" data-open="' + d.id + '" type="button">Details</button>' +
    '<button class="btn star' + (shortlist.has(d.id) ? " saved" : "") + '" data-save="' + d.id + '" type="button" aria-label="Save to shortlist">' + (shortlist.has(d.id) ? STAR + " Saved" : "Save") + "</button>" +
    "</div></article>";
}

function ledgerHTML(d) {
  const b = best(d), cheap = cheapest(d), v = verdictOf(d), p = pctList(d);
  const off = p > 0 ? "−" + p + "%" : "Full price";
  return "<tr><td><a href=\"#\" data-open=\"" + d.id + "\">" + esc(d.name) + "</a></td><td>" + d.offers.map((o) => storeChip(o.store)).join(" ") + "</td>" +
    "<td><b>" + money(b) + "</b></td><td>" + money(d.msrp) + "</td><td>" + money(d.street) + "</td><td>" + money(d.atl) + "</td>" +
    "<td>" + off + "</td><td>" + (pct90(d) > 0 ? "−" + pct90(d) + "%" : "0%") + "</td><td><span class=\"verdict v-" + v + "\">" + VERDICT_LABEL[v] + "</span></td>" +
    '<td><a href="' + esc(cheap.url) + '" target="_blank" rel="noopener">' + esc(cheap.store) + " →</a></td>" +
    '<td><button class="btn star' + (shortlist.has(d.id) ? " saved" : "") + '" data-save="' + d.id + '" type="button">' + (shortlist.has(d.id) ? STAR : "+") + "</button></td></tr>";
}

function render() {
  const list = filtered();
  const grid = $("#grid"), wrap = $("#tableWrap");
  grid.hidden = state.view !== "grid"; wrap.hidden = state.view !== "table";
  if (state.view === "grid") grid.innerHTML = list.map(cardHTML).join("");
  else $("#ledgerBody").innerHTML = list.map(ledgerHTML).join("");
  $("#empty").hidden = list.length > 0;
  const multi = list.filter((d) => d.offers.length >= 2).length;
  $("#count").innerHTML = "<b>" + list.length + "</b> of " + DEALS.length + " deals · <b>" + multi + "</b> compared across stores";
  $("#activeFilters").textContent = state.shortOnly ? "Showing shortlist only — tap Shortlist to show all." : "";
  const n = shortlist.size, save = Array.from(shortlist).reduce((s, id) => { const d = DEALS.find((x) => x.id === id); return s + (d ? savedAmt(d) : 0); }, 0);
  $("#shortCount").textContent = n; $("#shortSave").textContent = money(save);
  $("#shortBtn").style.fontWeight = state.shortOnly ? "800" : "600";
}

function modalRows(d) {
  const b = best(d);
  let rows = "";
  d.offers.forEach((o) => {
    const tag = o.price === b ? '<span class="best">' + STAR + ' Best price</span>' : "+" + money(o.price - b);
    rows += "<tr><td>" + storeChip(o.store) + "</td><td><b>" + money(o.price) + "</b></td><td>" + tag + "</td>" +
      '<td><a href="' + esc(o.url) + '" target="_blank" rel="noopener">View at ' + esc(o.store) + " →</a></td></tr>";
  });
  return rows;
}

function modalHTML(d) {
  const b = best(d), cheap = cheapest(d), v = verdictOf(d);
  let html = '<button class="x" id="closeModal" type="button" aria-label="Close">×</button>' +
    '<h2 id="sheetTitle">' + esc(d.name) + "</h2>" +
    '<div><span class="verdict v-' + v + '">' + VERDICT_LABEL[v] + '</span> <span class="cat">' + esc(d.cat) + (d.cyber ? " · Cyber Monday live" : "") + "</span></div>" +
    '<p><span class="big">' + money(b) + "</span>";
  if (d.msrp > b) html += ' <span class="was">' + money(d.msrp) + "</span>";
  if (pctList(d) > 0) html += ' <span class="off">−' + pctList(d) + "% vs list</span>";
  else html += ' <span class="flat">Full price — no discount</span>';
  let off90;
  if (pct90(d) > 0) off90 = ' <span class="off90">· −' + pct90(d) + "% vs 90-day avg " + money(d.street) + " · All-time low " + money(d.atl) + "</span></p>";
  else off90 = ' <span class="off90">· 0% vs 90-day avg ' + money(d.street) + " · All-time low " + money(d.atl) + "</span></p>";
  html += off90 +
    '<canvas id="histChart" width="720" height="190"></canvas>' +
    "<table><thead><tr><th>Store</th><th>Price</th><th>vs best</th><th>Link</th></tr></thead><tbody>" +
    modalRows(d) + "</tbody></table>";
  if (d.promo) html += '<div class="promo"><b>Promo:</b> ' + esc(d.promo) + "</div>";
  html += "<p><b>Terms:</b> " + esc(d.ship) + " · Ends " + esc(d.ends) + " · Price via " + esc(d.source) + " · Checked " + esc(META.checked) + ".</p>" +
    "<p>" + esc(d.note) + "</p>" +
    '<p><a class="btn" href="' + esc(cheap.url) + '" target="_blank" rel="noopener">View at ' + esc(cheap.store) + " →</a> " +
    '<button class="btn star' + (shortlist.has(d.id) ? " saved" : "") + '" data-save="' + d.id + '" type="button">' + (shortlist.has(d.id) ? STAR + " Saved" : "Save to shortlist") + "</button></p>";
  return html;
}

async function openModal(id) {
  const d = DEALS.find((x) => x.id === id);
  if (!d) return;
  $("#sheet").innerHTML = modalHTML(d);
  $("#modal").hidden = false;
  $("#closeModal").addEventListener("click", closeModal);
  const chart = await import("./chart.js");
  chart.drawHistory($("#histChart"), d.hist);
}
function closeModal() { $("#modal").hidden = true; $("#sheet").innerHTML = ""; }

document.addEventListener("click", (e) => {
  const open = e.target.closest("[data-open]");
  if (open) { e.preventDefault(); openModal(open.dataset.open); return; }
  const save = e.target.closest("[data-save]");
  if (save) {
    const id = save.dataset.save;
    if (shortlist.has(id)) shortlist.delete(id); else shortlist.add(id);
    try { localStorage.setItem("ff-shortlist", JSON.stringify(Array.from(shortlist))); } catch (err) { /* private mode */ }
    render();
    if (!$("#modal").hidden) openModal(id);
  }
  if (e.target.id === "modal") closeModal();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

initControls();
render();
