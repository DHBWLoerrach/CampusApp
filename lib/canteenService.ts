import { addDays, format } from 'date-fns';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import type { Role } from '@/constants/Roles';

const API_KEY = process.env.EXPO_PUBLIC_SWFR_API_KEY as string;
// 677 = Lörrach, for tests use 610 = Mensa Rempartstraße Freiburg
const SWFR_LOCATION = 677;

const SWFR_API_URL = `https://www.swfr.de/apispeiseplan?type=98&tx_speiseplan_pi1[apiKey]=${API_KEY}&tx_speiseplan_pi1[ort]=${SWFR_LOCATION}`;

export type CanteenMeal = {
  title: string;
  category?: string;
  // Separated additional info for clearer UI rendering
  additionalInfo?: string; // from "zusatz"
  labels?: string; // from "kennzeichnungen"
  allergens?: string; // from "allergene"
  prices?: Record<string, string | number>;
};

export type CanteenDay = {
  date: string; // YYYY-MM-DD
  meals: CanteenMeal[];
};

// Fetch raw XML from SWFR API
export async function fetchCanteenRaw(): Promise<string> {
  if (!API_KEY) {
    throw new Error('Fehlender EXPO_PUBLIC_SWFR_API_KEY in .env');
  }
  const res = await fetch(SWFR_API_URL);
  if (!res.ok) {
    throw new Error(`SWFR API Fehler: ${res.status} ${res.statusText}`);
  }
  return res.text();
}

// fast-xml-parser represents an empty tag (<plan />, <ort />) as '' and adds
// '#text' when an element with attributes also carries text content.
function isValidContainerNode(node: unknown): node is '' | Record<string, any> {
  if (node === '') return true;
  return (
    typeof node === 'object' &&
    node !== null &&
    !Array.isArray(node) &&
    !('#text' in node)
  );
}

// Parse XML and normalize into list of days + meals
export function normalizeCanteenData(raw: string | any): CanteenDay[] {
  let data: any = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (XMLValidator.validate(trimmed) !== true) {
      throw new Error('SWFR API Fehler: Ungültiges XML.');
    }
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '',
      trimValues: true,
    });
    data = parser.parse(trimmed);
  }

  // Expected structure: plan -> ort -> tagesplan[] -> menue[]
  const plan = data?.plan;
  if (!isValidContainerNode(plan)) {
    throw new Error('SWFR API Fehler: Unerwartetes Antwortformat.');
  }
  if (plan === '') return [];
  if ('error' in plan) {
    throw new Error('SWFR API Fehler: Unerwartetes Antwortformat.');
  }

  const ortList = toArray<any>(plan.ort);
  const ortNode =
    ortList.find((o) => String(o?.id) === String(SWFR_LOCATION)) || ortList[0];
  if (ortNode == null) return [];
  if (!isValidContainerNode(ortNode)) {
    throw new Error('SWFR API Fehler: Unerwartetes Antwortformat.');
  }
  if (ortNode === '') return [];

  const tagesplaene = toArray<any>(ortNode.tagesplan);

  const days: CanteenDay[] = [];
  for (const tp of tagesplaene) {
    const dateRaw = tp?.datum ?? tp?.date ?? tp?.tag;
    const date = normalizeDateString(dateRaw) ?? '';
    const menues = toArray<any>(tp?.menue);

    const meals: CanteenMeal[] = menues
      .map((m) => xmlMenueToMeal(m))
      .filter((m): m is CanteenMeal => !!m && !!m.title);

    days.push({ date, meals });
  }
  return days;
}

export function mealsForDate(days: CanteenDay[], date: Date): CanteenMeal[] {
  const key = format(date, 'yyyy-MM-dd');
  // First try exact match
  const exact = days.find((d) => d.date && normalizeDateString(d.date) === key);
  if (exact) return exact.meals;

  // Fallback: sometimes date is in dd.MM.yyyy or similar
  const alt1 = format(date, 'dd.MM.yyyy');
  const alt2 = format(date, 'dd.MM.yy');
  const best = days.find(
    (d) =>
      [d.date, normalizeDateString(d.date)].includes(alt1) || d.date === alt2
  );
  return best?.meals ?? [];
}

