import { CONFIG, READING_LABELS } from "./config.js";
import { computeIndex, inputsFromSite, isFresh, MAX_READING_AGE_HOURS } from "./model.js";
import { lineChart, rainChart } from "./charts.js";
import { initGame } from "./game.js";

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LEVEL_COLOR = { low: "#2f7d4f", moderate: "#9a7400", elevated: "#c4591a", high: "#b42318", none: "#66767b" };
const LEVEL_LETTER = { low: "L", moderate: "M", elevated: "E", high: "H", none: "?" };
const fmtTime = (iso) => iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "unknown time";
const hoursAgo = (iso, now = Date.now()) => (now - new Date(iso).getTime()) / 36e5;
const ago = (h) => h < 1 ? "less than an hour ago" : h < 1.5 ? "1 hour ago" : h < 48 ? `${Math.round(h)} hours ago` : `${Math.round(h / 24)} days ago`;
function haversineKm(a, b) {
  const R = 6371, t = Math.PI / 180;
  const dLat = (b.lat - a.lat) * t, dLon = (b.lon - a.lon) * t;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const cToF = (c) => (c * 9) / 5 + 32;
const kmToMi = (km) => km * 0.621371;
const fmtValue = (key, r) => {
  const v = r.value;
  if (key === "water_temp") return `${cToF(v).toFixed(0)} °F (${v.toFixed(1)} °C)`;
  if (key === "discharge") return `${Math.round(v).toLocaleString()} cubic feet per second`;
  const unit = (r.unit || "").replace("degC", "°C").replace("ug/L", "µg/L").replace("std units", "").trim();
  return `${Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : v.toFixed(1)} ${unit}`.trim();
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** One plain sentence explaining what a reading means. */
function meaning(key, v, site) {
  switch (key) {
    case "water_temp":
      return v >= 25 ? "Warm enough for blue-green algae to grow fast." : v >= 20 ? "Warm. Algae can grow well." : v >= 15 ? "Cool. Algae grow slowly." : "Cold. Little algae growth expected.";
    case "chlorophyll":
      return v >= 40 ? "Green pigment in algae. This is above NC's limit of 40." : "Green pigment in algae, estimated by a sensor. NC's limit is 40.";
    case "phycocyanin":
      return "A blue pigment made by blue-green algae.";
    case "do_pct":
      return v > 110 ? "More oxygen than normal, a sign algae are photosynthesizing hard." : v < 80 ? "Less oxygen than normal, which stresses fish." : "Oxygen is in the normal range.";
    case "do_mgl":
      return v < 5 ? "Low. NC aims to keep oxygen at 5 or higher for fish." : "Oxygen fish need to breathe. NC aims for 5 or higher.";
    case "ph":
      return v > 9 ? "Above NC's range of 6 to 9. Heavy algae growth can push pH up." : v >= 8 ? "On the high side, which can happen when algae are busy." : "In the normal range.";
    case "nitrate":
      return "Nitrogen from fertilizer, waste and runoff. Algae feed on it.";
    case "discharge":
      return site.discharge_median_30d ? `About ${Math.round((v / site.discharge_median_30d) * 100)}% of this month's usual flow.` : "How much water is flowing past the sensor.";
    default:
      return "";
  }
}

/* ---------- state ---------- */
const state = { snapshot: null, mode: "loading", sites: [], waterbodies: [], selected: null, filter: "all", query: "", map: null, now: Date.now() };

/* ---------- data loading ---------- */
async function getJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`Couldn't load ${url} (HTTP ${r.status})`);
  return r.json();
}

async function loadSnapshot() {
  let reason = "";
  try {
    const live = await getJSON(CONFIG.liveDataUrl);
    if (live.mode === "live" && live.sites?.length) return { snap: live, mode: "live" };
    reason = "The last automatic update couldn't reach USGS. Details are at the bottom of the page.";
    state.liveErrors = live.errors || [];
  } catch {
    reason = "Live readings haven't been downloaded yet.";
  }
  const sample = await getJSON(CONFIG.sampleDataUrl);
  return { snap: sample, mode: "sample", reason };
}

