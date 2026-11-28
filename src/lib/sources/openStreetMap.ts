import type { DiscoveredBusiness, DiscoverySource } from "./types";
import { fetchWithTimeout } from "../utils";
import { normaliseFacebookUrl } from "./website";

/**
 * OpenStreetMap via the free Overpass API. No API key and no billing.
 * Usage policy: https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances
 * We send one query per search, identify ourselves, and stay well under fair use.
 *
 * Limits: OSM has no ratings or review counts, and coverage of small Malaysian
 * service businesses is thinner than Google's. Each lead's website is still read
 * during enrichment to fill in email and Facebook.
 */
const OVERPASS_URL = process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter";
const UA = "SahiLeadAgent/1.0 (+https://sahimarketing.netlify.app/)";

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

/** Name patterns per keyword. OSM has no "aircond service" category, so we match on tags and names. */
const NAME_PATTERNS: Record<string, string> = {
  "aircond service": "aircond|air[- ]?cond|aircon|penghawa dingin|air conditioning|air-conditioning",
  "air conditioner repair": "aircond|air[- ]?cond|aircon|air conditioning|repair|servis",
  "aircond installation": "aircond|air[- ]?cond|aircon|install|pemasangan",
  "aircond chemical cleaning": "aircond|aircon|chemical|cuci|wash",
  "HVAC company": "hvac|mechanical|engineering|air conditioning",
  "cooling service": "cooling|cool|refrigerat|sejuk|chiller",
};
const BASE_PATTERN = "aircond|air[- ]?cond|aircon|hvac|penghawa dingin|air conditioning|cooling";

interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function buildQuery(keyword: string, city: string) {
  const bbox = BBOXES[city];
  const scope = bbox ? `(${bbox.join(",")})` : "(area.my)";
  const pattern = NAME_PATTERNS[keyword] ?? BASE_PATTERN;
  return `[out:json][timeout:90];
${bbox ? "" : 'area["ISO3166-1"="MY"][admin_level=2]->.my;'}
(
  nwr["craft"="hvac"]${scope};
  nwr["shop"~"^(hvac|air_conditioning|air_conditioner)$"]${scope};
  nwr["name"~"${BASE_PATTERN}",i]${scope};
  nwr["name"~"${pattern}",i]["shop"]${scope};
  nwr["name"~"${pattern}",i]["craft"]${scope};
  nwr["name"~"${pattern}",i]["office"]${scope};
);
out center tags 300;`;
}

function isRelevant(tags: Record<string, string>) {
  const text = `${tags.name ?? ""} ${tags.description ?? ""} ${tags.craft ?? ""} ${tags.shop ?? ""}`.toLowerCase();
  return /aircond|air[- ]?cond|aircon|hvac|penghawa|air conditioning|cooling|refrigerat|chiller/.test(text) || tags.craft === "hvac";
}

export const openStreetMapSource: DiscoverySource = {
  id: "osm",
  label: "OpenStreetMap (free)",
  isConfigured: () => true,

  async search(keyword, city, opts = {}) {
    const res = await fetchWithTimeout(
      OVERPASS_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
        body: new URLSearchParams({ data: buildQuery(keyword, city) }).toString(),
      },
      100_000,
    );
    if (res.status === 429 || res.status === 504) throw new Error("OpenStreetMap is busy right now. Try again in a minute.");
    if (!res.ok) throw new Error(`Overpass API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { elements: OsmElement[] };

    const out: DiscoveredBusiness[] = [];
    for (const el of data.elements ?? []) {
      const t = el.tags ?? {};
      if (!t.name || !isRelevant(t)) continue;
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      const address = [t["addr:housenumber"], t["addr:street"], t["addr:suburb"], t["addr:postcode"], t["addr:city"], t["addr:state"]]
        .filter(Boolean)
        .join(", ");
      const fb = t["contact:facebook"] || t.facebook;
      out.push({
        source: "osm",
        placeId: `osm:${el.type}/${el.id}`,
        businessName: t.name,
        phone: t.phone || t["contact:phone"] || t["contact:mobile"] || t.mobile || t["contact:whatsapp"],
        website: t.website || t["contact:website"] || t.url,
        email: t.email || t["contact:email"],
        facebookUrl: fb ? normaliseFacebookUrl(fb.startsWith("http") ? fb : `https://www.facebook.com/${fb}`) : undefined,
        address: address || undefined,
        city: t["addr:city"] || city,
        googleMapsUrl:
          lat != null && lon != null
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.name)}%20${lat},${lon}`
            : undefined,
        category: t.craft === "hvac" ? "HVAC contractor" : t.shop ? `Shop (${t.shop})` : t.office ? "Office" : "Air conditioning service",
      });
      if (out.length >= (opts.maxResults ?? 200)) break;
    }
    return out;
  },
};