function xmlMenueToMeal(m: any): CanteenMeal | null {
  if (!m || typeof m !== 'object') return null;
  // Prefer nameMitUmbruch (often with <br>), fallback to name
  const rawTitle: string | undefined = cleanup(
    pickFirst<string>(m, ['nameMitUmbruch', 'name'])
  );
  const title = rawTitle
    ?.replace(/<br\s*\/?\s*>/gi, ' · ')
    ?.replace(/-{2,}/g, ' ')
    ?.replace(/\s+/g, ' ')
    ?.trim();
  if (!title) return null;

  const category = cleanup(m?.art);
  const zusatz = cleanup(m?.zusatz);
  const kennz = cleanup(pickFirst<string>(m, ['kennzeichnungen']));
  const allergene = cleanup(pickFirst<string>(m, ['allergene']));

  const p = m?.preis || {};
  const prices: Record<string, string> = {};
  if (p?.studierende) prices['Studierende'] = String(p.studierende);
  if (p?.angestellte) prices['Angestellte'] = String(p.angestellte);
  if (p?.gaeste) prices['Gäste'] = String(p.gaeste);
  if (p?.schueler) prices['Schüler'] = String(p.schueler);

  return {
    title,
    category,
    additionalInfo: zusatz,
    labels: kennz,
    allergens: allergene,
    prices: Object.keys(prices).length ? prices : undefined,
  };
}

// Map an app Role to the corresponding price label(s) used by SWFR
// Falls back by priority if the preferred label is not present
const ROLE_TO_PRICE_LABELS: Record<Role, string[]> = {
  Studierende: ['Studierende'],
  Mitarbeitende: ['Angestellte'],
  Lehrbeauftragte: ['Gäste'],
  Gast: ['Gäste'],
};

export function priceForRole(
  prices: Record<string, string | number> | undefined,
  role: Role | null
): { label: string; value: string | number } | null {
  if (!prices || !role) return null;
  const labels = ROLE_TO_PRICE_LABELS[role] || [];
  for (const lbl of labels) {
    if (Object.prototype.hasOwnProperty.call(prices, lbl)) {
      return { label: lbl, value: prices[lbl]! };
    }
  }
  return null;
}

// The 14 major allergen groups (EU regulation 1169/2011), in display order.
const ALLERGEN_GROUPS = [
  'Gluten',
  'Milch',
  'Ei',
  'Soja',
  'Erdnuss',
  'Schalenfrüchte',
  'Fisch',
  'Krebstiere',
  'Sellerie',
  'Senf',
  'Sesam',
  'Lupine',
  'Sulfite',
  'Weichtiere',
] as const;

type AllergenGroup = (typeof ALLERGEN_GROUPS)[number];

// SWFR lists allergens as "Code: Label" entries, e.g. "GlW: Weizen,Ei: Eier".
// SWFR publishes no complete code list, so these are the codes seen in its
// data. Any other code falls back to its label below.
const ALLERGEN_BY_CODE: Record<string, AllergenGroup> = {
  Gl: 'Gluten', // also the prefix of the cereal codes GlW, GlG, GlR, GlH, GlD
  ML: 'Milch',
  Ei: 'Ei',
  So: 'Soja',
  Nu: 'Schalenfrüchte',
  Fi: 'Fisch',
  Kr: 'Krebstiere',
  Se: 'Sellerie',
  Sn: 'Senf',
  Sa: 'Sesam',
  Lu: 'Lupine',
  Sf: 'Sulfite',
  We: 'Weichtiere',
};

// Label fallback for entries without a known code. One entry may name several
// allergens ("Milch und Eier"), so every rule is tried. A match is removed from
// the label before the next rule runs, which makes the order matter where one
// name contains another: peanuts before tree nuts ("Erdnuss" contains "nuss"),
// molluscs before fish ("Tintenfisch"). A rule without a group only removes
// words that would otherwise be mistaken for the next rule.
const ALLERGEN_BY_LABEL: [RegExp, AllergenGroup | null][] = [
  [/erdn(u|ü)ss/, 'Erdnuss'],
  [
    /schalenfr(u|ü)cht|n(u|ü)ss|mandel|cashew|pistazie|macadamia|pekan/,
    'Schalenfrüchte',
  ],
  [/gluten|weizen|roggen|gerste|dinkel|hafer|kamut/, 'Gluten'],
  [/milch|laktose/, 'Milch'],
  // Egg: any word ending in "ei" or "eier" ("Vollei", "Freilandeier"), except
  // words that only end like one. "Hühnerei" goes first because it shares the
  // "-erei" ending of "Bäckerei" and "Konditorei", which are dropped next,
  // together with "Brei" and a bare "frei".
  [/h(ü|ue)hnerei/, 'Ei'],
  [
    /[a-zäöüß]*(?:[eo]rei|brei)(?:en)?(?![a-zäöüß])|(?:^|[^a-zäöüß])frei(?:e[mnrs]?)?(?![a-zäöüß])/,
    null,
  ],
  [/ei(ern?)?(?![a-zäöüß])|eigelb|eiklar/, 'Ei'],
  [/soja/, 'Soja'],
  [/weichtier|muschel|tintenfisch|kalmar|oktopus|schnecke/, 'Weichtiere'],
  [/fisch/, 'Fisch'],
  [/krebs|garnele|krabbe|hummer|languste/, 'Krebstiere'],
  [/sellerie/, 'Sellerie'],
  [/senf/, 'Senf'],
  [/sesam/, 'Sesam'],
  [/lupine/, 'Lupine'],
  [/sulfit|sulfid|schwefel/, 'Sulfite'],
];

