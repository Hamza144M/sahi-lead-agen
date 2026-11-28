import { googlePlacesSource } from "./googlePlaces";
import { openStreetMapSource } from "./openStreetMap";
import type { DiscoverySource } from "./types";

/** Register additional discovery sources here. OpenStreetMap is free and always available. */
export const SOURCES: DiscoverySource[] = [openStreetMapSource, googlePlacesSource];

export function getSource(id: string) {
  return SOURCES.find((s) => s.id === id);
}

export function availableSources() {
  return SOURCES.filter((s) => s.isConfigured());
}

/** Google Places when a key is set (richer data: ratings, reviews), otherwise free OpenStreetMap. */
export function defaultSourceId() {
  return process.env.LEAD_SOURCE || (googlePlacesSource.isConfigured() ? "google_places" : "osm");
}

export * from "./types";
