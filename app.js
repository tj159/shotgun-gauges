// Shotgun site: demo replay, car picker, news ticker. No tracking, no cookies.
const BETA_URL = "https://docs.google.com/forms/d/e/1FAIpQLScp-q2nisdR1Sn4-zU6n5GeVyt-LE2AQ2BC55xEds_4XxYtRg/viewform";
document.querySelectorAll("[data-beta]").forEach(a => { a.href = BETA_URL; a.target = "_blank"; a.rel = "noopener"; });

// ---------- simulated drive (120 s loop, starts cold). Idle values come from a real recording of our 2014 Tundra. ----------
const wave = (t, p, a = 1) => Math.sin((t / p) * Math.PI * 2) * a;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function drive(t) {
  const s = t % 120;
  const warm = Math.min(1, t / 50);                       // engine warms up over the first 50 s
  const climb = s > 40 && s < 95 ? Math.min(1, (s - 40) / 30) * (s < 85 ? 1 : (95 - s) / 10) : 0;
  const speed = clamp(58 + wave(t, 23, 6) + (s < 8 ? -50 + s * 6 : 0) - climb * 6, 0, 80);
  const rpm = 1500 + speed * 14 + climb * 650 + wave(t, 7, 80);
  const gear = speed < 12 ? 2 : speed < 25 ? 3 : speed < 40 ? 4 : climb > 0.5 ? 5 : 6;
  const load = clamp(28 + climb * 55 + wave(t, 5, 6), 5, 98);
  // mpg is smoothed in the app (rolling average), so it moves slowly here too
  const mpg = t < 6 ? null : clamp(18.5 - climb * 7.5 + wave(t, 40, 0.8), 6, 30);
  // the alternator holds ~14.0 V; now and then the voltage sags (the kind of gremlin you'd chase)
  const sag = (s > 70 && s < 76) ? 1.7 : (s > 104 && s < 108) ? 1.2 : 0;
  const fuel = 17.9 - (t % 600) / 120;
  return {
    speed, rpm, gear, load, mpg, volt: 14.04 + wave(t, 31, 0.03) - sag,
    ect: 60 + warm * 136 + climb * 14 + wave(t, 47, 0.6),
    atf: 55 + warm * 125 + climb * 57 + wave(t, 41, 0.6),
    tc: 58 + warm * 129 + climb * 63 + wave(t, 37, 0.6),
    oil: 58 + warm * 129 + climb * 26 + wave(t, 53, 0.6),
    fuel, fuelpct: fuel / 26.4 * 100,
    avg: 18.6 + wave(t, 90, 0.2),
    cost: 1.2 + (t % 600) * 0.008,
    range: fuel * 18.6,
    amb: 88,
    iat: 112 + climb * 9 + wave(t, 61, 0.5),
    ltft1: 2.3 + wave(t, 200, 0.2), ltft2: 3.9 + wave(t, 230, 0.2),
    trim: 1.6 + wave(t, 3, 2.4),
    cat: 210 + warm * 980 + climb * 160, cat12: 180 + warm * 820 + climb * 120, cat2: 200 + warm * 960 + climb * 150,
    thrB: clamp(32 + climb * 45 + wave(t, 4, 5), 0, 100), inj: 2.8 + climb * 3.1 + wave(t, 5, 0.3),
    lambda: 0.99 + wave(t, 1.7, 0.02), trim2: 1.6 + wave(t, 3.4, 2.2),
    throttle: clamp(16 + climb * 45 + wave(t, 4, 5), 0, 100),
    absload: clamp(17 + climb * 50 + wave(t, 5, 5), 5, 98),
    timing: 14 + wave(t, 5, 6) - climb * 8,
    maf: 7 + speed * 0.28 + climb * 22 + wave(t, 4, 1.2),
    o2: 0.45 + wave(t, 1.3, 0.3),
    mappsi: (34 + climb * 50 + wave(t, 5, 4)) / 6.895,
    turbine: (1500 + speed * 14 + climb * 650) * 0.97,
    odo: 207748 + t * speed / 3600,
    runtime: 123 + t,
  };
}

