// Shotgun site: demo replay, car picker, news ticker. No tracking, no cookies.
const BETA_URL = "https://docs.google.com/forms/d/e/1FAIpQLSf_v4q4C4AEOqCunC9rOSulsGHhb2ZGJd-_NFyrj95nTId2Gg/viewform";
document.querySelectorAll("[data-beta]").forEach(a => { a.href = BETA_URL; a.target = "_blank"; a.rel = "noopener"; });

// ---------- simulated drive (120 s loop, starts cold) ----------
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
  const mpg = t < 6 ? null : clamp(19 - climb * 12 + wave(t, 9, 2.2) - (s < 8 ? 8 : 0), 3, 40);
  const volt = 14.3 + wave(t, 13, 0.1) - ((s > 70 && s < 74) || (s > 104 && s < 107) ? 2.4 : 0);
  return {
    speed, rpm, gear, load, mpg, volt,
    ect: 60 + warm * 136 + climb * 14 + wave(t, 19, 1.2),
    atf: 55 + warm * 120 + climb * 62 + wave(t, 17, 1.5),
    tc: 58 + warm * 126 + climb * 66 + wave(t, 15, 1.5),
    oil: 58 + warm * 140 + climb * 26 + wave(t, 29, 1.5),
    fuel: 16.6 - (t % 600) / 90,
    flow: clamp(1.2 + climb * 3.8 + wave(t, 6, 0.25), 0.3, 8),
    avg: 18.6 + wave(t, 60, 0.6),
    cost: 1.2 + (t % 600) * 0.012,
    throttle: clamp(18 + climb * 45 + wave(t, 4, 5), 0, 100),
    iat: 61 + climb * 9,
    trim: 3.1 + wave(t, 11, 1.4) + ((s > 70 && s < 74) ? 6 : 0),
    range: 330 - (t % 600) / 4,
    amb: 59,
    timing: 14 + wave(t, 5, 6) - climb * 8,
    maf: 6 + speed * 0.28 + climb * 22 + wave(t, 4, 1.2),
    o2: 0.45 + wave(t, 1.3, 0.38),
    map: 34 + climb * 50 + wave(t, 5, 4),
  };
}

