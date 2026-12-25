// Scheduling rules. No page code here, so every rule can be tested on its own.
// Shifts are placed on one line of minutes that starts at 00:00 on the first day of the week.

export const DAY = 24 * 60;
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const RULES = { minRestHours: 8, maxWeekHours: 40 };

export const toMinutes = (time) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

export const toTime = (minutes) => {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export const shiftKey = (postId, day) => `${postId}:${day}`;

export function shiftSpan(post, day) {
  const start = day * DAY + toMinutes(post.start);
  return { start, end: start + post.hours * 60 };
}

/** "day", "evening" or "night", by the hour the shift starts. */
export function shiftPart(post) {
  const h = toMinutes(post.start) / 60;
  if (h >= 5 && h < 13) return "day";
  if (h >= 13 && h < 20) return "evening";
  return "night";
}

/** Every shift of the week with its post and the officer on it, or null when it is open. */
export function listShifts(state) {
  return state.posts.flatMap((post) =>
    post.days.map((day) => {
      const key = shiftKey(post.id, day);
      const officerId = state.assignments[key] ?? null;
      return {
        key, post, day, officerId,
        officer: state.officers.find((o) => o.id === officerId) ?? null,
        ...shiftSpan(post, day),
      };
    })
  );
}

export const officerShifts = (state, officerId) =>
  listShifts(state).filter((s) => s.officerId === officerId).sort((a, b) => a.start - b.start);

export const officerHours = (state, officerId) =>
  officerShifts(state, officerId).reduce((sum, s) => sum + s.post.hours, 0);

/** Reasons an officer can't take a shift. An empty list means they can. */
export function blockers(state, officer, post, day, rules = RULES) {
  const reasons = [];
  const { start, end } = shiftSpan(post, day);
  const key = shiftKey(post.id, day);

  if (officer.area && post.area && officer.area !== post.area) reasons.push(`Based in ${officer.area}`);
  const missing = post.needs.filter((n) => !officer.certs.includes(n));
  if (missing.length) reasons.push(`Needs ${missing.join(" and ")}`);
  if (officer.off.includes(day)) reasons.push(`Off on ${DAYS[day]}`);
  if ((state.callOffs ?? []).some((c) => c.key === key && c.officerId === officer.id))
    reasons.push("Called off this shift");

  let hours = post.hours;
  for (const s of officerShifts(state, officer.id)) {
    if (s.key === key) continue;
    hours += s.post.hours;
    if (start < s.end && s.start < end) {
      reasons.push(`Already on ${s.post.name}`);
    } else {
      const rest = Math.max(start - s.end, s.start - end) / 60;
      if (rest < rules.minRestHours) reasons.push(`Only ${rest} h rest`);
    }
  }
  const limit = officer.maxHours ?? rules.maxWeekHours;
  if (hours > limit) reasons.push(`Would reach ${hours} h`);
  return [...new Set(reasons)];
}

/** Officers for one shift: those who can take it first, then fewest hours, then those who know the site. */
export function rankOfficers(state, post, day, rules = RULES) {
  return state.officers
    .map((officer) => {
      const shifts = officerShifts(state, officer.id);
      return {
        officer,
        hours: officerHours(state, officer.id),
        knowsSite: shifts.some((s) => s.post.site === post.site) || officer.sites?.includes(post.site) || false,
        reasons: blockers(state, officer, post, day, rules),
      };
    })
    .sort((a, b) =>
      (a.reasons.length > 0) - (b.reasons.length > 0) ||
      b.knowsSite - a.knowsSite ||
      a.hours - b.hours ||
      a.officer.name.localeCompare(b.officer.name));
}

export function coverage(state, filter = () => true) {
  const shifts = listShifts(state).filter(filter);
  const covered = shifts.filter((s) => s.officerId).length;
  return {
    total: shifts.length,
    covered,
    open: shifts.length - covered,
    percent: shifts.length ? Math.round((covered / shifts.length) * 100) : 100,
  };
}

/** Rule breaks in the current schedule. */
export function problems(state, rules = RULES) {
  return listShifts(state)
    .filter((s) => s.officer)
    .flatMap((s) => blockers(state, s.officer, s.post, s.day, rules).map((reason) => ({ shift: s, reason })));
}

export function assign(state, key, officerId, at) {
  const callOffs = (state.callOffs ?? []).map((c) =>
    c.key === key && !c.filledAt ? { ...c, filledBy: officerId, filledAt: at } : c);
  return { ...state, assignments: { ...state.assignments, [key]: officerId }, callOffs };
}

export function callOff(state, key, reason, at) {
  const officerId = state.assignments[key];
  if (!officerId) return state;
  return {
    ...state,
    assignments: { ...state.assignments, [key]: null },
    callOffs: [...(state.callOffs ?? []), { key, officerId, reason, at, filledBy: null, filledAt: null }],
  };
}

/** Average minutes from a call-off to a filled shift, or null when none is filled yet. */
export function averageFill(state) {
  const filled = (state.callOffs ?? []).filter((c) => c.filledAt);
  if (!filled.length) return null;
  const total = filled.reduce((sum, c) => sum + (Date.parse(c.filledAt) - Date.parse(c.at)) / 60000, 0);
  return Math.round(total / filled.length);
}

const offsetMinutes = (utc, zone) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric",
    }).formatToParts(new Date(utc)).map((p) => [p.type, p.value]));
  return (Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - utc) / 60000;
};

