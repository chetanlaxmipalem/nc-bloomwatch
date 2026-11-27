/**
 * Runoff Rescue — a short decision game about nutrient runoff.
 * Each choice is "good", "ok" or "bad". Points: good 10, ok 5, bad 0.
 * `risk` is a 0–100 illustrative lake bloom-risk meter (a teaching device, not data).
 */
const SCENARIOS = [
  {
    q: "Your lawn looks pale this spring, and thunderstorms are forecast for tomorrow.",
    context: "Fertilizer that lands on pavement or gets hit by heavy rain can wash straight into storm drains.",
    choices: [
      { t: "Fertilize today so the rain waters it in.", v: "bad", d: +12, why: "Heavy rain right after fertilizing is one of the fastest ways to send nitrogen and phosphorus into streams. Most of it never reaches the roots." },
      { t: "Get a soil test from the NC Department of Agriculture first, then apply only what it recommends on a dry-forecast day.", v: "good", d: -10, why: "Soil tests often show NC lawns already have enough phosphorus. Applying only what's needed, when no storm is coming, keeps nutrients on the lawn and out of the lake." },
      { t: "Fertilize today, but sweep stray granules off the driveway afterward.", v: "ok", d: +4, why: "Sweeping helps — granules on pavement are a direct path to storm drains. But the storm will still wash fertilizer off the lawn itself." },
    ],
  },
  {
    q: "On a greenway walk along a creek, your dog poops. You forgot a bag.",
    context: "In most NC towns, storm drains and creeks get no treatment before reaching lakes and rivers.",
    choices: [
      { t: "Leave it — it's natural and will break down.", v: "bad", d: +10, why: "Pet waste isn't like wildlife droppings in a natural balance: there's a lot of it in neighborhoods. It adds nutrients and bacteria that rain flushes into the creek." },
      { t: "Grab a bag from the greenway station (or come back with one) and put it in the trash.", v: "good", d: -8, why: "Bagging and trashing pet waste removes the nutrients and bacteria completely. Small habit, big watershed effect." },
      { t: "Kick it off the trail into the grass.", v: "ok", d: +3, why: "Better than the middle of a paved trail, but the waste still sits near the creek, and runoff can carry it in during the next rain." },
    ],
  },
  {
    q: "It's a dry July week and your sprinklers run 20 minutes every evening.",
    context: "Overwatering can create runoff that carries fertilizer and soil off your yard.",
    choices: [
      { t: "Keep the schedule — green grass matters most.", v: "bad", d: +8, why: "Daily watering often runs off onto sidewalks and streets, carrying nutrients with it. Evening watering also keeps grass wet overnight, which encourages disease." },
      { t: "Water deeply about once a week, early in the morning, only when the grass actually needs it.", v: "good", d: -8, why: "Deep, infrequent morning watering soaks in instead of running off, builds deeper roots, and saves water." },
      { t: "Turn sprinklers off and let the lawn go dormant until it rains.", v: "good", d: -7, why: "Many NC lawn grasses can survive short droughts dormant. Zero irrigation means zero irrigation runoff — and big water savings." },
    ],
  },
  {
    q: "Your backyard slopes down to a creek, and the grass is mowed right to the bank.",
    context: "The strip of land along a waterway is called a riparian buffer.",
    choices: [
      { t: "Let a wide strip (30 ft or more) along the bank grow back with native trees, shrubs and grasses.", v: "good", d: -12, why: "Vegetated buffers slow runoff, trap sediment, take up nutrients and shade the water. NC protects buffers by rule in basins like the Neuse and Tar-Pamlico for exactly this reason." },
      { t: "Leave a narrow, unmowed strip about 3 ft wide.", v: "ok", d: -3, why: "A start! But narrow strips can't absorb much. Wider buffers with deep-rooted native plants do far more." },
      { t: "Keep mowing to the edge and fertilize right up to the bank for a neat look.", v: "bad", d: +12, why: "Short turf has shallow roots and offers little filtering. Fertilizer applied at the bank has almost no chance to soak in before reaching the water." },
    ],
  },
  {
    q: "Fall leaves are piling up in your yard.",
    context: "Leaves and grass clippings release phosphorus as they decompose, especially when they sit in water.",
    choices: [
      { t: "Blow them into the street gutter.", v: "bad", d: +9, why: "Gutters lead to storm drains. Leaves steeping in stormwater make a phosphorus 'tea' that flows straight to the creek." },
      { t: "Mulch them into the lawn with a mower, or compost them.", v: "good", d: -8, why: "Mulched leaves feed your soil instead of the lake — and can reduce how much fertilizer you need next year." },
      { t: "Bag them for your town's yard-waste pickup.", v: "good", d: -6, why: "Keeping leaves out of gutters and drains is the key. Yard-waste programs compost them safely." },
    ],
  },
  {
    q: "Your roof's downspouts dump onto the driveway, which drains to the street.",
    context: "Roofs and pavement are impervious — water can't soak in, so it rushes off and picks up pollutants.",
    choices: [
      { t: "Redirect downspouts onto the lawn or into a rain garden.", v: "good", d: -8, why: "Rain gardens use native plants and loose soil to soak up roof runoff and filter nutrients before they reach a stream." },
      { t: "Add a rain barrel and use the water for your garden.", v: "good", d: -6, why: "Rain barrels capture runoff and save tap water. Empty them between storms so they have room for the next rain." },
      { t: "Leave it — it's only rainwater.", v: "bad", d: +6, why: "That 'clean' roof water picks up fertilizer, pet waste, oil and grit as it flows over the driveway and down the street." },
    ],
  },
  {
    q: "Time to wash the family car.",
    context: "Many soaps contain phosphates or surfactants, and driveway wash water usually flows to a storm drain.",
    choices: [
      { t: "Wash it on the driveway with plenty of regular soap.", v: "bad", d: +6, why: "Soapy water, grime and nutrients run down the driveway, into the storm drain and on to the creek untreated." },
      { t: "Use a commercial car wash.", v: "good", d: -6, why: "Commercial car washes are generally required to send wash water to the sewer for treatment, and many recycle it." },
      { t: "Wash it on the grass with a phosphate-free soap and a bucket.", v: "ok", d: -2, why: "Grass soaks up and filters much of the water, and phosphate-free soap avoids adding a nutrient. Not perfect, but much better than the driveway." },
    ],
  },
  {
    q: "Your family's septic tank hasn't been pumped in about 10 years, and there's a soggy, smelly spot in the yard.",
    context: "About half of North Carolina households use septic systems.",
    choices: [
      { t: "Ignore it — it'll dry out.", v: "bad", d: +12, why: "A soggy, smelly drain field is a warning sign of failure. Untreated wastewater carries nitrogen, phosphorus and bacteria into groundwater and nearby streams." },
      { t: "Call a licensed septic professional to inspect, pump and repair it.", v: "good", d: -10, why: "Regular inspection and pumping (typically every 3–5 years) keeps the system treating wastewater properly. Your county health department can help." },
      { t: "Pour in a store-bought septic additive.", v: "bad", d: +5, why: "Additives aren't a substitute for pumping and repair, and the EPA notes most systems don't need them. The failure — and the leak — continues." },
    ],
  },
];

