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

export const TARGET_KEYWORDS = [
  "aircond service",
  "air conditioner repair",
  "aircond installation",
  "aircond chemical cleaning",
  "HVAC company",
  "cooling service",
] as const;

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

export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

/** Lead score at or above which a lead is marked QUALIFIED automatically. */
export const QUALIFIED_THRESHOLD = 60;