// label, unit, key, decimals, warn, bad, low-is-bad, cold-below
const T = (label, unit, key, dec = 0, warn, bad, low = false, cold) => ({ label, unit, key, dec, warn, bad, low, cold });
// Only slow-moving values on tiles: fast ones (RPM, throttle, speed) belong in Live Data, not on a glanceable gauge.
const PRESETS = {
  tow: { hint: "<b>Towing.</b> A long grade with a trailer. ATF and T/C climb from normal to orange to red, and the tile tints so you notice it from the corner of your eye. Blue with ❄ means still cold, so go easy.", tiles: [
    T("ATF", "°F", "atf", 0, 215, 235, false, 104), T("T/C", "°F", "tc", 0, 220, 240, false, 104),
    T("ECT", "°F", "ect", 0, 220, 235, false, 140), T("OIL", "°F", "oil", 0, 240, 260, false, 140),
    T("GEAR", "", "gear"), T("VOLT", "V", "volt", 1, 13.2, 12.4, true)]},
  eco: { hint: "<b>Hypermiler.</b> mpg is smoothed, so it shows the trend instead of jumping with your right foot. It drops on the climb and recovers on the flat. When you park, the drive gets a score and a cost.", tiles: [
    T("MPG", "mpg", "mpg", 1, 14, 10, true), T("AVG", "mpg", "avg", 1), T("COST", "$", "cost", 2), T("RANGE", "mi", "range")]},
  diag: { hint: "<b>Diagnosis.</b> Put the suspects on one screen: voltage, long-term fuel trims, temperatures. The voltage sags every so often here, and VOLT turns red when it does. Shotgun can record every value your car reports to a CSV file while you drive, so you can hand the shop proof instead of a story.", tiles: [
    T("VOLT", "V", "volt", 1, 13.2, 12.4, true), T("LTFT 1", "%", "ltft1", 1, 10, 15), T("LTFT 2", "%", "ltft2", 1, 10, 15),
    T("ECT", "°F", "ect", 0, 220, 235, false, 140), T("IAT", "°F", "iat", 0, 150, 170), T("CAT 1", "°F", "cat", 0, 1500, 1650)]},
  daily: { hint: "<b>Daily driver.</b> A few numbers worth a glance. Fuel left is smoothed, so it doesn't swing every time the fuel sloshes in the tank.", tiles: [
    T("ECT", "°F", "ect", 0, 220, 235, false, 140), T("FUEL", "gal", "fuel", 1, 4, 2, true),
    T("RANGE", "mi", "range"), T("VOLT", "V", "volt", 1, 13.2, 12.4, true)]},
};

// ---------- units: default from the browser's region (no IP lookup, nothing leaves the browser) ----------
const IMPERIAL = ["US", "LR", "MM"];
function defaultUnits() {
  try {
    const loc = new Intl.Locale(navigator.language || "en-US").maximize();
    return IMPERIAL.includes(loc.region) ? "us" : "metric";
  } catch { return "us"; }
}
let units = localStorage.getItem("shotgunUnits") || defaultUnits();
const CONV = {
  "°F": { to: "°C", f: v => (v - 32) * 5 / 9 },
  "mph": { to: "km/h", f: v => v * 1.609344 },
  "mpg": { to: "L/100", f: v => 235.215 / v, flip: true, dec: 1 },
  "gal": { to: "L", f: v => v * 3.78541 },
  "gal/h": { to: "L/h", f: v => v * 3.78541 },
  "mi": { to: "km", f: v => v * 1.609344 },
};
function metricDef(def) {
  const c = CONV[def.unit];
  if (units !== "metric" || !c) return { def, f: v => v };
  const f = v => (v == null ? v : c.f(v));
  return { def: { ...def, label: def.label === "MPG" ? "L/100" : def.label, unit: c.to, warn: def.warn == null ? null : f(def.warn), bad: def.bad == null ? null : f(def.bad),
    cold: def.cold == null ? null : f(def.cold), low: c.flip ? !def.low : def.low, dec: c.dec ?? def.dec }, f };
}

