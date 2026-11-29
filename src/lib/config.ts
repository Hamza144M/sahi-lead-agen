/**
 * Agency profile and targeting defaults.
 * Edit these values to change how the agent searches and how outreach is written.
 */
export const AGENCY = {
  name: "SAHI MARKETING AGENCY",
  displayName: "SAHI Marketing Agency",
  owner: "Muhammad Hamza",
  website: "https://sahimarketing.netlify.app/",
  whatsapp: "+92 342 6990105",
  offer: "Free Facebook & Google marketing audit",
  services: [
    "Facebook & Instagram Ads that generate WhatsApp enquiries",
    "Facebook Page management and content",
    "Google Business Profile optimisation",
    "Landing pages that convert",
  ],
} as const;

/**
 * Real Meta ads track record in the Malaysian aircond niche (from the owner's Ads Manager
 * screenshots, Nov 2026: RM30,469 + RM36,242 spent; 858 + 925 + 332 + 284 = 2,399 WhatsApp
 * chats started; best cost RM5.01 per chat). Rounded DOWN so every claim stays true.
 * Update these when the numbers grow. The screenshots are shown publicly at /results.
 */
export const TRACK_RECORD = {
  adSpend: "RM66,000+",
  chats: "2,300+",
  bestCostPerChat: "RM5",
  line: "I've managed RM66,000+ in Facebook & Instagram ads for aircond businesses in Malaysia, bringing in 2,300+ customer WhatsApp chats (from about RM5 per chat).",
};

/** Public link to the results page (Vercel sets VERCEL_PROJECT_PRODUCTION_URL automatically). */
export function resultsPageUrl(): string | null {
  const base = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return base ? `${base.replace(/\/$/, "")}/results` : null;
}

export const TARGET_KEYWORDS = [
  "aircond service",
  "air conditioning service",
  "AC repair",
  "air conditioner repair",
  "aircond installation",
  "aircond chemical cleaning",
  "HVAC company",
  "cooling service",
] as const;

/** Malaysian presets (used by the nightly job). You can search any city or country by typing it in. */
export const TARGET_CITIES = [
  "Kuala Lumpur",
  "Selangor",
  "Johor Bahru",
  "Penang",
  "Ipoh",
  "Melaka",
  "Shah Alam",
  "Putrajaya",
  "Malaysia",
] as const;

/** Suggestions shown in the Location box. Any place name works. */
export const LOCATION_SUGGESTIONS = [
  ...TARGET_CITIES,
  "Singapore", "Dubai", "Abu Dhabi", "Sharjah", "Riyadh", "Jeddah", "Doha", "Kuwait", "Muscat", "Manama",
  "Karachi", "Lahore", "Islamabad", "Delhi", "Mumbai", "Bangalore", "Dhaka", "Colombo",
  "Jakarta", "Bangkok", "Manila", "Ho Chi Minh City", "Hong Kong", "Sydney", "Melbourne", "Auckland",
  "London", "Manchester", "Dublin", "Paris", "Madrid", "Barcelona", "Rome", "Berlin", "Amsterdam", "Istanbul",
  "Cairo", "Lagos", "Nairobi", "Johannesburg",
  "New York", "Los Angeles", "Houston", "Miami", "Phoenix", "Toronto", "Mexico City", "São Paulo",
  "United Arab Emirates", "Saudi Arabia", "Pakistan", "United Kingdom", "United States", "Australia",
] as const;

export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

/** Lead score at or above which a lead is marked QUALIFIED automatically. */
export const QUALIFIED_THRESHOLD = 60;
