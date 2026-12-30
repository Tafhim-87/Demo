# Architecture

Next.js renders the application and exposes /api routes. lib/service.cjs validates and authorizes requests. lib/store.cjs owns SQLite persistence, seeded records, password hashing, sessions and event dispatch. Records are indexed by resource type and ID. Enrollment and completion tables use composite primary keys. Notification events have unique IDs for deduplication.
