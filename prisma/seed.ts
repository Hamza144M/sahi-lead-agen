/**
 * Optional demo data so you can explore the UI before connecting Google Places.
 * Run: npm run db:seed     (remove with: npm run db:seed -- --clear)
 */
import { PrismaClient } from "@prisma/client";
import { heuristicScores } from "../src/lib/scoring";

const prisma = new PrismaClient();

const DEMO = [
  { businessName: "[Demo] CoolBreeze Aircond Service", city: "Kuala Lumpur", googleRating: 4.8, reviewCount: 214, phone: "+60 12-345 6789", website: "https://example.com", facebookUrl: "https://www.facebook.com/example", fbFollowers: 1200, fbPostsPerMonth: 1.5 },
  { businessName: "[Demo] Penang Chill HVAC", city: "George Town", googleRating: 4.5, reviewCount: 88, phone: "+60 16-222 3344", website: null, facebookUrl: "https://www.facebook.com/example2", fbFollowers: 340, fbPostsPerMonth: 0.3 },
  { businessName: "[Demo] JB Aircond Chemical Wash", city: "Johor Bahru", googleRating: 4.1, reviewCount: 35, phone: "+60 7-555 1212", website: null, facebookUrl: null, fbFollowers: null, fbPostsPerMonth: null },
];

async function main() {
  if (process.argv.includes("--clear")) {
    const r = await prisma.lead.deleteMany({ where: { businessName: { startsWith: "[Demo]" } } });
    console.log(`Removed ${r.count} demo leads`);
    return;
  }
  for (const d of DEMO) {
    const lead = await prisma.lead.upsert({
      where: { businessName_address: { businessName: d.businessName, address: `${d.city}, Malaysia` } },
      update: {},
      create: { ...d, address: `${d.city}, Malaysia`, source: "demo", category: "Air conditioning contractor" },
    });
    const s = heuristicScores(lead);
    await prisma.lead.update({ where: { id: lead.id }, data: { ...s, scoredAt: new Date(), aiSummary: "Demo lead with rule-based scores.", status: s.leadScore >= 60 ? "QUALIFIED" : "NEW" } });
  }
  console.log(`Seeded ${DEMO.length} demo leads`);
}

main().finally(() => prisma.$disconnect());
