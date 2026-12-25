import * as e from "./engine.js";
import { demoState } from "./demo.js";

const STORE = "shiftboard-v1";
const $ = (id) => document.getElementById(id);
const REASONS = ["Sick", "Car trouble", "Family emergency", "No show", "Other"];

let state = load();
let selected = e.listShifts(state).find((s) => !s.officer)?.key ?? e.listShifts(state)[0].key;
let zone = "";
let handDay = 4;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved?.posts && saved.assignments) return saved;
  } catch { /* nothing saved, or storage is blocked */ }
  return demoState();
}

function commit(next, message) {
  state = next;
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* the board still works without saving */ }
  render();
  if (message) toast(message);
}

/** Builds elements from data, so names are always text and never markup. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "on") for (const [type, fn] of Object.entries(value)) node.addEventListener(type, fn);
    else if (key in node && key !== "list") node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((c) => c != null));
  return node;
}

function shiftTime(post, day) {
  const end = e.toTime(e.shiftSpan(post, day).end);
  if (!zone) return `${post.start} to ${end}`;
  const a = e.convertTime(state.weekStart, day, post.start, post.zone, zone);
  const b = e.convertTime(state.weekStart, day, e.toTime(e.toMinutes(post.start) + post.hours * 60), post.zone, zone);
  const note = a.dayShift > 0 ? ", next day" : a.dayShift < 0 ? ", day before" : "";
  return `${a.time} to ${b.time}${note}`;
}

function renderSummary() {
  const all = e.coverage(state);
  const fill = e.averageFill(state);
  const top = Math.max(...state.officers.map((o) => e.officerHours(state, o.id)));
  const stat = (value, label, alert = false) =>
    el("div", { className: `stat${alert ? " alert" : ""}` }, el("b", {}, value), el("span", {}, label));
  const first = stat(`${all.percent}% covered`, `${all.covered} of ${all.total} shifts this week`);
  first.append(el("div", { className: "meter", role: "img", ariaLabel: `${all.open} open of ${all.total}` },
    ...e.listShifts(state).sort((a, b) => a.start - b.start).map((s) => el("i", { className: s.officer ? "" : "open" }))));
  $("summary").replaceChildren(first,
    stat(String(all.open), all.open === 1 ? "open shift" : "open shifts", all.open > 0),
    stat(fill == null ? "None yet" : `${fill} min`, "average time to fill a call-off"),
    stat(`${top} h`, "most hours on one officer"));
}

function renderGrid() {
  $("week-title").textContent = `Week of ${e.dayLabel(state.weekStart, 0)} to ${e.dayLabel(state.weekStart, 6)}`;
  const shifts = new Map(e.listShifts(state).map((s) => [s.key, s]));
  const head = el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Post"),
    ...e.DAYS.map((d, day) => {
      const { open } = e.coverage(state, (s) => s.day === day);
      return el("th", { scope: "col", className: open ? "gap" : "" }, d,
        el("small", {}, e.dayLabel(state.weekStart, day) + (open ? `, ${open} open` : "")));
    })));
  const body = el("tbody");
  let site = "";
  for (const post of state.posts) {
    if (post.site !== site) {
      site = post.site;
      body.append(el("tr", { className: "site" }, el("th", { colSpan: 8, scope: "colgroup" }, site, el("small", {}, post.area))));
    }
    const row = el("tr", {}, el("th", { scope: "row" }, post.name, el("small", {}, shiftTime(post, 0))));
    for (let day = 0; day < 7; day++) {
      const s = shifts.get(e.shiftKey(post.id, day));
      if (!s) { row.append(el("td")); continue; }
      row.append(el("td", {}, el("button", {
        type: "button", className: `shift ${s.officer ? e.shiftPart(post) : "open"}`, id: `s-${s.key}`,
        ariaPressed: String(s.key === selected),
        ariaLabel: `${post.name}, ${e.DAYS[day]}, ${s.officer ? s.officer.name : "open"}`,
        on: { click: () => { selected = s.key; render(); $(`s-${s.key}`).focus(); } },
      }, s.officer ? s.officer.name : "Open")));
    }
    body.append(row);
  }
  $("grid").replaceChildren(el("colgroup", {}, el("col", { className: "first" }), ...e.DAYS.map(() => el("col"))), head, body);
}

function renderSide() {
  const s = e.listShifts(state).find((x) => x.key === selected);
  const ranked = e.rankOfficers(state, s.post, s.day).filter((r) => r.officer.id !== s.officerId);
  const free = ranked.filter((r) => !r.reasons.length);
  const blocked = ranked.filter((r) => r.reasons.length);
  const now = () => new Date().toISOString();
  const nodes = [
    el("h2", {}, `${s.post.name}, ${e.DAYS[s.day]} ${e.dayLabel(state.weekStart, s.day)}`),
    el("p", { className: "where" }, `${s.post.site}, ${s.post.area}`),
    el("dl", { className: "facts" },
      el("dt", {}, "Time"), el("dd", {}, shiftTime(s.post, s.day)),
      el("dt", {}, "Needs"), el("dd", {}, s.post.needs.join(", ") || "No certificate"),
      el("dt", {}, "Officer"), el("dd", {}, s.officer ? `${s.officer.name}, ${e.officerHours(state, s.officerId)} h this week` : "Nobody yet")),
  ];
  if (s.officer) {
    const reason = el("select", { ariaLabel: "Reason" }, ...REASONS.map((r) => el("option", {}, r)));
    nodes.push(el("div", { className: "off-row" }, reason, el("button", {
      type: "button", className: "btn warn",
      on: { click: () => commit(e.callOff(state, s.key, reason.value, now()), `${s.officer.name} called off. The shift is open.`) },
    }, "Call off")));
  }
  nodes.push(el("h3", {}, s.officer ? `Can swap in (${free.length})` : `Can take it (${free.length})`));
  nodes.push(free.length
    ? el("ul", { className: "people" }, ...free.map((r) => el("li", {},
        el("div", {}, el("strong", {}, r.officer.name), el("span", {}, `${r.hours} h so far${r.knowsSite ? ", knows the site" : ""}`)),
        el("button", { type: "button", className: "btn", ariaLabel: `Assign ${r.officer.name}`,
          on: { click: () => commit(e.assign(state, s.key, r.officer.id, now()), `${r.officer.name} is on ${s.post.name}, ${e.DAYS[s.day]}.`) } }, "Assign"))))
    : el("p", { className: "where" }, "Nobody can take this shift without breaking a rule."));
  nodes.push(el("details", {}, el("summary", {}, `Can't take it (${blocked.length})`),
    el("ul", { className: "people" }, ...blocked.map((r) => el("li", { className: "no" },
      el("div", {}, el("strong", {}, r.officer.name), el("span", {}, r.reasons.join(", "))))))));
  $("side").replaceChildren(...nodes);
}

function renderLog() {
  const name = (id) => state.officers.find((o) => o.id === id)?.name ?? "";
  const shifts = new Map(e.listShifts(state).map((s) => [s.key, s]));
  $("log").replaceChildren(el("ul", { className: "calls" }, ...[...state.callOffs].reverse().map((c) => {
    const s = shifts.get(c.key);
    const minutes = c.filledAt ? Math.round((Date.parse(c.filledAt) - Date.parse(c.at)) / 60000) : null;
    return el("li", {}, el("strong", {}, `${name(c.officerId)}, ${c.reason.toLowerCase()}`),
      el("div", { className: `state${c.filledAt ? "" : " wait"}` }, c.filledAt ? `Filled in ${minutes} min` : "Still open"),
      el("span", {}, `${s.post.name}, ${s.post.site}, ${e.DAYS[s.day]}`),
      el("span", {}, c.filledBy ? name(c.filledBy) : ""));
  })));
}

function render() {
  renderSummary(); renderGrid(); renderSide(); renderLog();
  $("handover").textContent = e.handover(state, handDay);
}

let timer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("on");
  clearTimeout(timer);
  timer = setTimeout(() => $("toast").classList.remove("on"), 2600);
}

$("hand-day").append(...e.DAYS.map((d, i) => el("option", { value: i, selected: i === handDay }, d)));
$("hand-day").addEventListener("change", (ev) => { handDay = Number(ev.target.value); render(); });
$("zone").addEventListener("change", (ev) => { zone = ev.target.value; render(); });
$("reset").addEventListener("click", () => { selected = "hb2:4"; commit(demoState(), "The demo week is back."); });
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("handover").textContent); toast("Handover copied."); }
  catch { toast("Copying is blocked here. Select the text instead."); }
});
$("csv").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob(["\ufeff", e.toCSV(state)], { type: "text/csv" }));
  el("a", { href: url, download: `schedule-${state.weekStart}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
render();
