// Stub for the `server-only` package used in Vitest.
// The real `server-only` throws when imported from a Client Component build;
// Vitest's node environment has no such boundary, so we alias it to a no-op
// and rely on Next.js's build-time check for production safety.
export {};
