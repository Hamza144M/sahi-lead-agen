import type { FacebookPageData } from "./types";
import { fetchWithTimeout } from "../utils";

/**
 * Facebook Page data via the official Graph API.
 *
 * Reading OTHER businesses' Pages requires a Meta app approved for
 * "Page Public Metadata Access" (followers/likes) and "Page Public Content Access" (posts).
 * Without that, this returns only the URL and the CRM lets you fill stats in by hand.
 * We deliberately do not scrape facebook.com, which Meta's terms prohibit.
 */
function pageIdentifier(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.pathname.startsWith("/profile.php")) return u.searchParams.get("id");
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts[0] === "pages" && parts.length >= 3) return parts[2]; // /pages/Name/123
    return parts[0] ?? null;
  } catch {
    return null;
  }
}

export function facebookConfigured() {
  return Boolean(process.env.FACEBOOK_ACCESS_TOKEN);
}

export async function fetchFacebookPage(url: string): Promise<FacebookPageData> {
  const result: FacebookPageData = { facebookUrl: url };
  const token = process.env.FACEBOOK_ACCESS_TOKEN;
  const id = pageIdentifier(url);
  if (!token || !id) return result;

  const v = process.env.FACEBOOK_GRAPH_VERSION || "v21.0";
  const fields = "name,link,followers_count,fan_count,posts.limit(10){message,created_time,permalink_url}";
  const res = await fetchWithTimeout(
    `https://graph.facebook.com/${v}/${encodeURIComponent(id)}?fields=${encodeURIComponent(fields)}&access_token=${token}`,
    {},
    10000,
  ).catch(() => null);
  if (!res || !res.ok) return result; // permission missing or page not found: keep URL only

  const data = (await res.json()) as {
    followers_count?: number;
    fan_count?: number;
    link?: string;
    posts?: { data: { message?: string; created_time: string; permalink_url?: string }[] };
  };

  const posts = data.posts?.data ?? [];
  result.followers = data.followers_count;
  result.likes = data.fan_count;
  // Every Facebook Page can receive Messenger messages unless the admin disabled it;
  // the Graph API does not expose that toggle publicly, so assume available when the page resolves.
  result.messenger = true;
  result.latestPosts = posts.slice(0, 5).map((p) => ({ message: (p.message ?? "").slice(0, 400), createdAt: p.created_time, url: p.permalink_url }));
  if (posts.length) {
    const dates = posts.map((p) => new Date(p.created_time).getTime()).sort((a, b) => b - a);
    result.lastActiveAt = new Date(dates[0]);
    const spanDays = Math.max(1, (dates[0] - dates[dates.length - 1]) / 86_400_000);
    result.postsPerMonth = Math.round((posts.length / spanDays) * 30 * 10) / 10;
  }
  return result;
}
