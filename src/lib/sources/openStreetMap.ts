import type { DiscoveredBusiness, DiscoverySource } from "./types";
import { fetchWithTimeout } from "../utils";
import { normaliseFacebookUrl } from "./website";

/**
 * OpenStreetMap, free and with no API key. Two services are used:
 *
 * 1. Nominatim (OpenStreetMap's own search, nominatim.openstreetmap.org) is the main source.
 *    It's fast and reliable: a few small name searches ("aircond", "hvac", …) per run,
 *    spaced 1.1 s apart as its usage policy asks (max 1 request/second, identified client).
 *    https://operations.osmfoundation.org/policies/nominatim/
 * 2. Overpass is a best-effort extra that also catches businesses tagged as HVAC
 *    contractors without those words in their name. Public Overpass servers are often
 *    overloaded, so its failures are ignored whenever Nominatim found results.
 *
 * Works for any city, region or country: the place is looked up first, then searched with
 * English words plus local ones for some countries (e.g. "تكييف" in the Gulf, "klima" in Germany).
 * Limits: OSM has no ratings or review counts, and coverage of small service businesses is
 * thinner than Google's.
 */
const UA = "SahiLeadAgent/1.0 (lead research tool; +https://sahimarketing.netlify.app/)";
const NOMINATIM_URL = process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org/search";
const OVERPASS_SERVERS = [process.env.OVERPASS_URL, "https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"].filter(
  (u, i, a): u is string => Boolean(u) && a.indexOf(u) === i,
);

/** Bounding boxes: south, west, north, east. */
const BBOXES: Record<string, [number, number, number, number]> = {
  "Kuala Lumpur": [3.03, 101.61, 3.25, 101.76],
  Selangor: [2.58, 100.8, 3.87, 101.98],
  "Johor Bahru": [1.4, 103.6, 1.63, 103.9],
  Penang: [5.11, 100.17, 5.6, 100.56],
  Ipoh: [4.5, 101.02, 4.7, 101.17],
  Melaka: [2.06, 102.1, 2.45, 102.45],
  "Shah Alam": [2.95, 101.43, 3.15, 101.58],
  Putrajaya: [2.88, 101.65, 2.99, 101.73],
};

/** Words searched in business names. English ones everywhere, plus local words for some countries. */
const COMMON_TERMS = ["air conditioning", "hvac", "aircon", "ac repair", "ac service"];
const LOCAL_TERMS: Record<string, string[]> = {
  my: ["aircond", "air cond", "penghawa dingin"],
  sg: ["aircond"],
  id: ["service ac"],
  es: ["aire acondicionado", "climatización"], mx: ["aire acondicionado", "climas"], ar: ["aire acondicionado"], co: ["aire acondicionado"], cl: ["aire acondicionado"], pe: ["aire acondicionado"],
  fr: ["climatisation"], be: ["climatisation", "airco"], ma: ["climatisation"], dz: ["climatisation"], tn: ["climatisation"],
  de: ["klima"], at: ["klima"], ch: ["klima", "climatisation"], nl: ["airco"], it: ["climatizzazione", "condizionatori"],
  pt: ["ar condicionado"], br: ["ar condicionado", "refrigeração"], tr: ["klima"], gr: ["κλιματισμός"], pl: ["klimatyzacja"], ru: ["кондиционер"],
  ae: ["تكييف"], sa: ["تكييف"], qa: ["تكييف"], kw: ["تكييف"], om: ["تكييف"], bh: ["تكييف"], eg: ["تكييف"], jo: ["تكييف"],
};
const EXTRA_TERMS: Record<string, string[]> = {
  "cooling service": ["cooling"],
  "HVAC company": ["air conditioner"],
  "air conditioner repair": ["air conditioner"],
};
const MAX_TERMS = 8;

const RELEVANT =
  /aircond|air[- ]?cond|aircon|hvac|penghawa|air conditioning|air conditioner|cooling|refrigerat|chiller|\ba\.?c\b|heating|clima|klima|airco|aire acondicionado|ar condicionado|condizionat|κλιματ|кондиционер|تكييف|تبريد/i;
