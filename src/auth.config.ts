import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

/** Edge-safe auth config (no database), shared by middleware and the full auth setup. */
export default {
  providers: [Google],
  // Send every sign-in problem to our own login page, which explains it in plain words.
  pages: { signIn: "/login", error: "/login" },
  trustHost: true, // Vercel and most hosts set the Host header correctly
  session: { strategy: "jwt" },
  callbacks: {
    signIn({ user }) {
      const allowed = allowedEmails();
      if (!allowed.length) return true;
      const email = user.email?.toLowerCase() ?? "";
      if (email && allowed.includes(email)) return true;
      // Show which account was refused, so it's obvious what to fix.
      return `/login?error=AccessDenied&email=${encodeURIComponent(email || "unknown")}`;
    },
    authorized({ auth }) {
      return Boolean(auth?.user);
    },
  },
} satisfies NextAuthConfig;

/** ALLOWED_EMAILS, forgiving of spaces, quotes, semicolons and new lines. */
export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAILS ?? "")
    .replace(/["'`]/g, "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"));
}
