import type { LeadStatus, Prisma } from "@prisma/client";

export const LEAD_STATUSES: LeadStatus[] = ["NEW", "QUALIFIED", "CONTACTED", "REPLIED", "MEETING", "WON", "LOST", "DISQUALIFIED"];

export interface LeadFilters {
  q?: string;
  city?: string;
  minRating?: string;
  minScore?: string;
  fbActivity?: string; // active | inactive | none
  website?: string; // yes | no
  status?: string;
  sort?: string;
}

/** Build a Prisma where-clause from URL search params (shared by the leads table and exports). */
export function buildLeadWhere(f: LeadFilters): Prisma.LeadWhereInput {
  const and: Prisma.LeadWhereInput[] = [];
  if (f.q) and.push({ OR: [{ businessName: { contains: f.q, mode: "insensitive" } }, { address: { contains: f.q, mode: "insensitive" } }, { phone: { contains: f.q } }] });
  if (f.city) and.push({
      OR: [
        { city: { contains: f.city, mode: "insensitive" } },
        { address: { contains: f.city, mode: "insensitive" } },
        ...(f.city.length === 2 ? [{ country: { equals: f.city.toUpperCase() } }] : []),
      ],
    });
  if (f.minRating) and.push({ googleRating: { gte: Number(f.minRating) } });
  if (f.minScore) and.push({ leadScore: { gte: Number(f.minScore) } });
  if (f.website === "yes") and.push({ website: { not: null } });
  if (f.website === "no") and.push({ website: null });
  if (f.fbActivity === "none") and.push({ facebookUrl: null });
  if (f.fbActivity === "active") and.push({ facebookScore: { gte: 50 } });
  if (f.fbActivity === "inactive") and.push({ facebookUrl: { not: null }, OR: [{ facebookScore: { lt: 50 } }, { facebookScore: null }] });
  if (f.status && LEAD_STATUSES.includes(f.status as LeadStatus)) and.push({ status: f.status as LeadStatus });
  return and.length ? { AND: and } : {};
}

export function buildLeadOrder(sort?: string): Prisma.LeadOrderByWithRelationInput[] {
  switch (sort) {
    case "rating":
      return [{ googleRating: { sort: "desc", nulls: "last" } }];
    case "reviews":
      return [{ reviewCount: { sort: "desc", nulls: "last" } }];
    case "newest":
      return [{ createdAt: "desc" }];
    case "followup":
      return [{ followUpAt: { sort: "asc", nulls: "last" } }];
    default:
      return [{ leadScore: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }];
  }
}