const SKIP_CLASSES = new Set(["highway", "place", "boundary", "landuse", "railway", "waterway", "natural", "building"]);
const SKIP_TYPES = new Set(["cafe", "restaurant", "fast_food", "food_court", "bus_stop", "school", "place_of_worship"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------- Nominatim ----------------

interface NominatimPlace {
  osm_type: "node" | "way" | "relation";
  osm_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string> | null;
}

/** Where to search: a box (city/region) and/or a country. */
interface Place {
  bbox?: [number, number, number, number]; // south, west, north, east
  country?: string; // lowercase ISO code
  label: string;
}

const placeCache = new Map<string, Place>();

/** Work out where "Dubai", "Texas" or "Pakistan" is, using Nominatim (cached). Malaysian presets need no lookup. */
async function resolvePlace(location: string): Promise<Place> {
  if (BBOXES[location]) return { bbox: BBOXES[location], country: "my", label: location };
  if (location === "Malaysia") return { country: "my", label: location };
  const key = location.trim().toLowerCase();
  const hit = placeCache.get(key);
  if (hit) return hit;
  const params = new URLSearchParams({ q: location, format: "jsonv2", addressdetails: "1", limit: "1", "accept-language": "en" });
  const res = await fetchWithTimeout(`${NOMINATIM_URL}?${params}`, { headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://sahimarketing.netlify.app/" } }, 15_000);
  if (!res.ok) throw new Error(`Couldn't look up "${location}" (HTTP ${res.status}). Please try again.`);
  const [r] = (await res.json()) as { boundingbox?: string[]; addresstype?: string; address?: { country_code?: string } }[];
  if (!r) throw new Error(`Couldn't find a place called "${location}". Try a city or country name, e.g. "Dubai" or "Pakistan".`);
  const country = r.address?.country_code?.toLowerCase();
  const [s, n, w, e] = (r.boundingbox ?? []).map(Number);
  const isCountry = r.addresstype === "country" || !(n > s && e > w);
  const place: Place = { country, label: location, bbox: isCountry ? undefined : [s, w, n, e] };
  placeCache.set(key, place);
  return place;
}

async function nominatimSearch(term: string, place: Place): Promise<NominatimPlace[]> {
  const bbox = place.bbox;
  const params = new URLSearchParams({
    q: term,
    format: "jsonv2",
    addressdetails: "1",
    extratags: "1",
    limit: "40",
    "accept-language": "en",
  });
  if (place.country) params.set("countrycodes", place.country);
  if (bbox) {
    const [s, w, n, e] = bbox;
    params.set("viewbox", `${w},${n},${e},${s}`);
    params.set("bounded", "1");
  }
  const res = await fetchWithTimeout(`${NOMINATIM_URL}?${params}`, { headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://sahimarketing.netlify.app/" } }, 15_000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as NominatimPlace[];
}

function fromNominatim(p: NominatimPlace, city: string, country?: string): DiscoveredBusiness | null {
  const t = p.extratags ?? {};
  const a = p.address ?? {};
  const name = p.name || p.display_name.split(",")[0];
  if (SKIP_CLASSES.has(p.category ?? "") || SKIP_TYPES.has(p.type ?? "")) return null; // roads, towns, cafés named after a street…
  if (!name || !RELEVANT.test(`${name} ${t.description ?? ""} ${t.craft ?? ""} ${t.shop ?? ""}`)) return null;
  const fb = t["contact:facebook"] || t.facebook;
  const address = [a.house_number, a.road, a.suburb || a.neighbourhood, a.postcode, a.city || a.town || a.village, a.state].filter(Boolean).join(", ");
  return {
    source: "osm",
    placeId: `osm:${p.osm_type}/${p.osm_id}`,
    businessName: name,
    phone: t.phone || t["contact:phone"] || t["contact:mobile"] || t.mobile || t["contact:whatsapp"],
    website: t.website || t["contact:website"] || t.url,
    email: t.email || t["contact:email"],
    facebookUrl: fb ? normaliseFacebookUrl(fb.startsWith("http") ? fb : `https://www.facebook.com/${fb}`) : undefined,
    address: address || p.display_name,
    city: a.city || a.town || a.state || city,
    country: (a.country_code || country)?.toUpperCase(),
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}%20${p.lat},${p.lon}`,
    category: p.type && p.type !== "yes" ? p.type.replace(/_/g, " ") : "Air conditioning service",
  };
}

// ---------------- Overpass (best effort) ----------------

interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

/** Kept light: only tag lookups and name matches on shops/crafts/offices, never a scan of every name. */
function overpassQuery(place: Place) {
  const bbox = place.bbox;
  const scope = bbox ? `(${bbox.join(",")})` : "(area.c)";
  const names = "aircond|air[- ]?cond|aircon|hvac|penghawa|air conditioning";
  return `[out:json][timeout:25];
${bbox ? "" : `area["ISO3166-1"="${(place.country ?? "my").toUpperCase()}"][admin_level=2]->.c;`}
(
  nwr["craft"="hvac"]${scope};
  nwr["shop"~"^(hvac|air_conditioning|air_conditioner)$"]${scope};
  nwr["shop"]["name"~"${names}",i]${scope};
  nwr["craft"]["name"~"${names}",i]${scope};
  nwr["office"]["name"~"${names}",i]${scope};
);
out center tags 200;`;
}

/** Overpass only for small areas (cities) or Malaysia; whole big countries are too heavy for free servers. */
function overpassWorthTrying(place: Place) {
  if (!place.bbox) return place.country === "my";
  const [s, w, n, e] = place.bbox;
  return (n - s) * (e - w) <= 4;
}

async function overpassSearch(place: Place): Promise<OsmElement[]> {
  const errors: string[] = [];
  for (const server of OVERPASS_SERVERS) {
    try {
      const res = await fetchWithTimeout(
        server,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Accept: "application/json", "User-Agent": UA },
          body: new URLSearchParams({ data: overpassQuery(place) }).toString(),
        },
        30_000,
      );
      if (!res.ok) {
        errors.push(`${new URL(server).hostname}: HTTP ${res.status}`);
        continue;
      }
      return ((await res.json()) as { elements: OsmElement[] }).elements ?? [];
    } catch (e) {
      errors.push(`${new URL(server).hostname}: ${e instanceof Error && e.name === "AbortError" ? "timed out" : "unreachable"}`);
    }
  }
  throw new Error(errors.join("; "));
}

function fromOverpass(el: OsmElement, city: string, country?: string): DiscoveredBusiness | null {
  const t = el.tags ?? {};
  if (!t.name || !(RELEVANT.test(t.name) || t.craft === "hvac" || /hvac|air_condition/.test(t.shop ?? ""))) return null;
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  const address = [t["addr:housenumber"], t["addr:street"], t["addr:suburb"], t["addr:postcode"], t["addr:city"], t["addr:state"]].filter(Boolean).join(", ");
  const fb = t["contact:facebook"] || t.facebook;
  return {
    source: "osm",
    placeId: `osm:${el.type}/${el.id}`,
    businessName: t.name,
    phone: t.phone || t["contact:phone"] || t["contact:mobile"] || t.mobile || t["contact:whatsapp"],
    website: t.website || t["contact:website"] || t.url,
    email: t.email || t["contact:email"],
    facebookUrl: fb ? normaliseFacebookUrl(fb.startsWith("http") ? fb : `https://www.facebook.com/${fb}`) : undefined,
    address: address || undefined,
    city: t["addr:city"] || city,
    country: country?.toUpperCase(),
    googleMapsUrl: lat != null && lon != null ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.name)}%20${lat},${lon}` : undefined,
    category: t.craft === "hvac" ? "HVAC contractor" : t.shop ? `Shop (${t.shop})` : t.office ? "Office" : "Air conditioning service",
  };
}

// ---------------- Source ----------------

export const openStreetMapSource: DiscoverySource = {
  id: "osm",
  label: "OpenStreetMap (free)",
  isConfigured: () => true,

  async search(keyword, city, opts = {}) {
    const max = opts.maxResults ?? 200;
    const found = new Map<string, DiscoveredBusiness>();
    const add = (b: DiscoveredBusiness | null) => {
      if (b && b.placeId && !found.has(b.placeId) && found.size < max) found.set(b.placeId, b);
    };

    const place = await resolvePlace(city.trim());
    if (!BBOXES[city] && city !== "Malaysia") await sleep(1100); // the lookup above used Nominatim

    // Start Overpass in parallel (different service, so it doesn't break Nominatim's 1 req/s rule).
    const overpass = overpassWorthTrying(place)
      ? overpassSearch(place).then(
          (els) => ({ ok: true as const, els }),
          (e: Error) => ({ ok: false as const, error: e.message }),
        )
      : Promise.resolve({ ok: false as const, error: "skipped for a large area" });

    const terms = [...new Set([...(LOCAL_TERMS[place.country ?? ""] ?? []), ...COMMON_TERMS, ...(EXTRA_TERMS[keyword] ?? [])])].slice(0, MAX_TERMS);
    const nominatimErrors: string[] = [];
    for (let i = 0; i < terms.length; i++) {
      if (i > 0) await sleep(1100);
      try {
        for (const p of await nominatimSearch(terms[i], place)) add(fromNominatim(p, city, place.country));
      } catch (e) {
        nominatimErrors.push(`${terms[i]}: ${e instanceof Error ? (e.name === "AbortError" ? "timed out" : e.message) : "failed"}`);
      }
    }

    const op = await overpass;
    if (op.ok) for (const el of op.els) add(fromOverpass(el, city, place.country));

    if (!found.size && nominatimErrors.length === terms.length && !op.ok) {
      throw new Error(`OpenStreetMap search is unavailable right now. Please try again in a few minutes. (Nominatim: ${nominatimErrors[0]}; Overpass: ${op.error})`);
    }
    return [...found.values()];
  },
};