// id, label, unit, key, decimals, warn, bad, low-is-bad, cold-below
const T = (label, unit, key, dec = 0, warn, bad, low = false, cold) => ({ label, unit, key, dec, warn, bad, low, cold });
const PRESETS = {
  tow: { hint: "Climbing a grade with a trailer. Watch ATF and T/C go from green to orange to red. Blue means still cold.", tiles: [
    T("ECT", "°F", "ect", 0, 220, 235, false, 120), T("OIL", "°F", "oil", 0, 240, 260, false, 120), T("VOLT", "V", "volt", 1, 12.4, 12.0, true),
    T("ATF", "°F", "atf", 0, 215, 235, false, 100), T("T/C", "°F", "tc", 0, 220, 240, false, 100), T("GEAR", "", "gear"),
    T("FUEL", "gal", "fuel", 1, 4, 2, true), T("MPG", "mpg", "mpg", 1), T("AMB", "°F", "amb")]},
  eco: { hint: "MPG drops on the climb and recovers on the flat. When you park, the drive gets a score and a cost.", tiles: [
    T("MPG", "mpg", "mpg", 1, 12, 8, true), T("AVG", "mpg", "avg", 1), T("COST", "$", "cost", 2),
    T("FLOW", "gal/h", "flow", 1, 3.5, 4.5), T("SPEED", "mph", "speed"), T("RPM", "", "rpm"),
    T("LOAD", "%", "load", 0, 70, 85), T("THR", "%", "throttle"), T("FUEL", "gal", "fuel", 1, 4, 2, true)]},
  volt: { hint: "Every so often the voltage drops for a few seconds. VOLT turns red and you get a warning. Record the drive to keep the proof.", tiles: [
    T("VOLT", "V", "volt", 1, 13.2, 12.4, true), T("RPM", "", "rpm"), T("TRIM", "%", "trim", 1, 8, 12),
    T("ECT", "°F", "ect", 0, 220, 235, false, 120), T("LOAD", "%", "load"), T("IAT", "°F", "iat"),
    T("SPEED", "mph", "speed"), T("GEAR", "", "gear"), T("FUEL", "gal", "fuel", 1, 4, 2, true)]},
  tinker: { hint: "Timing, airflow and the O2 sensor switching rich and lean. Add anything else from Live Data with +.", tiles: [
    T("RPM", "", "rpm"), T("TIMING", "°", "timing", 1), T("MAF", "g/s", "maf", 1),
    T("O2", "V", "o2", 2), T("TRIM", "%", "trim", 1, 8, 12), T("MAP", "kPa", "map"),
    T("LOAD", "%", "load"), T("THR", "%", "throttle"), T("IAT", "°F", "iat")]},
  daily: { hint: "The few numbers worth a glance on a normal day.", tiles: [
    T("SPEED", "mph", "speed"), T("MPG", "mpg", "mpg", 1), T("FUEL", "gal", "fuel", 1, 4, 2, true),
    T("ECT", "°F", "ect", 0, 220, 235, false, 120), T("RANGE", "mi", "range"), T("VOLT", "V", "volt", 1, 12.4, 12.0, true),
    T("OIL", "°F", "oil", 0, 240, 260, false, 120), T("AMB", "°F", "amb"), T("GEAR", "", "gear")]},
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
  return { def: { ...def, label: def.label === "MPG" ? "L/100" : def.label === "AVG" ? "AVG L/100" : def.label, unit: c.to, warn: def.warn == null ? null : f(def.warn), bad: def.bad == null ? null : f(def.bad),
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
const icon = st => st === "cold" ? ' <span class="ic" style="color:var(--cold)">❄</span>' : st === "warn" || st === "bad" ? ' <span class="ic" style="color:var(--' + st + ')">⚠</span>' : "";
function render(el, defs, d) {
  const sig = defs.map(x => x.label).join();
  if (el.dataset.p !== sig) {
    el.innerHTML = defs.map(() => `<div class="tile"><span class="l"></span><span class="v"></span><span class="bar"></span></div>`).join("");
    el.dataset.p = sig;
  }
  defs.forEach((raw, i) => {
    const { def, f } = metricDef(raw);
    const v = f(d[def.key]), st = state(def, v), tile = el.children[i];
    tile.className = "tile " + st;
    const setH = (n, h) => { if (n.dataset.h !== h) { n.dataset.h = h; n.innerHTML = h; } };
    setH(tile.querySelector(".l"), def.label + icon(st));
    const deg = def.unit === "°F" || def.unit === "°C";
    const unit = !def.unit || def.unit === "$" ? "" : deg ? `<small>${def.unit[1]}</small>` : `<small>${def.unit}</small>`;
    setH(tile.querySelector(".v"), fmt(def, v) + (v != null && deg ? "°" : "") + (v != null ? unit : ""));
  });
}

const LIVE = [["Engine coolant temperature", "ect", "°F", 0], ["Engine oil temperature", "oil", "°F", 0], ["Transmission fluid temperature", "atf", "°F", 0],
  ["Torque converter temperature", "tc", "°F", 0], ["Control module voltage", "volt", " V", 1], ["Engine speed", "rpm", " rpm", 0],
  ["Vehicle speed", "speed", " mph", 0], ["Calculated load", "load", " %", 0], ["Intake air temperature", "iat", "°F", 0],
  ["Short term fuel trim", "trim", " %", 1], ["Fuel level", "fuel", " gal", 1], ["Ambient air temperature", "amb", "°F", 0]];
function renderLive(d) {
  const el = document.getElementById("liveList");
  if (!el.children.length) el.innerHTML = LIVE.map(r => `<div><span class="d"></span><span class="n">${r[0]}</span><span class="v"></span><span class="p">+</span></div>`).join("");
  LIVE.forEach((r, i) => {
    const u = r[2].trim(), c = units === "metric" ? CONV[u] : null;
    const v = c ? c.f(d[r[1]]) : d[r[1]];
    el.children[i].querySelector(".v").textContent = v.toFixed(r[3]) + (c ? (u === "°F" ? "°C" : " " + c.to) : r[2]);
  });
}

let preset = "tow";
const slots = {
  phone: () => PRESETS[preset].tiles,
  lock: () => PRESETS[preset].tiles,
  carplay: () => PRESETS[preset].tiles,
};
let t0 = performance.now();
function frame() {
  const d = drive((performance.now() - t0) / 1000 * 1.6);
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
setInterval(frame, 500); setUnits(units);

const hint = document.getElementById("presetHint");
function setPreset(p) {
  preset = p; hint.textContent = PRESETS[p].hint;
  document.querySelectorAll("#presets .chip").forEach(c => c.classList.toggle("on", c.dataset.preset === p));
  frame();
}
document.querySelectorAll("#presets .chip").forEach(c => c.onclick = () => { t0 = performance.now(); setPreset(c.dataset.preset); });
setPreset("tow");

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
  const liftSel = ".cards article,.feat-grid>div,.plan,.strip div,.opt,.signup,.result,.faq details,.real-grid figure,.any-app";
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
