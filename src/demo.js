// Invented demo data. No real company, site or person.
const week = [0, 1, 2, 3, 4, 5, 6];
const weekdays = [0, 1, 2, 3, 4];

const posts = [
  { id: "hb1", site: "Harbor Court Apartments", zone: "America/Los_Angeles", area: "Los Angeles", name: "Front desk", start: "07:00", hours: 8, days: week, needs: [] },
  { id: "hb2", site: "Harbor Court Apartments", zone: "America/Los_Angeles", area: "Los Angeles", name: "Night patrol", start: "22:00", hours: 8, days: week, needs: ["Patrol"] },
  { id: "ml1", site: "Millbrook Logistics Park", zone: "America/Chicago", area: "Chicago", name: "Gate 1", start: "06:00", hours: 8, days: week, needs: [] },
  { id: "ml2", site: "Millbrook Logistics Park", zone: "America/Chicago", area: "Chicago", name: "Gate 1", start: "14:00", hours: 8, days: week, needs: [] },
  { id: "ml3", site: "Millbrook Logistics Park", zone: "America/Chicago", area: "Chicago", name: "Yard patrol", start: "22:00", hours: 8, days: week, needs: ["Patrol"] },
  { id: "or1", site: "Orchard Medical Plaza", zone: "America/New_York", area: "New York", name: "Main lobby", start: "08:00", hours: 8, days: weekdays, needs: ["First aid"] },
  { id: "or2", site: "Orchard Medical Plaza", zone: "America/New_York", area: "New York", name: "Evening lobby", start: "16:00", hours: 8, days: weekdays, needs: ["First aid"] },
];

const officers = [
  { id: "o1", name: "Aaron Pell", certs: ["Patrol"], off: [5, 6], area: "Los Angeles", sites: ["Harbor Court Apartments"] },
  { id: "o2", name: "Bianca Ruiz", certs: ["First aid"], off: [5, 6], area: "New York", sites: ["Orchard Medical Plaza"] },
  { id: "o3", name: "Caleb Stone", certs: ["Patrol"], off: [2, 3], area: "Los Angeles", sites: ["Harbor Court Apartments"] },
  { id: "o4", name: "Dana Whitlock", certs: [], off: [0, 1], area: "Chicago", sites: ["Millbrook Logistics Park"] },
  { id: "o5", name: "Elias Moreno", certs: ["Patrol", "First aid"], off: [4, 5], area: "Chicago", sites: ["Millbrook Logistics Park"] },
  { id: "o6", name: "Farah Quinn", certs: ["First aid"], off: [5, 6], area: "New York", sites: ["Orchard Medical Plaza"] },
  { id: "o7", name: "Gordon Lake", certs: [], off: [5, 6], area: "Chicago", sites: ["Millbrook Logistics Park"] },
  { id: "o8", name: "Hana Brooks", certs: ["Patrol"], off: [0, 6], area: "Chicago", sites: ["Millbrook Logistics Park"] },
  { id: "o9", name: "Isaac Trent", certs: ["Patrol"], off: [0, 1], area: "Los Angeles", sites: ["Harbor Court Apartments"] },
  { id: "o10", name: "Jolie Marsh", certs: ["First aid"], off: [3, 4], area: "Los Angeles", sites: ["Harbor Court Apartments"] },
  { id: "o11", name: "Kurt Dalton", certs: [], off: [2, 3], area: "Chicago", sites: ["Millbrook Logistics Park"] },
  { id: "o12", name: "Lena Voss", certs: ["Patrol", "First aid"], off: [0, 3], area: "New York", sites: ["Orchard Medical Plaza"] },
  { id: "o13", name: "Maya Ortiz", certs: ["Patrol"], off: [2], area: "Chicago", sites: [] },
  { id: "o14", name: "Noah Finch", certs: ["Patrol"], off: [6], area: "Los Angeles", sites: [] },
];

const plan = {
  hb1: ["o1", "o1", "o1", "o1", "o1", "o10", "o10"],
  hb2: ["o3", "o3", "o9", "o9", "o9", "o3", "o3"],
  ml1: ["o7", "o7", "o7", "o7", "o7", "o4", "o4"],
  ml2: ["o11", "o11", "o4", "o4", "o4", "o11", "o11"],
  ml3: ["o5", "o8", "o5", "o8", "o8", "o8", "o5"],
  or1: ["o2", "o2", "o2", "o2", "o2"],
  or2: ["o6", "o6", "o6", "o6", "o6"],
};

/** Call-off times are set back from now, so the fill clock runs as it would on a real shift. */
export function demoState(now = Date.now()) {
  const ago = (minutes) => new Date(now - minutes * 60000).toISOString();
  const assignments = {};
  for (const post of posts) post.days.forEach((day, i) => { assignments[`${post.id}:${day}`] = plan[post.id][i]; });
  // Two shifts start the week open, and one of them comes from a call-off.
  assignments["hb2:4"] = null;
  assignments["ml2:6"] = null;
  return {
    weekStart: "2027-01-04",
    posts, officers, assignments,
    callOffs: [
      { key: "ml3:1", officerId: "o5", reason: "Sick", at: ago(4344), filledBy: "o8", filledAt: ago(4320) },
      { key: "or2:3", officerId: "o12", reason: "Car trouble", at: ago(1472), filledBy: "o6", filledAt: ago(1440) },
      { key: "hb2:4", officerId: "o9", reason: "Family emergency", at: ago(12), filledBy: null, filledAt: null },
    ],
  };
}