/* ---------- boot ---------- */
async function boot() {
  setupNav();
  initGame($("#game-root"));
  try {
    const [{ snap, mode, reason }, wb, boundary] = await Promise.all([
      loadSnapshot(), getJSON(CONFIG.waterbodiesUrl), getJSON(CONFIG.boundaryUrl).catch(() => null),
    ]);
    state.snapshot = snap; state.mode = mode;
    state.now = mode === "sample" ? Date.parse(snap.generated_at) : Date.now();
    state.sites = snap.sites.map((s) => ({ ...s, kind: "site", index: computeIndex(inputsFromSite(s, state.now)) }));
    state.waterbodies = wb.waterbodies.map((w, i) => ({ ...w, id: `WB-${i}`, kind: "waterbody" }));
    renderStatus(reason);
    renderHero();
    renderStatewide();
    renderSnapshotInfo();
    initMap(boundary);
    setupSearch();
    renderResults();
    restoreFromHash();
  } catch (err) {
    console.error(err);
    $("#hero-summary").textContent = "We couldn't load any data.";
    $("#data-status").textContent = `${err.message}. If you opened index.html straight from your computer, start a local server instead (the README explains how).`;
  }
}

/* ---------- status + summaries ---------- */
function renderStatus(reason) {
  const s = state.snapshot, box = $("#data-status");
  if (state.mode === "live") {
    const h = hoursAgo(s.generated_at);
    const stale = h > CONFIG.staleAfterHours;
    box.innerHTML = stale
      ? `<span class="badge badge-stale">Out of date</span>Last updated ${ago(h)}. The automatic update may have stopped, so these readings may not match today's conditions.`
      : `<span class="badge badge-live">Live</span>Updated ${ago(h)} from USGS sensors and Open-Meteo weather.`;
  } else {
    box.innerHTML = `<span class="badge badge-sample">Practice data</span>${esc(reason)}`;
    $("#sample-banner").hidden = false;
    $("#sample-reason").textContent = reason;
  }
}

/** The hero's one-sentence summary and the Secchi disk depth. */
function renderHero() {
  const scored = state.sites.filter((x) => x.index);
  const lined = scored.filter((x) => ["high", "elevated"].includes(x.index.level.key)).length;
  const where = state.mode === "sample" ? "practice sensors" : "sensors in North Carolina waters";
  $("#hero-summary").innerHTML = scored.length
    ? `Right now, <strong>${lined} of ${scored.length}</strong> ${where} have elevated or high screening scores. Missing inputs can change these categories.`
    : "Right now, none of the sensors we checked have a recent water temperature, so we can't score them.";
  // Murkier water = the disk disappears sooner. Purely illustrative.
  const avg = scored.length ? scored.reduce((a, s) => a + s.index.score, 0) / scored.length : 30;
  const depth = 330 - (avg / 100) * 190; // shallow when risky
  requestAnimationFrame(() => {
    $("#disk").setAttribute("transform", `translate(120 ${depth.toFixed(0)})`);
    $("#rope").setAttribute("y2", depth.toFixed(0));
    $("#murk").setAttribute("opacity", (avg / 100 * 0.55).toFixed(2));
  });
}

function renderStatewide() {
  const scored = state.sites.filter((x) => x.index);
  const temps = state.sites.filter((s) => s.readings?.water_temp && isFresh(s.readings.water_temp, state.now));
  const warmSite = temps.sort((a, b) => b.readings.water_temp.value - a.readings.water_temp.value)[0];
  const top = [...scored].sort((a, b) => b.index.score - a.index.score)[0];
  const parts = [`We're tracking ${plural(state.sites.length, "sensor")} across the state, and ${scored.length} of them have enough data for a score.`];
  if (top) parts.push(`The highest score is ${top.index.score}, at <button class="linkbtn" data-select="${esc(top.id)}">${esc(top.name)}</button>.`);
  if (warmSite) parts.push(`The warmest water is ${cToF(warmSite.readings.water_temp.value).toFixed(0)} °F, at <button class="linkbtn" data-select="${esc(warmSite.id)}">${esc(warmSite.name)}</button>.`);
  $("#statewide").innerHTML = parts.join(" ");
  $("#statewide").querySelectorAll("[data-select]").forEach((b) => b.addEventListener("click", () => select(b.dataset.select, true)));
}

