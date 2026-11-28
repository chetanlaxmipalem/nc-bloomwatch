/**
 * Tiny dependency-free SVG charts. Every chart also renders an accessible
 * data table inside <details> so screen-reader users get the same numbers.
 */
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function niceTicks(min, max, n = 4) {
  if (min === max) { min -= 1; max += 1; }
  const step0 = (max - min) / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
const fmtDate = (d) => new Date(d + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });

function shell(container, title, caption) {
  const wrap = document.createElement("figure");
  wrap.className = "chart";
  wrap.style.margin = "0";
  wrap.innerHTML = `<h4>${esc(title)}</h4>`;
  container.appendChild(wrap);
  return wrap;
}

function table(wrap, headers, rows, caption) {
  const d = document.createElement("details");
  d.innerHTML = `<summary>Show the numbers</summary><table><caption class="sr-only">${esc(caption)}</caption><thead><tr>${headers.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  wrap.appendChild(d);
}

/** points: [[isoDate, value], ...] */
export function lineChart(container, { title, unit, points, color = "#0b6b74", refLine, source }) {
  const wrap = shell(container, title);
  if (!points || points.length < 2) {
    wrap.insertAdjacentHTML("beforeend", `<div class="chart-empty">There isn't enough history from this sensor to draw a chart.</div>`);
    return;
  }
  const W = 520, H = 220, m = { t: 12, r: 14, b: 26, l: 44 };
  const xs = points.map((p) => new Date(p[0]).getTime()), ys = points.map((p) => p[1]);
  const yVals = refLine ? [...ys, refLine.value] : ys;
  const ticks = niceTicks(Math.min(...yVals), Math.max(...yVals));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const X = (x) => m.l + ((x - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
  const Y = (y) => H - m.b - ((y - y0) / (y1 - y0 || 1)) * (H - m.t - m.b);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${title}, ${points.length} daily values from ${points[0][0]} to ${points.at(-1)[0]}, ranging ${Math.min(...ys).toFixed(1)} to ${Math.max(...ys).toFixed(1)} ${unit}.` }, null);
  const grid = el("g", { class: "grid" }, svg), axis = el("g", { class: "axis" }, svg);
  ticks.forEach((t) => {
    el("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, grid);
    el("text", { x: m.l - 6, y: Y(t) + 3, "text-anchor": "end" }, axis).textContent = t;
  });
  [0, Math.floor(points.length / 2), points.length - 1].forEach((i) => {
    el("text", { x: X(xs[i]), y: H - 8, "text-anchor": i === 0 ? "start" : i === points.length - 1 ? "end" : "middle" }, axis).textContent = fmtDate(points[i][0]);
  });
  el("text", { x: 4, y: 10 }, axis).textContent = unit;
  if (refLine) {
    el("line", { x1: m.l, x2: W - m.r, y1: Y(refLine.value), y2: Y(refLine.value), stroke: "#c4591a", "stroke-dasharray": "5 4", "stroke-width": 1.5 }, svg);
    el("text", { x: W - m.r, y: Y(refLine.value) - 4, "text-anchor": "end", fill: "#c4591a", "font-size": 10, "font-family": "Public Sans, sans-serif" }, svg).textContent = refLine.label;
  }
  const d = points.map((p, i) => `${i ? "L" : "M"}${X(xs[i]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  el("path", { d: d + `L${X(x1)},${H - m.b}L${X(x0)},${H - m.b}Z`, fill: color, opacity: 0.08 }, svg);
  el("path", { d, fill: "none", stroke: color, "stroke-width": 2.2, "stroke-linejoin": "round" }, svg);
  points.forEach((p, i) => {
    const c = el("circle", { cx: X(xs[i]), cy: Y(p[1]), r: 6, fill: "transparent" }, svg);
    el("title", {}, c).textContent = `${p[0]}: ${p[1]} ${unit}`;
  });
  const last = points.at(-1);
  el("circle", { cx: X(x1), cy: Y(last[1]), r: 4, fill: color }, svg);
  wrap.appendChild(svg);
  if (source) wrap.insertAdjacentHTML("beforeend", `<p class="fine" style="margin:.3rem 0 0">${source}</p>`);
  table(wrap, ["Date", `Value (${unit})`], points.map((p) => [p[0], p[1]]), title);
}

/** days: [{date, rain_mm, forecast}] */
export function rainChart(container, { title, days, source }) {
  const wrap = shell(container, title);
  if (!days || !days.length) {
    wrap.insertAdjacentHTML("beforeend", `<div class="chart-empty">No rain data for this spot.</div>`);
    return;
  }
  const W = 520, H = 200, m = { t: 12, r: 10, b: 26, l: 36 };
  const vals = days.map((d) => d.rain_mm ?? 0);
  const ticks = niceTicks(0, Math.max(5, ...vals));
  const ymax = ticks.at(-1);
  const bw = (W - m.l - m.r) / days.length;
  const Y = (v) => H - m.b - (v / ymax) * (H - m.t - m.b);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${title}. Past ${days.filter((d) => !d.forecast).length} days and ${days.filter((d) => d.forecast).length} forecast days.` });
  const defs = el("defs", {}, svg);
  const pat = el("pattern", { id: "hatch", width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("rect", { width: 6, height: 6, fill: "#d6eaee" }, pat);
  el("line", { x1: 0, y1: 0, x2: 0, y2: 6, stroke: "#2b7a8c", "stroke-width": 3 }, pat);
  const grid = el("g", { class: "grid" }, svg), axis = el("g", { class: "axis" }, svg);
  ticks.forEach((t) => { el("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, grid); el("text", { x: m.l - 6, y: Y(t) + 3, "text-anchor": "end" }, axis).textContent = t; });
  el("text", { x: 4, y: 10 }, axis).textContent = "mm";
  days.forEach((d, i) => {
    const v = d.rain_mm ?? 0;
    const r = el("rect", { x: m.l + i * bw + 2, y: Y(v), width: Math.max(1, bw - 4), height: H - m.b - Y(v), rx: 2, fill: d.forecast ? "url(#hatch)" : "#2b7a8c" }, svg);
    el("title", {}, r).textContent = `${d.date}${d.forecast ? " (forecast)" : ""}: ${d.rain_mm ?? "no data"} mm`;
    if (i % 3 === 0 || (i === days.length - 1 && i % 3 >= 2)) el("text", { x: m.l + i * bw + bw / 2, y: H - 8, "text-anchor": "middle" }, axis).textContent = fmtDate(d.date);
  });
  wrap.appendChild(svg);
  wrap.insertAdjacentHTML("beforeend", `<p class="fine" style="margin:.3rem 0 0">Solid bars are past days. Striped bars are the forecast. ${source || ""}</p>`);
  table(wrap, ["Date", "Rain (mm)", "Type"], days.map((d) => [d.date, d.rain_mm ?? "—", d.forecast ? "forecast" : "observed/modelled"]), title);
}

/** Semi-circle gauge */
export function gauge(score, color) {
  const a = Math.PI * (1 - score / 100);
  const x = 100 + 80 * Math.cos(a), y = 100 - 80 * Math.sin(a);
  return `<svg viewBox="0 0 200 115" aria-hidden="true">
    <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#efe8d6" stroke-width="16" stroke-linecap="round"/>
    <path d="M20 100 A80 80 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="16" stroke-linecap="round"/>
    <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#fff" stroke="${color}" stroke-width="3"/>
  </svg>`;
}
