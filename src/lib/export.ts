import type { Lead } from "@prisma/client";
import { AGENCY } from "./config";

export const EXPORT_COLUMNS: { key: keyof Lead; label: string }[] = [
  { key: "businessName", label: "Business Name" },
  { key: "ownerName", label: "Owner" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
  { key: "website", label: "Website" },
  { key: "facebookUrl", label: "Facebook" },
  { key: "googleMapsUrl", label: "Google Maps" },
  { key: "address", label: "Address" },
  { key: "city", label: "City" },
  { key: "country", label: "Country" },
  { key: "category", label: "Category" },
  { key: "googleRating", label: "Rating" },
  { key: "reviewCount", label: "Reviews" },
  { key: "fbFollowers", label: "FB Followers" },
  { key: "healthScore", label: "Health" },
  { key: "facebookScore", label: "FB Activity" },
  { key: "marketingScore", label: "Marketing" },
  { key: "websiteScore", label: "Website Score" },
  { key: "growthScore", label: "Growth" },
  { key: "leadScore", label: "Lead Score" },
  { key: "status", label: "Status" },
  { key: "notes", label: "Notes" },
  { key: "lastContactAt", label: "Last Contact" },
  { key: "followUpAt", label: "Follow Up" },
  { key: "dealValue", label: "Revenue (MYR)" },
];

function cell(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

export function toCSV(leads: Lead[]): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = [EXPORT_COLUMNS.map((c) => c.label), ...leads.map((l) => EXPORT_COLUMNS.map((c) => cell(l[c.key])))];
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\n");
}

export async function toExcel(leads: Lead[]): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = AGENCY.name;
  const ws = wb.addWorksheet("Leads", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = EXPORT_COLUMNS.map((c) => ({ header: c.label, key: c.key as string, width: Math.max(12, c.label.length + 4) }));
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  for (const l of leads) {
    ws.addRow(Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, l[c.key] instanceof Date ? l[c.key] : (l[c.key] as unknown) ?? ""])));
  }
  ws.autoFilter = { from: "A1", to: { row: 1, column: EXPORT_COLUMNS.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function toPDF(leads: Lead[]): Promise<Buffer> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text(`${AGENCY.name} — Lead Report`, 40, 40);
  doc.setFontSize(9);
  doc.text(`Generated ${new Date().toLocaleString("en-MY")} · ${leads.length} leads`, 40, 56);
  const cols = ["businessName", "phone", "email", "city", "googleRating", "reviewCount", "facebookScore", "websiteScore", "leadScore", "status", "followUpAt"] as const;
  autoTable(doc, {
    startY: 70,
    head: [cols.map((k) => EXPORT_COLUMNS.find((c) => c.key === k)!.label)],
    body: leads.map((l) => cols.map((k) => cell(l[k]))),
    styles: { fontSize: 7, cellPadding: 3 },
    headStyles: { fillColor: [79, 70, 229] },
    columnStyles: { 0: { cellWidth: 150 }, 2: { cellWidth: 120 } },
  });
  return Buffer.from(doc.output("arraybuffer"));
}