/** Shows a site's local time in another zone. dayShift is -1, 0 or 1. */
export function convertTime(weekStart, day, time, fromZone, toZone) {
  const wall = Date.parse(`${weekStart}T00:00:00Z`) + (day * DAY + toMinutes(time)) * 60000;
  let utc = wall - offsetMinutes(wall, fromZone) * 60000;
  utc = wall - offsetMinutes(utc, fromZone) * 60000; // second pass settles clock-change days
  const local = utc + offsetMinutes(utc, toZone) * 60000;
  return {
    time: toTime(Math.round(local / 60000) % DAY),
    dayShift: Math.floor(local / (DAY * 60000)) - Math.floor(wall / (DAY * 60000)),
  };
}

export function dayLabel(weekStart, day) {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) + day * DAY * 60000)
    .toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
}

/** Plain-text handover for one day, ready to paste into an email or a chat. */
export function handover(state, day) {
  const shifts = listShifts(state).filter((s) => s.day === day);
  const open = shifts.filter((s) => !s.officer);
  const keys = new Set(shifts.map((s) => s.key));
  const calls = (state.callOffs ?? []).filter((c) => keys.has(c.key));
  const name = (id) => state.officers.find((o) => o.id === id)?.name ?? "nobody yet";
  const line = (s) => `${s.post.site}, ${s.post.name}, ${s.post.start} to ${toTime(s.end)}`;
  const cov = coverage(state, (s) => s.day === day);
  return [
    `SHIFT HANDOVER, ${DAYS[day]} ${dayLabel(state.weekStart, day)}`,
    `${cov.covered} of ${cov.total} shifts covered.`,
    "",
    "NEEDS ACTION",
    ...(open.length ? open.map((s) => `- OPEN: ${line(s)}`) : ["- Nothing open."]),
    "",
    "CALL-OFFS",
    ...(calls.length
      ? calls.map((c) => {
          const s = shifts.find((x) => x.key === c.key);
          return `- ${name(c.officerId)} (${c.reason}), ${line(s)}. Covered by ${name(c.filledBy)}.`;
        })
      : ["- None."]),
    "",
    "ON DUTY",
    ...shifts.filter((s) => s.officer).map((s) => `- ${line(s)}: ${s.officer.name}`),
  ].join("\n");
}

export const csvCell = (value) => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // keeps spreadsheets from running it as a formula
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function toCSV(state) {
  const rows = [["Site", "Post", "Day", "Date", "Start", "End", "Hours", "Officer", "Status"]];
  for (const s of listShifts(state)) {
    rows.push([s.post.site, s.post.name, DAYS[s.day], dayLabel(state.weekStart, s.day), s.post.start,
      toTime(s.end), s.post.hours, s.officer?.name ?? "", s.officer ? "Covered" : "Open"]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}
