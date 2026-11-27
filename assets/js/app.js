import { CONFIG, READING_LABELS } from "./config.js";
import { computeIndex, inputsFromSite, isFresh, MAX_READING_AGE_HOURS } from "./model.js";
import { lineChart, rainChart, gauge } from "./charts.js";
import { initGame } from "./game.js";

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LEVEL_COLOR = { low: "#2e7d5b", moderate: "#9a7a0c", elevated: "#c25a14", high: "#b3261e", none: "#6b7a7c" };
const LEVEL_LETTER = { low: "L", moderate: "M", elevated: "E", high: "H", none: "?" };
const fmtTime = (iso) => iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "—";
const hoursAgo = (iso, now = Date.now()) => (now - new Date(iso).getTime()) / 36e5;
const ago = (h) => h < 1 ? `${Math.max(1, Math.round(h * 60))} min ago` : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
function haversineKm(a, b) {
  const R = 6371, t = Math.PI / 180;
  const dLat = (b.lat - a.lat) * t, dLon = (b.lon - a.lon) * t;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const cToF = (c) => (c * 9) / 5 + 32;
const fmtValue = (key, r) => {
  const v = r.value;
  if (key === "water_temp") return `${v.toFixed(1)} °C (${cToF(v).toFixed(0)} °F)`;
  const unit = (r.unit || "").replace("degC", "°C").replace("ug/L", "µg/L").replace("ft^3/s", "ft³/s");
  return `${Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : v.toFixed(2)} ${unit}`;
};

/* ---------- state ---------- */
const state = { snapshot: null, mode: "loading", sites: [], waterbodies: [], selected: null, filter: "all", query: "", markers: new Map(), map: null, now: Date.now() };

/* ---------- data loading ---------- */
async function getJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

async function loadSnapshot() {
  let reason = "";
  try {
    const live = await getJSON(CONFIG.liveDataUrl);
    if (live.mode === "live" && live.sites?.length) return { snap: live, mode: "live" };
    reason = "The latest automated fetch could not retrieve USGS data" + (live.errors?.length ? ` (${live.errors.length} problems logged below)` : "") + ".";
    state.liveErrors = live.errors || [];
  } catch {
    reason = "No live snapshot has been generated yet (the GitHub Action creates data/latest.json).";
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
    renderStatewide();
    renderSnapshotInfo();
    initMap(boundary);
    setupSearch();
    renderResults();
    restoreFromHash();
  } catch (err) {
    console.error(err);
    $("#data-status").innerHTML = `<span class="pill pill-stale">Data failed to load</span><p>${esc(err.message)}. If you opened index.html directly from disk, run a local server instead (see README).</p>`;
  }
}

/* ---------- status + summaries ---------- */
function renderStatus(reason) {
  const s = state.snapshot, box = $("#data-status");
  if (state.mode === "live") {
    const h = hoursAgo(s.generated_at);
    const stale = h > CONFIG.staleAfterHours;
    box.innerHTML = `<span class="pill ${stale ? "pill-stale" : "pill-live"}">${stale ? "Live snapshot · out of date" : "Live snapshot"}</span>
      <p>USGS + Open-Meteo data fetched <b>${esc(fmtTime(s.generated_at))}</b> (${ago(h)}).${stale ? " The automatic update may have failed; values may not reflect current conditions." : ""}</p>`;
  } else {
    box.innerHTML = `<span class="pill pill-sample">Sample data</span><p>${esc(reason)}</p>`;
    $("#sample-banner").hidden = false;
    $("#sample-reason").textContent = reason;
  }
  const scored = state.sites.filter((x) => x.index);
  const counts = { high: 0, elevated: 0, moderate: 0, low: 0 };
  scored.forEach((x) => counts[x.index.level.key]++);
  $("#hero-stats").innerHTML = `
    <div><dt>Stations reporting</dt><dd>${state.sites.length}</dd></div>
    <div><dt>With an index</dt><dd>${scored.length}</dd></div>
    <div><dt>Elevated or high</dt><dd>${counts.high + counts.elevated}</dd></div>
    <div><dt>Mode</dt><dd>${state.mode === "live" ? "LIVE" : "SAMPLE"}</dd></div>`;
}

function renderStatewide() {
  const scored = state.sites.filter((x) => x.index);
  const temps = state.sites.map((s) => s.readings?.water_temp).filter((r) => r && isFresh(r, state.now));
  const warm = temps.length ? Math.max(...temps.map((r) => r.value)) : null;
  const warmSite = warm != null ? state.sites.find((s) => s.readings?.water_temp?.value === warm) : null;
  const top = [...scored].sort((a, b) => b.index.score - a.index.score)[0];
  $("#statewide").innerHTML = `
    <div class="stat"><div class="k">Stations in this snapshot</div><div class="v">${state.sites.length}</div></div>
    <div class="stat"><div class="k">Median index (scored stations)</div><div class="v">${scored.length ? median(scored.map((s) => s.index.score)) : "—"}</div></div>
    <div class="stat"><div class="k">Warmest water reading</div><div class="v">${warm != null ? warm.toFixed(1) + "°C" : "—"}</div>${warmSite ? `<button class="linkbtn fine" data-select="${esc(warmSite.id)}">${esc(warmSite.name)}</button>` : ""}</div>
    <div class="stat"><div class="k">Highest index</div><div class="v">${top ? top.index.score : "—"}</div>${top ? `<button class="linkbtn fine" data-select="${esc(top.id)}">${esc(top.name)}</button>` : ""}</div>`;
  $("#statewide").querySelectorAll("[data-select]").forEach((b) => b.addEventListener("click", () => select(b.dataset.select, true)));
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

function renderSnapshotInfo() {
  const s = state.snapshot;
  $("#snapshot-info").innerHTML = `<dl>
    <dt>Mode</dt><dd>${state.mode === "live" ? "Live (automated fetch)" : "SAMPLE — synthetic demonstration data"}</dd>
    <dt>Generated</dt><dd>${esc(fmtTime(s.generated_at))}</dd>
    <dt>Stations</dt><dd>${s.sites.length}</dd>
    <dt>Reading age limit</dt><dd>Readings older than ${MAX_READING_AGE_HOURS} h are shown but excluded from the index</dd>
  </dl>
  ${(s.notes || []).map((n) => `<p class="fine">• ${esc(n)}</p>`).join("")}`;
  const errs = [...(s.errors || []), ...(state.liveErrors || [])];
  if (errs.length) $("#fetch-errors").innerHTML = `<ul class="tight">${errs.slice(0, 20).map((e) => `<li><code>${esc(e)}</code></li>`).join("")}</ul>`;
}

/* ---------- map ---------- */
function initMap(boundary) {
  if (!window.L) { $("#map").innerHTML = `<p class="notice" style="margin:1rem">The map library failed to load. Use the list to explore locations.</p>`; return; }
  const bounds = L.latLngBounds(CONFIG.ncBounds);
  const map = L.map("map", { maxBounds: bounds.pad(0.25), minZoom: 6, zoomSnap: 0.25, scrollWheelZoom: false });
  map.fitBounds(bounds);
  // Re-measure once layout and fonts settle, and whenever the window changes size.
  const refit = () => { map.invalidateSize(); if (!state.selected) map.fitBounds(bounds); };
  setTimeout(refit, 300);
  window.addEventListener("resize", () => map.invalidateSize());
  L.tileLayer(CONFIG.tiles.url, { attribution: CONFIG.tiles.attribution, maxZoom: 16 }).addTo(map);
  map.on("focus", () => map.scrollWheelZoom.enable());
  map.on("blur", () => map.scrollWheelZoom.disable());

  if (boundary) {
    // Dim everything outside North Carolina so the state stays the focus.
    const polys = boundary.geometry.type === "MultiPolygon" ? boundary.geometry.coordinates : [boundary.geometry.coordinates];
    const holes = polys.map((p) => p[0].map(([x, y]) => [y, x]));
    L.polygon([[[90, -180], [90, 180], [-90, 180], [-90, -180]], ...holes], { stroke: false, fillColor: "#0f2a2e", fillOpacity: 0.35, interactive: false }).addTo(map);
    L.geoJSON(boundary, { style: { color: "#0f2a2e", weight: 2, fill: false }, interactive: false }).addTo(map);
  }

  for (const s of state.sites) {
    const lvl = s.index?.level.key || "none";
    const icon = L.divIcon({ className: "site-marker", html: `<i class="dot lvl-${lvl}">${LEVEL_LETTER[lvl]}</i>`, iconSize: [26, 26], iconAnchor: [13, 13] });
    const label = `${s.name}: ${s.index ? `${s.index.level.label} (${s.index.score})` : "no index"}`;
    const m = L.marker([s.lat, s.lon], { icon, title: label, alt: label, keyboard: false, riseOnHover: true, zIndexOffset: s.index ? s.index.score * 10 : 0 }).addTo(map);
    m.on("click", () => select(s.id, false));
    state.markers.set(s.id, m);
  }
  for (const w of state.waterbodies) {
    const icon = L.divIcon({ className: "wb-marker", html: `<i class="diamond"></i>`, iconSize: [16, 16], iconAnchor: [8, 8] });
    const m = L.marker([w.lat, w.lon], { icon, title: w.name, keyboard: false }).addTo(map);
    m.bindTooltip(w.name, { direction: "top", offset: [0, -6] });
    m.on("click", () => select(w.id, false));
    state.markers.set(w.id, m);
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

function allItems() {
  return [...state.sites, ...state.waterbodies];
}

function renderResults() {
  const q = state.query;
  let items = allItems().filter((it) => {
    if (state.filter !== "all") {
      if (it.kind !== "site" || it.index?.level.key !== state.filter) return false;
    }
    if (!q) return true;
    const hay = [it.name, it.id, it.county, it.basin, ...(it.aka || [])].join(" ").toLowerCase();
    return q.split(/\s+/).every((t) => hay.includes(t));
  });
  items.sort((a, b) => (b.kind === "waterbody") - (a.kind === "waterbody") || (b.index?.score ?? -1) - (a.index?.score ?? -1) || a.name.localeCompare(b.name));
  $("#result-count").textContent = `${items.length} location${items.length === 1 ? "" : "s"}`;
  $("#results").innerHTML = items.slice(0, 300).map((it) => {
    const lvl = it.kind === "site" ? (it.index?.level.key || "none") : null;
    const icon = it.kind === "site" ? `<i class="dot lvl-${lvl}" aria-hidden="true">${LEVEL_LETTER[lvl]}</i>` : `<i class="diamond" aria-hidden="true" style="margin:5px"></i>`;
    const meta = it.kind === "site"
      ? `${it.index ? `${it.index.level.label} · index ${it.index.score}` : "No index"}${it.county ? ` · ${esc(it.county)}` : ""}`
      : `${esc(it.type)} · ${esc(it.basin)} basin`;
    return `<li><button class="result" data-id="${esc(it.id)}" ${state.selected === it.id ? 'aria-current="true"' : ""}>${icon}<span class="r-name">${esc(it.name)}</span><span class="r-meta">${meta}</span></button></li>`;
  }).join("") || `<li class="fine" style="padding:.6rem">No matches. Try a lake name, river basin or county.</li>`;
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
  if (scroll) $("#dashboard").scrollIntoView();
  $("#dash-title").setAttribute("tabindex", "-1");
  if (scroll) $("#dash-title").focus({ preventScroll: true });
}

function restoreFromHash() {
  const m = location.hash.match(/^#loc=(.+)$/);
  if (m) select(decodeURIComponent(m[1]), true);
}

function readingsTable(site) {
  const rows = Object.entries(site.readings || {}).map(([k, r]) => {
    const h = hoursAgo(r.time, state.now);
    const fresh = isFresh(r, state.now);
    const label = READING_LABELS[k] || r.parameter_name || k;
    const tags = [
      r.approval_status ? `<span class="tag ${/prov/i.test(r.approval_status) ? "tag-prov" : ""}">${esc(r.approval_status)}</span>` : "",
      !fresh ? `<span class="tag tag-old">older than ${MAX_READING_AGE_HOURS} h · not used</span>` : "",
      r.qualifier ? `<span class="tag">qualifier: ${esc(Array.isArray(r.qualifier) ? r.qualifier.join(", ") : r.qualifier)}</span>` : "",
      k.startsWith("other_") ? `<span class="tag">unverified parameter · not used</span>` : "",
    ].join(" ");
    return `<tr><th scope="row">${esc(label)}<br><span class="fine mono">USGS ${esc(r.parameter_code)}</span></th><td class="num">${esc(fmtValue(k, r))}</td><td>${esc(fmtTime(r.time))}<br><span class="fine">${state.mode === "sample" ? "sample timestamp" : ago(h)}</span> ${tags}</td></tr>`;
  });
  const w = site.weather;
  if (w?.rain_7d_mm != null) rows.push(`<tr><th scope="row">Rainfall, past 7 days<br><span class="fine">${esc(w.source)}</span></th><td class="num">${w.rain_7d_mm} mm (${(w.rain_7d_mm / 25.4).toFixed(2)} in)</td><td>${esc(fmtTime(w.retrieved))}</td></tr>`);
  if (site.discharge_median_30d) rows.push(`<tr><th scope="row">Streamflow, 30-day median<br><span class="fine">computed from USGS daily means</span></th><td class="num">${Math.round(site.discharge_median_30d).toLocaleString()} ft³/s</td><td>—</td></tr>`);
  return `<div class="table-scroll"><table class="readings"><caption class="sr-only">Latest readings with timestamps and approval status</caption><thead><tr><th scope="col">Measurement</th><th scope="col">Value</th><th scope="col">When · status</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function indexCard(ix) {
  if (!ix) {
    return `<div class="panel card-pad"><h3 style="margin-top:0">No index for this station</h3><p>This station has no recent water-temperature reading (within ${MAX_READING_AGE_HOURS} h), so BloomWatch does not compute an index. Its other readings are shown for reference.</p></div>`;
  }
  const c = LEVEL_COLOR[ix.level.key];
  const factors = ix.factors.map((f) => `<div class="factor">
      <div class="factor-top"><span>${esc(f.label)} <span class="fine">· weight ${f.weight}</span></span><b class="mono">${f.score == null ? "no data" : f.score.toFixed(2)}</b></div>
      <div class="bar ${f.score == null ? "missing" : ""}" role="img" aria-label="${esc(f.label)}: ${f.score == null ? "no data" : Math.round(f.score * 100) + " percent"}">${f.score == null ? "" : `<span style="width:${Math.round(f.score * 100)}%"></span>`}</div>
    </div>`).join("");
  return `<div class="panel card-pad">
    <div class="gauge-wrap">
      ${gauge(ix.score, c)}
      <div class="gauge-score" aria-hidden="true">${ix.score}</div>
      <span class="level-badge" style="background:${c}">${LEVEL_LETTER[ix.level.key]} · ${ix.level.label}</span>
      <p class="sr-only">Bloom-Favorable Conditions Index ${ix.score} out of 100, level ${ix.level.label}, confidence ${ix.confidence}.</p>
      <p style="margin:.6rem 0 0">${esc(ix.level.text)}</p>
      <p class="conf">Confidence: <b>${ix.confidence}</b> <span class="fine">(${Math.round(ix.coverage * 100)}% of model weight had data)</span></p>
    </div>
    <h3>What's driving the score</h3>
    ${factors}
    <p class="fine">This is a conditions index, not a bloom or toxin detection. <a href="#model">How it works</a></p>
  </div>`;
}

function renderSite(s) {
  $("#dash-title").textContent = s.name;
  $("#dash-sub").innerHTML = `${state.mode === "sample" ? "<b>SAMPLE station — synthetic values.</b> " : ""}${state.mode === "sample" ? "Sample station" : "USGS station"} <span class="mono">${esc(s.id)}</span>${s.county ? ` · ${esc(s.county)}` : ""} · ${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}${s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">View on USGS Water Data</a>` : ""}`;
  const dash = $("#dash");
  dash.innerHTML = `<div class="dash-grid">${indexCard(s.index)}
    <div class="panel card-pad">
      <h3 style="margin-top:0">Latest readings</h3>
      ${readingsTable(s)}
      <h3>Trends</h3>
      <div class="charts" id="charts"></div>
    </div></div>`;
  const charts = $("#charts");
  const src = state.mode === "sample" ? "SAMPLE data." : "Source: USGS daily means (provisional data may change).";
  const t = s.trends?.water_temp?.map((r) => [r[0], r[1]]);
  lineChart(charts, { title: "Water temperature, daily mean (60 days)", unit: "°C", points: t, refLine: { value: 25, label: "25 °C: cyanobacteria favored" }, source: src });
  if (s.trends?.discharge?.length) lineChart(charts, { title: "Streamflow, daily mean (60 days)", unit: "ft³/s", points: s.trends.discharge.map((r) => [r[0], r[1]]), color: "#3fa7c9", source: src });
  rainChart(charts, { title: "Daily rainfall: past 14 days + 3-day forecast", days: s.weather?.daily, source: state.mode === "sample" ? "SAMPLE data." : "Source: Open-Meteo (modelled, CC BY 4.0)." });
}

async function renderWaterbody(w) {
  $("#dash-title").textContent = w.name;
  $("#dash-sub").innerHTML = `${esc(w.type)} · ${esc(w.basin)} basin · approximate center ${w.lat.toFixed(2)}, ${w.lon.toFixed(2)}`;
  const near = state.sites.map((s) => ({ s, d: haversineKm(w, s) })).filter((x) => x.d <= CONFIG.nearbyKm).sort((a, b) => a.d - b.d).slice(0, 8);
  $("#dash").innerHTML = `<div class="dash-grid">
    <div class="panel card-pad">
      <h3 style="margin-top:0">Nearest monitoring stations</h3>
      <p class="notice">Water bodies are listed for orientation. BloomWatch only scores locations with an in-water temperature sensor, so check the stations below — they may be upstream, downstream or on a tributary.</p>
      ${near.length ? `<ul class="nearby">${near.map(({ s, d }) => `<li><i class="dot lvl-${s.index?.level.key || "none"}" aria-hidden="true">${LEVEL_LETTER[s.index?.level.key || "none"]}</i> <button class="linkbtn" data-select="${esc(s.id)}">${esc(s.name)}</button> <span class="fine">· ${d.toFixed(0)} km · ${s.index ? `${s.index.level.label} (${s.index.score})` : "no index"}</span></li>`).join("")}</ul>` : `<p>No stations with bloom-relevant sensors within ${CONFIG.nearbyKm} km in this snapshot.</p>`}
      <p class="fine">See official reports for this area on the <a href="https://www.deq.nc.gov/about/divisions/water-resources/water-sciences-section/algal-blooms" target="_blank" rel="noopener">NC DEQ algal bloom dashboard</a>.</p>
    </div>
    <div class="panel card-pad"><h3 style="margin-top:0">Local weather</h3><div id="wb-weather" class="charts"><p class="fine">Loading live weather from Open-Meteo…</p></div></div>
  </div>`;
  $("#dash").querySelectorAll("[data-select]").forEach((b) => b.addEventListener("click", () => select(b.dataset.select, true)));
  const box = $("#wb-weather");
  try {
    const q = new URLSearchParams({ latitude: w.lat, longitude: w.lon, daily: "precipitation_sum,temperature_2m_max", past_days: 14, forecast_days: 3, timezone: "America/New_York", current: "temperature_2m,wind_speed_10m", wind_speed_unit: "mph" });
    const res = await fetch(`${CONFIG.openMeteoUrl}?${q}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    if (state.selected !== w.id) return;
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const days = d.daily.time.map((t, i) => ({ date: t, rain_mm: d.daily.precipitation_sum[i], forecast: t > today }));
    const rain7 = days.filter((x) => !x.forecast).slice(-7).reduce((a, x) => a + (x.rain_mm || 0), 0);
    box.innerHTML = `<div><p><b>Air temperature now:</b> ${d.current.temperature_2m} °C (${cToF(d.current.temperature_2m).toFixed(0)} °F) · <b>Wind:</b> ${d.current.wind_speed_10m} mph<br><b>Rain, past 7 days:</b> ${rain7.toFixed(1)} mm (${(rain7 / 25.4).toFixed(2)} in)</p>
      <p class="fine">Live from Open-Meteo at ${esc(fmtTime(d.current.time + ":00"))} (modelled weather, CC BY 4.0). Air temperature is not water temperature. Calm, hot weather after a rainy week is a classic bloom setup.</p></div>`;
    rainChart(box, { title: "Daily rainfall: past 14 days + 3-day forecast", days, source: "Source: Open-Meteo." });
  } catch (e) {
    box.innerHTML = `<p class="notice">Live weather could not be loaded (${esc(e.message)}). No values are shown rather than guessing.</p>`;
  }
}

/* ---------- nav ---------- */
function setupNav() {
  const btn = $(".nav-toggle"), nav = $("#site-nav");
  btn.addEventListener("click", () => { const open = nav.classList.toggle("open"); btn.setAttribute("aria-expanded", open); });
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); } });
}

boot();
