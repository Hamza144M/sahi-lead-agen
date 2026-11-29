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
 * Limits: OSM has no ratings or review counts, and coverage of small Malaysian service
 * businesses is thinner than Google's.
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

/** Words searched in business names. Every search uses the common ones; some keywords add their own. */
const COMMON_TERMS = ["aircond", "aircon", "air cond", "air conditioning", "hvac", "penghawa dingin"];
const EXTRA_TERMS: Record<string, string[]> = {
  "cooling service": ["cooling"],
  "HVAC company": ["air conditioner"],
  "air conditioner repair": ["air conditioner"],
};

const RELEVANT = /aircond|air[- ]?cond|aircon|hvac|penghawa|air conditioning|air conditioner|cooling|refrigerat|chiller/i;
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

async function nominatimSearch(term: string, city: string): Promise<NominatimPlace[]> {
  const bbox = BBOXES[city];
  const params = new URLSearchParams({
    q: term,
    format: "jsonv2",
    addressdetails: "1",
    extratags: "1",
    limit: "40",
    countrycodes: "my",
    "accept-language": "en",
  });
  if (bbox) {
    const [s, w, n, e] = bbox;
    params.set("viewbox", `${w},${n},${e},${s}`);
    params.set("bounded", "1");
  }
  const res = await fetchWithTimeout(`${NOMINATIM_URL}?${params}`, { headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://sahimarketing.netlify.app/" } }, 15_000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as NominatimPlace[];
}

function fromNominatim(p: NominatimPlace, city: string): DiscoveredBusiness | null {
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
function overpassQuery(city: string) {
  const bbox = BBOXES[city];
  const scope = bbox ? `(${bbox.join(",")})` : "(area.my)";
  const names = "aircond|air[- ]?cond|aircon|hvac|penghawa|air conditioning";
  return `[out:json][timeout:25];
${bbox ? "" : 'area["ISO3166-1"="MY"][admin_level=2]->.my;'}
(
  nwr["craft"="hvac"]${scope};
  nwr["shop"~"^(hvac|air_conditioning|air_conditioner)$"]${scope};
  nwr["shop"]["name"~"${names}",i]${scope};
  nwr["craft"]["name"~"${names}",i]${scope};
  nwr["office"]["name"~"${names}",i]${scope};
);
out center tags 200;`;
}

async function overpassSearch(city: string): Promise<OsmElement[]> {
  const errors: string[] = [];
  for (const server of OVERPASS_SERVERS) {
    try {
      const res = await fetchWithTimeout(
        server,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Accept: "application/json", "User-Agent": UA },
          body: new URLSearchParams({ data: overpassQuery(city) }).toString(),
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

function fromOverpass(el: OsmElement, city: string): DiscoveredBusiness | null {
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

    // Start Overpass in parallel (different service, so it doesn't break Nominatim's 1 req/s rule).
    const overpass = overpassSearch(city).then(
      (els) => ({ ok: true as const, els }),
      (e: Error) => ({ ok: false as const, error: e.message }),
    );

    const terms = [...COMMON_TERMS, ...(EXTRA_TERMS[keyword] ?? [])];
    const nominatimErrors: string[] = [];
    for (let i = 0; i < terms.length; i++) {
      if (i > 0) await sleep(1100);
      try {
        for (const p of await nominatimSearch(terms[i], city)) add(fromNominatim(p, city));
      } catch (e) {
        nominatimErrors.push(`${terms[i]}: ${e instanceof Error ? (e.name === "AbortError" ? "timed out" : e.message) : "failed"}`);
      }
    }

    const op = await overpass;
    if (op.ok) for (const el of op.els) add(fromOverpass(el, city));

    if (!found.size && nominatimErrors.length === terms.length && !op.ok) {
      throw new Error(`OpenStreetMap search is unavailable right now. Please try again in a few minutes. (Nominatim: ${nominatimErrors[0]}; Overpass: ${op.error})`);
    }
    return [...found.values()];
  },
};