// Free-from claims name an allergen or ingredient that is absent:
// "frei von Nüssen", "glutenfrei", "Gluten frei", "Gluten-frei", "laktosefreie".
// "frei von ..." must be removed first; otherwise "<word> frei von <other>"
// would match "<word> frei" at the earlier word and drop the wrong one.
// A word that merely starts with "frei" ("Freilandeier") is no claim.
const FREE_OF_CLAIM = /(?:^|[^a-zäöüß])frei\s+von\s+[a-zäöüß]+/g;
const FREE_SUFFIX_CLAIM = /[a-zäöüß]+[\s-]*frei(?:e[mnrs]?)?(?![a-zäöüß])/g;

function stripFreeFromClaims(text: string): string {
  return text
    .toLowerCase()
    .replace(FREE_OF_CLAIM, ' ')
    .replace(FREE_SUFFIX_CLAIM, ' ');
}

function allergenGroupsForEntry(entry: string): AllergenGroup[] {
  const match = /^([A-Za-z]{1,4})\s*:\s*(.*)$/.exec(entry);
  const code = match?.[1];
  if (code) {
    // A known code states that the allergen is present, whatever the label
    // adds ("ML: Milch (laktosefrei)").
    const byCode =
      ALLERGEN_BY_CODE[code] ?? (code.startsWith('Gl') ? 'Gluten' : undefined);
    if (byCode) return [byCode];
  }
  // A "-frei" claim says that allergen is absent, so drop it before matching
  // the rest of the label: "Milch (laktosefrei)" still contains milk.
  let label = stripFreeFromClaims(match ? match[2] : entry);
  const groups: AllergenGroup[] = [];
  for (const [re, group] of ALLERGEN_BY_LABEL) {
    if (!re.test(label)) continue;
    if (group) groups.push(group);
    label = label.replace(new RegExp(re.source, 'g'), ' ');
  }
  return groups;
}

// Build a short, single-line summary of key allergens and essential labels
// Example output: "Gluten, Milch, Ei · Alkohol"
export function summarizeAllergensAndLabels(
  labels?: string,
  allergens?: string
): string | undefined {
  // Allergens come only from the allergen list: the labels hold meat types,
  // additives and notes such as "aus nachhaltigem Fischfang", which must not
  // turn into allergens.
  const found = new Set<AllergenGroup>();
  for (const entry of (allergens ?? '').split(',')) {
    for (const group of allergenGroupsForEntry(entry.trim())) found.add(group);
  }
  const allergensShort = ALLERGEN_GROUPS.filter((g) => found.has(g)).join(', ');

  // Essential non-allergen notices to surface briefly
  const extras: string[] = [];
  if (/alkohol/.test(stripFreeFromClaims(`${labels ?? ''} ${allergens ?? ''}`)))
    extras.push('Alkohol');

  const parts = [allergensShort, extras.join(', ')].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

function cleanup(v?: string): string | undefined {
  if (!v) return v;
  return String(v).replace(/\s+/g, ' ').trim();
}

function normalizeDateString(v: any): string | undefined {
  if (!v) return undefined;
  const s = String(v).trim();
  // Try to parse formats like yyyy-mm-dd, dd.mm.yyyy
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const de = s.match(/^(\d{2})\.(\d{2})\.(\d{2,4})$/);
  if (de) {
    const year = de[3].length === 2 ? `20${de[3]}` : de[3];
    return `${year}-${de[2]}-${de[1]}`;
  }
  return s;
}

function pickFirst<T = any>(obj: any, keys: string[]): T | undefined {
  for (const k of keys)
    if (obj && Object.prototype.hasOwnProperty.call(obj, k)) return obj[k] as T;
  return undefined;
}

// Generic helper
function toArray<T = any>(v: any): T[] {
  if (v == null) return [];
  return Array.isArray(v) ? (v as T[]) : [v as T];
}

export function dateFromOffset(offset: number): Date {
  return addDays(new Date(), offset);
}

export function isWeekend(d: Date): boolean {
  const day = d.getDay(); // 0=Sun, 6=Sat
  return day === 0 || day === 6;
}

export function nextWeekdayStart(from: Date = new Date()): Date {
  const day = from.getDay();
  if (day === 6) return addDays(from, 2); // Saturday -> Monday
  if (day === 0) return addDays(from, 1); // Sunday -> Monday
  return from; // Weekday: today
}

export function weekdayDates(count = 5, from: Date = new Date()): Date[] {
  const dates: Date[] = [];
  let d = nextWeekdayStart(from);
  while (dates.length < count) {
    dates.push(d);
    let next = addDays(d, 1);
    while (isWeekend(next)) next = addDays(next, 1);
    d = next;
  }
  return dates;
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return format(a, 'yyyy-MM-dd') === format(b, 'yyyy-MM-dd');
}
