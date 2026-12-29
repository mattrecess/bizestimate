import launchedList from "./launched-states.json";

// States. Oklahoma is the full listing; other states are loaded lean and launched one wave at a time
// (docs/multistate.md). A loaded state that isn't launched yet is kept off the map, list, search, sitemaps
// and IndexNow, and its pages carry noindex. etl/states.py reads the same launched-states.json.
export const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

export const LAUNCHED: string[] = (() => {
  const codes = (launchedList as unknown[]).filter((c): c is string => typeof c === "string")
    .map((c) => c.toUpperCase()).filter((c) => c in STATE_NAMES);
  return codes.length ? codes : ["OK"];
})();

export const isLaunched = (state?: string | null) => !!state && LAUNCHED.includes(state.toUpperCase());
export const stateName = (state?: string | null) => (state && STATE_NAMES[state.toUpperCase()]) || state || "";

// "Oklahoma, Kansas and Arkansas": the launched states for site-wide wording (titles, descriptions, headings).
// With more than 3 states it's "US" (all 50) or "12-state"; listing them all made 400-character headings and titles.
export const COVERAGE: string = (() => {
  const names = LAUNCHED.map((c) => STATE_NAMES[c]);
  if (names.length >= 50) return "US";
  if (names.length > 3) return `${names.length}-state`;
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
})();
// For "in ___": "in the US", "in 12 states", "in Oklahoma".
export const COVERAGE_IN: string = LAUNCHED.length >= 50 ? "the US" : LAUNCHED.length > 3 ? `${LAUNCHED.length} states` : COVERAGE;

// State landing pages (/oklahoma, /texas, /new-mexico): the state's name as a URL slug.
export const stateSlug = (state: string) => (STATE_NAMES[state.toUpperCase()] || state).toLowerCase().replace(/[^a-z0-9]+/g, "-");
export const stateBySlug = (s: string) => LAUNCHED.find((c) => stateSlug(c) === s) ?? null;
