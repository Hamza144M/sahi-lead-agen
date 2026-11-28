import { googlePlacesSource } from "./googlePlaces";
import type { DiscoverySource } from "./types";

/** Register additional discovery sources here. */
export const SOURCES: DiscoverySource[] = [googlePlacesSource];

export function getSource(id: string) {
  return SOURCES.find((s) => s.id === id);
}

export * from "./types";
