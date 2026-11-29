import clsx, { type ClassValue } from "clsx";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/**
 * Turn any phone number into WhatsApp's format: digits with country code (e.g. 60123456789, 971501234567).
 * Numbers written with + or 00 work for any country. Local numbers (012…) use the lead's country,
 * or Malaysia when it isn't known.
 */
export function toWhatsAppNumber(phone?: string | null, country?: string | null): string | null {
  if (!phone) return null;
  const first = phone.split(/[,;/]| or /i)[0].trim(); // "012-345 6789 / 03-1234" -> first number
  const intl = first.replace(/^00/, "+");
  const cc = (country || "MY").toUpperCase() as CountryCode;
  const parsed = parsePhoneNumberFromString(intl, intl.startsWith("+") ? undefined : cc);
  if (parsed?.isPossible()) return parsed.number.replace("+", "");
  // Fallback for odd formats: old Malaysian rules.
  let d = first.replace(/\D/g, "");
  if (!d) return null;
  if (cc !== "MY") return d.length >= 8 ? d : null;
  if (d.startsWith("0")) d = "6" + d; // 012... -> 6012...
  if (!d.startsWith("60") && d.length <= 10) d = "60" + d;
  return d;
}

export function formatDate(d?: Date | string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatMYR(n?: number | null) {
  return new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: 0 }).format(n ?? 0);
}

export function clamp(n: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}
