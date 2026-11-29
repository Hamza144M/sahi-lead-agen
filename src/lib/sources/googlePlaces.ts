import { TARGET_CITIES } from "../config";
import type { DiscoveredBusiness, DiscoverySource } from "./types";
import { fetchWithTimeout } from "../utils";

/**
 * Google Places API (New) — Text Search.
 * Official, terms-compliant alternative to scraping Google Maps.
 * Docs: https://developers.google.com/maps/documentation/places/web-service/text-search
 *
 * Limits: up to 20 results per page and 60 per query (3 pages). Phone/website/rating
 * fields are billed at the "Enterprise" SKU — keep FIELD_MASK minimal.
 */
const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.primaryTypeDisplayName",
  "places.businessStatus",
  "nextPageToken",
].join(",");

interface PlacesResponse {
  places?: Array<{
    id: string;
    displayName?: { text: string };
    formattedAddress?: string;
    addressComponents?: Array<{ longText: string; types: string[] }>;
    nationalPhoneNumber?: string;
    internationalPhoneNumber?: string;
    websiteUri?: string;
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
    primaryTypeDisplayName?: { text: string };
    businessStatus?: string;
  }>;
  nextPageToken?: string;
}

function cityFrom(components: Array<{ longText: string; types: string[] }> = [], fallback: string) {
  const locality = components.find((c) => c.types.includes("locality"))?.longText;
  const state = components.find((c) => c.types.includes("administrative_area_level_1"))?.longText;
  return locality || state || fallback;
}

export const googlePlacesSource: DiscoverySource = {
  id: "google_places",
  label: "Google Places (needs API key)",
  isConfigured: () => Boolean(process.env.GOOGLE_PLACES_API_KEY),

  async search(keyword, city, opts = {}) {
    const key = process.env.GOOGLE_PLACES_API_KEY;
    if (!key) throw new Error("GOOGLE_PLACES_API_KEY is not set");
    const maxResults = Math.min(opts.maxResults ?? 60, 60);
    const out: DiscoveredBusiness[] = [];
    let pageToken: string | undefined;

    do {
      const res = await fetchWithTimeout(
        ENDPOINT,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": key,
            "X-Goog-FieldMask": FIELD_MASK,
          },
          body: JSON.stringify({
            // Malaysian presets get ", Malaysia"; anything else (any city or country) is searched as typed.
            textQuery: (TARGET_CITIES as readonly string[]).includes(city) && city !== "Malaysia" ? `${keyword} in ${city}, Malaysia` : `${keyword} in ${city}`,
            languageCode: "en",
            pageSize: 20,
            ...(pageToken ? { pageToken } : {}),
          }),
        },
        15000,
      );
      if (!res.ok) throw new Error(`Places API ${res.status}: ${await res.text()}`);
      const data = (await res.json()) as PlacesResponse;

      for (const p of data.places ?? []) {
        if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
        out.push({
          source: "google_places",
          placeId: p.id,
          businessName: p.displayName?.text ?? "Unknown",
          phone: p.internationalPhoneNumber || p.nationalPhoneNumber,
          website: p.websiteUri,
          address: p.formattedAddress,
          city: cityFrom(p.addressComponents, city),
          googleRating: p.rating,
          reviewCount: p.userRatingCount,
          googleMapsUrl: p.googleMapsUri,
          category: p.primaryTypeDisplayName?.text,
        });
      }
      pageToken = data.nextPageToken;
    } while (pageToken && out.length < maxResults);

    return out.slice(0, maxResults);
  },
};
