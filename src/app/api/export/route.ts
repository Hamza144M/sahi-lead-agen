import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { buildLeadOrder, buildLeadWhere, type LeadFilters } from "@/lib/filters";
import { toCSV, toExcel, toPDF } from "@/lib/export";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = Object.fromEntries(req.nextUrl.searchParams) as LeadFilters & { format?: string };
  const leads = await prisma.lead.findMany({ where: buildLeadWhere(params), orderBy: buildLeadOrder(params.sort), take: 10000 });
  const stamp = new Date().toISOString().slice(0, 10);

  switch (params.format) {
    case "xlsx":
      return new NextResponse(new Uint8Array(await toExcel(leads)), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="sahi-leads-${stamp}.xlsx"`,
        },
      });
    case "pdf":
      return new NextResponse(new Uint8Array(await toPDF(leads)), {
        headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="sahi-leads-${stamp}.pdf"` },
      });
    default:
      return new NextResponse(toCSV(leads), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sahi-leads-${stamp}.csv"` },
      });
  }
}
