/** A business found by a discovery source, before it is saved to the CRM. */
export interface DiscoveredBusiness {
  source: string;
  placeId?: string;
  businessName: string;
  phone?: string;
  website?: string;
  email?: string;
  facebookUrl?: string;
  address?: string;
  city?: string;
  /** ISO 3166-1 alpha-2 country code, e.g. "MY". Used to read local phone numbers. */
  country?: string;
  googleRating?: number;
  reviewCount?: number;
  googleMapsUrl?: string;
  category?: string;
}

/**
 * A pluggable discovery source. Add new directories (e.g. a licensed data provider)
 * by implementing this interface and registering it in sources/index.ts.
 */
export interface DiscoverySource {
  id: string;
  label: string;
  isConfigured(): boolean;
  search(keyword: string, city: string, opts?: { maxResults?: number }): Promise<DiscoveredBusiness[]>;
}

export interface FacebookPageData {
  facebookUrl: string;
  followers?: number;
  likes?: number;
  messenger?: boolean;
  lastActiveAt?: Date;
  postsPerMonth?: number;
  latestPosts?: { message: string; createdAt: string; url?: string }[];
}

export interface WebsiteSignals {
  reachable: boolean;
  https: boolean;
  title?: string;
  description?: string;
  mobileViewport: boolean;
  hasMetaPixel: boolean;
  hasGoogleAnalytics: boolean;
  hasGoogleTagManager: boolean;
  hasWhatsAppLink: boolean;
  hasContactForm: boolean;
  hasPricing: boolean;
  wordCount: number;
  loadMs?: number;
  emails: string[];
  facebookUrls: string[];
  instagramUrls: string[];
  ownerHints: string[];
}