function state(def, v) {
  if (v == null) return "none";
  if (def.cold != null && v < def.cold) return "cold";
  if (def.warn == null) return "ok";
  if (def.low) return v <= def.bad ? "bad" : v <= def.warn ? "warn" : "ok";
  return v >= def.bad ? "bad" : v >= def.warn ? "warn" : "ok";
}
function fmt(def, v) {
  if (v == null) return "•••";
  if (def.key === "gear") return String(v);
  return def.unit === "$" ? "$" + v.toFixed(2) : v.toFixed(def.dec);
}
// Same rules as the app: ❄ below the cold limit, 🔥 for a hot temperature, ⚠ for anything else out of range.
const icon = (st, def) => {
  if (st === "cold") return ' <span class="ic" style="color:var(--cold)">❄</span>';
  if (st !== "warn" && st !== "bad") return "";
  const hot = /°/.test(def.unit) && !def.low;
  return ` <span class="ic" style="color:var(--${st})">${hot ? "🔥" : "⚠"}</span>`;
};
function render(el, defs, d) {
  const sig = defs.map(x => x.label).join();
  if (el.dataset.p !== sig) {
    el.innerHTML = defs.map(() => `<div class="tile"><span class="l"></span><span class="v"></span><span class="bar"></span></div>`).join("");
    el.dataset.p = sig;
    const n = defs.length, cols = n <= 2 ? n : n <= 4 ? 2 : 3;   // same column rule as the app
    el.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
    el.dataset.cols = cols;
  }
  defs.forEach((raw, i) => {
    const { def, f } = metricDef(raw);
    const v = f(d[def.key]), st = state(def, v), tile = el.children[i];
    tile.className = "tile " + st;
    const setH = (n, h) => { if (n.dataset.h !== h) { n.dataset.h = h; n.innerHTML = h; } };
    setH(tile.querySelector(".l"), def.label + icon(st, def));
    const deg = def.unit === "°F" || def.unit === "°C";
    const unit = !def.unit || def.unit === "$" ? "" : deg ? "" : `<small>${def.unit}</small>`;
    setH(tile.querySelector(".v"), fmt(def, v) + (v != null && deg ? "°" : "") + (v != null ? unit : ""));
  });
}

// ---------- Live Data: every value our Tundra reports, minus duplicates and sensors that are always empty ----------
// Base units as recorded: temperatures °C, pressure psi, distance mi, fuel gal, speed mph.
const LCONV = {
  "°C": { us: ["°F", v => v * 9 / 5 + 32], metric: ["°C", v => v] },
  "psi": { us: ["psi", v => v], metric: ["kPa", v => v * 6.895] },
  "mi": { us: ["mi", v => v], metric: ["km", v => v * 1.609344] },
  "mph": { us: ["mph", v => v], metric: ["km/h", v => v * 1.609344] },
  "gal": { us: ["gal", v => v], metric: ["L", v => v * 3.78541] },
};
const fromSim = { ect: 1, oil: 1, atf: 1, tc: 1, iat: 1, cat: 1, cat12: 1, cat2: 1, amb: 1 };   // simulated in °F
let LIVE = [];
fetch("livedata.json").then(r => r.json()).then(rows => { LIVE = rows; buildLive(); });
function liveValue(r, d) {
  let v = r.k != null && d[r.k] != null ? d[r.k] : r.v;
  if (r.k && fromSim[r.k]) v = (v - 32) * 5 / 9;
  const c = LCONV[r.u], [u, f] = c ? c[units === "metric" ? "metric" : "us"] : [r.u, x => x];
  v = f(v);
  const dec = Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
  const num = r.u === "" && r.n === "Gear" ? String(Math.round(v)) : v.toLocaleString("en-US", { maximumFractionDigits: dec, minimumFractionDigits: r.n === "Gear" ? 0 : Math.min(dec, 1) });
  return num + (u ? (u.startsWith("°") ? u : " " + u) : "");
}
function buildLive() {
  const el = document.getElementById("liveList");
  let g = "";
  el.innerHTML = LIVE.map((r, i) => {
    const h = r.g !== g ? `<div class="section-h" data-g="${r.g}">${r.g}</div>` : "";
    g = r.g;
    return h + `<div class="row" data-i="${i}" data-g="${r.g}"><span class="n">${r.n}</span><span class="v"></span><span class="p">+</span></div>`;
  }).join("");
  document.getElementById("liveCount").textContent = LIVE.length + " values";
}
function renderLive(d) {
  if (!LIVE.length) return;
  document.querySelectorAll("#liveList .row").forEach(row => {
    if (row.hidden) return;
    const v = row.querySelector(".v"), txt = liveValue(LIVE[+row.dataset.i], d);
    if (v.textContent !== txt) v.textContent = txt;
  });
}
document.getElementById("liveSearch").oninput = e => {
  const q = e.target.value.trim().toLowerCase();
  const shown = new Set();
  document.querySelectorAll("#liveList .row").forEach(row => {
    const r = LIVE[+row.dataset.i];
    row.hidden = q && !(r.n + " " + r.g).toLowerCase().includes(q);
    if (!row.hidden) shown.add(r.g);
  });
  document.querySelectorAll("#liveList .section-h").forEach(h => h.hidden = !shown.has(h.dataset.g));
  frame();
};

