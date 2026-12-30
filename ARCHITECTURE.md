# Architecture

Next.js exposes the UI and API routes. lib/service.cjs validates requests and
enforces role and enrollment checks. lib/data.cjs selects MongoDB when
MONGODB_URI is configured or Vercel is detected. Local development without a
URI uses lib/store.cjs and SQLite.

MongoDB uses indexed collections for records, users, sessions, enrollments,
completions and events. The driver connection is reused per function instance.
Seed data uses stable IDs and insert-only upserts. Sessions are hashed and have
an expiry index. Notification events have unique IDs for deduplication.
