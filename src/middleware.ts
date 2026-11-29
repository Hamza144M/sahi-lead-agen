import NextAuth from "next-auth";
import authConfig from "./auth.config";

export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  // Protect everything except auth endpoints, cron (secured by CRON_SECRET), login and static assets
  matcher: ["/((?!api/auth|api/cron|login|results|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
