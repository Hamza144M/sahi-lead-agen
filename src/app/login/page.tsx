import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { AGENCY } from "@/lib/config";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; email?: string }> }) {
  if ((await auth())?.user) redirect("/");
  const { error, email } = await searchParams;
  const host = (await headers()).get("host") ?? "";
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const onPreview = Boolean(prod && host && host !== prod && host.endsWith(".vercel.app"));
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-xl font-bold text-white">S</div>
        <h1 className="text-lg font-semibold">{AGENCY.name}</h1>
        <p className="mt-1 text-sm text-zinc-500">AI Lead Agent</p>
        {onPreview && (
          <div className="mt-4 rounded-lg bg-amber-50 p-3 text-left text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            This is a test copy of the app, and Google sign-in only works on the real one. Open{" "}
            <a className="font-semibold underline" href={`https://${prod}`}>
              {prod}
            </a>{" "}
            instead.
          </div>
        )}
        {error && <SignInError error={error} email={email} />}
        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/" });
          }}
        >
          <button className="btn-secondary w-full py-2.5">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Continue with Google
          </button>
        </form>
      </div>
    </main>
  );
}

/** Plain-language help for each sign-in problem. */
function SignInError({ error, email }: { error: string; email?: string }) {
  let title = "Sign-in didn't work.";
  let steps: React.ReactNode[] = ["Close this tab, open the app in a new private (incognito) window and try again."];
  if (error === "AccessDenied") {
    title = email && email !== "unknown" ? `${email} is not on the allowed list.` : "This Google account is not on the allowed list.";
    steps = [
      <>Open Vercel → your project → <b>Settings</b> → <b>Environment Variables</b>.</>,
      <>Edit <b>ALLOWED_EMAILS</b> so it contains {email && email !== "unknown" ? <b>{email}</b> : "your Gmail address"}. For several people, separate them with commas.</>,
      <>Go to <b>Deployments</b>, click <b>⋯</b> on the newest one, then <b>Redeploy</b>.</>,
      "Wait 2 minutes, then sign in again in a new private (incognito) window.",
    ];
  } else if (error === "Configuration" || error === "MissingSecret") {
    title = "The app's sign-in settings are incomplete.";
    steps = [
      <>In Vercel → <b>Settings</b> → <b>Environment Variables</b>, check that <b>AUTH_SECRET</b>, <b>AUTH_GOOGLE_ID</b> and <b>AUTH_GOOGLE_SECRET</b> are all set.</>,
      <>Then <b>Redeploy</b> the newest deployment and try again.</>,
    ];
  } else if (error === "OAuthCallbackError" || error === "OAuthSignin" || error === "CallbackRouteError") {
    title = "Google didn't accept the sign-in.";
    steps = [
      "Make sure you're on the main app address, not a link with \"git-\" in it.",
      <>In Google Cloud → <b>Credentials</b> → your OAuth client, check that the redirect URI is <b>https://YOUR-APP.vercel.app/api/auth/callback/google</b>.</>,
      "Then try again in a new private (incognito) window.",
    ];
  }
  return (
    <div className="mt-4 rounded-lg bg-red-50 p-3 text-left text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
      <p className="font-semibold">{title}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <p className="mt-2 text-xs opacity-70">Error code: {error}</p>
    </div>
  );
}