let preset = "tow";
const slots = {
  phone: () => PRESETS[preset].tiles,
  lock: () => PRESETS[preset].tiles,
  carplay: () => PRESETS[preset].tiles,
};
let t0 = performance.now();
function frame() {
  const d = drive((performance.now() - t0) / 1000 * 1.6);
  if (preset !== "diag") d.volt = 14.04 + wave(performance.now() / 1000, 31, 0.03);   // the voltage sag is the Diagnosis story only
  document.querySelectorAll("[data-tiles]").forEach(el => {
    if (el.offsetParent !== null) render(el, slots[el.dataset.tiles](), d);
  });
  if (document.getElementById("liveList").offsetParent !== null) renderLive(d);
}
function setUnits(u) {
  units = u; localStorage.setItem("shotgunUnits", u);
  document.querySelectorAll("[data-units]").forEach(b => b.classList.toggle("on", b.dataset.units === u));
  document.querySelectorAll("[data-us]").forEach(e => e.textContent = e.dataset[u === "metric" ? "metric" : "us"]);
  document.querySelectorAll("[data-tiles]").forEach(e => e.dataset.p = "");
  frame();
}
document.querySelectorAll("[data-units]").forEach(b => b.onclick = () => setUnits(b.dataset.units));
setInterval(frame, 1000); setUnits(units);

const hint = document.getElementById("presetHint");
function setPreset(p) {
  preset = p; hint.innerHTML = PRESETS[p].hint;
  document.querySelectorAll("#presets .chip").forEach(c => c.classList.toggle("on", c.dataset.preset === p));
  frame();
}
document.querySelectorAll("#presets .chip").forEach(c => c.onclick = () => { t0 = performance.now(); setPreset(c.dataset.preset); });
setPreset("tow");
document.querySelectorAll("[data-try]").forEach(b => b.onclick = () => {
  t0 = performance.now(); setPreset(b.dataset.try);
  document.getElementById("demo").scrollIntoView({ behavior: "smooth" });
});

document.querySelectorAll("[data-device]").forEach(b => b.onclick = () => {
  document.querySelectorAll("[data-device]").forEach(x => x.classList.toggle("on", x === b));
  ["phone", "lock", "carplay"].forEach(k => document.getElementById("dev-" + k).hidden = b.dataset.device !== k);
  frame();
});
function goTab(name) {
  document.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("on", x.dataset.tab === name));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("on", v.dataset.view === name));
  frame();
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => goTab(b.dataset.tab));
document.querySelectorAll("[data-goto]").forEach(b => b.onclick = () => goTab(b.dataset.goto));
document.getElementById("clearBtn").onclick = e => {
  e.target.textContent = "Cleared"; e.target.classList.add("done");
  document.getElementById("clearNote").textContent = "Done. If the cause is still there, the code comes back after a drive or two.";
};
document.querySelectorAll("[data-tag]").forEach(b => b.onclick = () => {
  b.classList.toggle("on"); b.textContent = b.classList.contains("on") ? "Business" : "Mark as business";
});

// ---------- news ----------
fetch("news.json").then(r => r.json()).then(items => {
  const nice = s => new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const row = items.map(i => `<span><b>${nice(i.date)}</b>${i.text}</span>`).join("");
  document.getElementById("ticker").innerHTML = row + row;
  document.getElementById("newslist").innerHTML = items.map(i => `<li><time>${nice(i.date)}</time><span>${i.text}</span></li>`).join("");
}).catch(() => {});

// ---------- car picker ----------
const makeSel = document.getElementById("make"), modelSel = document.getElementById("model"),
      yearSel = document.getElementById("year"), out = document.getElementById("carResult");
