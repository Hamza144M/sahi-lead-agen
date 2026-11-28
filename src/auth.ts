import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import authConfig from "./auth.config";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  ...authConfig,
});

/** Throws if the request is not signed in. Use at the top of every server action. */
export async function requireUser() {
  const session = await auth();
  if (!session?.user?.email) throw new Error("Not signed in");
  return session.user;
}