function renderSnapshotInfo() {
  const s = state.snapshot;
  $("#snapshot-info").innerHTML = `<dl>
    <dt>Type</dt><dd>${state.mode === "live" ? "Live readings, downloaded automatically" : "Practice data (made up, for demonstration)"}</dd>
    <dt>Downloaded</dt><dd>${esc(fmtTime(s.generated_at))}</dd>
    <dt>Sensors</dt><dd>${s.sites.length}</dd>
    <dt>Old readings</dt><dd>Readings more than ${MAX_READING_AGE_HOURS} hours old, with invalid times, or dated in the future are left out of the score.</dd>
  </dl>
  <ul class="plain-list fine">${(s.notes || []).map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`;
  const errs = [...(s.errors || []), ...(state.liveErrors || [])];
  if (errs.length) $("#fetch-errors").innerHTML = `<ul class="plain-list">${errs.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join("")}</ul>`;
}

/* ---------- map ---------- */
function initMap(boundary) {
  if (!window.L) { $("#map").innerHTML = `<p class="notice" style="margin:1rem">The map didn't load. You can still use the list to pick a place.</p>`; return; }
  const bounds = L.latLngBounds(CONFIG.ncBounds);
  const map = L.map("map", { maxBounds: bounds.pad(0.25), minZoom: 6, zoomSnap: 0.25, scrollWheelZoom: false });
  map.fitBounds(bounds);
  const refit = () => { map.invalidateSize(); if (!state.selected) map.fitBounds(bounds); };
  setTimeout(refit, 300);
  window.addEventListener("resize", () => map.invalidateSize());
  L.tileLayer(CONFIG.tiles.url, { attribution: CONFIG.tiles.attribution, maxZoom: 16 }).addTo(map);
  map.on("focus", () => map.scrollWheelZoom.enable());
  map.on("blur", () => map.scrollWheelZoom.disable());

  if (boundary) {
    // Shade everything outside North Carolina so the state stays the focus.
    const polys = boundary.geometry.type === "MultiPolygon" ? boundary.geometry.coordinates : [boundary.geometry.coordinates];
    const holes = polys.map((p) => p[0].map(([x, y]) => [y, x]));
    L.polygon([[[90, -180], [90, 180], [-90, 180], [-90, -180]], ...holes], { stroke: false, fillColor: "#0e3446", fillOpacity: 0.4, interactive: false }).addTo(map);
    L.geoJSON(boundary, { style: { color: "#0e3446", weight: 2, fill: false }, interactive: false }).addTo(map);
  }

  for (const s of state.sites) {
    const lvl = s.index?.level.key || "none";
    const icon = L.divIcon({ className: "site-marker", html: `<i class="dot lvl-${lvl}">${LEVEL_LETTER[lvl]}</i>`, iconSize: [26, 26], iconAnchor: [13, 13] });
    const label = `${s.name}: ${s.index ? `${s.index.level.label} screening category, score ${s.index.score}` : "not enough data"}`;
    const m = L.marker([s.lat, s.lon], { icon, title: label, alt: label, keyboard: false, riseOnHover: true, zIndexOffset: s.index ? s.index.score * 10 : 0 }).addTo(map);
    m.on("click", () => select(s.id, false));
  }
  for (const w of state.waterbodies) {
    const icon = L.divIcon({ className: "wb-marker", html: `<i class="diamond"></i>`, iconSize: [16, 16], iconAnchor: [8, 8] });
    const m = L.marker([w.lat, w.lon], { icon, title: w.name, keyboard: false }).addTo(map);
    m.bindTooltip(w.name, { direction: "top", offset: [0, -6] });
    m.on("click", () => select(w.id, false));
  }
  state.map = map;
}