const thisYear = new Date().getFullYear() + 1;
yearSel.innerHTML = '<option value="">Year</option>' +
  Array.from({ length: thisYear - 1995 }, (_, i) => `<option>${thisYear - i}</option>`).join("") +
  '<option value="1990">Before 1996</option>';
let cars = {};
fetch("cars.json").then(r => r.json()).then(c => {
  cars = c;
  makeSel.innerHTML += Object.keys(c).sort().map(m => `<option>${m}</option>`).join("") + '<option value="other">Other make</option>';
});
makeSel.onchange = () => {
  const list = cars[makeSel.value] || [];
  modelSel.disabled = !makeSel.value;
  modelSel.innerHTML = '<option value="">Choose a model</option>' + list.map(m => `<option>${m}</option>`).join("") +
    '<option value="other">Other model</option>';
  check();
};
modelSel.onchange = yearSel.onchange = check;
function check() {
  const mk = makeSel.value, md = modelSel.value, yr = +yearSel.value;
  if (!mk || !md || !yr) { out.classList.remove("show"); return; }
  const name = `${yr >= 1996 ? yr : ""} ${mk === "other" ? "your car" : mk} ${md === "other" ? "" : md}`.trim();
  let html;
  if (yr < 1996) {
    html = `<h3>${name}<span class="badge no">Not supported</span></h3><p>OBD-II became standard in 1996 in the US, and Shotgun needs it. Older cars use different connectors and protocols.</p>`;
  } else if (mk === "Tesla") {
    html = `<h3>${name}<span class="badge no">Not yet</span></h3><p>Teslas don't have a standard OBD-II port, so a normal adapter won't plug in. We haven't tested Teslas yet.</p>`;
  } else if (md !== "other" && (cars[mk] || []).includes(md)) {
    html = `<h3>${name}<span class="badge yes">Make-specific data</span></h3><p>Everything standard, plus extra values the community has mapped for this model (often transmission temperature, oil temperature or battery data).</p>
      <ul><li>Live gauges on CarPlay and the Lock Screen</li><li>Codes, freeze frame and readiness</li><li>Drive log, fuel cost and mpg</li><li>Extra ${mk} ${md} values</li></ul>`;
  } else {
    html = `<h3>${name}<span class="badge gen">Standard OBD-II</span></h3><p>The standard values every car since 1996 reports: speed, RPM, coolant temperature, voltage, fuel level, load, fuel trims and more, plus codes and the drive log. Extra make-specific values aren't mapped for this model yet. Tell us your car in the beta form and we'll prioritize it.</p>`;
  }
  out.innerHTML = html + `<p class="fine">Results come from the open vehicle database Shotgun uses. Real support can vary by engine and trim; the beta will tell.</p>`;
  out.classList.add("show");
}

// ---------- motion: scroll reveal, cursor-follow highlight, hero tilt, value flash ----------
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const liftSel = ".trick-grid article,.who-list button,.feat-grid>div,.plan,.strip div,.opt,.signup,.result,.faq details,.real-grid figure,.any-app";
  document.querySelectorAll(liftSel).forEach(el => {
    el.classList.add("lift");
    if (!el.classList.contains("reveal")) el.classList.add("reveal");
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", (e.clientX - r.left) + "px");
      el.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });
  document.querySelectorAll("section > h2, section > .sub, .table-wrap, .picker").forEach(el => el.classList.add("reveal"));
  if (reduce || !("IntersectionObserver" in window)) { document.querySelectorAll(".reveal").forEach(el => el.classList.add("in")); }
  else {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: .12, rootMargin: "0px 0px -40px 0px" });
    document.querySelectorAll(".reveal").forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + "ms"; io.observe(el); });
  }
  const img = document.querySelector(".hero-photo img");
  if (img && !reduce) {
    const box = img.parentElement;
    box.addEventListener("pointermove", e => {
      const r = box.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      img.style.transform = `rotateY(${x * 8}deg) rotateX(${-y * 8}deg) scale(1.02)`;
    });
    box.addEventListener("pointerleave", () => img.style.transform = "");
  }
  if (!reduce) new MutationObserver(ms => ms.forEach(m => {
    const v = m.target.nodeType === 1 ? m.target : m.target.parentElement;
    const el = v && v.closest(".v");
    if (el && el.closest(".grid9")) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
  })).observe(document.querySelector(".grid9"), { childList: true, subtree: true, characterData: true });
})();
