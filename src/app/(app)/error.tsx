"use client";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-6">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-zinc-500">
        This is usually a setup problem (database address or a missing setting). Open the{" "}
        <a href="/api/health" className="text-brand-600 underline">
          setup check
        </a>{" "}
        to see what needs fixing.
      </p>
      {error.digest && <p className="mt-2 text-xs text-zinc-400">Error code: {error.digest}</p>}
      <button onClick={reset} className="btn-primary mt-4">
        Try again
      </button>
    </div>
  );
}
