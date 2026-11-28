import type { WebsiteSignals } from "./types";
import { fetchWithTimeout } from "../utils";

/**
 * Reads a business's OWN public website (homepage + a contact/about page) to find
 * a public email, its official Facebook page, and simple marketing signals.
 * We fetch at most 3 pages per site, identify ourselves, and never log in or bypass anything.
 */
const UA = "SahiLeadAgent/1.0 (+https://sahimarketing.netlify.app/)";

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const FB_RE = /https?:\/\/(?:www\.|m\.|web\.)?facebook\.com\/(?!sharer|share|plugins|tr\?|dialog|login|policies|help)[A-Za-z0-9.\-_/?=&%]+/gi;
const IG_RE = /https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9._]+/gi;
const BAD_EMAIL = /(\.png|\.jpg|\.jpeg|\.gif|\.webp|\.svg|example\.com|sentry|wixpress|domain\.com)$/i;

function stripTags(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normaliseFacebookUrl(url: string): string {
  try {
    const u = new URL(url.replace(/^http:/, "https:"));
    u.hostname = "www.facebook.com";
    // keep profile.php?id=..., drop tracking params otherwise
    if (!u.pathname.startsWith("/profile.php")) u.search = "";
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}

async function getHtml(url: string) {
  const started = Date.now();
  const res = await fetchWithTimeout(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "follow" }, 10000);
  if (!res.ok || !(res.headers.get("content-type") || "").includes("html")) return null;
  const html = (await res.text()).slice(0, 1_500_000);
  return { html, finalUrl: res.url, ms: Date.now() - started };
}

export async function analyseWebsite(website: string): Promise<WebsiteSignals> {
  const empty: WebsiteSignals = {
    reachable: false, https: false, mobileViewport: false, hasMetaPixel: false, hasGoogleAnalytics: false,
    hasGoogleTagManager: false, hasWhatsAppLink: false, hasContactForm: false, hasPricing: false,
    wordCount: 0, emails: [], facebookUrls: [], instagramUrls: [], ownerHints: [],
  };
  let base: URL;
  try {
    base = new URL(/^https?:\/\//.test(website) ? website : `https://${website}`);
  } catch {
    return empty;
  }

  const home = await getHtml(base.toString()).catch(() => null);
  if (!home) return empty;

  const pages = [home.html];
  // Look for a contact/about page link on the homepage
  const linkMatch = [...home.html.matchAll(/href=["']([^"'#]+)["']/gi)]
    .map((m) => m[1])
    .filter((h) => /contact|hubungi|about|tentang/i.test(h))
    .slice(0, 2);
  for (const href of linkMatch) {
    try {
      const u = new URL(href, home.finalUrl);
      if (u.hostname !== new URL(home.finalUrl).hostname) continue;
      const p = await getHtml(u.toString()).catch(() => null);
      if (p) pages.push(p.html);
    } catch {
      /* ignore */
    }
  }

  const all = pages.join("\n");
  const text = stripTags(home.html);
  const emails = [...new Set((all.match(EMAIL_RE) || []).map((e) => e.toLowerCase()))].filter((e) => !BAD_EMAIL.test(e)).slice(0, 5);
  const facebookUrls = [...new Set((all.match(FB_RE) || []).map(normaliseFacebookUrl))]
    .filter((u) => !/facebook\.com\/?$/.test(u))
    .slice(0, 3);
  const instagramUrls = [...new Set(all.match(IG_RE) || [])].slice(0, 3);
  const ownerHints = [...stripTags(all).matchAll(/(?:[Ff]ounder|[Oo]wner|[Dd]irector|[Pp]engasas|[Pp]emilik)\s*[:\-–]?\s*([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+){0,3})/g)]
    .map((m) => m[1].replace(/\s(?:Email|Phone|Tel|Contact|Call|WhatsApp|Address|Hp)\b.*$/i, "").trim())
    .filter((n) => n.split(" ").length >= 2)
    .slice(0, 3);

  return {
    reachable: true,
    https: home.finalUrl.startsWith("https://"),
    title: home.html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim().slice(0, 200),
    description: home.html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1]?.slice(0, 300),
    mobileViewport: /<meta[^>]+name=["']viewport["']/i.test(home.html),
    hasMetaPixel: /fbq\(|connect\.facebook\.net\/[^"']*fbevents/i.test(all),
    hasGoogleAnalytics: /gtag\(|google-analytics\.com|googletagmanager\.com\/gtag/i.test(all),
    hasGoogleTagManager: /googletagmanager\.com\/gtm/i.test(all),
    hasWhatsAppLink: /wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i.test(all),
    hasContactForm: /<form[\s\S]*?(email|phone|message)/i.test(all),
    hasPricing: /\bRM\s?\d+/i.test(all),
    wordCount: text.split(" ").length,
    loadMs: home.ms,
    emails,
    facebookUrls,
    instagramUrls,
    ownerHints,
  };
}