const POINTS = { good: 10, ok: 5, bad: 0 };
const START_RISK = 45;

export function initGame(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  let i = 0, score = 0, risk = START_RISK, log = [];

  const lakeColor = (r) => {
    // interpolate clear blue (#3fa7c9) → murky green (#6f9a3c)
    const t = Math.max(0, Math.min(1, r / 100));
    const a = [0x3f, 0xa7, 0xc9], b = [0x6f, 0x9a, 0x3c];
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(",")})`;
  };

  function drawLake() {
    $("#lake-water").setAttribute("fill", lakeColor(risk));
    const g = $("#bloom-blobs");
    const n = Math.round(risk / 7);
    let html = "";
    for (let k = 0; k < 14; k++) {
      const x = 20 + ((k * 53) % 260), y = 112 + ((k * 29) % 55), r = 6 + (k % 4) * 3;
      html += `<circle class="bloom-blob" cx="${x}" cy="${y}" r="${r}" fill="#7bd389" opacity="${k < n ? 0.85 : 0}"/>`;
    }
    g.innerHTML = html;
    $("#meter-fill").style.left = `calc(${risk}% - 3px)`;
    const word = risk >= 75 ? "High" : risk >= 55 ? "Elevated" : risk >= 30 ? "Moderate" : "Low";
    $("#meter-label").setAttribute("aria-label", `Illustrative lake bloom risk: ${word}, ${Math.round(risk)} out of 100`);
    $("#meter-label span").textContent = `Lake bloom risk (illustrative): ${word}`;
  }

  function render() {
    const s = SCENARIOS[i];
    $("#game-step").textContent = `Decision ${i + 1} of ${SCENARIOS.length}`;
    $("#game-score").textContent = `${score} / ${SCENARIOS.length * 10}`;
    $("#progress-fill").style.width = `${(i / SCENARIOS.length) * 100}%`;
    $("#game-q").textContent = s.q;
    $("#game-context").textContent = s.context;
    $("#game-feedback").innerHTML = "";
    $("#game-next").hidden = true;
    const box = $("#game-choices");
    box.innerHTML = "";
    s.choices.forEach((c, k) => {
      const b = document.createElement("button");
      b.className = "choice";
      b.textContent = c.t;
      b.addEventListener("click", () => choose(k));
      box.appendChild(b);
    });
    drawLake();
  }

  function choose(k) {
    const s = SCENARIOS[i], c = s.choices[k];
    score += POINTS[c.v];
    risk = Math.max(0, Math.min(100, risk + c.d));
    log.push(c.v);
    root.querySelectorAll(".choice").forEach((b, j) => {
      b.disabled = true;
      const cj = s.choices[j];
      if (cj.v === "good") b.classList.add("is-best");
      if (j === k) b.classList.add("is-picked", `is-${c.v}`);
      if (j === k) b.setAttribute("aria-describedby", "game-feedback");
    });
    const head = c.v === "good" ? "Great choice!" : c.v === "ok" ? "Partly helpful." : "That increases runoff.";
    const delta = c.d < 0 ? `Lake risk ↓ ${Math.abs(c.d)}` : `Lake risk ↑ ${c.d}`;
    $("#game-feedback").innerHTML = `<div class="fb fb-${c.v === "good" ? "good" : c.v}"><b>${head}</b> <span class="mono">(+${POINTS[c.v]} pts · ${delta})</span><p style="margin:.3rem 0 0">${c.why}</p></div>`;
    $("#game-score").textContent = `${score} / ${SCENARIOS.length * 10}`;
    $("#progress-fill").style.width = `${((i + 1) / SCENARIOS.length) * 100}%`;
    drawLake();
    const next = $("#game-next");
    next.hidden = false;
    next.textContent = i === SCENARIOS.length - 1 ? "See results →" : "Next decision →";
    next.focus();
  }

  function finish() {
    const good = log.filter((v) => v === "good").length;
    const verdict = risk < 30 ? "Your lake stays clear. Nice stewardship!" : risk < 55 ? "Your lake is in decent shape, with room to improve." : "Your lake is turning green. Try again and see what changes.";
    $("#game-step").textContent = "Finished";
    $("#game-q").textContent = `Final score: ${score} / ${SCENARIOS.length * 10}`;
    $("#game-context").textContent = `${good} of ${SCENARIOS.length} choices were watershed-friendly. ${verdict}`;
    $("#game-choices").innerHTML = `<div class="final"><p><b>The big idea:</b> no single yard causes a bloom. But thousands of yards, driveways and septic systems in a watershed add up. That's why NC's nutrient rules for places like Jordan Lake and Falls Lake cover everyday land use, not just factories.</p><p class="fine">The lake meter in this game is a teaching illustration, not a scientific model.</p></div>`;
    $("#game-feedback").innerHTML = "";
    const next = $("#game-next");
    next.textContent = "Play again ↺";
    next.hidden = false;
    $("#game-q").focus();
  }

  $("#game-next").addEventListener("click", () => {
    if (i >= SCENARIOS.length - 1 && log.length === SCENARIOS.length) {
      if ($("#game-step").textContent === "Finished") { i = 0; score = 0; risk = START_RISK; log = []; render(); $("#game-q").focus(); return; }
      finish();
      return;
    }
    i++;
    render();
    $("#game-q").focus();
  });

  render();
}

export { SCENARIOS };
