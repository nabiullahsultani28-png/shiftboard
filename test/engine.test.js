import { test } from "node:test";
import assert from "node:assert/strict";
import * as e from "../src/engine.js";
import { demoState } from "../src/demo.js";

const post = (over = {}) => ({ id: "p", site: "A", zone: "America/New_York", name: "Gate", start: "08:00", hours: 8, days: [0, 1], needs: [], ...over });
const officer = (over = {}) => ({ id: "x", name: "X", certs: [], off: [], ...over });
const state = (over = {}) => ({ weekStart: "2027-01-04", posts: [post()], officers: [officer()], assignments: {}, callOffs: [], ...over });

test("a night shift runs past midnight into the next day", () => {
  assert.deepEqual(e.shiftSpan(post({ start: "22:00" }), 0), { start: 1320, end: 1800 });
  assert.equal(e.toTime(1800), "06:00");
});

test("coverage counts open and covered shifts", () => {
  assert.deepEqual(e.coverage(state({ assignments: { "p:0": "x" } })), { total: 2, covered: 1, open: 1, percent: 50 });
});

test("an empty schedule is not a division by zero", () => {
  assert.equal(e.coverage(state({ posts: [] })).percent, 100);
});

test("an officer can't be in two places at once", () => {
  const s = state({ posts: [post(), post({ id: "q", name: "Lobby", start: "12:00" })], assignments: { "p:0": "x" } });
  assert.deepEqual(e.blockers(s, s.officers[0], s.posts[1], 0), ["Already on Gate"]);
});

test("back-to-back shifts break the rest rule, 8 hours is enough", () => {
  const s = state({ posts: [post(), post({ id: "q", start: "22:00" }), post({ id: "r", start: "00:00" })], assignments: { "p:0": "x" } });
  assert.deepEqual(e.blockers(s, s.officers[0], s.posts[1], 0), ["Only 6 h rest"]);
  assert.deepEqual(e.blockers(s, s.officers[0], s.posts[2], 1), []);
});

test("rest is checked against a night shift from the day before", () => {
  const s = state({ posts: [post({ id: "n", start: "22:00", name: "Night" }), post({ id: "m", start: "08:00" })], assignments: { "n:0": "x" } });
  assert.deepEqual(e.blockers(s, s.officers[0], s.posts[1], 1), ["Only 2 h rest"]);
});

test("weekly hours stop at the limit", () => {
  const p = post({ days: [0, 1, 2, 3, 4, 5] });
  const s = state({ posts: [p], assignments: Object.fromEntries([0, 1, 2, 3, 4].map((d) => [`p:${d}`, "x"])) });
  assert.deepEqual(e.blockers(s, s.officers[0], p, 5), ["Would reach 48 h"]);
  assert.deepEqual(e.blockers(s, s.officers[0], p, 4), [], "a shift they already hold isn't counted twice");
});

test("missing certificates and days off are named", () => {
  const s = state({ posts: [post({ needs: ["Patrol"] })], officers: [officer({ off: [1] })] });
  assert.deepEqual(e.blockers(s, s.officers[0], s.posts[0], 1), ["Needs Patrol", "Off on Tue"]);
});

test("officers are only offered in their own area", () => {
  const s = state({ posts: [post({ area: "Chicago" })], officers: [officer({ area: "New York" })] });
  assert.deepEqual(e.blockers(s, s.officers[0], s.posts[0], 0), ["Based in New York"]);
});

test("free officers come first, then those who know the site, then fewest hours", () => {
  const s = state({
    posts: [post(), post({ id: "z", site: "B", start: "08:00", days: [3, 4] })],
    officers: [officer({ id: "busy", name: "Busy" }), officer({ id: "new", name: "New" }), officer({ id: "local", name: "Local", sites: ["A"] }), officer({ id: "off", name: "Off", off: [0] })],
    assignments: { "z:3": "busy" },
  });
  assert.deepEqual(e.rankOfficers(s, s.posts[0], 0).map((r) => r.officer.id), ["local", "new", "busy", "off"]);
});

test("a call-off opens the shift and filling it closes the record", () => {
  let s = state({ officers: [officer(), officer({ id: "y", name: "Y" })], assignments: { "p:0": "x" } });
  s = e.callOff(s, "p:0", "Sick", "2027-01-04T10:00:00Z");
  assert.equal(s.assignments["p:0"], null);
  assert.deepEqual(e.blockers(s, s.officers[0], s.posts[0], 0), ["Called off this shift"]);
  assert.equal(e.averageFill(s), null);
  s = e.assign(s, "p:0", "y", "2027-01-04T10:25:00Z");
  assert.equal(s.callOffs[0].filledBy, "y");
  assert.equal(e.averageFill(s), 25);
});

test("changes return new state and leave the old one alone", () => {
  const before = state({ assignments: { "p:0": "x" } });
  e.callOff(before, "p:0", "Sick", "2027-01-04T10:00:00Z");
  assert.equal(before.assignments["p:0"], "x");
  assert.equal(e.callOff(before, "p:1", "Sick", "2027-01-04T10:00:00Z"), before, "an open shift can't be called off");
});

test("times convert between zones, day change and clock change included", () => {
  assert.deepEqual(e.convertTime("2027-01-04", 0, "22:00", "America/Los_Angeles", "Europe/Istanbul"), { time: "09:00", dayShift: 1 });
  assert.deepEqual(e.convertTime("2027-01-04", 0, "08:00", "America/New_York", "America/Los_Angeles"), { time: "05:00", dayShift: 0 });
  assert.deepEqual(e.convertTime("2027-01-04", 0, "01:00", "America/New_York", "America/Los_Angeles"), { time: "22:00", dayShift: -1 });
  // US clocks go forward on Sunday, March 14, 2027. Istanbul stays on UTC+3 all year.
  assert.equal(e.convertTime("2027-03-08", 5, "12:00", "America/New_York", "Europe/Istanbul").time, "20:00");
  assert.equal(e.convertTime("2027-03-08", 6, "12:00", "America/New_York", "Europe/Istanbul").time, "19:00");
});

test("the handover lists what needs action first", () => {
  const text = e.handover(state(), 0);
  assert.match(text, /^SHIFT HANDOVER, Mon Jan 4\n0 of 1 shifts covered\./);
  assert.ok(text.indexOf("OPEN: A, Gate, 08:00 to 16:00") < text.indexOf("ON DUTY"));
});

test("CSV quotes commas and never lets a name run as a formula", () => {
  assert.equal(e.csvCell('Pell, "AJ"'), '"Pell, ""AJ"""');
  assert.equal(e.csvCell("=1+1"), "'=1+1");
  assert.equal(e.toCSV(state()).split("\r\n").length, 3);
});

test("the demo week follows its own rules", () => {
  const s = demoState();
  assert.deepEqual(e.problems(s).map((p) => `${p.shift.key} ${p.shift.officer.name}: ${p.reason}`), []);
  assert.equal(e.coverage(s).open, 2);
  assert.equal(e.averageFill(s), 28);
  for (const key of ["hb2:4", "ml2:6"]) {
    const [id, day] = key.split(":");
    const free = e.rankOfficers(s, s.posts.find((p) => p.id === id), Number(day)).filter((r) => !r.reasons.length);
    assert.ok(free.length >= 2, `${key} can be filled`);
  }
});