/* ---------- search + list ---------- */
function setupSearch() {
  $("#search").addEventListener("input", (e) => { state.query = e.target.value.trim().toLowerCase(); renderResults(); });
  document.querySelectorAll(".chip").forEach((c) => c.addEventListener("click", () => {
    state.filter = c.dataset.level;
    document.querySelectorAll(".chip").forEach((x) => { const on = x === c; x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", on); });
    renderResults();
  }));
}

const allItems = () => [...state.sites, ...state.waterbodies];

function renderResults() {
  const q = state.query;
  const items = allItems().filter((it) => {
    if (state.filter !== "all" && (it.kind !== "site" || it.index?.level.key !== state.filter)) return false;
    if (!q) return true;
    const hay = [it.name, it.id, it.county, it.basin, ...(it.aka || [])].join(" ").toLowerCase();
    return q.split(/\s+/).every((t) => hay.includes(t));
  });
  items.sort((a, b) => (b.kind === "waterbody") - (a.kind === "waterbody") || (b.index?.score ?? -1) - (a.index?.score ?? -1) || a.name.localeCompare(b.name));
  $("#result-count").textContent = items.length ? `${plural(items.length, "place")}` : "";
  $("#results").innerHTML = items.slice(0, 300).map((it) => {
    const lvl = it.kind === "site" ? (it.index?.level.key || "none") : null;
    const icon = it.kind === "site" ? `<i class="dot lvl-${lvl}" aria-hidden="true">${LEVEL_LETTER[lvl]}</i>` : `<i class="diamond" aria-hidden="true" style="margin:5px"></i>`;
    const meta = it.kind === "site"
      ? `${it.index ? `${it.index.level.label} screening category, score ${it.index.score}` : "Not enough data to score"}${it.county ? `, ${esc(it.county)}` : ""}`
      : `${esc(it.type)} in the ${esc(it.basin)} basin`;
    return `<li><button class="result" data-id="${esc(it.id)}" ${state.selected === it.id ? 'aria-current="true"' : ""}>${icon}<span class="r-name">${esc(it.name)}</span><span class="r-meta">${meta}</span></button></li>`;
  }).join("") || `<li style="padding:.8rem .3rem">Nothing matches that. Try a lake name, a river basin like "Neuse", or a county.</li>`;
  $("#results").querySelectorAll(".result").forEach((b) => b.addEventListener("click", () => select(b.dataset.id, true)));
}

/* ---------- selection + dashboard ---------- */
function select(id, scroll) {
  const it = allItems().find((x) => x.id === id);
  if (!it) return;
  state.selected = id;
  history.replaceState(null, "", `#loc=${encodeURIComponent(id)}`);
  renderResults();
  if (state.map) state.map.flyTo([it.lat, it.lon], Math.max(state.map.getZoom(), 9), { duration: 0.6 });
  it.kind === "site" ? renderSite(it) : renderWaterbody(it);
  $("#dash-title").setAttribute("tabindex", "-1");
  if (scroll) { $("#dashboard").scrollIntoView(); $("#dash-title").focus({ preventScroll: true }); }
}

function restoreFromHash() {
  const m = location.hash.match(/^#loc=(.+)$/);
  if (m) select(decodeURIComponent(m[1]), true);
}

function readingsTable(site) {
  const rows = Object.entries(site.readings || {}).map(([k, r]) => {
    const fresh = isFresh(r, state.now);
    const label = READING_LABELS[k] || r.parameter_name || `USGS code ${r.parameter_code}`;
    const when = state.mode === "sample" ? "Practice reading" : `${ago(hoursAgo(r.time, state.now))}`;
    const tags = [
      /prov/i.test(r.approval_status || "") ? `<span class="tag tag-prov" title="USGS hasn't finished checking this value, so it could change.">Provisional</span>` : "",
      !fresh ? `<span class="tag tag-old">Outside valid reading window</span>` : "",
      r.qualifier ? `<span class="tag">USGS note: ${esc(Array.isArray(r.qualifier) ? r.qualifier.join(", ") : r.qualifier)}</span>` : "",
      k.startsWith("other_") ? `<span class="tag">Not used in the score</span>` : "",
    ].join(" ");
    return `<tr><th scope="row"><span class="what">${esc(label)}</span><span class="meaning">${esc(meaning(k, r.value, site))}</span></th><td class="num">${esc(fmtValue(k, r))}</td><td><span title="${esc(r.time)}">${esc(when)}</span><br>${tags}</td></tr>`;
  });
  const w = site.weather;
  if (w?.rain_7d_mm != null) rows.push(`<tr><th scope="row"><span class="what">Rain in the past week</span><span class="meaning">From weather models, not a rain gauge.</span></th><td class="num">${(w.rain_7d_mm / 25.4).toFixed(1)} in (${w.rain_7d_mm} mm)</td><td>${state.mode === "sample" ? "Practice reading" : ago(hoursAgo(w.retrieved))}</td></tr>`);
  return `<table class="readings"><caption class="sr-only">Latest readings, what they mean, and when they were taken</caption><thead><tr><th scope="col">Reading</th><th scope="col">Value</th><th scope="col">Taken</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

function scorePanel(ix) {
  if (!ix) {
    return `<div class="panel"><h3>Not enough data to score</h3><p>This sensor hasn't sent a water temperature in the last ${MAX_READING_AGE_HOURS} hours, and we don't score a place without one. Its other readings are still listed here.</p></div>`;
  }
  const c = LEVEL_COLOR[ix.level.key];
  const factors = ix.factors.map((f) => `<div class="factor">
      <div class="factor-top"><span>${esc(f.label)}</span><b>${f.score == null ? "Not measured" : `${Math.round(f.score * f.weight)} of ${f.weight}`}</b></div>
      <div class="bar ${f.score == null ? "missing" : ""}" role="img" aria-label="${esc(f.label)}: ${f.score == null ? "not measured" : `${Math.round(f.score * f.weight)} of ${f.weight} points`}">${f.score == null ? "" : `<span style="width:${Math.round(f.score * 100)}%"></span>`}</div>
    </div>`).join("");
  return `<div class="panel">
    <h3>Bloom-favorable conditions</h3>
    <div class="score-head"><span class="score-num">${ix.score}</span><span class="score-of">out of 100</span>
      <span class="level-badge" style="background:${c}">${LEVEL_LETTER[ix.level.key]} ${ix.level.label}</span></div>
    <div class="scale" aria-hidden="true"><i style="left:calc(${ix.score}% - 2px)"></i></div>
    <div class="scale-labels" aria-hidden="true"><span>Low</span><span>Moderate</span><span>Elevated</span><span>High</span></div>
    <p class="score-text">${esc(ix.level.text)}</p>
    <p class="fine"><b>Measurement coverage: ${Math.round(ix.coverage * 100)}%</b> of the model's factor weight is represented. This is not model accuracy.</p>
    <div class="notice uncertainty-note">
      <b>Missing-data sensitivity: ${ix.uncertainty.roundedLow}–${ix.uncertainty.roundedHigh} / 100</b>
      <p>${ix.uncertainty.categoryUncertain ? "The screening category could change if unmeasured factors or algae signals were known." : "The calculated category does not change across these mathematical bounds."}</p>
      <p class="fine">Not a probability, confidence interval, or water-safety assessment. Some represented factors may still rely on incomplete algae signals.</p>
    </div>
    <h3>Where the points come from</h3>
    ${factors}
    <p class="fine">This is an educational screening score, not a test result. <a href="#research">See our historical tests and their limitations</a>.</p>
  </div>`;
}

function renderSite(s) {
  $("#dash-title").textContent = s.name;
  const bits = [];
  if (state.mode === "sample") bits.push("<b>Practice sensor with made-up readings.</b>");
  else bits.push(`USGS sensor ${esc(s.id.replace("USGS-", ""))}${s.county ? ` in ${esc(s.county)}` : ""}.`);
  if (s.url) bits.push(`<a href="${esc(s.url)}" target="_blank" rel="noopener">See this sensor on the USGS site</a>.`);
  $("#dash-sub").innerHTML = bits.join(" ");
  $("#dash").innerHTML = `<div class="dash-grid">${scorePanel(s.index)}
    <div class="panel">
      <h3>Latest readings</h3>
      ${readingsTable(s)}
      <h3>The last two months</h3>
      <div class="charts" id="charts"></div>
    </div></div>`;
  const charts = $("#charts");
  const src = state.mode === "sample" ? "Practice data." : "Daily averages from USGS. Recent values may still be corrected.";
  const t = s.trends?.water_temp?.map((r) => [r[0], +cToF(r[1]).toFixed(1)]);
  lineChart(charts, { title: "Water temperature", unit: "°F", points: t, refLine: { value: 77, label: "77 °F: blue-green algae thrive" }, source: src });
  if (s.trends?.discharge?.length) lineChart(charts, { title: "How much water is flowing", unit: "ft³/s", points: s.trends.discharge.map((r) => [r[0], r[1]]), color: "#2b7a8c", source: src });
  rainChart(charts, { title: "Rain: last 14 days and next 3", days: s.weather?.daily, source: state.mode === "sample" ? "Practice data." : "From Open-Meteo weather models." });
}

async function renderWaterbody(w) {
  $("#dash-title").textContent = w.name;
  $("#dash-sub").textContent = `${w.type} in the ${w.basin} river basin. The map pin marks roughly the middle.`;
  const near = state.sites.map((s) => ({ s, d: haversineKm(w, s) })).filter((x) => x.d <= CONFIG.nearbyKm).sort((a, b) => a.d - b.d).slice(0, 8);
  $("#dash").innerHTML = `<div class="dash-grid">
    <div class="panel">
      <h3>Closest sensors</h3>
      <p class="notice">We can only score places with a temperature sensor in the water. These are the nearest ones. Some may be upstream or on a creek that feeds in.</p>
      ${near.length ? `<ul class="nearby">${near.map(({ s, d }) => `<li><i class="dot lvl-${s.index?.level.key || "none"}" aria-hidden="true">${LEVEL_LETTER[s.index?.level.key || "none"]}</i><button class="linkbtn" data-select="${esc(s.id)}">${esc(s.name)}</button><span class="fine">${kmToMi(d).toFixed(0)} miles away, ${s.index ? `${s.index.level.label.toLowerCase()} screening score (${s.index.score})` : "not enough data"}</span></li>`).join("")}</ul>` : `<p>There aren't any sensors within ${Math.round(kmToMi(CONFIG.nearbyKm))} miles right now.</p>`}
      <p class="fine">For official reports here, check the <a href="https://www.deq.nc.gov/about/divisions/water-resources/water-sciences-section/algal-blooms" target="_blank" rel="noopener">NC DEQ algal bloom page</a>.</p>
    </div>
    <div class="panel"><h3>Weather here</h3><div id="wb-weather"><p class="fine">Getting the latest weather…</p></div></div>
  </div>`;
  $("#dash").querySelectorAll("[data-select]").forEach((b) => b.addEventListener("click", () => select(b.dataset.select, true)));
  const box = $("#wb-weather");
  try {
    const q = new URLSearchParams({ latitude: w.lat, longitude: w.lon, daily: "precipitation_sum,temperature_2m_max", past_days: 14, forecast_days: 3, timezone: "America/New_York", current: "temperature_2m,wind_speed_10m", wind_speed_unit: "mph", temperature_unit: "fahrenheit" });
    const res = await fetch(`${CONFIG.openMeteoUrl}?${q}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    if (state.selected !== w.id) return;
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const days = d.daily.time.map((t, i) => ({ date: t, rain_mm: d.daily.precipitation_sum[i], forecast: t > today }));
    const rain7 = days.filter((x) => !x.forecast).slice(-7).reduce((a, x) => a + (x.rain_mm || 0), 0);
    box.innerHTML = `<p>It's <b>${Math.round(d.current.temperature_2m)} °F</b> with wind at <b>${Math.round(d.current.wind_speed_10m)} mph</b>. About <b>${(rain7 / 25.4).toFixed(1)} inches</b> of rain fell in the past week.</p>
      <p class="fine">Hot, calm days after a rainy week are a classic setup for a bloom. Keep in mind air temperature isn't water temperature. Weather from Open-Meteo models, as of ${esc(fmtTime(d.current.time + ":00"))}.</p>`;
    const wrap = document.createElement("div"); wrap.className = "charts"; wrap.style.gridTemplateColumns = "1fr"; box.appendChild(wrap);
    rainChart(wrap, { title: "Rain: last 14 days and next 3", days, source: "From Open-Meteo weather models." });
  } catch (e) {
    box.innerHTML = `<p class="notice">The weather service didn't respond (${esc(e.message)}). Try again in a minute. We'd rather show nothing than guess.</p>`;
  }
}

/* ---------- nav ---------- */
function setupNav() {
  const btn = $(".nav-toggle"), nav = $("#site-nav");
  btn.addEventListener("click", () => { const open = nav.classList.toggle("open"); btn.setAttribute("aria-expanded", open); });
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); } });
}

boot();
