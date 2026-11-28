import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

/** Edge-safe auth config (no database), shared by middleware and the full auth setup. */
export default {
  providers: [Google],
  pages: { signIn: "/login" },
  trustHost: true, // Vercel and most hosts set the Host header correctly
  session: { strategy: "jwt" },
  callbacks: {
    signIn({ user }) {
      const allowed = (process.env.ALLOWED_EMAILS ?? "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      if (!allowed.length) return true;
      return Boolean(user.email && allowed.includes(user.email.toLowerCase()));
    },
    authorized({ auth }) {
      return Boolean(auth?.user);
    },
  },
} satisfies NextAuthConfig;
